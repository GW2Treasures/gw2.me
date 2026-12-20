import { afterEach, describe, expect, it, vi } from 'vitest';

/** Loads a fresh copy of `./url` (with an empty cache) using the given `BASE_URL` */
function loadWithBaseUrl(baseUrl: string | undefined) {
  vi.resetModules();
  vi.stubEnv('BASE_URL', baseUrl);

  return import('./url');
}

/** Returns the base url using the given `BASE_URL` */
async function getBaseUrlFor(baseUrl: string) {
  const { getBaseUrl } = await loadWithBaseUrl(baseUrl);
  return getBaseUrl();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getBaseUrl', () => {
  it('accepts origins', async () => {
    expect((await getBaseUrlFor('https://gw2.me')).href).toBe('https://gw2.me/');
    expect((await getBaseUrlFor('http://localhost:4000/')).href).toBe('http://localhost:4000/');
  });

  it('only keeps the origin', async () => {
    expect((await getBaseUrlFor('https://gw2.me/path?query#hash')).href).toBe('https://gw2.me/');
    expect((await getBaseUrlFor('https://user:pass@gw2.me')).href).toBe('https://gw2.me/');
  });

  it('rejects missing or invalid values', async () => {
    for(const value of [undefined, '', 'gw2.me', 'ftp://gw2.me']) {
      const { getBaseUrl } = await loadWithBaseUrl(value);
      await expect(getBaseUrl(), String(value)).rejects.toThrow();
    }
  });

  it('returns a fresh copy of the base url', async () => {
    const { getBaseUrl } = await loadWithBaseUrl('https://gw2.me');

    const url = await getBaseUrl();
    url.hostname = 'evil.example';

    expect((await getBaseUrl()).href).toBe('https://gw2.me/');
  });
});

describe('getUrl', () => {
  it('resolves paths against the base url', async () => {
    const { getUrl } = await loadWithBaseUrl('https://gw2.me');

    expect((await getUrl('/accounts')).href).toBe('https://gw2.me/accounts');
    expect((await getUrl('/emails/verify?token=abc')).href).toBe('https://gw2.me/emails/verify?token=abc');
    expect((await getUrl('https://gw2.me/foo')).href).toBe('https://gw2.me/foo');
  });

  it('rejects paths that change the origin', async () => {
    const { getUrl } = await loadWithBaseUrl('https://gw2.me');

    for(const path of ['//evil.example', '/\\evil.example', 'https://evil.example', 'http://gw2.me/foo', 'https://gw2.me:8443/foo']) {
      await expect(getUrl(path), path).rejects.toThrow();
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

    expect((await getUrlFromRequest(request)).href).toBe('https://gw2.me/api/token?foo=bar');
  });

  it('does not let the path change the host', async () => {
    const { getUrlFromRequest } = await loadWithBaseUrl('https://gw2.me');

    const request = new Request('http://internal:3000//evil.example/foo');

    expect((await getUrlFromRequest(request)).origin).toBe('https://gw2.me');
  });
});
