import { beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { OAuth2Error, OAuth2ErrorCode } from '@/lib/oauth/error';
import { Client, ClientType } from '@gw2me/database';
import { handleRequest, OAuth2Response } from './request';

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

const request = (params: Record<string, string>, headers: Record<string, string> = {}) => new NextRequest('https://gw2.me/api/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
  body: new URLSearchParams(params),
});

describe('handleRequest', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  const ok = handleRequest(() => ({ ok: true }));

  it('returns 200 on success', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await ok(request({ client_id: client.id }));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ ok: true });
  });

  it('uses status of OAuth2Response', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await handleRequest(() => new OAuth2Response({ ok: true }, 201))(request({ client_id: client.id }));

    expect(response.status).toBe(201);
    expect(await response.json()).toStrictEqual({ ok: true });
  });

  it('returns 400 for invalid_request', async () => {
    const response = await ok(request({}));

    expect(response.status).toBe(400);
    expect(response.headers.get('WWW-Authenticate')).toBeNull();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_request });
  });

  it('treats parameters without a value as omitted (RFC 6749 §3.2)', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await handleRequest(({ params, requestAuthorization }) => ({ params, method: requestAuthorization.method }))(
      request({ client_id: client.id, client_secret: '', code_verifier: '', code: 'code' })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ params: { client_id: client.id, code: 'code' }, method: 'none' });
  });

  it('ignores an empty client_secret when using Basic auth', async () => {
    dbMock.client.findUnique.mockResolvedValue(null);
    const response = await ok(request({ client_secret: '' }, { Authorization: `Basic ${btoa('unknown:secret')}` }));

    // gets past the check for multiple authorization methods and fails on the unknown client
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Invalid client_id' });
  });

  it('returns 401 for confidential clients with an empty client_secret', async () => {
    dbMock.client.findUnique.mockResolvedValue({ ...client, type: ClientType.Confidential });
    const response = await ok(request({ client_id: client.id, client_secret: '' }));

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Missing authorization for confidential client' });
  });

  it('returns 400 for unsupported Content-Type', async () => {
    const response = await ok(new NextRequest('https://gw2.me/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_request });
  });

  it('returns 400 without WWW-Authenticate for invalid_client without Authorization header', async () => {
    dbMock.client.findUnique.mockResolvedValue(null);
    const response = await ok(request({ client_id: 'unknown' }));

    expect(response.status).toBe(400);
    expect(response.headers.get('WWW-Authenticate')).toBeNull();
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client });
  });

  it('returns 401 with WWW-Authenticate for invalid_client using Basic auth', async () => {
    dbMock.client.findUnique.mockResolvedValue(null);
    const response = await ok(request({}, { Authorization: `Basic ${btoa('unknown:secret')}` }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic realm="gw2.me"/);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client });
  });

  it('returns 401 with WWW-Authenticate for confidential clients without credentials', async () => {
    dbMock.client.findUnique.mockResolvedValue({ ...client, type: ClientType.Confidential });
    const response = await ok(request({ client_id: client.id }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic /);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client });
  });

  it('returns 401 with WWW-Authenticate for Basic auth without credentials', async () => {
    const response = await ok(request({}, { Authorization: 'Basic' }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic /);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Invalid basic authorization header' });
  });

  it('accepts the Basic scheme case-insensitively', async () => {
    dbMock.client.findUnique.mockResolvedValue(null);
    const response = await ok(request({}, { Authorization: `basic ${btoa('unknown:secret')}` }));

    // gets past the scheme check and fails on the unknown client
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Invalid client_id' });
  });

  it('returns 401 with WWW-Authenticate for unsupported Authorization schemes', async () => {
    const response = await ok(request({}, { Authorization: 'Bearer foo' }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic /);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client });
  });

  it.each([
    OAuth2ErrorCode.invalid_grant,
    OAuth2ErrorCode.unauthorized_client,
    OAuth2ErrorCode.unsupported_grant_type,
    OAuth2ErrorCode.invalid_scope,
    OAuth2ErrorCode.invalid_dpop_proof,
  ])('returns 400 for %s', async (code) => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await handleRequest(() => { throw new OAuth2Error(code); })(request({ client_id: client.id }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: code });
  });

  it('returns 500 for unexpected errors', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await handleRequest(() => { throw new Error('boom'); })(request({ client_id: client.id }));

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.server_error });
  });
});
