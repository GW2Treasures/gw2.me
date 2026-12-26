import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextResponse } from 'next/server';
import * as proxyModule from './proxy';
import { proxy } from './proxy';
import { AccessCookieName, SessionCookieName } from './lib/cookie';
import { createSessionJwt, SessionJwtData } from './lib/session-jwt';
import { SessionHeaderName } from './lib/session-header';
import { refreshSession } from './lib/session-refresh';

// use the real next/server (mocked globally in next.mock.ts)
vi.mock('next/server', (importOriginal) => importOriginal());

vi.mock('./lib/session-refresh', () => ({
  refreshSession: vi.fn(),
}));

const session: SessionJwtData = { id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null };
const forgedHeader = 'forged';

async function runProxy({ path = '/', method = 'GET', cookies = {}, headers = {}}: { path?: string, method?: string, cookies?: Record<string, string>, headers?: Record<string, string> } = {}) {
  const { NextRequest } = await import('next/server');
  const cookieHeader = Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join('; ');
  const request = new NextRequest(`https://gw2.me${path}`, { method, headers: { ...headers, ...(cookieHeader ? { cookie: cookieHeader } : {}) }});

  return proxy(request);
}

/** Get the session header forwarded to the app */
function forwardedSessionHeader(response: NextResponse) {
  return response.headers.get(`x-middleware-request-${SessionHeaderName}`);
}

