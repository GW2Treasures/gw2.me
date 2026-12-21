import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dbMock } from './database.mock';
import { deriveNextSessionToken, refreshSession, REFRESH_TOKEN_GRACE_PERIOD } from './session-refresh';
import { generateSessionToken, hashSessionToken, parseSessionToken } from './session-token';
import { verifySessionJwt } from './session-jwt';
import { getSessionExpiresAt, sessionValidWhere } from './session-expiry';

const now = new Date('2026-12-18T12:00:00Z');
const sessionId = '0b6c6a3e-5f1e-4c8e-9d43-2f6d0e6f5a11';
const current = generateSessionToken(sessionId);

type Row = {
  id: string, userId: string, providerType: 'discord', providerAccountId: string, lastUsed: Date,
  refreshToken: string | null, nextRefreshToken: string | null, refreshTokenRotatedAt: Date | null,
  user: { name: string },
};

/** In-memory session row, so parallel requests and multiple rotations can be simulated */
let row: Row | null;
/** Called before the next update, to simulate a parallel request changing the session */
let beforeUpdate: (() => void) | undefined;

function setRow(overrides: Partial<Row> = {}) {
  row = {
    id: sessionId, userId: 'user-id', providerType: 'discord', providerAccountId: 'discord-id', lastUsed: new Date(now.valueOf() - 3600_000),
    refreshToken: hashSessionToken(current), nextRefreshToken: null, refreshTokenRotatedAt: new Date(now.valueOf() - 3600_000),
    user: { name: 'User' },
    ...overrides,
  };
}

function matches(where: Record<string, unknown>) {
  return row !== null && Object.entries(where).every(([key, value]) => row![key as keyof Row] === value);
}

function advance(seconds: number) {
  vi.setSystemTime(Date.now() + seconds * 1000);
}

