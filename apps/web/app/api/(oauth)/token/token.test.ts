import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';
import { assertPKCECodeChallenge, handleTokenRequest } from './token';
import { dbMock } from '@/lib/database.mock';
import { Account, Authorization, Client, Prisma } from '@gw2me/database';
import { expiresAt } from '@/lib/date';
import { Scope } from '@gw2me/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OAuth2RequestHandlerProps } from '../request';
import { calculateJwkThumbprint, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createHash, randomUUID } from 'node:crypto';

type MockAuthorization = Authorization & { accounts: Pick<Account, 'id'>[] };

const mockAuthorization: MockAuthorization = {
  id: 'id',
  clientId: 'client-id',
  applicationId: 'app-id',
  codeChallenge: null,
  parentAuthorizationId: null,
  dpopJkt: '',
  expiresAt: expiresAt(60),
  redirectUri: '/redirect',
  createdAt: new Date(),
  scope: [Scope.Identify],
  token: 'token',
  type: 'Code',
  updatedAt: new Date(),
  usedAt: null,
  userId: 'user-id',
  accounts: [],
};

const client: Client = {
  id: 'test',
  name: 'test',
  applicationId: 'app-id',
  callbackUrls: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  type: 'Public',
};

const request = (params: Record<string, string>): OAuth2RequestHandlerProps => ({
  headers: new Headers(),
  url: new URL('https://gw2.me/api/token'),
  params: { client_id: client.id, ...params },
  requestAuthorization: { method: 'none', client, client_id: client.id }
});

