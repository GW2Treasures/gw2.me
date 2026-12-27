import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { Scope } from '@gw2me/client';
import { Authorization, Prisma } from '@gw2me/database';
import { withAuthorization } from './auth';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

const authorization: Authorization = {
  id: 'id',
  clientId: 'client-id',
  applicationId: 'app-id',
  userId: 'user-id',
  token: 'token',
  type: 'AccessToken',
  scope: [Scope.Identify],
  dpopJkt: '',
  codeChallenge: null,
  parentAuthorizationId: null,
  redirectUri: null,
  expiresAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  usedAt: null,
};

const request = (headers: Record<string, string> = {}) => new NextRequest('https://gw2.me/api/user', { headers });

const challenges = (response: Response) => response.headers.get('WWW-Authenticate');
const resourceMetadata = 'resource_metadata="https://gw2.me/.well-known/oauth-protected-resource"';

describe('withAuthorization', () => {
  const handler = withAuthorization([Scope.Identify])(() => Promise.resolve(NextResponse.json({ ok: true })));
  const emailHandler = withAuthorization([Scope.Identify, Scope.Email])(() => Promise.resolve(NextResponse.json({ ok: true })));
  const oneOfHandler = withAuthorization({ oneOf: [Scope.Email, Scope.GW2_Account] })(() => Promise.resolve(NextResponse.json({ ok: true })));

  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.authorization.findUnique.mockResolvedValue(authorization);
    dbMock.authorization.update.mockResolvedValue(authorization);
  });

  it('returns 200 for valid bearer token', async () => {
    const response = await handler(request({ Authorization: 'Bearer token' }), {});
    expect(response.status).toBe(200);
  });

  it('sets usedAt of the authorization and the application grant', async () => {
    await handler(request({ Authorization: 'Bearer token' }), {});

    expect(dbMock.authorization.update).toHaveBeenCalledWith({
      where: { id: authorization.id },
      data: { usedAt: expect.any(Date), applicationGrant: { update: { usedAt: expect.any(Date) }}}
    });
  });

  it('returns 401 without error code if credentials are missing', async () => {
    const response = await handler(request(), {});

    expect(response.status).toBe(401);
    expect(challenges(response)).toBe(`Bearer ${resourceMetadata}, DPoP algs="ES256", ${resourceMetadata}`);
    expect(await response.json()).not.toHaveProperty('error');
  });

  it('accepts the authentication scheme case-insensitively', async () => {
    const response = await handler(request({ Authorization: 'bearer token' }), {});
    expect(response.status).toBe(200);
  });

  it('returns 401 without error code for unsupported authentication schemes', async () => {
    const response = await handler(request({ Authorization: 'Basic dGVzdDp0ZXN0' }), {});

    expect(response.status).toBe(401);
    expect(challenges(response)).toBe(`Bearer ${resourceMetadata}, DPoP algs="ES256", ${resourceMetadata}`);
    expect(await response.json()).not.toHaveProperty('error');
  });

  it('returns 400 invalid_request if the token is missing', async () => {
    const response = await handler(request({ Authorization: 'Bearer' }), {});

    expect(response.status).toBe(400);
    expect(challenges(response)).toBe(`Bearer error="invalid_request", error_description="Invalid authorization", ${resourceMetadata}`);
  });

  it('returns 401 invalid_token for unknown or expired tokens', async () => {
    dbMock.authorization.findUnique.mockResolvedValue(null);
    const response = await handler(request({ Authorization: 'Bearer unknown' }), {});

    expect(response.status).toBe(401);
    expect(challenges(response)).toBe(`Bearer error="invalid_token", error_description="Invalid or expired access token", ${resourceMetadata}`);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_token });
  });

  it('returns 401 invalid_token if the token is revoked during the request', async () => {
    dbMock.authorization.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('not found', { code: 'P2025', clientVersion: '' }));
    const response = await handler(request({ Authorization: 'Bearer token' }), {});

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_token });
  });

  it('returns 403 insufficient_scope with scope attribute for missing scopes', async () => {
    const response = await emailHandler(request({ Authorization: 'Bearer token' }), {});

    expect(response.status).toBe(403);
    expect(challenges(response)).toBe(`Bearer error="insufficient_scope", error_description="Missing scopes to access this API", scope="${Scope.Identify} ${Scope.Email}", ${resourceMetadata}`);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.insufficient_scope });
  });

  it('does not list alternative (oneOf) scopes as required', async () => {
    const response = await oneOfHandler(request({ Authorization: 'Bearer token' }), {});

    expect(response.status).toBe(403);
    expect(challenges(response)).toBe(`Bearer error="insufficient_scope", error_description="Missing scopes to access this API", ${resourceMetadata}`);
  });

  it('returns 401 invalid_token if a bearer token is sent as DPoP', async () => {
    const response = await handler(request({ Authorization: 'DPoP token' }), {});

    expect(response.status).toBe(401);
    expect(challenges(response)).toMatch(/^Bearer error="invalid_token"/);
  });

  describe('DPoP bound token', () => {
    beforeEach(() => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...authorization, dpopJkt: 'jkt' });
    });

    it('returns 401 invalid_token if used as bearer token', async () => {
      const response = await handler(request({ Authorization: 'Bearer token' }), {});

      expect(response.status).toBe(401);
      expect(challenges(response)).toMatch(/^DPoP algs="ES256", error="invalid_token"/);
    });

    it('returns 401 invalid_dpop_proof if the proof is missing', async () => {
      const response = await handler(request({ Authorization: 'DPoP token' }), {});

      expect(response.status).toBe(401);
      expect(challenges(response)).toBe(`DPoP algs="ES256", error="invalid_dpop_proof", error_description="Missing DPoP proof", ${resourceMetadata}`);
    });

    it('returns 401 invalid_dpop_proof if the proof is invalid', async () => {
      const response = await handler(request({ Authorization: 'DPoP token', DPoP: 'invalid' }), {});

      expect(response.status).toBe(401);
      expect(challenges(response)).toMatch(/^DPoP algs="ES256", error="invalid_dpop_proof"/);
      expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_dpop_proof });
    });
  });

  it('returns 500 for unexpected errors', async () => {
    const failing = withAuthorization()(() => Promise.reject(new Error('boom')));
    const response = await failing(request({ Authorization: 'Bearer token' }), {});

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.server_error });
  });
});
