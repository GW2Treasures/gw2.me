import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Scope } from '@gw2me/client';
import { GET } from './route';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
}));

describe('/.well-known/oauth-protected-resource', () => {
  beforeAll(() => { vi.stubEnv('BASE_URL', 'https://gw2.me'); });

  it('returns the protected resource metadata', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      resource: 'https://gw2.me',
      resource_name: 'gw2.me',
      resource_documentation: 'https://gw2.me/dev/docs',
      authorization_servers: ['https://gw2.me'],
      scopes_supported: Object.values(Scope),
      bearer_methods_supported: ['header'],
      dpop_signing_alg_values_supported: ['ES256'],
      dpop_bound_access_tokens_required: false,
    });
  });
});