describe('/api/token', () => {
  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue(client);
    dbMock.authorization.updateMany.mockResolvedValue({ count: 1 });
    dbMock.authorization.create.mockImplementation((({ data }: Prisma.AuthorizationCreateArgs) => Promise.resolve({ ...data, id: `${data.type}-id` })) as never);
  });

  const confidentialRequest = (params: Record<string, string>, headers?: HeadersInit): OAuth2RequestHandlerProps => ({
    headers: new Headers(headers),
    url: new URL('https://gw2.me/api/token'),
    params: { client_id: client.id, ...params },
    requestAuthorization: { method: 'client_secret_basic', client: { ...client, type: 'Confidential' }, client_secret: 'client_secret', client_id: client.id }
  });

  const createdAuthorizations = () => dbMock.authorization.create.mock.calls.map(([{ data }]) => data);

  describe('errors', () => {
    it('Missing client_id', () => expect(handleTokenRequest(request({ client_id: '', grant_type: 'authorization_code' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'Missing client_id'));

    it('Missing grant_type', () => expect(handleTokenRequest(request({}))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'Missing grant_type'));
    it('Invalid grant_type', () => expect(handleTokenRequest(request({ grant_type: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.unsupported_grant_type, 'Invalid grant_type'));

    describe('authorization_code', () => {
      it('Missing code', () => expect(handleTokenRequest(request({ grant_type: 'authorization_code' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'Missing code'));
      it('Missing redirect_uri', () => expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'Missing redirect_uri'));

      it('Wrong code', async () => {
        dbMock.authorization.findUnique.mockResolvedValue(null);
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid code');
      });

      it('Expired code', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, expiresAt: new Date(0) });
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code expired');
      });

      it('Invalid redirect_uri', async () => {
        dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/wrong' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid redirect_url');
      });

      it('Only accepts redirect_uri fed-cm for FedCM codes', async () => {
        dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: 'fed-cm' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid redirect_url');
      });

      it('Rejects code without redirect_uri', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, redirectUri: null });
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid redirect_url');
      });

      it('Requires code_verifier', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, codeChallenge: 'challenge' });
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code_verifier missing');
      });
    });

    describe('refresh_token', () => {
      it('Public client with unbound refresh_token', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken' });
        await expect(handleTokenRequest(request({ grant_type: 'refresh_token', refresh_token: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'refresh_token is not DPoP-bound');
        expect(dbMock.authorization.create).not.toHaveBeenCalled();
      });

      it('Missing refresh_token', () => expect(handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'Missing refresh_token'));

      it('Wrong refresh_token', async () => {
        dbMock.authorization.findUnique.mockResolvedValue(null);
        await expect(handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid refresh_token');
      });

      it('Expired refresh_token', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken', expiresAt: new Date(0) });
        await expect(handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'refresh_token expired');
      });

      it('refresh_token revoked during the request', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken' });
        dbMock.authorization.updateMany.mockResolvedValue({ count: 0 });
        await expect(handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid refresh_token');
        expect(dbMock.authorization.create).not.toHaveBeenCalled();
      });
    });
  });

  describe('authorization_code', () => {
    it('returns access_token', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      const response = await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));
      expect(response.access_token).toBeDefined();
      expect(response.refresh_token).toBeUndefined();
    });

    it('only accepts codes issued to the client', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));
      expect(dbMock.authorization.findUnique).toHaveBeenCalledExactlyOnceWith({ where: { token: 'foo', type: 'Code', clientId: client.id }});
    });

    it.each(['fed-cm', '/anything'])('accepts redirect_uri %s for FedCM codes', async (redirect_uri) => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, redirectUri: FEDCM_REDIRECT_URI_MARKER });

      const response = await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri }));
      expect(response.access_token).toBeDefined();
    });

    it('returns refresh_token for confidential client', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      const response = await handleTokenRequest(confidentialRequest({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));
      expect(response.access_token).toBeDefined();
      expect(response.refresh_token).toBeDefined();
    });

    it('links the access token and the code to the refresh token', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      await handleTokenRequest(confidentialRequest({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));

      expect(createdAuthorizations()).toMatchObject([
        { type: 'RefreshToken' },
        { type: 'AccessToken', parentAuthorizationId: 'RefreshToken-id' }
      ]);
      expect(dbMock.authorization.update).toHaveBeenCalledWith({ where: { id: mockAuthorization.id }, data: { parentAuthorizationId: 'RefreshToken-id' }});
    });

    it('links the code to the access token for public clients', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));

      expect(createdAuthorizations()).toMatchObject([{ type: 'AccessToken', parentAuthorizationId: undefined }]);
      expect(dbMock.authorization.update).toHaveBeenCalledWith({ where: { id: mockAuthorization.id }, data: { parentAuthorizationId: 'AccessToken-id' }});
    });

    // RFC 6749 §4.1.2
    describe('code reuse', () => {
      beforeEach(() => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, usedAt: new Date(), expiresAt: new Date(0), codeChallenge: 'S256:w6uP8Tcg6K2QR905Rms8iXTlksL6OD1KOWBxTK7wxPI' });
        dbMock.authorization.updateMany.mockResolvedValue({ count: 0 });
      });

      it('revokes the issued tokens', async () => {
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect', code_verifier: 'foobar' })))
          .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code already used');

        expect(dbMock.authorization.create).not.toHaveBeenCalled();
        expect(dbMock.authorization.deleteMany).toHaveBeenCalledExactlyOnceWith({ where: { childAuthorizations: { some: { id: mockAuthorization.id }}}});
      });

      it('does not revoke tokens if the request is not valid', async () => {
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect', code_verifier: 'wrong' })))
          .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code challenge verification failed');

        expect(dbMock.authorization.deleteMany).not.toHaveBeenCalled();
      });
    });
  });

  describe('refresh_token', () => {
    it('only accepts refresh tokens issued to the client', async () => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken' });

      await handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'refresh' }));
      expect(dbMock.authorization.findUnique).toHaveBeenCalledExactlyOnceWith({ where: { token: 'refresh', type: 'RefreshToken', clientId: client.id }});
    });

    it('creates an additional access token and keeps the refresh token', async () => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, id: 'refresh-id', type: 'RefreshToken', token: 'refresh' });

      const response = await handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'refresh' }));

      expect(response).toMatchObject({ refresh_token: 'refresh', token_type: 'Bearer', scope: Scope.Identify });
      expect(createdAuthorizations()).toMatchObject([{ type: 'AccessToken', token: response.access_token, parentAuthorizationId: 'refresh-id' }]);
      expect(dbMock.authorization.updateMany).toHaveBeenCalledWith({ where: { id: 'refresh-id' }, data: { usedAt: expect.any(Date) }});
      expect(dbMock.applicationGrant.update).toHaveBeenCalledWith({
        where: { userId_applicationId: { userId: 'user-id', applicationId: 'app-id' }},
        data: { usedAt: expect.any(Date) }
      });
    });
  });

  describe('DPoP', () => {
    async function dpopKey() {
      const { publicKey, privateKey } = await generateKeyPair('ES256');
      const jwk = await exportJWK(publicKey);
      const jkt = await calculateJwkThumbprint(jwk, 'sha256');

      const proof = (claims: Record<string, unknown> = {}) => new SignJWT({ htm: 'POST', htu: 'https://gw2.me/api/token', jti: randomUUID(), ...claims })
        .setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk })
        .setIssuedAt()
        .sign(privateKey);

      return { jkt, proof };
    }

    const dpopRequest = (proof: string): OAuth2RequestHandlerProps => ({
      ...request({ grant_type: 'authorization_code', code: 'token', redirect_uri: '/redirect' }),
      headers: new Headers({ DPoP: proof }),
    });

    it('accepts proof without ath for DPoP bound code (RFC 9449)', async () => {
      const { jkt, proof } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, dpopJkt: jkt });

      const response = await handleTokenRequest(dpopRequest(await proof()));
      expect(response.token_type).toBe('DPoP');
    });

    it('rejects proof with ath (no access token is presented at the token endpoint)', async () => {
      const { jkt, proof } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, dpopJkt: jkt });

      const ath = createHash('sha256').update(mockAuthorization.token).digest('base64url');
      await expect(handleTokenRequest(dpopRequest(await proof({ ath }))))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'ath not allowed');
    });

    it('requires proof for DPoP bound code', async () => {
      const { jkt } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, dpopJkt: jkt });

      await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'token', redirect_uri: '/redirect' })))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'DPoP proof required');
    });

    it('rejects proof signed by a different key', async () => {
      const { jkt } = await dpopKey();
      const { proof } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, dpopJkt: jkt });

      await expect(handleTokenRequest(dpopRequest(await proof())))
        .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'DPoP public key mismatch');
    });

    it('returns DPoP-bound refresh_token for public client', async () => {
      const { jkt, proof } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      const response = await handleTokenRequest(dpopRequest(await proof()));

      expect(response).toMatchObject({ token_type: 'DPoP', refresh_token: expect.any(String) });
      expect(createdAuthorizations()).toMatchObject([
        { type: 'RefreshToken', dpopJkt: jkt },
        { type: 'AccessToken', dpopJkt: jkt, parentAuthorizationId: 'RefreshToken-id' }
      ]);
      // required to revoke the refresh token if the code is used again
      expect(dbMock.authorization.update).toHaveBeenCalledWith({ where: { id: mockAuthorization.id }, data: { parentAuthorizationId: 'RefreshToken-id' }});
    });

    it('does not bind refresh_token for confidential client', async () => {
      const { jkt, proof } = await dpopKey();
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);

      await handleTokenRequest(confidentialRequest({ grant_type: 'authorization_code', code: 'token', redirect_uri: '/redirect' }, { DPoP: await proof() }));

      expect(createdAuthorizations()).toMatchObject([
        { type: 'RefreshToken', dpopJkt: '' },
        { type: 'AccessToken', dpopJkt: jkt }
      ]);
    });

    describe('refresh_token of public client', () => {
      const refreshRequest = (proof?: string): OAuth2RequestHandlerProps => ({
        ...request({ grant_type: 'refresh_token', refresh_token: 'refresh' }),
        headers: new Headers(proof ? { DPoP: proof } : {}),
      });

      it('returns access token bound to the same key', async () => {
        const { jkt, proof } = await dpopKey();
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken', token: 'refresh', dpopJkt: jkt });

        const response = await handleTokenRequest(refreshRequest(await proof()));

        expect(response).toMatchObject({ token_type: 'DPoP', refresh_token: 'refresh' });
        expect(createdAuthorizations()).toMatchObject([{ type: 'AccessToken', dpopJkt: jkt }]);
      });

      it('requires proof', async () => {
        const { jkt } = await dpopKey();
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken', dpopJkt: jkt });

        await expect(handleTokenRequest(refreshRequest())).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'DPoP proof required');
        expect(dbMock.authorization.create).not.toHaveBeenCalled();
      });

      it('rejects proof signed by a different key', async () => {
        const { jkt } = await dpopKey();
        const { proof } = await dpopKey();
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken', dpopJkt: jkt });

        await expect(handleTokenRequest(refreshRequest(await proof()))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'DPoP public key mismatch');
        expect(dbMock.authorization.create).not.toHaveBeenCalled();
      });
    });
  });

  describe('cleanup', () => {
    beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-01-10T12:00:00.000Z'), toFake: ['Date'] }); });
    afterEach(() => { vi.useRealTimers(); });

    // used codes are kept for 1 day, so tokens can still be revoked if the code is used again
    const expectCleanup = () => expect(dbMock.authorization.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        OR: [
          { type: { not: 'Code' }, expiresAt: { lt: new Date('2026-01-10T12:00:00.000Z') }},
          { type: 'Code', expiresAt: { lt: new Date('2026-01-09T12:00:00.000Z') }},
        ]
      }
    });

    it('deletes expired authorizations after redeeming a code', async () => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, expiresAt: null });
      await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));
      await vi.waitFor(expectCleanup);
    });

    it('deletes expired authorizations after a refresh', async () => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, type: 'RefreshToken', expiresAt: null });
      await handleTokenRequest(confidentialRequest({ grant_type: 'refresh_token', refresh_token: 'foo' }));
      await vi.waitFor(expectCleanup);
    });
  });

  describe('PKCE challenge', () => {
    it('no challenge', () => expect(() => assertPKCECodeChallenge(null, undefined)).not.toThrow());
    it('verifier without challenge', () => expect(() => assertPKCECodeChallenge(null, 'foobar')).toThrowOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code_verifier provided, but authorization request did not include code_challenge'));
    it('missing verifier', () => expect(() => assertPKCECodeChallenge('S256:challenge', undefined)).toThrowOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code_verifier missing'));
    it('unknown method', () => expect(() => assertPKCECodeChallenge('foo:challenge', 'bar')).toThrowOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Unsupported code challenge'));
    it('wrong verifier', () => expect(() => assertPKCECodeChallenge('S256:challenge', 'wrong')).toThrowOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code challenge verification failed'));
    it('success', () => expect(() => assertPKCECodeChallenge('S256:w6uP8Tcg6K2QR905Rms8iXTlksL6OD1KOWBxTK7wxPI', 'foobar')).not.toThrow());
  });
});
