const base = 'https://return-to.invalid';

/**
 * Returns `returnTo` as a same-origin path (for example `/profile?tab=1`), or `undefined` if it is not one.
 * Use this before redirecting to a `returnTo` value to prevent open redirects (`https://evil.example`, `//evil.example`, `/\evil.example`, ...).
 * The returned value is normalized by the URL parser, so it is safe to pass to `redirect` or `new URL(returnTo, baseUrl)`.
 */
export function getSafeReturnTo(returnTo: unknown): string | undefined {
  if(typeof returnTo !== 'string' || !returnTo.startsWith('/')) {
    return undefined;
  }

  try {
    const url = new URL(returnTo, base);

    if(url.origin !== base) {
      return undefined;
    }

    const path = `${url.pathname}${url.search}${url.hash}`;

    // dot segments can normalize to a protocol-relative path (`/..//evil.example` -> `//evil.example`)
    if(path.startsWith('//')) {
      return undefined;
    }

    return path;
  } catch {
    return undefined;
  }
}
