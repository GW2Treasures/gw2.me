import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthorizationRequestType } from '@gw2me/database';
import { dbMock } from '@/lib/database.mock';
import { getPendingInterstitial } from '@/lib/interstitials';
import { authorizeInternal } from './actions';
import AuthorizePage from './page';

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(() => Promise.resolve({ id: 'session-id', userId: 'user-id' })),
  getUser: vi.fn(() => Promise.resolve({ id: 'user-id', name: 'User', defaultEmail: null })),
}));
vi.mock('@/lib/interstitials', () => ({ getPendingInterstitial: vi.fn() }));
vi.mock('@/app/login/form', () => ({ LoginForm: () => null }));
vi.mock('./actions', () => ({ authorize: vi.fn(), authorizeInternal: vi.fn(), cancelAuthorization: vi.fn() }));
vi.mock('@/components/Interstitial/Interstitial', () => ({ Interstitial: () => null }));

const render = (type: AuthorizationRequestType, { granted, prompt }: { granted: boolean, prompt?: string }) => {
  dbMock.authorizationRequest.findUnique.mockResolvedValue({
    id: 'request-id', type, expiresAt: null,
    data: { scope: 'identify', prompt, ...(type !== 'FedCM' ? { redirect_uri: 'https://example.com/callback' } : {}) },
    client: { applicationId: 'app-id', application: { name: 'App', owner: { name: 'Owner' }}},
  } as never);
  dbMock.applicationGrant.findUnique.mockResolvedValue(granted ? { scope: ['identify'], accounts: [], sharedAccounts: [], emailId: null } as never : null);

  return AuthorizePage({ params: Promise.resolve({ id: 'request-id' }), searchParams: Promise.resolve({}) });
};

const types: AuthorizationRequestType[] = ['OAuth2', 'OAuth2_PAR', 'FedCM'];

describe('AuthorizePage', () => {
  beforeEach(() => {
    vi.mocked(authorizeInternal).mockReset();
    vi.mocked(getPendingInterstitial).mockReset();
  });

  it.each(types)('%s: shows skippable interstitials before the consent screen', async (type) => {
    await render(type, { granted: false });

    expect(getPendingInterstitial).toHaveBeenCalledWith('user-id', { blockingOnly: false });
    expect(authorizeInternal).not.toHaveBeenCalled();
  });

  it.each(types)('%s: only checks for blocking interstitials if everything is granted', async (type) => {
    await render(type, { granted: true });

    expect(getPendingInterstitial).toHaveBeenCalledWith('user-id', { blockingOnly: true });
    expect(authorizeInternal).toHaveBeenCalledOnce();
  });

  it.each(types)('%s: does not authorize while a blocking interstitial is pending', async (type) => {
    vi.mocked(getPendingInterstitial).mockResolvedValue({ type: 'ConfirmUsername', blocking: true } as never);
    await render(type, { granted: true });

    expect(authorizeInternal).not.toHaveBeenCalled();
  });

  it('shows skippable interstitials with prompt=consent', async () => {
    await render('OAuth2', { granted: true, prompt: 'consent' });

    expect(getPendingInterstitial).toHaveBeenCalledWith('user-id', { blockingOnly: false });
    expect(authorizeInternal).not.toHaveBeenCalled();
  });
});
