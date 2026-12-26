import { afterEach, describe, expect, it, vi } from 'vitest';
import { notExpired } from './helper';

describe('notExpired', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('uses the current time of every call', () => {
    vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z'), toFake: ['Date'] });
    expect(notExpired()).toEqual({ OR: [{ expiresAt: { gte: new Date('2026-12-26T12:00:00Z') }}, { expiresAt: null }] });

    vi.setSystemTime(new Date('2026-12-26T13:00:00Z'));
    expect(notExpired()).toEqual({ OR: [{ expiresAt: { gte: new Date('2026-12-26T13:00:00Z') }}, { expiresAt: null }] });
  });
});
