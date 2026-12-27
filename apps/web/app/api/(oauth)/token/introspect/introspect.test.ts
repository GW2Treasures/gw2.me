import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { Authorization, AuthorizationType, Client, ClientSecret, ClientType } from '@gw2me/database';
import { Scope } from '@gw2me/client';
import { expiresAt, toTimestamp } from '@/lib/date';
import { generateClientSecretAndHash } from '@/lib/token';
import { POST } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

const client: Client = {
  id: 'test',
  name: 'test',
  applicationId: 'app-id',
  callbackUrls: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  type: ClientType.Public,
};

const accessToken: Authorization = {
  id: 'id',
  clientId: client.id,
  applicationId: 'app-id',
  codeChallenge: null,
  parentAuthorizationId: null,
  dpopJkt: '',
  expiresAt: expiresAt(60),
  redirectUri: null,
  createdAt: new Date(),
  scope: [Scope.Identify, Scope.Email],
  token: 'token',
  type: AuthorizationType.AccessToken,
  updatedAt: new Date(),
  usedAt: null,
  userId: 'user-id',
};

const request = (params: Record<string, string>, headers: Record<string, string> = {}) => new NextRequest('https://gw2.me/api/token/introspect', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams(params),
});

describe('/api/token/introspect', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  it('requires client authentication', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await POST(request({ client_id: client.id, token: 'token' }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic /);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Client authentication required' });
    expect(dbMock.authorization.findFirst).not.toHaveBeenCalled();
  });

  describe('confidential client', () => {
    let secret: Awaited<ReturnType<typeof generateClientSecretAndHash>>;
    let confidentialClient: Client & { secrets: ClientSecret[] };

    beforeAll(async () => {
      secret = await generateClientSecretAndHash();
      confidentialClient = { ...client, type: ClientType.Confidential, secrets: [{ id: 'secret-id', secret: secret.hashed } as ClientSecret] };
    });

    beforeEach(() => {
      dbMock.client.findUnique.mockResolvedValue(confidentialClient);
    });

    const introspect = async (params: Record<string, string>) => {
      const response = await POST(request(params, { Authorization: `Basic ${btoa(`${client.id}:${secret.raw}`)}` }));
      return { status: response.status, headers: response.headers, body: await response.json() };
    };

    it('requires the token parameter', async () => {
      const { status, body } = await introspect({});

      expect(status).toBe(400);
      expect(body).toMatchObject({ error: OAuth2ErrorCode.invalid_request, error_description: 'Missing token parameter' });
    });

    it('only looks up access and refresh tokens of the authenticated client', async () => {
      dbMock.authorization.findFirst.mockResolvedValue(null);
      await introspect({ token: 'token' });

      expect(dbMock.authorization.findFirst).toHaveBeenCalledWith({
        where: {
          token: 'token',
          type: { in: [AuthorizationType.AccessToken, AuthorizationType.RefreshToken] },
          clientId: client.id,
        },
      });
    });

    it('returns inactive for unknown tokens', async () => {
      dbMock.authorization.findFirst.mockResolvedValue(null);
      const { status, headers, body } = await introspect({ token: 'unknown' });

      expect(status).toBe(200);
      expect(headers.get('Cache-Control')).toBe('no-store');
      expect(body).toStrictEqual({ active: false });
    });

    it('returns inactive for expired tokens', async () => {
      dbMock.authorization.findFirst.mockResolvedValue({ ...accessToken, expiresAt: expiresAt(-60) });
      const { body } = await introspect({ token: 'token' });

      expect(body).toStrictEqual({ active: false });
    });

    it('returns bearer access tokens', async () => {
      dbMock.authorization.findFirst.mockResolvedValue(accessToken);
      const { status, body } = await introspect({ token: 'token' });

      expect(status).toBe(200);
      expect(body).toStrictEqual({
        active: true,
        client_id: client.id,
        scope: `${Scope.Identify} ${Scope.Email}`,
        sub: 'user-id',
        iss: 'https://gw2.me',
        exp: toTimestamp(accessToken.expiresAt!),
        token_type: 'Bearer',
      });
    });

    it('returns DPoP-bound access tokens', async () => {
      dbMock.authorization.findFirst.mockResolvedValue({ ...accessToken, dpopJkt: 'jkt' });
      const { body } = await introspect({ token: 'token' });

      expect(body).toMatchObject({ active: true, token_type: 'DPoP', cnf: { jkt: 'jkt' }});
    });

    it('omits token_type for refresh tokens', async () => {
      dbMock.authorization.findFirst.mockResolvedValue({ ...accessToken, type: AuthorizationType.RefreshToken, expiresAt: null, dpopJkt: 'jkt' });
      const { body } = await introspect({ token: 'token' });

      expect(body).toStrictEqual({
        active: true,
        client_id: client.id,
        scope: `${Scope.Identify} ${Scope.Email}`,
        sub: 'user-id',
        iss: 'https://gw2.me',
      });
    });

    it('omits sub without the identify scope', async () => {
      dbMock.authorization.findFirst.mockResolvedValue({ ...accessToken, scope: [Scope.Accounts] });
      const { body } = await introspect({ token: 'token' });

      expect(body).toMatchObject({ active: true, scope: Scope.Accounts });
      expect(body).not.toHaveProperty('sub');
    });
  });
});
