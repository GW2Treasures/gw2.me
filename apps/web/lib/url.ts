import { env } from './env';

let cachedBaseUrl: URL | undefined;

/**
 * Parses and validates the configured `BASE_URL` (for example `https://gw2.me`).
 * Throws if it is not an http(s) URL. Only the origin is kept.
 */
function parseBaseUrl(value: string): URL {
  const url = new URL(value);

  if(url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`BASE_URL must use http or https (got ${url.protocol})`);
  }

  // only keep the origin (drops path, query, hash and credentials)
  return new URL(url.origin);
}

/**
 * Returns the public base URL of gw2.me, as configured by the `BASE_URL` env variable.
 * This never depends on request headers (Host, X-Forwarded-*), so it can not be spoofed by clients.
 * Returns a new URL instance on every call, so callers can safely modify it.
 */
export async function getBaseUrl(): Promise<URL> {
  const value = await env('BASE_URL');
  cachedBaseUrl ??= parseBaseUrl(value);

  return new URL(cachedBaseUrl);
}

/**
 * Returns the absolute URL for `path` on gw2.me, resolved against the configured `BASE_URL`.
 * Throws if `path` would resolve to a different origin (for example `//evil.example`).
 */
export async function getUrl(path: string): Promise<URL> {
  const base = await getBaseUrl();
  const url = new URL(path, base);

  if(url.origin !== base.origin) {
    throw new Error(`Path must be relative to BASE_URL (got ${path})`);
  }

  return url;
}

/**
 * Returns the public URL of the current request: the path and query of the request
 * resolved against the configured `BASE_URL`.
 */
export async function getUrlFromRequest(request: Request): Promise<URL> {
  const { pathname, search } = new URL(request.url);

  // set path and query explicitly instead of resolving `new URL(pathname, base)`,
  // so a path like `//evil.example` can't change the host
  const url = await getBaseUrl();
  url.pathname = pathname;
  url.search = search;

  return url;
}
