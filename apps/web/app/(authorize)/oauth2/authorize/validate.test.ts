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
});