describe('refreshSession', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
  });

  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] });
    setRow();
    beforeUpdate = undefined;

    dbMock.userSession.findFirst.mockImplementation((({ where: { id, lastUsed }}: { where: { id: string, lastUsed: { gt: Date }}}) => {
      return Promise.resolve(row && row.id === id && row.lastUsed > lastUsed.gt ? { ...row } : null);
    }) as never);
    dbMock.userSession.updateMany.mockImplementation((({ where, data }: { where: Record<string, unknown>, data: Partial<Row> }) => {
      const hook = beforeUpdate;
      beforeUpdate = undefined;
      hook?.();

      if(!matches(where)) {
        return Promise.resolve({ count: 0 });
      }
      Object.assign(row!, data);
      return Promise.resolve({ count: 1 });
    }) as never);
    dbMock.userSession.deleteMany.mockImplementation((({ where }: { where: Record<string, unknown> }) => {
      expect(where).toEqual({ id: sessionId });
      const count = row ? 1 : 0;
      row = null;
      return Promise.resolve({ count });
    }) as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Refresh and return the refresh token sent to the browser */
  async function refresh(token: string) {
    const result = await refreshSession(token);
    expect(result.success).toBe(true);
    return result.success ? result.refreshToken.value : undefined;
  }

  it('derives the next token deterministically and keeps the session id', async () => {
    const next = await deriveNextSessionToken(current);

    expect(next).toBe(await deriveNextSessionToken(current));
    expect(next).not.toBe(current);
    expect(parseSessionToken(next)).toEqual({ sessionId, legacy: false });
    expect(await deriveNextSessionToken(next)).not.toBe(next);
  });

  it('rejects malformed tokens without accessing the db', async () => {
    await expect(refreshSession('token')).resolves.toEqual({ success: false });
    expect(dbMock.userSession.findFirst).not.toHaveBeenCalled();
  });

  it('only finds valid (not expired) sessions by id', async () => {
    setRow({ lastUsed: new Date(0) });

    await expect(refreshSession(current)).resolves.toEqual({ success: false });

    expect(dbMock.userSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: sessionId, ...sessionValidWhere(now) }}));
    expect(dbMock.userSession.deleteMany).not.toHaveBeenCalled();
  });

  it('sends the next token for the current token, but keeps the current token valid', async () => {
    const result = await refreshSession(current);

    const next = await deriveNextSessionToken(current);
    expect(result).toMatchObject({ success: true, refreshToken: { value: next, expires: getSessionExpiresAt(now) }});
    expect(row).toMatchObject({ refreshToken: hashSessionToken(current), nextRefreshToken: hashSessionToken(next), lastUsed: now });

    if(!result.success) return;
    const session = { id: sessionId, userId: 'user-id', userName: 'User', providerType: 'discord', providerAccountId: 'discord-id' };
    expect(result.session).toEqual(session);
    await expect(verifySessionJwt(result.accessToken)).resolves.toEqual(session);
  });

  it('sends the same next token again if the response got lost', async () => {
    const next = await refresh(current);
    advance(3600);

    await expect(refresh(current)).resolves.toBe(next);
    expect(row).toMatchObject({ refreshToken: hashSessionToken(current), nextRefreshToken: hashSessionToken(next!) });
  });

  it('promotes the next token once the browser uses it', async () => {
    const next = (await refresh(current))!;
    advance(60);
    const rotatedAt = new Date();

    const following = await refresh(next);

    expect(following).toBe(await deriveNextSessionToken(next));
    expect(row).toMatchObject({
      refreshToken: hashSessionToken(next),
      nextRefreshToken: hashSessionToken(following!),
      refreshTokenRotatedAt: rotatedAt,
      lastUsed: rotatedAt,
    });
  });

  it('gives a parallel promotion the same response', async () => {
    const next = (await refresh(current))!;
    advance(60);

    // another request with the next token promotes it between reading and updating
    const parallel = structuredClone(row!);
    const following = await deriveNextSessionToken(next);
    beforeUpdate = () => {
      Object.assign(row!, {
        refreshToken: parallel.nextRefreshToken,
        nextRefreshToken: hashSessionToken(following), refreshTokenRotatedAt: new Date(),
      });
    };

    await expect(refresh(next)).resolves.toBe(following);
    expect(row).toMatchObject({ refreshToken: hashSessionToken(next) });
  });

  it('does not overwrite the next token if the current token was rotated in parallel', async () => {
    const next = (await refresh(current))!;
    advance(60);

    // a newer request promotes the next token while this request with the current token is in flight
    const following = await deriveNextSessionToken(next);
    beforeUpdate = () => {
      Object.assign(row!, {
        refreshToken: hashSessionToken(next), nextRefreshToken: hashSessionToken(following), refreshTokenRotatedAt: new Date(),
      });
    };

    // the request now uses the previous token, so it gets the current token again
    await expect(refresh(current)).resolves.toBe(next);
    expect(row).toMatchObject({ refreshToken: hashSessionToken(next), nextRefreshToken: hashSessionToken(following) });
  });

  it('accepts the previous token during the grace period and sends the current token again', async () => {
    const next = (await refresh(current))!;
    await refresh(next);
    advance(REFRESH_TOKEN_GRACE_PERIOD);

    await expect(refresh(current)).resolves.toBe(next);
    expect(row).toMatchObject({ refreshToken: hashSessionToken(next) });
  });

  it('deletes the session if the previous token is used after the grace period', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const next = (await refresh(current))!;
    await refresh(next);
    advance(REFRESH_TOKEN_GRACE_PERIOD + 1);

    await expect(refreshSession(current)).resolves.toEqual({ success: false });

    expect(row).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('previous token after the grace period'));
  });

  it('deletes the session if an older token is used (e.g. a stolen token was rotated twice)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    // the attacker rotates the stolen token twice
    const v = (await refresh(current))!;
    const w = (await refresh(v))!;
    await refresh(w);
    advance(3600);

    // the user comes back with the stolen token
    await expect(refreshSession(current)).resolves.toEqual({ success: false });

    expect(row).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('unknown token'));
  });

  it('detects reuse if the previous token is replaced while it is used in the grace period', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const next = (await refresh(current))!;
    await refresh(next);

    // a parallel request promotes the token after next, so the previous token is now unknown
    const following = await deriveNextSessionToken(next);
    const afterFollowing = await deriveNextSessionToken(following);
    beforeUpdate = () => {
      Object.assign(row!, {
        refreshToken: hashSessionToken(following), nextRefreshToken: hashSessionToken(afterFollowing),
      });
    };

    await expect(refreshSession(current)).resolves.toEqual({ success: false });
    expect(row).toBeNull();
  });

  it('throws if the session keeps changing', async () => {
    // every update loses against a parallel request
    dbMock.userSession.updateMany.mockResolvedValue({ count: 0 });

    await expect(refreshSession(current)).rejects.toThrow('failed after 3 attempts');
    expect(dbMock.userSession.updateMany).toHaveBeenCalledTimes(3);
    expect(row).not.toBeNull();
  });

  it('fails if the session is deleted during the refresh', async () => {
    beforeUpdate = () => { row = null; };

    await expect(refreshSession(current)).resolves.toEqual({ success: false });
  });

  describe('legacy sessions', () => {
    it('adopts the session id as current token', async () => {
      setRow({ refreshToken: null, refreshTokenRotatedAt: null });

      const next = await refresh(sessionId);

      expect(next).toBe(await deriveNextSessionToken(sessionId));
      expect(row).toMatchObject({ refreshToken: hashSessionToken(sessionId), nextRefreshToken: hashSessionToken(next!), refreshTokenRotatedAt: now, lastUsed: now });

      // and rotates from there
      advance(3600);
      await refresh(next!);
      expect(row).toMatchObject({ refreshToken: hashSessionToken(next!) });

      // the session id is the previous token now
      await expect(refresh(sessionId)).resolves.toBe(next);
    });

    it('treats the session id as reused token after an upgrade', async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {});

      await expect(refreshSession(sessionId)).resolves.toEqual({ success: false });

      expect(row).toBeNull();
    });
  });
});
