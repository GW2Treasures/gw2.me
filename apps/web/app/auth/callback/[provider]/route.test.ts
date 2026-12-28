import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@gw2me/database';
import { dbMock } from '@/lib/database.mock';
import { LoginErrorCookieName } from '@/lib/cookie';
import { verifyJwt } from '@/lib/jwt';
import { getActiveSession, getSession } from '@/lib/session';
import { createSession } from '@/lib/session-create';
import { LoginError } from '@/app/login/form';
import { GET } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
}));

vi.mock('@/lib/session', () => ({ getSession: vi.fn(), getActiveSession: vi.fn() }));
vi.mock('@/lib/session-create', () => ({ createSession: vi.fn() }));
vi.mock('./email', () => ({ handleNewEmail: vi.fn() }));
vi.mock('@/app/login/form', () => ({ LoginError: { Unknown: 0, WrongUser: 1, Expired: 2 }}));

const provider = vi.hoisted(() => ({ id: 'discord', getUser: vi.fn() }));
vi.mock('@/app/auth/providers', () => ({ getProvider: () => Promise.resolve(provider) }));

const cookieStore = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: () => Promise.resolve(cookieStore) }));

const session = { id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null };

const callback = () => GET(
  new NextRequest('https://gw2.me/auth/callback/discord?state=state&code=code'),
  { params: Promise.resolve({ provider: 'discord' }) }
);

function mockRequest(type: 'login' | 'add', { userId = null, age = 0 }: { userId?: string | null, age?: number } = {}) {
  dbMock.userProviderRequest.delete.mockResolvedValue({ type, userId, createdAt: new Date(Date.now() - age * 1000) } as never);
}

async function expectRejected(response: Response, error: LoginError, location: string) {
  expect(response.headers.get('Location')).toBe(location);

  const cookie = cookieStore.set.mock.calls.map(([cookie]) => cookie).find(({ name }) => name === LoginErrorCookieName);
  await expect(verifyJwt(cookie.value)).resolves.toMatchObject({ err: error });

  expect(provider.getUser).not.toHaveBeenCalled();
  expect(dbMock.userProvider.create).not.toHaveBeenCalled();
  expect(createSession).not.toHaveBeenCalled();
}

describe('/auth/callback/[provider]', () => {
  beforeAll(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret');
    vi.stubEnv('BASE_URL', 'https://gw2.me');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});

    cookieStore.get.mockReturnValue({ value: '{}' });
    provider.getUser.mockResolvedValue({ accountId: 'discord-id', accountName: 'Discord', username: 'user', token: {}});
    dbMock.userProvider.findUnique.mockResolvedValue(null);
    dbMock.userProvider.create.mockResolvedValue({ userId: 'user-id' } as never);
    vi.mocked(getSession).mockResolvedValue(undefined);
    vi.mocked(getActiveSession).mockResolvedValue(undefined);
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('logs in without a session and consumes the request', async () => {
    mockRequest('login');

    const response = await callback();

    expect(response.headers.get('Location')).toBe('https://gw2.me/continue');
    expect(dbMock.userProviderRequest.delete).toHaveBeenCalledWith({ where: { state: 'state', provider: 'discord' }});
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-id' }));
  });

  it('new users have to confirm their username', async () => {
    mockRequest('login');

    await callback();

    expect(dbMock.userProvider.create.mock.calls[0][0].data.user).toEqual({
      create: { name: 'user', interstitials: { create: { type: 'ConfirmUsername', blocking: true }}}
    });
  });

  it.each([
    ['user', 'user'],
    // never suggest invalid usernames
    ['u', undefined],
  ])('stores the original username if it is already taken (%s)', async (username, requestedUsername) => {
    mockRequest('login');
    provider.getUser.mockResolvedValue({ accountId: 'discord-id', accountName: 'Discord', username, token: {}});
    dbMock.user.findFirst.mockResolvedValue({ id: 'other-user-id' } as never);

    await callback();

    expect(dbMock.userProvider.create.mock.calls[0][0].data.user).toEqual({
      create: {
        name: expect.stringMatching(new RegExp(`^${username}-[\\w-]{6}$`)),
        interstitials: { create: { type: 'ConfirmUsername', blocking: true, requestedUsername }}
      }
    });
  });

  it('adds a provider to the user who started it', async () => {
    mockRequest('add', { userId: 'user-id' });
    vi.mocked(getSession).mockResolvedValue(session);
    vi.mocked(getActiveSession).mockResolvedValue(session);

    const response = await callback();

    expect(response.headers.get('Location')).toBe('https://gw2.me/providers');
    expect(dbMock.userProvider.create.mock.calls[0][0].data.user).toEqual({ connect: { id: 'user-id' }});
  });

  it('does not add a provider without a session', async () => {
    mockRequest('add', { userId: 'user-id' });

    await expectRejected(await callback(), LoginError.Expired, 'https://gw2.me/providers');
  });

  it('does not add a provider with a revoked session', async () => {
    mockRequest('add', { userId: 'user-id' });
    vi.mocked(getSession).mockResolvedValue(session);

    await expectRejected(await callback(), LoginError.Expired, 'https://gw2.me/providers');
  });

  it('does not add a provider to a different user', async () => {
    mockRequest('add', { userId: 'other-user-id' });
    vi.mocked(getSession).mockResolvedValue(session);
    vi.mocked(getActiveSession).mockResolvedValue(session);

    await expectRejected(await callback(), LoginError.Expired, 'https://gw2.me/providers');
  });

  it('rejects expired requests', async () => {
    mockRequest('login', { age: 11 * 60 });

    await expectRejected(await callback(), LoginError.Expired, 'https://gw2.me/login');
  });

  it('rejects requests that were already used', async () => {
    dbMock.userProviderRequest.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('not found', { code: 'P2025', clientVersion: '' }));

    await expectRejected(await callback(), LoginError.Expired, 'https://gw2.me/login');
  });
});
