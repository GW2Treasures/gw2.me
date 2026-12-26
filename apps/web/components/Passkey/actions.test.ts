import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { dbMock } from '@/lib/database.mock';
import { getActiveSession } from '@/lib/session';
import { submitRegistration } from './actions';
import { createChallengeJwt } from './challenge';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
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

vi.mock('@simplewebauthn/server', () => ({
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
