import { afterEach, describe, expect, it, vi } from 'vitest';

/** Loads a fresh copy of `./url` (with an empty cache) using the given `BASE_URL` */
function loadWithBaseUrl(baseUrl: string | undefined) {
  vi.resetModules();
  vi.stubEnv('BASE_URL', baseUrl);

  return import('./url');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getBaseUrl', () => {
  it('accepts origins', async () => {
    expect((await loadWithBaseUrl('https://gw2.me')).getBaseUrl().href).toBe('https://gw2.me/');
    expect((await loadWithBaseUrl('http://localhost:4000/')).getBaseUrl().href).toBe('http://localhost:4000/');
  });

  it('only keeps the origin', async () => {
    expect((await loadWithBaseUrl('https://gw2.me/path?query#hash')).getBaseUrl().href).toBe('https://gw2.me/');
    expect((await loadWithBaseUrl('https://user:pass@gw2.me')).getBaseUrl().href).toBe('https://gw2.me/');
  });

  it('rejects missing or invalid values', async () => {
    for(const value of [undefined, '', 'gw2.me', 'ftp://gw2.me']) {
      const { getBaseUrl } = await loadWithBaseUrl(value);
      expect(getBaseUrl, String(value)).toThrow();
    }
  });

  it('returns a fresh copy of the base url', async () => {
    const { getBaseUrl } = await loadWithBaseUrl('https://gw2.me');

    const url = getBaseUrl();
    url.hostname = 'evil.example';

    expect(getBaseUrl().href).toBe('https://gw2.me/');
  });
});

describe('getUrl', () => {
  it('resolves paths against the base url', async () => {
    const { getUrl } = await loadWithBaseUrl('https://gw2.me');

    expect(getUrl('/accounts').href).toBe('https://gw2.me/accounts');
    expect(getUrl('/emails/verify?token=abc').href).toBe('https://gw2.me/emails/verify?token=abc');
    expect(getUrl('https://gw2.me/foo').href).toBe('https://gw2.me/foo');
  });

  it('rejects paths that change the origin', async () => {
    const { getUrl } = await loadWithBaseUrl('https://gw2.me');

    for(const path of ['//evil.example', '/\\evil.example', 'https://evil.example', 'http://gw2.me/foo', 'https://gw2.me:8443/foo']) {
      expect(() => getUrl(path), path).toThrow();
    }
  });
});

describe('getUrlFromRequest', () => {
  it('ignores Host and X-Forwarded-* headers', async () => {
    const { getUrlFromRequest } = await loadWithBaseUrl('https://gw2.me');

    const request = new Request('http://internal:3000/api/token?foo=bar', {
      headers: {
        'Host': 'evil.example',
        'X-Forwarded-Host': 'evil.example',
        'X-Forwarded-Proto': 'http',
        'X-Forwarded-Port': '1337',
      }
    });

    expect(getUrlFromRequest(request).href).toBe('https://gw2.me/api/token?foo=bar');
  });

  it('does not let the path change the host', async () => {
    const { getUrlFromRequest } = await loadWithBaseUrl('https://gw2.me');

    const request = new Request('http://internal:3000//evil.example/foo');

    expect(getUrlFromRequest(request).origin).toBe('https://gw2.me');
  });
});
