import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { Authorization } from '@gw2me/database';
import { fetchGw2Api } from '@/lib/gw2-api-request';
import { ApiErrorCode } from './api-error';
import { GET as getUser } from './user/route';
import { POST as postSettings } from './user/settings/route';
import { GET as getSubtoken } from './accounts/[id]/subtoken/route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

vi.mock('@/lib/gw2-api-request', () => ({ fetchGw2Api: vi.fn() }));

const authorization: Authorization = {
  id: 'id',
  clientId: 'client-id',
  applicationId: 'app-id',
  userId: 'user-id',
  token: 'token',
  type: 'AccessToken',
  scope: [Scope.Identify, Scope.GW2_Account],
  dpopJkt: '',
  codeChallenge: null,
  parentAuthorizationId: null,
  redirectUri: null,
  expiresAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  usedAt: null,
};

const request = (url: string, init: { method?: string, headers?: Record<string, string>, body?: string } = {}) =>
  new NextRequest(`https://gw2.me${url}`, { ...init, headers: { Authorization: 'Bearer token', ...init.headers }});

const subtokenContext = { params: Promise.resolve({ id: 'account-id' }) };

async function expectError(response: Response, status: number, error: ApiErrorCode, error_description?: string) {
  expect(response.status).toBe(status);
  expect(await response.json()).toStrictEqual({ error, error_description: error_description ?? expect.any(String) });
}

describe('API errors', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.authorization.findUnique.mockResolvedValue(authorization);
    dbMock.authorization.update.mockResolvedValue(authorization);
  });

  describe('/api/user', () => {
    it('returns not_found if the user does not exist', async () => {
      dbMock.user.findUnique.mockResolvedValue(null);
      await expectError(await getUser(request('/api/user'), {}), 404, ApiErrorCode.not_found, 'User not found');
    });

    it('returns not_found if the grant does not exist', async () => {
      dbMock.user.findUnique.mockResolvedValue({ id: 'user-id', name: 'user' } as never);
      dbMock.applicationGrant.findUnique.mockResolvedValue(null);
      await expectError(await getUser(request('/api/user'), {}), 404, ApiErrorCode.not_found, 'Application grant not found');
    });
  });

  describe('/api/user/settings', () => {
    const settings = (body: string, contentType = 'application/json') =>
      postSettings(request('/api/user/settings', { method: 'POST', headers: { 'Content-Type': contentType }, body }), {});

    it('returns invalid_request for wrong Content-Type', async () => {
      await expectError(await settings('{}', 'text/plain'), 400, ApiErrorCode.invalid_request, 'Expected `Content-Type: application/json`');
    });

    it('returns invalid_request for invalid JSON', async () => {
      await expectError(await settings('{'), 400, ApiErrorCode.invalid_request, 'Invalid JSON');
    });

    it('returns invalid_request for non-objects', async () => {
      await expectError(await settings('[]'), 400, ApiErrorCode.invalid_request, 'Only JSON objects are supported');
    });

    it('returns invalid_request for large settings', async () => {
      await expectError(await settings(JSON.stringify({ a: 'x'.repeat(10240) })), 400, ApiErrorCode.invalid_request, 'Max size for settings is 10kb');
    });

    it('accepts Content-Type with charset', async () => {
      dbMock.applicationGrant.findUnique.mockResolvedValue({ id: 'grant-id' } as never);
      const response = await settings('{}', 'application/json; charset=utf-8');
      expect(response.status).toBe(204);
    });

    it('returns not_found if the grant does not exist', async () => {
      dbMock.applicationGrant.findUnique.mockResolvedValue(null);
      await expectError(await settings('{}'), 404, ApiErrorCode.not_found, 'Application grant not found');
    });
  });

  describe('/api/accounts/:id/subtoken', () => {
    it('returns invalid_request for unauthorized permissions', async () => {
      await expectError(await getSubtoken(request('/api/accounts/account-id/subtoken?permissions=account,wallet'), subtokenContext), 400, ApiErrorCode.invalid_request, 'Invalid permissions: wallet');
    });

    it('returns not_found for unknown accounts', async () => {
      dbMock.account.findFirst.mockResolvedValue(null);
      await expectError(await getSubtoken(request('/api/accounts/account-id/subtoken'), subtokenContext), 404, ApiErrorCode.not_found, 'Account not found');
    });

    it('returns not_found if no API key has the requested permissions', async () => {
      dbMock.account.findFirst.mockResolvedValue({ apiTokens: [] } as never);
      await expectError(await getSubtoken(request('/api/accounts/account-id/subtoken'), subtokenContext), 404, ApiErrorCode.not_found, 'No API key with the requested permissions found for this account');
    });

    it('returns gw2_api_error if the GW2 API fails', async () => {
      dbMock.account.findFirst.mockResolvedValue({ apiTokens: [{ id: 'api-token', token: 'gw2-key' }] } as never);
      vi.mocked(fetchGw2Api).mockRejectedValue(new Error('GW2 API down'));

      await expectError(await getSubtoken(request('/api/accounts/account-id/subtoken'), subtokenContext), 502, ApiErrorCode.gw2_api_error);
    });
  });
});
