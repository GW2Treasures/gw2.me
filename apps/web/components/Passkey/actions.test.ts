import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { dbMock } from '@/lib/database.mock';
import { getActiveSession } from '@/lib/session';
import { createSession } from '@/lib/session-create';
import { invalidUsernameMessage, usernameTakenMessage } from '@/lib/username-rules';
import { Prisma } from '@gw2me/database';
import { redirect } from 'next/navigation';
import { getRegistrationOptions, submitRegistration } from './actions';
import { createChallengeJwt } from './challenge';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(() => Promise.resolve({ set: vi.fn(), delete: vi.fn() })),
  headers: () => Promise.resolve(new Headers()),
}));

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/login/form', () => ({ getPreviousUser: vi.fn() }));

vi.mock('@/lib/session', () => ({
  // still returned for revoked sessions
  getSession: vi.fn(() => Promise.resolve({ id: 'session-id', userId: 'user-id' })),
  getActiveSession: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('@/lib/session-create', () => ({ createSession: vi.fn() }));

vi.mock('@simplewebauthn/server', () => ({
  generateRegistrationOptions: vi.fn(() => Promise.resolve({ challenge: 'challenge', timeout: 60000, user: { id: 'webauthn-id' }})),
  verifyRegistrationResponse: vi.fn(() => Promise.resolve({
    verified: true,
    registrationInfo: {
      aaguid: '', credentialDeviceType: 'multiDevice', credentialBackedUp: true,
      credential: { id: 'credential-id', publicKey: new Uint8Array(), counter: 0 },
    }
  })),
}));

const registration = { clientExtensionResults: {}} as RegistrationResponseJSON;

const addPasskey = async () => submitRegistration(
  { type: 'add' },
  await createChallengeJwt({ challenge: 'challenge', timeout: 60000, user: { id: 'webauthn-id' }} as never),
  registration
);

describe('submitRegistration (add)', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me');
  });

  beforeEach(() => {
    dbMock.user.findUniqueOrThrow.mockResolvedValue({ webAuthnUserId: 'webauthn-id' } as never);
  });

  it('adds the passkey to the current user', async () => {
    vi.mocked(getActiveSession).mockResolvedValue({ id: 'session-id', userId: 'user-id' } as never);

    await addPasskey();

    expect(dbMock.userProvider.create).toHaveBeenCalledWith({ data: expect.objectContaining({ provider: 'passkey', userId: 'user-id' }) });
  });

  it('rejects revoked sessions', async () => {
    vi.mocked(getActiveSession).mockResolvedValue(undefined);

    await expect(addPasskey()).rejects.toThrow('Not logged in');
    expect(dbMock.userProvider.create).not.toHaveBeenCalled();
  });
});

const invalidUsernames = [
  ['too short', 'a'],
  ['too long', 'a'.repeat(33)],
  ['invalid characters', 'user name'],
];

describe('getRegistrationOptions (new)', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me');
  });

  it('returns options for valid usernames', async () => {
    await expect(getRegistrationOptions({ type: 'new', username: 'user' })).resolves.toHaveProperty('challenge');
  });

  it.each(invalidUsernames)('rejects invalid usernames (%s)', async (_, username) => {
    await expect(getRegistrationOptions({ type: 'new', username })).resolves.toEqual({ error: invalidUsernameMessage });
  });

  it('returns an error if the username is already taken', async () => {
    dbMock.user.findUnique.mockResolvedValue({ id: 'other-user-id' } as never);

    await expect(getRegistrationOptions({ type: 'new', username: 'user' })).resolves.toEqual({ error: usernameTakenMessage });
  });
});

describe('submitRegistration (new)', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me');
  });

  beforeEach(() => {
    vi.mocked(createSession).mockClear();
    vi.mocked(redirect).mockClear();
  });

  const register = async (username: string) => submitRegistration(
    { type: 'new', username },
    await createChallengeJwt({ challenge: 'challenge', timeout: 60000, user: { id: 'webauthn-id' }} as never),
    registration
  );

  it('creates the user and logs in', async () => {
    dbMock.user.create.mockResolvedValue({ id: 'new-user-id' } as never);

    await register('user');

    expect(dbMock.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: { name: 'user', webAuthnUserId: 'webauthn-id' }}));
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({ userId: 'new-user-id' }));
    expect(redirect).toHaveBeenCalledWith('/continue');
  });

  it.each(invalidUsernames)('rejects invalid usernames (%s)', async (_, username) => {
    await expect(register(username)).resolves.toEqual({ error: invalidUsernameMessage });
    expect(dbMock.user.create).not.toHaveBeenCalled();
  });

  it('returns an error if the username is already taken', async () => {
    dbMock.user.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '' }));

    await expect(register('user')).resolves.toEqual({ error: usernameTakenMessage });
    expect(dbMock.userProvider.create).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
  });

  it('does not report other errors as taken username', async () => {
    dbMock.user.create.mockResolvedValue({ id: 'new-user-id' } as never);
    dbMock.userProvider.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '' }));

    await expect(register('user')).rejects.toThrow('Unique constraint failed');
  });
});
