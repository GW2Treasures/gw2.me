import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { authorizeInternal } from './actions';

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(() => Promise.resolve({ id: 'session-id', userId: 'user-id' })),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

const authorizationRequest = (scope: string, include_granted_scopes?: 'true') => ({
  id: 'request-id',
  type: 'OAuth2',
  state: 'Pending',
  clientId: 'client-id',
  client: { applicationId: 'app-id' },
  data: { scope, include_granted_scopes, redirect_uri: 'https://example.com/callback', response_type: 'code', client_id: 'client-id' },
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
});
