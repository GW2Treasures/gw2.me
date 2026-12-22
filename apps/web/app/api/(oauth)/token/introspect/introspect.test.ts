import { beforeAll, describe, expect, it, vi } from 'vitest';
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

const request = (params: Record<string, string>) => new NextRequest('https://gw2.me/api/token/introspect', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(params),
});

describe('/api/token/introspect', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  it('requires client authentication', async () => {
    dbMock.client.findUnique.mockResolvedValue(client);
    const response = await POST(request({ client_id: client.id, token: 'token' }));

    expect(response.status).toBe(401);
    expect(response.headers.get('WWW-Authenticate')).toMatch(/^Basic /);
    expect(await response.json()).toMatchObject({ error: OAuth2ErrorCode.invalid_client, error_description: 'Client authentication required' });
    expect(dbMock.authorization.findFirst).not.toHaveBeenCalled();
  });
});
