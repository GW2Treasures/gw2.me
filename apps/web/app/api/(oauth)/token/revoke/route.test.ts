import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbMock } from '@/lib/database.mock';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { Client, ClientType } from '@gw2me/database';
import { POST } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn((cb) => cb()),
}));

const client: Client = {
  id: 'test',
  name: 'test',
  applicationId: 'app-id',
  callbackUrls: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  type: ClientType.Public,
};

const request = (params: Record<string, string>) => new NextRequest('https://gw2.me/api/token/revoke', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ client_id: client.id, ...params }),
});

describe('/api/token/revoke', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue(client);
  });

  it('revokes the token of the client', async () => {
    dbMock.authorization.deleteMany.mockResolvedValue({ count: 1 });
    const response = await POST(request({ token: 'token' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({});
    expect(dbMock.authorization.deleteMany).toHaveBeenCalledWith({ where: { token: 'token', type: { in: ['AccessToken', 'RefreshToken'] }, clientId: client.id }});
  });

  // RFC 7009 §2.2: revocation is idempotent
  it('returns 200 for unknown or already revoked tokens', async () => {
    dbMock.authorization.deleteMany.mockResolvedValue({ count: 0 });
    const response = await POST(request({ token: 'unknown' }));

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({});
  });

  it('returns 400 if token is missing', async () => {
    const response = await POST(request({}));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_request });
  });
});
