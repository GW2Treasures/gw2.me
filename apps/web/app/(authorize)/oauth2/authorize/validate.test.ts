import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { dbMock } from '@/lib/database.mock';
import { Scope } from '@gw2me/client';
import { validateRequest } from './validate';

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => { throw new Error(`REDIRECT ${url}`); }),
}));

const request = (scope: string) => ({
  client_id: 'client-id',
  redirect_uri: 'https://example.com/callback',
  response_type: 'code',
  scope,
  code_challenge: 'challenge',
  code_challenge_method: 'S256',
});

describe('validateRequest', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue({ type: 'Public', callbackUrls: ['https://example.com/callback'], application: {}} as never);
  });

  it('accepts valid scopes', async () => {
    await expect(validateRequest(request(`${Scope.Identify} ${Scope.Email}`), false)).resolves.toMatchObject({ error: undefined });
  });

  it.each([
    ['double encoded space', `${Scope.Identify}%20${Scope.Email}`],
    ['double encoded colon', 'gw2%3Aaccount'],
    ['invalid percent encoding', `${Scope.Identify}%`],
  ])('rejects %s', async (_, scope) => {
    await expect(validateRequest(request(scope), false)).rejects.toThrow(/REDIRECT .*error=invalid_scope/);
    expect(redirect).toHaveBeenCalledOnce();
  });

  it.each(['Public', 'Confidential'])('does not redirect to unregistered redirect_uri for %s clients', async (type) => {
    dbMock.client.findUnique.mockResolvedValue({ type, callbackUrls: ['https://example.com/callback'], application: {}} as never);

    const { error } = await validateRequest({ ...request('foo'), redirect_uri: 'https://example.com/other' }, false);

    expect(error?.description).toBe('unregistered redirect_uri');
    expect(redirect).not.toHaveBeenCalled();
  });

  it('rejects registered redirect_uri that is not allowed', async () => {
    dbMock.client.findUnique.mockResolvedValue({ type: 'Public', callbackUrls: ['http://example.com/callback'], application: {}} as never);

    const { error } = await validateRequest({ ...request(Scope.Identify), redirect_uri: 'http://example.com/callback' }, false);

    expect(error?.description).toBe('redirect_uri must use https');
  });
});
