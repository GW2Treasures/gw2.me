import { describe, expect, it } from 'vitest';
import { getSessionExpiresAt, SESSION_TIMEOUT, sessionExpiredWhere, sessionValidWhere } from './session-expiry';

describe('session expiry', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const cutoff = new Date(now.valueOf() - SESSION_TIMEOUT * 1000);

  it('expires sessions one year after lastUsed', () => {
    expect(getSessionExpiresAt(cutoff)).toEqual(now);
    expect(getSessionExpiresAt(now).valueOf() - now.valueOf()).toBe(365 * 24 * 60 * 60 * 1000);
  });

  it('valid and expired filters split at the same cutoff', () => {
    expect(sessionValidWhere(now)).toEqual({ lastUsed: { gt: cutoff }});
    expect(sessionExpiredWhere(now)).toEqual({ lastUsed: { lte: cutoff }});
  });
});
