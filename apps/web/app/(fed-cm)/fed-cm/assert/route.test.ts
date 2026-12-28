import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';
import { getPendingInterstitial } from '@/lib/interstitials';
import { POST } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(() => Promise.resolve({ id: 'session-id', userId: 'user-id' })),
  getUser: vi.fn(() => Promise.resolve({ id: 'user-id', name: 'user', defaultEmail: null })),
}));

vi.mock('@/lib/interstitials', () => ({ getPendingInterstitial: vi.fn() }));

const pkce = { code_challenge: 'challenge', code_challenge_method: 'S256' };

const request = (params: Record<string, unknown>) => {
  const body = new FormData();
  body.set('client_id', 'client-id');
  body.set('account_id', 'user-id');
  body.set('params', JSON.stringify({ ...pkce, ...params }));

  return new NextRequest('https://gw2.me/fed-cm/assert', {
    method: 'POST',
    headers: { 'Sec-Fetch-Dest': 'webidentity', 'Origin': 'https://example.com' },
    body,
  });
};

describe('/fed-cm/assert', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue({ id: 'client-id', applicationId: 'app-id', callbackUrls: ['https://example.com/callback'] } as never);
    dbMock.applicationGrant.findUnique.mockResolvedValue(null);
    dbMock.authorization.create.mockResolvedValue({ token: 'code' } as never);
  });

  it('rejects unknown scopes', async () => {
    const response = await POST(request({ scope: `${Scope.Identify} foo` }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_scope' }});
    expect(dbMock.authorizationRequest.create).not.toHaveBeenCalled();
    expect(dbMock.applicationGrant.upsert).not.toHaveBeenCalled();
  });

  it('rejects empty scopes from repeated spaces', async () => {
    const response = await POST(request({ scope: `${Scope.Identify}  ${Scope.Email}` }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_scope' }});
  });

  it.each([
    ['scope', 123],
    ['code_challenge', 123],
    ['include_granted_scopes', 'yes'],
  ])('rejects invalid `%s` param', async (name, value) => {
    const response = await POST(request({ [name]: value }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'invalid_request', error: `invalid_request (Invalid \`${name}\` param)` }});
  });

  it('ignores unknown scopes stored on the application grant', async () => {
    dbMock.applicationGrant.findUnique.mockResolvedValue({ scope: [Scope.Identify, 'foo'], emailId: null, accounts: [] } as never);

    const response = await POST(request({ scope: Scope.Identify }));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ token: 'code' });
    expect(dbMock.applicationGrant.upsert.mock.calls[0][0].update.scope).toStrictEqual([Scope.Identify]);
    expect(dbMock.authorization.create.mock.calls[0][0].data.scope).toStrictEqual([Scope.Identify]);
  });

  it('returns `continue_on` while a blocking interstitial is pending', async () => {
    dbMock.applicationGrant.findUnique.mockResolvedValue({ scope: [Scope.Identify], emailId: null, accounts: [] } as never);
    dbMock.authorizationRequest.create.mockResolvedValue({ id: 'request-id' } as never);
    vi.mocked(getPendingInterstitial).mockResolvedValueOnce({ type: 'ConfirmUsername', blocking: true } as never);

    const response = await POST(request({ scope: Scope.Identify }));

    // skippable interstitials are ignored
    expect(getPendingInterstitial).toHaveBeenLastCalledWith('user-id', { blockingOnly: true });
    expect(await response.json()).toStrictEqual({ continue_on: 'https://gw2.me/authorize/request-id' });
    expect(dbMock.authorization.create).not.toHaveBeenCalled();
  });

  it('stores the FedCM marker as redirect_uri of the code', async () => {
    dbMock.applicationGrant.findUnique.mockResolvedValue({ scope: [Scope.Identify], emailId: null, accounts: [] } as never);

    const response = await POST(request({ scope: Scope.Identify }));

    expect(response.status).toBe(200);
    expect(dbMock.authorization.create.mock.calls[0][0].data.redirectUri).toBe(FEDCM_REDIRECT_URI_MARKER);
  });
});
