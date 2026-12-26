import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies';
import { dbMock } from './database.mock';
import { createSession } from './session-create';
import { AccessCookieName, SessionCookieName } from './cookie';
import { hashSessionToken, parseSessionToken } from './session-token';
import { verifySessionJwt } from './session-jwt';
import { getSessionExpiresAt, sessionExpiredWhere } from './session-expiry';

const cookieStore = vi.hoisted(() => ({ set: vi.fn<(cookie: ResponseCookie) => void>(), delete: vi.fn() }));

vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve(cookieStore),
}));

describe('createSession', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
  });

  beforeEach(() => {
    cookieStore.set.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates a session and sets both cookies', async () => {
    const now = new Date('2026-12-18T12:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });

    dbMock.userSession.create.mockImplementation(({ data }) => ({
      id: data.id, userId: 'user-id', providerType: 'discord', providerAccountId: 'discord-id', user: { name: 'User' }
    }) as never);

    await expect(createSession({ userId: 'user-id', info: 'Test', providerType: 'discord', providerAccountId: 'discord-id' }))
      .resolves.toBeUndefined();

    // stores only the hash of the refresh token
    const { data } = dbMock.userSession.create.mock.calls[0][0];
    const refreshCookie = cookieStore.set.mock.calls.map(([cookie]) => cookie).find(({ name }) => name === SessionCookieName)!;
    expect(data).toMatchObject({ userId: 'user-id', info: 'Test', providerType: 'discord', providerAccountId: 'discord-id', lastUsed: now, refreshTokenRotatedAt: now });
    expect(data.refreshToken).toBe(hashSessionToken(refreshCookie.value));
    expect(parseSessionToken(refreshCookie.value)).toEqual({ sessionId: data.id, legacy: false });
    expect(refreshCookie.value).not.toBe(data.refreshToken);
    expect(refreshCookie.expires).toEqual(getSessionExpiresAt(now));

    // access cookie holds a valid session JWT
    const accessCookie = cookieStore.set.mock.calls.map(([cookie]) => cookie).find(({ name }) => name === AccessCookieName)!;
    await expect(verifySessionJwt(accessCookie.value)).resolves.toEqual({
      id: data.id, userId: 'user-id', userName: 'User', providerType: 'discord', providerAccountId: 'discord-id'
    });

    // replaces the legacy user cookie
    expect(cookieStore.delete).toHaveBeenCalledWith(expect.objectContaining({ name: 'gw2me-user', domain: 'gw2.me' }));

    // cleans up expired sessions
    expect(dbMock.userSession.deleteMany).toHaveBeenCalledWith({ where: sessionExpiredWhere(now) });
  });
});
