import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { AuthorizationRequestType } from '@gw2me/database';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';
import { getPendingInterstitial } from '@/lib/interstitials';
import { redirect } from 'next/navigation';
import { authorizeInternal } from './actions';

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(() => Promise.resolve({ id: 'session-id', userId: 'user-id' })),
}));

vi.mock('@/lib/interstitials', () => ({ getPendingInterstitial: vi.fn() }));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

const authorizationRequest = (scope: string, include_granted_scopes?: 'true', type: AuthorizationRequestType = 'OAuth2') => ({
  id: 'request-id',
  type,
  state: 'Pending',
  clientId: 'client-id',
  client: { applicationId: 'app-id' },
  data: {
    scope,
    include_granted_scopes,
    response_type: 'code',
    client_id: 'client-id',
    // FedCM requests have no redirect_uri
    ...(type !== 'FedCM' ? { redirect_uri: 'https://example.com/callback' } : {}),
  },
});

describe('authorizeInternal', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.account.count.mockResolvedValue(1);
    dbMock.userEmail.count.mockResolvedValue(1);
    dbMock.authorization.create.mockResolvedValue({ token: 'code' } as never);
  });

  /** returns the scopes stored in the application grant and the authorization */
  function storedScopes() {
    const grantScopes = dbMock.applicationGrant.upsert.mock.calls[0][0].create.scope;
    const authorizationScopes = dbMock.authorization.create.mock.calls[0][0].data.scope;

    expect(grantScopes).toStrictEqual(authorizationScopes);
    return grantScopes;
  }

  it('adds the implied `accounts` scope for gw2 scopes', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(`${Scope.Identify} ${Scope.GW2_Account}`) as never);

    await authorizeInternal('request-id', ['account-id'], [], undefined);

    expect(storedScopes()).toStrictEqual([Scope.Identify, Scope.GW2_Account, Scope.Accounts]);
  });

  it('adds the implied `accounts` scope for previously granted scopes', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Identify, 'true') as never);
    dbMock.applicationGrant.findUnique.mockResolvedValue({ scope: [Scope.Accounts_DisplayName] } as never);

    await authorizeInternal('request-id', ['account-id'], [], undefined);

    expect(storedScopes()).toStrictEqual([Scope.Identify, Scope.Accounts_DisplayName, Scope.Accounts]);
  });

  it('updates the selected accounts', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Accounts) as never);

    await authorizeInternal('request-id', ['account-id'], [], undefined);

    expect(dbMock.applicationGrant.upsert.mock.calls[0][0].update).toMatchObject({ accounts: { set: [{ id: 'account-id' }] }, sharedAccounts: { set: [] }});
  });

  it('keeps the selected accounts if `accounts` is not requested', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(`${Scope.Identify} ${Scope.Email}`) as never);

    await authorizeInternal('request-id', [], [], 'email-id');

    const { update } = dbMock.applicationGrant.upsert.mock.calls[0][0];
    expect(update).not.toHaveProperty('accounts');
    expect(update).not.toHaveProperty('sharedAccounts');
  });

  it('rejects unknown scopes', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(`${Scope.Identify} foo`) as never);

    await expect(authorizeInternal('request-id', [], [], undefined)).resolves.toStrictEqual({ error: 'Invalid scope' });
    expect(dbMock.applicationGrant.upsert).not.toHaveBeenCalled();
    expect(dbMock.authorization.create).not.toHaveBeenCalled();
  });

  it('ignores unknown previously granted scopes', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Identify, 'true') as never);
    dbMock.applicationGrant.findUnique.mockResolvedValue({ scope: [Scope.Email, 'foo'] } as never);

    await authorizeInternal('request-id', [], [], 'email-id');

    expect(storedScopes()).toStrictEqual([Scope.Identify, Scope.Email]);
  });

  it('does not decode scopes again', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(encodeURIComponent(`${Scope.Identify} ${Scope.GW2_Account}`)) as never);

    await expect(authorizeInternal('request-id', ['account-id'], [], undefined)).resolves.toStrictEqual({ error: 'Invalid scope' });
  });

  it('does not add `accounts` without gw2 or accounts sub scopes', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Identify) as never);

    await authorizeInternal('request-id', [], [], undefined);

    expect(storedScopes()).toStrictEqual([Scope.Identify]);
  });

  it.each([
    ['OAuth2', 'https://example.com/callback'],
    ['OAuth2_PAR', 'https://example.com/callback'],
    ['FedCM', FEDCM_REDIRECT_URI_MARKER],
  ] as const)('binds %s codes to the redirect_uri', async (type, redirectUri) => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Identify, undefined, type) as never);

    await authorizeInternal('request-id', [], [], undefined);

    expect(dbMock.authorization.create.mock.calls[0][0].data.redirectUri).toBe(redirectUri);
  });

  it('does not issue a code while a blocking interstitial is pending', async () => {
    dbMock.authorizationRequest.findUnique.mockResolvedValue(authorizationRequest(Scope.Identify) as never);
    vi.mocked(getPendingInterstitial).mockResolvedValueOnce({ type: 'ConfirmUsername', blocking: true } as never);

    await authorizeInternal('request-id', [], [], undefined);

    expect(getPendingInterstitial).toHaveBeenLastCalledWith('user-id', { blockingOnly: true });
    expect(redirect).toHaveBeenLastCalledWith('/authorize/request-id');
    expect(dbMock.applicationGrant.upsert).not.toHaveBeenCalled();
    expect(dbMock.authorization.create).not.toHaveBeenCalled();
  });

  it('only loads requests that are not expired at the time of the call', async () => {
    const now = new Date(Date.now() + 2 * 60 * 60 * 1000);
    vi.useFakeTimers({ now, toFake: ['Date'] });

    dbMock.authorizationRequest.findUnique.mockResolvedValue(null);
    await expect(authorizeInternal('request-id', [], [], undefined)).resolves.toStrictEqual({ error: 'Authorization request not found' });

    expect(dbMock.authorizationRequest.findUnique.mock.calls[0][0].where).toMatchObject({ OR: [{ expiresAt: { gte: now }}, { expiresAt: null }] });
    vi.useRealTimers();
  });
});
