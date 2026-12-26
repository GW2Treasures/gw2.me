import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { dbMock } from './database.mock';
import { AccessCookieName } from './cookie';
import { createJwt } from './jwt';
import { SessionHeaderName } from './session-header';
import { createSessionJwt, SESSION_JWT_LIFETIME, SessionJwtData } from './session-jwt';

const request = vi.hoisted(() => ({ cookies: new Map<string, string>(), headers: new Headers() }));

vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: (name: string) => request.cookies.has(name) ? { name, value: request.cookies.get(name) } : undefined }),
  headers: () => Promise.resolve(request.headers),
}));

const session: SessionJwtData = { id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null };

// getSession is wrapped in React's cache, import it fresh for every test
async function getSession() {
  vi.resetModules();
  const { getSession } = await import('./session');
  return getSession();
}

describe('getSession', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
  });

  afterEach(() => {
    request.cookies.clear();
    request.headers = new Headers();
    vi.useRealTimers();
  });

  it('returns undefined without session', async () => {
    await expect(getSession()).resolves.toBeUndefined();
  });

  it('verifies the JWT from the header', async () => {
    request.headers.set(SessionHeaderName, await createSessionJwt(session));
    await expect(getSession()).resolves.toEqual(session);
  });

  it('rejects a forged header', async () => {
    request.headers.set(SessionHeaderName, JSON.stringify(session));
    await expect(getSession()).resolves.toBeUndefined();

    request.headers.set(SessionHeaderName, await createJwt({ sub: session.userId, sid: session.id, name: session.userName, aud: 'gw2me:session', exp: Math.floor(Date.now() / 1000) + 60 }));
    await expect(getSession()).resolves.toBeUndefined();
  });

  it('prefers a valid access cookie over the header', async () => {
    request.cookies.set(AccessCookieName, await createSessionJwt({ ...session, userName: 'Renamed' }));
    request.headers.set(SessionHeaderName, await createSessionJwt(session));

    await expect(getSession()).resolves.toEqual({ ...session, userName: 'Renamed' });
  });

  it('falls back to the header if the access cookie is invalid', async () => {
    request.cookies.set(AccessCookieName, 'expired');
    request.headers.set(SessionHeaderName, await createSessionJwt(session));

    await expect(getSession()).resolves.toEqual(session);
  });

  it('does not accept an expired access cookie', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-18T12:00:00Z'), toFake: ['Date'] });
    request.cookies.set(AccessCookieName, await createSessionJwt(session));

    vi.setSystemTime(Date.now() + (SESSION_JWT_LIFETIME + 1) * 1000);
    await expect(getSession()).resolves.toBeUndefined();
  });

  it('accepts header JWTs that expired during the request, but not older ones', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-18T12:00:00Z'), toFake: ['Date'] });
    request.headers.set(SessionHeaderName, await createSessionJwt(session));

    vi.setSystemTime(Date.now() + (SESSION_JWT_LIFETIME + 30) * 1000);
    await expect(getSession()).resolves.toEqual(session);

    vi.setSystemTime(Date.now() + 60 * 1000);
    await expect(getSession()).resolves.toBeUndefined();
  });
});

describe('getActiveSession', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
  });

  afterEach(() => {
    request.cookies.clear();
  });

  async function getActiveSession() {
    vi.resetModules();
    const { getActiveSession } = await import('./session');
    return getActiveSession();
  }

  it('returns undefined without session', async () => {
    await expect(getActiveSession()).resolves.toBeUndefined();
    expect(dbMock.userSession.findFirst).not.toHaveBeenCalled();
  });

  it('returns the session if it exists in the db', async () => {
    request.cookies.set(AccessCookieName, await createSessionJwt(session));
    dbMock.userSession.findFirst.mockResolvedValue({ id: session.id } as never);

    await expect(getActiveSession()).resolves.toEqual(session);
    expect(dbMock.userSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: session.id, userId: session.userId, lastUsed: { gt: expect.any(Date) }}
    }));
  });

  it('returns undefined if the session was revoked', async () => {
    request.cookies.set(AccessCookieName, await createSessionJwt(session));
    dbMock.userSession.findFirst.mockResolvedValue(null);

    await expect(getActiveSession()).resolves.toBeUndefined();
  });
});
