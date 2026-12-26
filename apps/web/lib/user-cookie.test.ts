import { beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteLoginErrorCookie, deleteUserCookie, getUserCookieValue, loginErrorCookie, userCookie, UserCookieName } from './cookie';
import { verifyJwt } from './jwt';

describe('user and login error cookies', () => {
  beforeAll(() => {
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
    vi.stubEnv('JWT_SECRET', 'test-secret');
  });

  it('use the `__Host-` prefix, which requires cookies without domain', async () => {
    for(const cookie of [await userCookie('user-id'), await loginErrorCookie(0)]) {
      expect(cookie.name).toMatch(/^__Host-/);
      expect(cookie).toMatchObject({ secure: true, path: '/', httpOnly: true, sameSite: 'lax' });
      expect(cookie).not.toHaveProperty('domain');
    }
  });

  it('prefers the current user cookie over the legacy cookie', async () => {
    const { value } = await userCookie('user-id');
    const cookies = (values: Record<string, string>) => ({ get: (name: string) => name in values ? { value: values[name] } : undefined });

    expect(getUserCookieValue(cookies({}))).toBeUndefined();
    expect(getUserCookieValue(cookies({ 'gw2me-user': 'legacy' }))).toBe('legacy');
    expect(getUserCookieValue(cookies({ 'gw2me-user': 'legacy', [UserCookieName]: value }))).toBe(value);
    await expect(verifyJwt(value)).resolves.toMatchObject({ sub: 'user-id' });
  });

  it('deletes the current and legacy user cookie', async () => {
    const cookieStore = { delete: vi.fn() };
    await deleteUserCookie(cookieStore);

    expect(cookieStore.delete).toHaveBeenCalledTimes(2);
    expect(cookieStore.delete.mock.calls[0][0]).toMatchObject({ name: UserCookieName, path: '/', secure: true });
    expect(cookieStore.delete.mock.calls[0][0]).not.toHaveProperty('domain');
    expect(cookieStore.delete.mock.calls[1][0]).toMatchObject({ name: 'gw2me-user', path: '/', secure: true, domain: 'gw2.me' });
  });

  it('deletes the login error cookie without domain', () => {
    const cookieStore = { delete: vi.fn() };
    deleteLoginErrorCookie(cookieStore);

    expect(cookieStore.delete.mock.calls[0][0]).not.toHaveProperty('domain');
  });
});
