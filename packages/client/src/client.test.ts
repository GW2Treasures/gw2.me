import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Gw2MeClient } from './client.js';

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
