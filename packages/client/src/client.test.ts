import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gw2MeClient } from './client.js';
import { Gw2MeError } from './error.js';

const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();

describe('Gw2MeClient', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(Response.json({}));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  describe('api', () => {
    it.each([
      ['fd1a3b0c-account', 'https://gw2.me/api/accounts/fd1a3b0c-account/subtoken?permissions=account'],
      ['../../api/user?x=#', 'https://gw2.me/api/accounts/..%2F..%2Fapi%2Fuser%3Fx%3D%23/subtoken?permissions=account'],
    ])('encodes the account id %s', async (accountId, expected) => {
      await new Gw2MeClient({ client_id: 'client' }).api('token').subtoken(accountId, { permissions: ['account'] });

      expect(fetchMock.mock.calls[0][0].toString()).toBe(expected);
    });
  });

  describe('errors', () => {
    const client = new Gw2MeClient({ client_id: 'client' });

    it('includes the error code and status', async () => {
      fetchMock.mockResolvedValue(Response.json({ error: 'invalid_grant', error_description: 'Invalid refresh_token' }, { status: 400 }));

      const error = await client.refreshToken({ refresh_token: 'token' }).catch((error: unknown) => error);

      expect(error).toBeInstanceOf(Gw2MeError);
      expect(error).toMatchObject({ message: 'gw2.me returned an error: Invalid refresh_token', error: 'invalid_grant', status: 400 });
    });

    it.each([
      ['without JSON', () => new Response('Bad Gateway', { status: 502 })],
      ['with invalid JSON', () => new Response('<html>', { status: 502, headers: { 'Content-Type': 'application/json' }})],
    ])('includes the status of responses %s', async (_, response) => {
      fetchMock.mockResolvedValue(response());

      const error = await client.api('token').accounts().catch((error: unknown) => error);

      expect(error).toBeInstanceOf(Gw2MeError);
      expect(error).toMatchObject({ message: 'gw2.me returned an error: Unknown error', error: undefined, status: 502 });
    });

    it('includes the error code of authorization responses', () => {
      const searchParams = new URLSearchParams({ iss: 'https://gw2.me', error: 'access_denied', error_description: 'user canceled authorization' });

      expect(() => client.parseAuthorizationResponseSearchParams(searchParams)).toThrow(expect.objectContaining({
        message: 'Received access_denied: user canceled authorization',
        error: 'access_denied',
        error_description: 'user canceled authorization',
        status: undefined,
      }));
    });
  });

  describe('revokeToken', () => {
    it.each([
      ['public', undefined, null],
      ['confidential', 'secret', `Basic ${btoa('client:secret')}`],
    ])('identifies %s clients', async (_, client_secret, authorization) => {
      await new Gw2MeClient({ client_id: 'client', client_secret }).revokeToken({ token: 'token' });

      const [url, init] = fetchMock.mock.calls[0];
      expect(url.toString()).toBe('https://gw2.me/api/token/revoke');
      expect(String(init.body)).toBe('token=token&client_id=client');
      expect(new Headers(init.headers).get('Authorization')).toBe(authorization);
    });
  });
});
