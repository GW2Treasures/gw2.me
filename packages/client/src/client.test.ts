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
