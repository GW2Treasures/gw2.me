let cachedBaseUrl: URL | undefined;

/**
 * Parses and validates the configured `BASE_URL` (for example `https://gw2.me`).
 * Throws if it is missing or not an http(s) URL. Only the origin is kept.
 */
function parseBaseUrl(value: string | undefined): URL {
  if(!value) {
    throw new Error('BASE_URL is not set');
  }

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
export function getBaseUrl(): URL {
  cachedBaseUrl ??= parseBaseUrl(process.env.BASE_URL);

  return new URL(cachedBaseUrl);
}

/**
 * Returns the absolute URL for `path` on gw2.me, resolved against the configured `BASE_URL`.
 * Throws if `path` would resolve to a different origin (for example `//evil.example`).
 */
export function getUrl(path: string): URL {
  const base = getBaseUrl();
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
export function getUrlFromRequest(request: Request): URL {
  const { pathname, search } = new URL(request.url);

  // set path and query explicitly instead of resolving `new URL(pathname, base)`,
  // so a path like `//evil.example` can't change the host
  const url = getBaseUrl();
  url.pathname = pathname;
  url.search = search;

  return url;
}
