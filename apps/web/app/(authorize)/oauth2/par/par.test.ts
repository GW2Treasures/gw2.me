import { describe, expect, it, beforeEach, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { randomUUID } from 'node:crypto';
import { dbMock } from '@/lib/database.mock';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { Client, ClientType } from '@gw2me/database';
import { Scope } from '@gw2me/client';
import { OAuth2RequestHandlerProps } from '@/app/api/(oauth)/request';
import { handleParRequest } from './par';

vi.mock('@/lib/session', () => ({ getSession: vi.fn(() => Promise.resolve(undefined)) }));

const client: Client = {
  id: 'test',
  name: 'test',
  applicationId: 'app-id',
  callbackUrls: ['https://example.com/callback'],
  createdAt: new Date(),
  updatedAt: new Date(),
  type: ClientType.Public,
};

const validParams = {
  client_id: client.id,
  redirect_uri: 'https://example.com/callback',
  response_type: 'code',
  scope: Scope.Identify,
  code_challenge: 'challenge',
  code_challenge_method: 'S256',
};

const request = (params: Record<string, string | undefined>): OAuth2RequestHandlerProps => ({
  headers: new Headers(),
  url: new URL('https://gw2.me/oauth2/par'),
  params: { ...validParams, ...params },
  requestAuthorization: { method: 'none', client, client_id: client.id },
});

describe('PAR', () => {
  beforeEach(() => {
    // `findUnique` is called with a `select`, so the mock returns more fields than needed
    dbMock.client.findUnique.mockResolvedValue({ ...client, application: {}} as never);
  });

  // these errors happen after client_id and redirect_uri are verified, where the authorize endpoint would redirect
  it('returns invalid_scope for unknown scopes', () =>
    expect(handleParRequest(request({ scope: 'foo' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_scope));

  it('returns unsupported_response_type for unknown response_type', () =>
    expect(handleParRequest(request({ response_type: 'token' }))).rejects.toBeOAuth2Error(OAuth2ErrorCode.unsupported_response_type));

  it('returns invalid_request if PKCE is missing for public clients', () =>
    expect(handleParRequest(request({ code_challenge: undefined, code_challenge_method: undefined })))
      .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'PKCE is required for public clients'));

  it('returns invalid_request for unregistered redirect_uri', () =>
    expect(handleParRequest(request({ redirect_uri: 'https://evil.example/callback' })))
      .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, 'unregistered redirect_uri'));
});

describe('PAR redirect_uri of confidential clients', () => {
  const confidentialClient: Client = { ...client, type: ClientType.Confidential, callbackUrls: ['com.example.app:/callback'] };

  const confidentialRequest = (redirect_uri: string): OAuth2RequestHandlerProps => ({
    ...request({ redirect_uri }),
    requestAuthorization: { method: 'client_secret_post', client: confidentialClient, client_id: client.id, client_secret: 'secret' },
  });

  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue({ ...confidentialClient, application: {}} as never);
    dbMock.authorizationRequest.create.mockResolvedValue({ id: 'request-id', type: 'OAuth2_PAR' } as never);
  });

  it.each([
    'https://unregistered.example/callback?foo=bar',
    'http://localhost:4001/callback',
    'com.example.app:/callback',
  ])('accepts %s', (redirect_uri) =>
    expect(handleParRequest(confidentialRequest(redirect_uri))).resolves.toMatchObject({ status: 201 }));

  it.each([
    ['http://example.com/callback', 'redirect_uri must use https'],
    ['https://example.com/callback#fragment', 'redirect_uri must not include a fragment'],
    ['javascript:alert(1)', 'redirect_uri uses an unsupported scheme'],
    ['/callback', 'invalid redirect_uri'],
    ['com.example.other:/callback', 'unregistered redirect_uri'],
  ])('rejects %s', async (redirect_uri, description) => {
    await expect(handleParRequest(confidentialRequest(redirect_uri))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_request, description);
    expect(dbMock.authorizationRequest.create).not.toHaveBeenCalled();
  });
});

describe('PAR with DPoP', () => {
  beforeEach(() => {
    dbMock.client.findUnique.mockResolvedValue({ ...client, application: {}} as never);
  });

  async function dpopProof() {
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    const jwk = await exportJWK(publicKey);

    return new SignJWT({ htm: 'POST', htu: 'https://gw2.me/oauth2/par', jti: randomUUID() })
      .setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk })
      .setIssuedAt()
      .sign(privateKey);
  }

  const dpopRequest = (proof: string, params: Record<string, string> = {}): OAuth2RequestHandlerProps => ({
    ...request(params),
    headers: new Headers({ DPoP: proof }),
  });

  it('returns invalid_dpop_proof if dpop_jkt does not match the DPoP proof', async () => {
    await expect(handleParRequest(dpopRequest(await dpopProof(), { dpop_jkt: 'other-jkt' })))
      .rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof, 'dpop_jkt and the DPoP header must match if using both');
  });

  it('returns invalid_dpop_proof for invalid proofs', async () => {
    await expect(handleParRequest(dpopRequest('invalid'))).rejects.toBeOAuth2Error(OAuth2ErrorCode.invalid_dpop_proof);
  });
});
