import { beforeAll, describe, expect, it, vi } from 'vitest';
import { accessCookie, AccessCookieName, authCookie, deleteSessionCookies, getRefreshToken, SessionCookieName } from './cookie';
import { SESSION_JWT_LIFETIME } from './session-jwt';

// with DBSC the access cookie is matched by these attributes, so they must not change
const sessionCookieAttributes = {
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'none',
};

describe('session cookies', () => {
  beforeAll(() => {
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
  });

  it('uses the `__Host-` prefix, which requires cookies without domain', () => {
    for(const cookie of [authCookie('token', new Date()), accessCookie('jwt')]) {
      expect(cookie.name).toMatch(/^__Host-/);
      expect(cookie).toMatchObject({ secure: true, path: '/' });
      expect(cookie).not.toHaveProperty('domain');
    }
  });

  it('refresh cookie expires with the session', () => {
    const expires = new Date('2027-12-18T12:00:00Z');
    const cookie = authCookie('token', expires);

    expect(cookie).toMatchObject({ ...sessionCookieAttributes, name: SessionCookieName, value: 'token', expires });
    expect(cookie.maxAge).toBeUndefined();
    expect(cookie.partitioned).toBeUndefined();
  });

  it('access cookie expires with the session JWT', () => {
    const cookie = accessCookie('jwt');

    expect(cookie).toMatchObject({ ...sessionCookieAttributes, name: AccessCookieName, value: 'jwt', maxAge: SESSION_JWT_LIFETIME });
    expect(cookie.partitioned).toBeUndefined();
  });

  it('deletes the current and legacy session cookies with matching attributes', async () => {
    const cookieStore = { delete: vi.fn() };
    await deleteSessionCookies(cookieStore);

    expect(cookieStore.delete).toHaveBeenCalledTimes(4);
    for(const name of [SessionCookieName, AccessCookieName]) {
      const [options] = cookieStore.delete.mock.calls.find(([options]) => options.name === name)!;
      expect(options).toMatchObject(sessionCookieAttributes);
      expect(options).not.toHaveProperty('domain');
    }

    for(const name of ['gw2me-session', 'gw2me-access']) {
      expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ ...sessionCookieAttributes, name, domain: 'gw2.me' }));
    }
  });

  it('prefers the refresh token of the current cookie over the legacy cookie', () => {
    const cookies = (values: Record<string, string>) => ({ get: (name: string) => name in values ? { value: values[name] } : undefined });

    expect(getRefreshToken(cookies({}))).toBeUndefined();
    expect(getRefreshToken(cookies({ 'gw2me-session': 'legacy' }))).toBe('legacy');
    expect(getRefreshToken(cookies({ 'gw2me-session': 'legacy', [SessionCookieName]: 'current' }))).toBe('current');
  });
});
