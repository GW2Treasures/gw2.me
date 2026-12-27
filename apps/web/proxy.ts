import { NextResponse, type NextRequest } from 'next/server';
import { accessCookie, AccessCookieName, authCookie, deleteLegacySessionCookies, deleteSessionCookies, getRefreshToken, LegacySessionCookieName } from '@/lib/cookie';
import { SessionHeaderName } from '@/lib/session-header';
import { verifySessionJwt } from '@/lib/session-jwt';
import { refreshSession } from '@/lib/session-refresh';
import { getUrl } from '@/lib/url';

/**
 * Creates a function that checks if a pathname matches any of the given patterns.
 * Patterns use the URLPattern syntax: `/a/*` matches everything below `/a/`, `/a{/*}?` matches `/a` and everything below it,
 * and `:name` matches a single path segment.
 */
function matchPathname(patterns: string[]) {
  const compiled = patterns.map((pathname) => new URLPattern({ pathname }));

  return (pathname: string) => compiled.some((pattern) => pattern.test({ pathname }));
}

/**
 * Paths that never use the session, so the proxy doesn't verify or refresh it there.
 *
 * The proxy still runs there to remove the session header: unknown paths below these prefixes
 * render the not-found page (with the root layout) and can call server actions.
 */
const isSessionlessPath = matchPathname([
  // authenticated with bearer tokens / client credentials
  '/api/*',
  // static metadata
  '/.well-known/*',
  // called by app servers
  '/oauth2/par',
  // static files
  '/_next/static/*',
  '/_next/image',
  // metadata files
  '/icon.svg',
  '/llms.txt',
  '/robots.txt',
  '/sitemap.xml',
]);

/**
 * Paths that send their own `Set-Login` header (login callback).
 * Next keeps the proxy's header if both set it, so the proxy must not send `logged-out` there.
 */
const isSetLoginPath = matchPathname([
  '/auth/callback/:provider',
]);

/**
 * Pages that require a login, so the proxy redirects logged out users to /login.
 * Redirecting before rendering keeps this a real HTTP redirect that works without JavaScript,
 * even once a page streams (a `redirect()` in a page is sent after the response already started with 200).
 * The pages still check the session themselves (`getSessionOrRedirect`).
 */
const isLoginRequiredPath = matchPathname([
  '/profile',
  '/accounts{/*}?',
  '/providers{/*}?',
  '/applications',
  '/emails/add',
  '/dev/applications{/*}?',
]);

/** URL of the login page, which returns the user to the requested page after the login */
async function getLoginUrl({ nextUrl }: NextRequest): Promise<URL> {
  const url = await getUrl('/login');

  // `/profile` is the default after logging in
  if(nextUrl.pathname !== '/profile') {
    url.searchParams.set('returnTo', `${nextUrl.pathname}${nextUrl.search}`);
  }

  return url;
}

/**
 * Verifies the session JWT (access cookie) and passes it to the app in the `x-gw2me-session` request header.
 * If the JWT is missing or expired, the session is refreshed using the refresh token (session cookie).
 */
export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);

  // never trust the session header from the client
  requestHeaders.delete(SessionHeaderName);

  const next = () => NextResponse.next({ request: { headers: requestHeaders }});

  // only redirect page loads, server actions POST to the page url and check the session themselves
  const loginRequired = (request.method === 'GET' || request.method === 'HEAD') && isLoginRequiredPath(request.nextUrl.pathname);
  const nextOrLogin = async () => loginRequired ? NextResponse.redirect(await getLoginUrl(request)) : next();

  if(isSessionlessPath(request.nextUrl.pathname)) {
    return next();
  }

  // verify the session JWT, this is the fast path without db access
  const accessToken = request.cookies.get(AccessCookieName)?.value;

  if(accessToken && await verifySessionJwt(accessToken)) {
    requestHeaders.set(SessionHeaderName, accessToken);
    return next();
  }

  // no valid JWT, try to refresh the session
  const refreshToken = getRefreshToken(request.cookies);

  if(!refreshToken) {
    return nextOrLogin();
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
    const response = await nextOrLogin();
    await deleteSessionCookies(response.cookies);

    // update the FedCM login status, otherwise the browser shows a mismatch dialog the next time FedCM is used
    if(!isSetLoginPath(request.nextUrl.pathname)) {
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

  // the new cookies replace the legacy cookies
  if(request.cookies.has(LegacySessionCookieName)) {
    await deleteLegacySessionCookies(response.cookies);
  }

  return response;
}
