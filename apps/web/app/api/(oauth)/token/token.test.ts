import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';
import { assertPKCECodeChallenge, handleTokenRequest } from './token';
import { dbMock } from '@/lib/database.mock';
import { Account, Authorization, Client } from '@gw2me/database';
import { expiresAt } from '@/lib/date';
import { Scope } from '@gw2me/client';
import { describe, expect, it, beforeEach } from 'vitest';
import { OAuth2RequestHandlerProps } from '../request';
import { calculateJwkThumbprint, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createHash, randomUUID } from 'node:crypto';

type MockAuthorization = Authorization & { accounts: Pick<Account, 'id'>[] };

const mockAuthorization: MockAuthorization = {
  id: 'id',
  clientId: 'client-id',
  applicationId: 'app-id',
  codeChallenge: null,
  dpopJkt: '',
  expiresAt: expiresAt(60),
  redirectUri: '/redirect',
  createdAt: new Date(),
  scope: [Scope.Identify],
  token: 'token',
  type: 'Code',
  updatedAt: new Date(),
  usedAt: new Date(),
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
  });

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

      it('Rejects code without redirect_uri', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, redirectUri: null });
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'Invalid redirect_url');
      });

      it('Requires code_verifier', async () => {
        dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, codeChallenge: 'challenge' });
        await expect(handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_grant, 'code_verifier missing');
      });
    });

    describe.skip('refresh_token', () => {
      // TODO: add refresh token tests
    });
  });

  describe('authorization_code', () => {
    it('returns access_token', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);
      dbMock.authorization.upsert.mockResolvedValue({ token: 'token' } as MockAuthorization);

      const response = await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' }));
      expect(response.access_token).toBeDefined();
      expect(response.refresh_token).toBeUndefined();
    });

    it('skips redirect_uri check for FedCM codes', async () => {
      dbMock.authorization.findUnique.mockResolvedValue({ ...mockAuthorization, redirectUri: FEDCM_REDIRECT_URI_MARKER });
      dbMock.authorization.upsert.mockResolvedValue({ token: 'token' } as MockAuthorization);

      const response = await handleTokenRequest(request({ grant_type: 'authorization_code', code: 'foo', redirect_uri: '/anything' }));
      expect(response.access_token).toBeDefined();
    });

    it('returns refresh_token for confidential client', async () => {
      dbMock.authorization.findUnique.mockResolvedValue(mockAuthorization);
      dbMock.authorization.upsert.mockResolvedValue({ token: 'token' } as MockAuthorization);

      const confidentialClient: Client = { ...client, type: 'Confidential' };

      const response = await handleTokenRequest({
        headers: new Headers(),
        url: new URL('https://gw2.me/api/token'),
        params: { client_id: confidentialClient.id, grant_type: 'authorization_code', code: 'foo', redirect_uri: '/redirect' },
        requestAuthorization: { method: 'client_secret_basic', client: confidentialClient, client_secret: 'client_secret', client_id: confidentialClient.id }
      });
      expect(response.access_token).toBeDefined();
      expect(response.refresh_token).toBeDefined();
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
      dbMock.authorization.upsert.mockResolvedValue({ token: 'token' } as MockAuthorization);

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
