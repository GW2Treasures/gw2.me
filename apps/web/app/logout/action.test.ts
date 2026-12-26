import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { AccessCookieName, LegacySessionCookieName, SessionCookieName } from '@/lib/cookie';
import { dbMock } from '@/lib/database.mock';
import { getSession } from '@/lib/session';
import { logout } from './action';

const cookieStore = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }));

vi.mock('next/headers', () => ({ cookies: () => Promise.resolve(cookieStore) }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));

// use the real redirect, which throws an error that has to be rethrown by `createAction`
vi.mock('next/navigation', async (importOriginal) => {
  const original = await importOriginal<typeof import('next/navigation')>();
  return { ...original, redirect: vi.fn(original.redirect) };
});

const sessionId = '11111111-2222-3333-4444-555555555555';

describe('logout', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    vi.clearAllMocks();
    cookieStore.get.mockReturnValue({ value: `${sessionId}.${'a'.repeat(43)}` });
    vi.mocked(getSession).mockResolvedValue({ id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null });
  });

  it('deletes the session and the cookies', async () => {
    await expect(logout({}, new FormData())).rejects.toThrow('NEXT_REDIRECT');

    expect(dbMock.userSession.deleteMany).toHaveBeenCalledWith({ where: { id: 'session-id' }});
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ name: SessionCookieName }));
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ name: AccessCookieName }));
    expect(cookieStore.set).toHaveBeenCalledWith('logout', '1', expect.objectContaining({ path: '/login' }));
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  it('uses the session id of the refresh token if the proxy could not refresh the session', async () => {
    vi.mocked(getSession).mockResolvedValue(undefined);

    await expect(logout({}, new FormData())).rejects.toThrow('NEXT_REDIRECT');
    expect(dbMock.userSession.deleteMany).toHaveBeenCalledWith({ where: { id: sessionId }});
  });

  it('accepts the refresh token of the legacy cookie if the proxy could not refresh the session', async () => {
    vi.mocked(getSession).mockResolvedValue(undefined);
    cookieStore.get.mockImplementation((name) => name === LegacySessionCookieName ? { value: sessionId } : undefined);

    await expect(logout({}, new FormData())).rejects.toThrow('NEXT_REDIRECT');
    expect(dbMock.userSession.deleteMany).toHaveBeenCalledWith({ where: { id: sessionId }});
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ name: LegacySessionCookieName }));
  });

  it('only redirects without a session', async () => {
    cookieStore.get.mockReturnValue(undefined);

    await expect(logout({}, new FormData())).rejects.toThrow('NEXT_REDIRECT');
    expect(dbMock.userSession.deleteMany).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  it('keeps the cookies if the session could not be deleted', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    dbMock.userSession.deleteMany.mockRejectedValue(new Error('db down'));

    await expect(logout({}, new FormData())).resolves.toEqual({ error: 'Unknown error.' });
    expect(cookieStore.delete).not.toHaveBeenCalled();
  });
});
