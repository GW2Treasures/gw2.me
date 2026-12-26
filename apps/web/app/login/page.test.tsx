import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import LoginPage from './page';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect'); }) }));
vi.mock('./form', () => ({ LoginForm: () => null }));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(getSession).mockResolvedValue({ id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null });
  });

  it.each([
    [undefined, '/profile'],
    ['/accounts?a=b', '/accounts?a=b'],
    ['https://example.com/', '/profile'],
    ['//example.com', '/profile'],
    [['/accounts', '/applications'], '/profile'],
  ])('redirects logged in users with returnTo=%j to %s', async (returnTo, expected) => {
    await expect(LoginPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ returnTo }) })).rejects.toThrow('redirect');
    expect(redirect).toHaveBeenLastCalledWith(expected);
  });
});