describe('proxy', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
  });

  beforeEach(() => {
    vi.mocked(refreshSession).mockReset();
  });

  it('strips the session header of anonymous requests', async () => {
    const response = await runProxy({ headers: { [SessionHeaderName]: forgedHeader }});

    expect(response.headers.get('x-middleware-override-headers')?.split(',')).not.toContain(SessionHeaderName);
    expect(forwardedSessionHeader(response)).toBeNull();
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('forwards a valid access JWT without refreshing', async () => {
    const jwt = await createSessionJwt(session);
    const response = await runProxy({
      cookies: { [AccessCookieName]: jwt, [SessionCookieName]: 'token' },
      headers: { [SessionHeaderName]: forgedHeader },
    });

    expect(forwardedSessionHeader(response)).toBe(jwt);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('refreshes the session and sets both cookies', async () => {
    vi.mocked(refreshSession).mockResolvedValue({ success: true, session, accessToken: 'new-jwt', refreshToken: { value: 'new-token', expires: new Date('2027-12-18T12:00:00Z') }});

    const response = await runProxy({ cookies: { [AccessCookieName]: 'invalid', [SessionCookieName]: 'token' }});

    expect(refreshSession).toHaveBeenCalledWith('token', expect.anything());
    expect(forwardedSessionHeader(response)).toBe('new-jwt');
    expect(response.cookies.get(AccessCookieName)?.value).toBe('new-jwt');
    expect(response.cookies.get(SessionCookieName)?.value).toBe('new-token');
  });

  it.each([
    ['FedCM', { 'Sec-Fetch-Dest': 'webidentity', 'Sec-Fetch-Site': 'cross-site' }],
    ['cross-site', { 'Sec-Fetch-Site': 'cross-site' }],
    ['same-origin', { 'Sec-Fetch-Site': 'same-origin' }],
  ])('refreshes %s requests the same way', async (_, headers) => {
    vi.mocked(refreshSession).mockResolvedValue({ success: true, session, accessToken: 'new-jwt', refreshToken: { value: 'next-token', expires: new Date('2027-12-18T12:00:00Z') }});

    const response = await runProxy({ cookies: { [SessionCookieName]: 'token' }, headers });

    expect(refreshSession).toHaveBeenCalledWith('token', expect.anything());
    expect(forwardedSessionHeader(response)).toBe('new-jwt');
    expect(response.cookies.get(SessionCookieName)?.value).toBe('next-token');
  });

  it('replaces the legacy cookies', async () => {
    vi.mocked(refreshSession).mockResolvedValue({ success: true, session, accessToken: 'new-jwt', refreshToken: { value: 'next-token', expires: new Date('2027-12-18T12:00:00Z') }});

    const response = await runProxy({ cookies: { 'gw2me-session': 'legacy-token', 'gw2me-access': 'legacy-jwt' }});

    expect(refreshSession).toHaveBeenCalledWith('legacy-token', expect.anything());
    expect(response.cookies.get(SessionCookieName)?.value).toBe('next-token');
    expect(response.cookies.get(AccessCookieName)?.value).toBe('new-jwt');
    expect(response.cookies.get('gw2me-session')).toMatchObject({ value: '', domain: 'gw2.me', path: '/' });
    expect(response.cookies.get('gw2me-access')).toMatchObject({ value: '', domain: 'gw2.me', path: '/' });
  });

  it('deletes both cookies and signals logout if the refresh fails', async () => {
    vi.mocked(refreshSession).mockResolvedValue({ success: false });

    const response = await runProxy({ cookies: { [SessionCookieName]: 'token' }});

    expect(forwardedSessionHeader(response)).toBeNull();
    expect(response.headers.get('Set-Login')).toBe('logged-out');
    expect(response.cookies.get(SessionCookieName)).toMatchObject({ value: '', path: '/', secure: true });
    expect(response.cookies.get(AccessCookieName)).toMatchObject({ value: '', path: '/', secure: true });
  });

  it('does not send Set-Login if the refresh fails on the login callback (it sets its own)', async () => {
    vi.mocked(refreshSession).mockResolvedValue({ success: false });

    const response = await runProxy({ path: '/auth/callback/discord', cookies: { [SessionCookieName]: 'token' }});

    expect(response.headers.get('Set-Login')).toBeNull();
    expect(response.cookies.get(SessionCookieName)).toMatchObject({ value: '' });
  });

  it.each(['/auth/callback', '/auth/callback/discord/x'])('sends Set-Login on look-alike path %s', async (path) => {
    vi.mocked(refreshSession).mockResolvedValue({ success: false });

    const response = await runProxy({ path, cookies: { [SessionCookieName]: 'token' }});

    expect(response.headers.get('Set-Login')).toBe('logged-out');
  });

  it('keeps the cookies if the refresh throws', async () => {
    vi.mocked(refreshSession).mockRejectedValue(new Error('db down'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await runProxy({ cookies: { [SessionCookieName]: 'token' }});

    expect(forwardedSessionHeader(response)).toBeNull();
    expect(response.headers.getSetCookie()).toEqual([]);
    error.mockRestore();
  });

  it.each([
    '/api/user',
    '/api/doesnotexist',
    '/.well-known/web-identity',
    '/oauth2/par',
    '/_next/static/chunks/main.js',
    '/_next/image',
    '/icon.svg',
  ])('strips the header but does not refresh on %s', async (path) => {
    const response = await runProxy({ path, cookies: { [SessionCookieName]: 'token' }, headers: { [SessionHeaderName]: forgedHeader }});

    expect(forwardedSessionHeader(response)).toBeNull();
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it.each([
    '/',
    '/profile',
    '/oauth2/authorize',
    '/oauth2/parx',
    '/fed-cm/accounts',
    '/fed-cm/config.json',
    '/icon.svgx',
    '/_next/staticx',
    '/apix',
  ])('refreshes on %s', async (path) => {
    vi.mocked(refreshSession).mockResolvedValue({ success: true, session, accessToken: 'new-jwt', refreshToken: { value: 'next-token', expires: new Date('2027-12-18T12:00:00Z') }});

    const response = await runProxy({ path, cookies: { [SessionCookieName]: 'token' }});

    expect(refreshSession).toHaveBeenCalled();
    expect(forwardedSessionHeader(response)).toBe('new-jwt');
  });

  describe('login required', () => {
    it.each([
      '/profile',
      '/accounts',
      '/accounts/add',
      '/accounts/123/verify/tp-order',
      '/providers',
      '/providers/remove',
      '/applications',
      '/emails/add',
      '/dev/applications',
      '/dev/applications/create',
      '/dev/applications/123/clients',
    ])('redirects anonymous requests to /login on %s', async (path) => {
      const response = await runProxy({ path });
      const location = new URL(response.headers.get('Location')!);

      expect(response.status).toBe(307);
      expect(location.origin + location.pathname).toBe('https://gw2.me/login');
      // `/profile` is the default after logging in
      expect(location.searchParams.get('returnTo')).toBe(path === '/profile' ? null : path);
      expect(refreshSession).not.toHaveBeenCalled();
    });

    it.each([
      '/',
      '/login',
      '/discover',
      '/dev/docs',
      '/emails/verify',
      '/profilex',
      '/accountsx',
      '/dev/applicationsx',
      '/applications/123',
    ])('does not redirect anonymous requests on %s', async (path) => {
      const response = await runProxy({ path });

      expect(response.headers.get('Location')).toBeNull();
    });

    it('keeps the query of the requested page', async () => {
      const response = await runProxy({ path: '/providers/remove?provider=github&providerAccountId=1%262' });

      expect(new URL(response.headers.get('Location')!).searchParams.get('returnTo')).toBe('/providers/remove?provider=github&providerAccountId=1%262');
    });

    it('redirects HEAD requests', async () => {
      const response = await runProxy({ path: '/profile', method: 'HEAD' });

      expect(response.headers.get('Location')).toBe('https://gw2.me/login');
    });

    it('does not redirect POST requests (server actions)', async () => {
      const response = await runProxy({ path: '/profile', method: 'POST' });

      expect(response.headers.get('Location')).toBeNull();
    });

    it('redirects and deletes the cookies if the refresh fails', async () => {
      vi.mocked(refreshSession).mockResolvedValue({ success: false });

      const response = await runProxy({ path: '/profile', cookies: { [SessionCookieName]: 'token' }});

      expect(response.headers.get('Location')).toBe('https://gw2.me/login');
      expect(response.headers.get('Set-Login')).toBe('logged-out');
      expect(response.cookies.get(SessionCookieName)).toMatchObject({ value: '' });
      expect(response.cookies.get(AccessCookieName)).toMatchObject({ value: '' });
    });

    it('does not redirect if the refresh throws', async () => {
      vi.mocked(refreshSession).mockRejectedValue(new Error('db down'));
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});

      const response = await runProxy({ path: '/profile', cookies: { [SessionCookieName]: 'token' }});

      expect(response.headers.get('Location')).toBeNull();
      error.mockRestore();
    });

    it('does not redirect with a valid session', async () => {
      const jwt = await createSessionJwt(session);
      const response = await runProxy({ path: '/profile', cookies: { [AccessCookieName]: jwt }});

      expect(response.headers.get('Location')).toBeNull();
      expect(forwardedSessionHeader(response)).toBe(jwt);
    });

    it('does not redirect after refreshing the session', async () => {
      vi.mocked(refreshSession).mockResolvedValue({ success: true, session, accessToken: 'new-jwt', refreshToken: { value: 'new-token', expires: new Date('2027-12-18T12:00:00Z') }});

      const response = await runProxy({ path: '/profile', cookies: { [SessionCookieName]: 'token' }});

      expect(response.headers.get('Location')).toBeNull();
      expect(forwardedSessionHeader(response)).toBe('new-jwt');
    });
  });

  it('runs on all paths', () => {
    expect('config' in proxyModule).toBe(false);
  });
});
