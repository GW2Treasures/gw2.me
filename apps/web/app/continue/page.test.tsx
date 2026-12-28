import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { getPendingInterstitial } from '@/lib/interstitials';
import { getSession } from '@/lib/session';
import ContinuePage from './page';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/interstitials', () => ({ getPendingInterstitial: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect'); }) }));
vi.mock('@/app/logout/action', () => ({ logout: vi.fn() }));
vi.mock('@/components/Interstitial/Interstitial', () => ({ Interstitial: () => null, interstitials: { ConfirmUsername: { title: '' }}}));

const render = (returnTo?: string | string[]) => ContinuePage({ params: Promise.resolve({}), searchParams: Promise.resolve({ returnTo }) });

describe('ContinuePage', () => {
  beforeEach(() => {
    vi.mocked(redirect).mockClear();
    vi.mocked(getPendingInterstitial).mockReset();
    vi.mocked(getSession).mockResolvedValue({ id: 'session-id', userId: 'user-id', userName: 'User', providerType: null, providerAccountId: null });
  });

  it.each([
    [undefined, '/profile'],
    ['/accounts?a=b', '/accounts?a=b'],
    ['https://evil.example/', '/profile'],
    ['//evil.example', '/profile'],
    ['/continue', '/profile'],
    ['/continue?returnTo=/continue', '/profile'],
    [['/accounts', '/applications'], '/profile'],
  ])('redirects returnTo=%j to %s if nothing is pending', async (returnTo, expected) => {
    await expect(render(returnTo)).rejects.toThrow('redirect');
    expect(redirect).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it('redirects to the login without a session', async () => {
    vi.mocked(getSession).mockResolvedValue(undefined);

    await expect(render('/accounts')).rejects.toThrow('redirect');
    expect(redirect).toHaveBeenCalledExactlyOnceWith('/login?returnTo=%2Faccounts');
    expect(getPendingInterstitial).not.toHaveBeenCalled();
  });

  it('renders pending interstitials', async () => {
    vi.mocked(getPendingInterstitial).mockResolvedValue({ type: 'ConfirmUsername', blocking: true } as never);

    await expect(render('/accounts')).resolves.toBeDefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it.each([
    ['/accounts', false],
    ['/fed-cm/login', true],
  ])('returnTo=%s only shows blocking interstitials: %s', async (returnTo, blockingOnly) => {
    await expect(render(returnTo)).rejects.toThrow('redirect');
    expect(getPendingInterstitial).toHaveBeenCalledWith('user-id', { blockingOnly });
  });
});
