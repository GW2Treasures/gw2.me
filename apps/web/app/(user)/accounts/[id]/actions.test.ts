import { beforeAll, describe, expect, it, vi } from 'vitest';
import { dbMock } from '@/lib/database.mock';
import { shareAccount } from './actions';

vi.mock('@/lib/session', () => ({
  getSession: vi.fn(),
  getUser: vi.fn(() => Promise.resolve({ id: 'user-id', name: 'owner' })),
}));

vi.mock('@/lib/mail', () => ({ sendMail: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const share = () => {
  const formData = new FormData();
  formData.set('accountId', 'account-id');
  formData.set('gw2.me:share-username', 'friend');

  return shareAccount({}, formData);
};

describe('shareAccount', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  it('shares verified accounts', async () => {
    dbMock.account.findUnique.mockResolvedValue({ id: 'account-id', accountName: 'account.1234', verified: true, shares: [] } as never);
    dbMock.user.findUnique.mockResolvedValue({ id: 'friend-id', name: 'friend', defaultEmail: null } as never);

    await expect(share()).resolves.toHaveProperty('success');
    expect(dbMock.sharedAccount.create).toHaveBeenCalledWith({ data: { accountId: 'account-id', userId: 'friend-id', state: 'Pending' }});
  });

  it('rejects unverified accounts', async () => {
    dbMock.account.findUnique.mockResolvedValue({ id: 'account-id', accountName: 'account.1234', verified: false, shares: [] } as never);

    await expect(share()).resolves.toEqual({ error: expect.stringContaining('verify') });
    expect(dbMock.sharedAccount.create).not.toHaveBeenCalled();
  });
});
