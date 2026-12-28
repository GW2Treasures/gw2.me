import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dbMock } from '@/lib/database.mock';
import { error } from '@/lib/actions';
import { getSession } from '@/lib/session';
import { updateUsername } from '@/lib/username';
import { confirmUsername, skip } from './actions';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/username', () => ({ updateUsername: vi.fn() }));

// use the real redirect, which throws an error that has to be rethrown by `createAction`
const redirectTo = (url: string) => expect.objectContaining({ digest: expect.stringContaining(`;${url};`) });

const formData = (data: Record<string, string>) => {
  const formData = new FormData();
  Object.entries(data).forEach(([name, value]) => formData.set(name, value));
  return formData;
};

describe('interstitial actions', () => {
  beforeEach(() => {
    vi.mocked(updateUsername).mockReset();
    vi.mocked(getSession).mockResolvedValue({ id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null });
  });

  describe('confirmUsername', () => {
    it('saves the username and continues', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue({ id: 'id' } as never);

      await expect(confirmUsername({}, formData({ id: 'id', username: 'new', returnTo: '/authorize/request-id' }))).rejects.toEqual(redirectTo('/authorize/request-id'));

      expect(dbMock.userInterstitial.findFirst.mock.calls[0][0]?.where).toEqual({ id: 'id', userId: 'user-id', type: 'ConfirmUsername' });
      expect(updateUsername).toHaveBeenCalledWith('new');
    });

    it('does not rename the user again if the username was already confirmed', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue(null);

      await expect(confirmUsername({}, formData({ id: 'id', username: 'stale' }))).rejects.toEqual(redirectTo('/continue'));
      expect(updateUsername).not.toHaveBeenCalled();
    });

    it('shows errors instead of continuing', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue({ id: 'id' } as never);
      vi.mocked(updateUsername).mockImplementation(() => Promise.resolve().then(() => error('Invalid username')));

      await expect(confirmUsername({}, formData({ id: 'id', username: 'x' }))).resolves.toEqual({ error: 'Invalid username' });
    });
  });

  it('skips and continues', async () => {
    await expect(skip({}, formData({ id: 'id', returnTo: '/accounts' }))).rejects.toEqual(redirectTo('/continue?returnTo=%2Faccounts'));
    expect(dbMock.userInterstitial.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'id', userId: 'user-id', blocking: false }}));
  });

  it.each([['skip', skip], ['confirmUsername', confirmUsername]])('%s ignores unsafe `returnTo`', async (_, action) => {
    dbMock.userInterstitial.findFirst.mockResolvedValue(null);

    await expect(action({}, formData({ id: 'id', returnTo: 'https://evil.example' }))).rejects.toEqual(redirectTo('/continue'));
  });

  it.each([['skip', skip], ['confirmUsername', confirmUsername]])('%s requires a session', async (_, action) => {
    vi.mocked(getSession).mockResolvedValue(undefined);

    await expect(action({}, formData({ id: 'id' }))).resolves.toEqual({ error: 'Not logged in' });
    expect(dbMock.userInterstitial.updateMany).not.toHaveBeenCalled();
    expect(updateUsername).not.toHaveBeenCalled();
  });
});
