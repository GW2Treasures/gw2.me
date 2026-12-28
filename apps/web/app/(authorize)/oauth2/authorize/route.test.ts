import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { redirect } from 'next/navigation';
import { dbMock } from '@/lib/database.mock';
import { getPendingInterstitial } from '@/lib/interstitials';
import { getSession } from '@/lib/session';
import { authorizeInternal } from '@/app/(authorize)/authorize/[id]/actions';
import { cancelAuthorizationRequest } from '@/app/(authorize)/authorize/helper';
import { validateRequest } from './validate';
import { GET } from './route';

vi.mock('next/server', async (importOriginal) => ({ ...await importOriginal<typeof import('next/server')>() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect'); }) }));
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/interstitials', () => ({ getPendingInterstitial: vi.fn() }));
vi.mock('@/lib/redirectUrl', () => ({ createRedirectUrl: (url: string, params: Record<string, string>) => Promise.resolve(new URL(`?${new URLSearchParams(params)}`, url)) }));
vi.mock('@/app/(authorize)/authorize/[id]/actions', () => ({ authorizeInternal: vi.fn(() => { throw new Error('authorized'); }) }));
vi.mock('@/app/(authorize)/authorize/helper', () => ({
  createAuthorizationRequest: vi.fn(() => Promise.resolve({ id: 'request-id' })),
  cancelAuthorizationRequest: vi.fn(),
}));
vi.mock('./validate', () => ({
  validateRequest: vi.fn(),
  getApplicationByClientId: vi.fn(() => Promise.resolve({ application: { id: 'app-id' }})),
}));

const authorize = async (prompt?: string) => {
  vi.mocked(validateRequest).mockResolvedValue({
    error: undefined,
    request: { client_id: 'client-id', response_type: 'code', scope: 'identify', redirect_uri: 'https://example.com/callback', state: 'state', prompt }
  } as never);

  const error = await GET(new NextRequest('https://gw2.me/oauth2/authorize')).catch((e: Error) => e);

  return error.message === 'authorized' ? 'authorized' : vi.mocked(redirect).mock.lastCall![0];
};

const canceled = (description: string) => `https://example.com/callback?${new URLSearchParams({ state: 'state', error: 'access_denied', error_description: description })}`;

/** the mock ignores skippable interstitials with `blockingOnly`, like the real function */
const mockInterstitial = (blocking: boolean) => vi.mocked(getPendingInterstitial).mockImplementation(
  (_, options) => Promise.resolve(blocking || !options?.blockingOnly ? { type: 'ConfirmUsername', blocking } as never : undefined)
);

describe('/oauth2/authorize', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getPendingInterstitial).mockReset();
    vi.mocked(getSession).mockResolvedValue({ id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null });
    dbMock.applicationGrant.findUnique.mockResolvedValue({ userId: 'user-id', scope: ['identify'], accounts: [], sharedAccounts: [], emailId: null } as never);
  });

  describe.each([
    ['no interstitial', undefined],
    ['a skippable interstitial', false],
  ])('with %s', (_, blocking) => {
    beforeEach(() => { if(blocking !== undefined) { mockInterstitial(blocking); } });

    it.each([
      [undefined, 'authorized'],
      ['none', 'authorized'],
      ['consent', '/authorize/request-id'],
    ])('prompt=%s: %s', async (prompt, expected) => {
      await expect(authorize(prompt)).resolves.toBe(expected);
      expect(cancelAuthorizationRequest).not.toHaveBeenCalled();
    });
  });

  describe('with a blocking interstitial', () => {
    beforeEach(() => { mockInterstitial(true); });

    it.each([[undefined], ['consent']])('prompt=%s: shows the interstitial', async (prompt) => {
      await expect(authorize(prompt)).resolves.toBe('/authorize/request-id');
      expect(authorizeInternal).not.toHaveBeenCalled();
      expect(cancelAuthorizationRequest).not.toHaveBeenCalled();
    });

    it('prompt=none: cancels the request', async () => {
      await expect(authorize('none')).resolves.toBe(canceled('user interaction required'));
      expect(authorizeInternal).not.toHaveBeenCalled();
      expect(cancelAuthorizationRequest).toHaveBeenCalledWith('request-id');
    });
  });

  it('prompt=none: cancels the request if the user has not authorized the application', async () => {
    dbMock.applicationGrant.findUnique.mockResolvedValue(null);

    await expect(authorize('none')).resolves.toBe(canceled('user not previously authorized'));
    expect(cancelAuthorizationRequest).toHaveBeenCalledWith('request-id');
  });
});
