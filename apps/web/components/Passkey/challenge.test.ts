import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChallengeJwt, verifyChallengeJwt } from './challenge';

describe('passkey challenge', () => {
  beforeAll(() => { vi.stubEnv('JWT_SECRET', 'test-secret'); });
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z'), toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });

  // `timeout` is in milliseconds
  const timeout = 3 * 60 * 1000;

  it('is valid until the timeout', async () => {
    const jwt = await createChallengeJwt({ challenge: 'challenge', timeout });

    vi.setSystemTime(Date.now() + timeout);
    await expect(verifyChallengeJwt(jwt)).resolves.toEqual({ challenge: 'challenge', webAuthnUserId: undefined });
  });

  it('expires shortly after the timeout', async () => {
    const jwt = await createChallengeJwt({ challenge: 'challenge', timeout });

    vi.setSystemTime(Date.now() + timeout + 60 * 1000);
    await expect(verifyChallengeJwt(jwt)).rejects.toThrow('Passkey challenge invalid');
  });
});
