import { beforeAll, describe, expect, it, vi } from 'vitest';
import { accessCookie, AccessCookieName, authCookie, deleteSessionCookies, SessionCookieName } from './cookie';
import { SESSION_JWT_LIFETIME } from './session-jwt';

// with DBSC the access cookie is matched by these attributes, so they must not change
const sessionCookieAttributes = {
  domain: 'gw2.me',
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'none',
};

describe('session cookies', () => {
  beforeAll(() => {
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
  });

  it('refresh cookie expires with the session', async () => {
    const expires = new Date('2027-12-18T12:00:00Z');
    const cookie = await authCookie('token', expires);

    expect(cookie).toMatchObject({ ...sessionCookieAttributes, name: SessionCookieName, value: 'token', expires });
    expect(cookie.maxAge).toBeUndefined();
    expect(cookie.partitioned).toBeUndefined();
  });

  it('access cookie expires with the session JWT', async () => {
    const cookie = await accessCookie('jwt');

    expect(cookie).toMatchObject({ ...sessionCookieAttributes, name: AccessCookieName, value: 'jwt', maxAge: SESSION_JWT_LIFETIME });
    expect(cookie.partitioned).toBeUndefined();
  });

  it('deletes both session cookies with matching attributes', async () => {
    const cookieStore = { delete: vi.fn() };
    await deleteSessionCookies(cookieStore);

    expect(cookieStore.delete).toHaveBeenCalledTimes(2);
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ ...sessionCookieAttributes, name: SessionCookieName }));
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ ...sessionCookieAttributes, name: AccessCookieName }));
  });
});
