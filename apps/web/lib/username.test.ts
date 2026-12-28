import { Prisma } from '@gw2me/database';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dbMock } from './database.mock';
import { getActiveSession } from './session';
import { createSessionJwt } from './session-jwt';
import { updateUsername } from './username';
import { invalidUsernameMessage, usernameTakenMessage } from './username-rules';

const setCookie = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({ cookies: () => Promise.resolve({ set: setCookie }) }));
vi.mock('./session', () => ({ getActiveSession: vi.fn() }));
vi.mock('./session-jwt', () => ({ SESSION_JWT_LIFETIME: 300, createSessionJwt: vi.fn(() => Promise.resolve('jwt')) }));

const session = { id: 'session-id', userId: 'user-id', userName: 'old', providerType: null, providerAccountId: null };

describe('updateUsername', () => {
  beforeEach(() => {
    setCookie.mockClear();
    vi.mocked(getActiveSession).mockResolvedValue(session);
  });

  it('saves the username and issues a new session JWT', async () => {
    await updateUsername('new');

    expect(dbMock.user.update).toHaveBeenCalledWith({ where: { id: 'user-id' }, data: { name: 'new' }});
    expect(dbMock.userInterstitial.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-id', type: 'ConfirmUsername' }});
    expect(createSessionJwt).toHaveBeenCalledWith({ ...session, userName: 'new' });
    expect(setCookie).toHaveBeenCalledOnce();
  });

  it('rejects revoked sessions', async () => {
    vi.mocked(getActiveSession).mockResolvedValue(undefined);

    await expect(updateUsername('new')).rejects.toThrow('Not logged in');
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it.each([undefined, 'a', 'user name'])('rejects invalid username %j', async (username) => {
    await expect(updateUsername(username)).rejects.toThrow(invalidUsernameMessage);
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it('rejects usernames that are already taken', async () => {
    dbMock.user.update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '' }));

    await expect(updateUsername('taken')).rejects.toThrow(usernameTakenMessage);
    expect(setCookie).not.toHaveBeenCalled();
  });
});
