import { describe, expect, it, beforeEach, beforeAll } from 'vitest';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { getRequestAuthorization, RequestAuthorization } from './auth';
import { dbMock } from '@/lib/database.mock';
import { Client, ClientSecret, ClientType } from '@gw2me/database';
import { generateClientSecretAndHash } from '@/lib/token';

const client: Client & { secrets: ClientSecret[] } = {
  id: 'test',
  name: 'test',
  applicationId: 'app-id',
  callbackUrls: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  type: 'Public',
  secrets: [],
};

describe('OAuth2 request authorization', () => {
  describe('public client', () => {
    beforeEach(() => {
      dbMock.client.findUnique.mockResolvedValue(client);
    });

    it('works', () =>
      expect(getRequestAuthorization(new Headers(), { client_id: client.id })).resolves.toStrictEqual({ method: 'none', client_id: 'test', client } satisfies RequestAuthorization));

    it('throws if client_secret_basic is used', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: `Basic ${btoa(`${client.id}:xxx`)}` }), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Invalid authorization provided for public client'));

    it('throws if client_secret_post is used', () =>
      expect(getRequestAuthorization(new Headers(), { client_id: client.id, client_secret: 'something' }))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Invalid authorization provided for public client'));
  });

  describe('confidential client', () => {
    let secret: Awaited<ReturnType<typeof generateClientSecretAndHash>>;
    let confidentialClient: typeof client;

    // generate confidential client
    beforeAll(async () => {
      secret = await generateClientSecretAndHash();
      confidentialClient = { ...client, type: ClientType.Confidential, secrets: [{ secret: secret.hashed } as ClientSecret] };
    });

    beforeEach(() => {
      dbMock.client.findUnique.mockResolvedValue(confidentialClient);
    });

    it('throws if no authentication was provided', () =>
      expect(getRequestAuthorization(new Headers(), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'No client_id or authorization provided'));

    it('throws if non basic auth header was provided', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: 'Bearer foo' }), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Only "Basic" authorization is supported using the Authorization header'));

    it('throws if malformed basic auth header was provided', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: 'Basic !"§$' }), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Invalid basic authorization header'));

    it('supports client_secret_basic', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: `Basic ${btoa(`${client.id}:${secret.raw}`)}` }), {}))
        .resolves.toStrictEqual({ method: 'client_secret_basic', client_id: 'test', client_secret: secret.raw, client: confidentialClient } satisfies RequestAuthorization));

    it('form-urlencoded-decodes client_secret_basic credentials (RFC 6749 §2.3.1)', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: `Basic ${btoa(`te%73t+id:${secret.raw}`)}` }), {}))
        .resolves.toMatchObject({ method: 'client_secret_basic', client_id: 'test id', client_secret: secret.raw }));

    it('accepts the Basic scheme case-insensitively', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: `basic ${btoa(`${client.id}:${secret.raw}`)}` }), {}))
        .resolves.toMatchObject({ method: 'client_secret_basic', client_id: 'test' }));

    it('only splits client_secret_basic credentials at the first colon', () => {
      // the secret includes the colon and therefore doesn't match
      dbMock.client.findUnique.mockResolvedValue(confidentialClient);
      return expect(getRequestAuthorization(new Headers({ Authorization: `Basic ${btoa(`${client.id}:${secret.raw}:extra`)}` }), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Invalid client_secret');
    });

    it('throws for invalid percent encoding in client_secret_basic', () =>
      expect(getRequestAuthorization(new Headers({ Authorization: `Basic ${btoa(`te%ZZst:${secret.raw}`)}` }), {}))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_client, 'Invalid basic authorization header'));

    it('supports client_secret_post', () =>
      expect(getRequestAuthorization(new Headers(), { client_id: confidentialClient.id, client_secret: secret.raw }))
        .resolves.toStrictEqual({ method: 'client_secret_post', client_id: 'test', client_secret: secret.raw, client: confidentialClient } satisfies RequestAuthorization));
  });
});
