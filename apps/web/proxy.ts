import { NextResponse, type NextRequest } from 'next/server';
import { accessCookie, AccessCookieName, authCookie, deleteSessionCookies, SessionCookieName } from '@/lib/cookie';
import { SessionHeaderName } from '@/lib/session-header';
import { verifySessionJwt } from '@/lib/session-jwt';
import { refreshSession } from '@/lib/session-refresh';

/**
 * Paths that never use the session, so the proxy doesn't verify or refresh it there:
 * - /api/ (authenticated with bearer tokens / client credentials)
 * - /.well-known/ (static metadata)
 * - /oauth2/par (called by app servers)
 * - /_next/static/, /_next/image (static files)
 * - /icon.svg, /robots.txt, /sitemap.xml (metadata files)
 *
 * The proxy still runs there to remove the session header: unknown paths below these prefixes
 * render the not-found page (with the root layout) and can call server actions.
 */
const sessionlessPathRegex = /^\/(?:(?:api|\.well-known|_next\/static)\/|(?:oauth2\/par|_next\/image|icon\.svg|robots\.txt|sitemap\.xml)$)/;

/**
 * Paths that send their own `Set-Login` header (login callback, logout).
 * Next keeps the proxy's header if both set it, so the proxy must not send `logged-out` there.
 */
const setLoginPathRegex = /^\/(?:auth\/callback\/[^/]+|logout)$/;

/**
 * Verifies the session JWT (`gw2me-access` cookie) and passes it to the app in the `x-gw2me-session` request header.
 * If the JWT is missing or expired, the session is refreshed using the refresh token (`gw2me-session` cookie).
 */
export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);

  // never trust the session header from the client
  requestHeaders.delete(SessionHeaderName);

  const next = () => NextResponse.next({ request: { headers: requestHeaders }});

  if(sessionlessPathRegex.test(request.nextUrl.pathname)) {
    return next();
  }

  // verify the session JWT, this is the fast path without db access
  const accessToken = request.cookies.get(AccessCookieName)?.value;

  if(accessToken && await verifySessionJwt(accessToken)) {
    requestHeaders.set(SessionHeaderName, accessToken);
    return next();
  }

  // no valid JWT, try to refresh the session
  const refreshToken = request.cookies.get(SessionCookieName)?.value;

  if(!refreshToken) {
    return next();
  }

  // refresh tokens are rotated deferred (see `refreshSession`), so this is safe even if the response never reaches the browser
  let result;
  try {
    result = await refreshSession(refreshToken, { userAgent: request.headers.get('User-Agent') });
  } catch(error) {
    // continue without session, but keep the cookies so the next request can try again
    console.error('[session] Refreshing session failed', error);
    return next();
  }

  if(!result.success) {
    const response = next();
    deleteSessionCookies(response.cookies);

    // update the FedCM login status, otherwise the browser shows a mismatch dialog the next time FedCM is used
    if(!setLoginPathRegex.test(request.nextUrl.pathname)) {
      response.headers.set('Set-Login', 'logged-out');
    }
    return response;
  }

  requestHeaders.set(SessionHeaderName, result.accessToken);
  const response = next();

  // pages and server actions see these cookies in `cookies()`, route handlers still see the old ones.
  // `Set-Cookie`s of the app are sent after these, so they win (e.g. logout deleting the cookies)
  response.cookies.set(accessCookie(result.accessToken));
  response.cookies.set(authCookie(result.refreshToken.value, result.refreshToken.expires));

  return response;
}
