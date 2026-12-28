import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserInterstitial } from '@gw2me/database';
import { dbMock } from '../database.mock';
import { getPendingInterstitial, skipInterstitial } from '.';

const now = new Date('2026-12-28T12:00:00Z');

describe('interstitials', () => {
  beforeEach(() => { vi.useFakeTimers({ now, toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });

  describe('getPendingInterstitial', () => {
    it('returns undefined if nothing is pending', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue(null);

      await expect(getPendingInterstitial('user-id')).resolves.toBeUndefined();
    });

    it('returns blocking interstitials first', async () => {
      const interstitial: UserInterstitial = {
        id: 'id', userId: 'user-id', type: 'ConfirmUsername', blocking: true, hiddenUntil: null, requestedUsername: null, createdAt: now
      };
      dbMock.userInterstitial.findFirst.mockResolvedValue(interstitial);

      await expect(getPendingInterstitial('user-id')).resolves.toBe(interstitial);
      expect(dbMock.userInterstitial.findFirst.mock.calls[0][0]?.orderBy).toEqual([{ blocking: 'desc' }, { type: 'asc' }, { createdAt: 'asc' }]);
    });

    it('ignores hidden interstitials, except if they are blocking', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue(null);
      await getPendingInterstitial('user-id');

      expect(dbMock.userInterstitial.findFirst.mock.calls[0][0]?.where).toEqual({
        userId: 'user-id',
        type: { in: ['ConfirmUsername'] },
        OR: [{ blocking: true }, { hiddenUntil: null }, { hiddenUntil: { lte: now }}],
      });
    });

    it('only loads blocking interstitials with `blockingOnly`', async () => {
      dbMock.userInterstitial.findFirst.mockResolvedValue(null);
      await getPendingInterstitial('user-id', { blockingOnly: true });

      expect(dbMock.userInterstitial.findFirst.mock.calls[0][0]?.where).toMatchObject({ OR: [{ blocking: true }] });
    });
  });

  it('only skips non-blocking interstitials of the user', async () => {
    await skipInterstitial('user-id', 'id');

    expect(dbMock.userInterstitial.updateMany).toHaveBeenCalledWith({
      where: { id: 'id', userId: 'user-id', blocking: false },
      data: { hiddenUntil: new Date('2027-01-04T12:00:00Z') }
    });
  });
});
