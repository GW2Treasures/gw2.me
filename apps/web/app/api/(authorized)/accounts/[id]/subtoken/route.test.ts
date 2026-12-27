import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { fetchGw2Api } from '@/lib/gw2-api-request';
import { GET } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

vi.mock('@/lib/gw2-api-request', () => ({ fetchGw2Api: vi.fn() }));

describe('/api/accounts/:id/subtoken', () => {
  beforeEach(() => {
    vi.stubEnv('BASE_URL', 'https://gw2.me');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01T12:00:00.000Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('creates subtokens valid for 15 minutes and returns expiresAt as ISO 8601', async () => {
    dbMock.authorization.findUnique.mockResolvedValue({
      id: 'id',
      applicationId: 'app-id',
      userId: 'user-id',
      type: 'AccessToken',
      scope: [Scope.GW2_Account],
      dpopJkt: '',
      expiresAt: null,
    } as never);
    dbMock.authorization.update.mockResolvedValue({} as never);
    dbMock.account.findFirst.mockResolvedValue({ apiTokens: [{ id: 'api-token', token: 'gw2-key' }] } as never);
    vi.mocked(fetchGw2Api).mockResolvedValue({ subtoken: 'subtoken' } as never);

    const response = await GET(
      new NextRequest('https://gw2.me/api/accounts/account-id/subtoken', { headers: { Authorization: 'Bearer token' }}),
      { params: Promise.resolve({ id: 'account-id' }) }
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ subtoken: 'subtoken', expiresAt: '2026-01-01T12:15:00.000Z' });
    expect(fetchGw2Api).toHaveBeenCalledWith('/v2/createsubtoken?expire=2026-01-01T12:15:00.000Z&permissions=account', { accessToken: 'gw2-key' });
  });
});
