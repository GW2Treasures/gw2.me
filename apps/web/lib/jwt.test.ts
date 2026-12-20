import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createJwt, deriveKey, verifyJwt } from './jwt';

describe('jwt', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
  });

  it('round-trips with the raw key', async () => {
    const jwt = await createJwt({ sub: 'user' });
    await expect(verifyJwt(jwt)).resolves.toMatchObject({ sub: 'user', iss: 'gw2.me' });
  });

  it('round-trips with a derived key', async () => {
    const jwt = await createJwt({ sub: 'user' }, { key: 'gw2me:session' });
    await expect(verifyJwt(jwt, { key: 'gw2me:session' })).resolves.toMatchObject({ sub: 'user' });
  });

  it('does not verify a JWT signed with the raw key using a derived key', async () => {
    const jwt = await createJwt({ sub: 'user' });
    await expect(verifyJwt(jwt, { key: 'gw2me:session' })).rejects.toThrow();
  });

  it('does not verify a JWT signed with a derived key using the raw key', async () => {
    const jwt = await createJwt({ sub: 'user' }, { key: 'gw2me:session' });
    await expect(verifyJwt(jwt)).rejects.toThrow();
  });

  it('derives independent keys per purpose', async () => {
    const sessionKey = await deriveKey('gw2me:session');

    expect(sessionKey).toHaveLength(32);
    expect(await deriveKey('gw2me:session')).toEqual(sessionKey);
    expect(await deriveKey('gw2me:session-refresh')).not.toEqual(sessionKey);
    expect(sessionKey).not.toEqual(new TextEncoder().encode('test-secret'));
  });
});
