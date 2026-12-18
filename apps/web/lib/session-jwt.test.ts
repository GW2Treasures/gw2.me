import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSessionJwt, SESSION_JWT_LIFETIME, SessionJwtData, verifySessionJwt } from './session-jwt';
import { createJwt } from './jwt';
import { userCookie } from './cookie';
import { createChallengeJwt } from '@/components/Passkey/challenge';

const session: SessionJwtData = {
  id: 'session-id',
  userId: 'user-id',
  userName: 'User',
  providerType: 'discord',
  providerAccountId: 'discord-id',
};

const validClaims = { sub: session.userId, sid: session.id, name: session.userName };
const exp = () => Math.floor(Date.now() / 1000) + 60;

describe('session jwt', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me/');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('round-trips the session', async () => {
    const jwt = await createSessionJwt(session);
    await expect(verifySessionJwt(jwt)).resolves.toEqual(session);
  });

  it('round-trips a session without provider', async () => {
    const jwt = await createSessionJwt({ ...session, providerType: null, providerAccountId: null });
    await expect(verifySessionJwt(jwt)).resolves.toEqual({ ...session, providerType: null, providerAccountId: null });
  });

  it('expires after SESSION_JWT_LIFETIME', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-18T12:00:00Z') });
    const jwt = await createSessionJwt(session);

    vi.setSystemTime(Date.now() + (SESSION_JWT_LIFETIME - 1) * 1000);
    await expect(verifySessionJwt(jwt)).resolves.toBeDefined();

    vi.setSystemTime(Date.now() + 2000);
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  // the gw2me-user and passkey challenge JWTs are rejected because they are signed with the raw key (key separation),
  // the aud check is covered separately by "rejects a JWT with the wrong aud"
  it('rejects a gw2me-user JWT', async () => {
    const { value } = await userCookie(session.userId);
    await expect(verifySessionJwt(value)).resolves.toBeUndefined();
  });

  it('rejects a passkey challenge JWT', async () => {
    const jwt = await createChallengeJwt({ challenge: 'challenge', timeout: 60000 });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it('rejects a JWT with valid claims signed with the raw key', async () => {
    const jwt = await createJwt({ ...validClaims, aud: 'gw2me:session', exp: exp() });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it('rejects a JWT without exp', async () => {
    const jwt = await createJwt({ ...validClaims, aud: 'gw2me:session' }, { key: 'gw2me:session' });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it('rejects a JWT with the wrong aud', async () => {
    const jwt = await createJwt({ ...validClaims, aud: 'gw2me:other', exp: exp() }, { key: 'gw2me:session' });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it('rejects a JWT without sid', async () => {
    const jwt = await createJwt({ sub: session.userId, name: session.userName, aud: 'gw2me:session', exp: exp() }, { key: 'gw2me:session' });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it.each([
    ['a non-string name', { name: 1 }],
    ['an unknown provider type', { pt: 'invalid', pa: 'id' }],
    ['a non-string provider account id', { pt: 'discord', pa: 1 }],
    ['a provider type without account id', { pt: 'discord' }],
    ['a provider account id without type', { pa: 'id' }],
  ])('rejects a JWT with %s', async (_, claims) => {
    const jwt = await createJwt({ ...validClaims, ...claims, aud: 'gw2me:session', exp: exp() }, { key: 'gw2me:session' });
    await expect(verifySessionJwt(jwt)).resolves.toBeUndefined();
  });

  it('accepts a JWT with valid provider claims', async () => {
    const jwt = await createJwt({ ...validClaims, pt: 'discord', pa: 'id', aud: 'gw2me:session', exp: exp() }, { key: 'gw2me:session' });
    await expect(verifySessionJwt(jwt)).resolves.toMatchObject({ providerType: 'discord', providerAccountId: 'id' });
  });

  it('rejects garbage', async () => {
    await expect(verifySessionJwt('not-a-jwt')).resolves.toBeUndefined();
  });
});
