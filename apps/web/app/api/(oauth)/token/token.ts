import { expiresAt, isExpired } from '@/lib/date';
import { database } from '@/lib/database';
import { assert } from '@/lib/oauth/assert';
import { OAuth2Error, OAuth2ErrorCode } from '@/lib/oauth/error';
import { generateAccessToken, generateRefreshToken } from '@/lib/token';
import { TokenResponse } from '@gw2me/client';
import { ClientType, AuthorizationType } from '@gw2me/database';
import { createHash } from 'node:crypto';
import { after } from 'next/server';
import { OAuth2RequestHandlerProps } from '../request';
import { checkProof } from '@/lib/oauth/dpop';
import { FEDCM_REDIRECT_URI_MARKER } from '@/lib/oauth/fed-cm';

// 7 days
const ACCESS_TOKEN_EXPIRATION = 604800;

// Codes are kept for 1 day after they expire, so tokens can still be revoked if a used code is used again
const EXPIRED_CODE_RETENTION = 24 * 60 * 60;

export async function handleTokenRequest({ headers, params, requestAuthorization, url }: OAuth2RequestHandlerProps): Promise<TokenResponse> {
  // get grant_type
  const grant_type = params['grant_type'];
  assert(grant_type, OAuth2ErrorCode.invalid_request, 'Missing grant_type');
  assert(isValidGrantType(grant_type), OAuth2ErrorCode.unsupported_grant_type, 'Invalid grant_type');

  // get client_id from params
  const client_id = params.client_id;
  assert(client_id, OAuth2ErrorCode.invalid_request, 'Missing client_id');

  // get authorized client
  const { client } = requestAuthorization;
  assert(client.id === client_id, OAuth2ErrorCode.invalid_request, 'client_id param does not match authorization.');

  const db = await database();
  switch(grant_type) {
    case 'authorization_code': {
      const code = params['code'];
      const redirect_uri = params['redirect_uri'];
      const code_verifier = params['code_verifier'];

      // make sure code and redirect_uri are set
      assert(code, OAuth2ErrorCode.invalid_request, 'Missing code');
      assert(redirect_uri, OAuth2ErrorCode.invalid_request, 'Missing redirect_uri');

      // find code
      const authorization = await db.authorization.findUnique({
        where: {
          token: code,
          type: AuthorizationType.Code,
          clientId: client.id
        },
      });

      assert(authorization, OAuth2ErrorCode.invalid_grant, 'Invalid code');
      // used codes are handled below, even if they are expired by now
      assert(authorization.usedAt !== null || !isExpired(authorization.expiresAt), OAuth2ErrorCode.invalid_grant, 'code expired');

      // verify the code is bound to this redirect_uri (RFC 6749 §4.1.3)
      // codes issued through FedCM have no redirect_uri and use a marker instead
      if(authorization.redirectUri !== FEDCM_REDIRECT_URI_MARKER) {
        assert(authorization.redirectUri !== null && authorization.redirectUri === redirect_uri, OAuth2ErrorCode.invalid_grant, 'Invalid redirect_url');
      }

      assertPKCECodeChallenge(authorization.codeChallenge, code_verifier);

      // DPoP
      const proof = headers.get('dpop');

      // if the authorization is DPoP bound, the DPoP header is required
      if(authorization.dpopJkt) {
        assert(proof, OAuth2ErrorCode.invalid_dpop_proof, 'DPoP proof required');
      }

      const dpop = proof
        ? await checkProof(proof, { htm: 'POST', htu: url }, authorization.dpopJkt)
        : undefined;


      const { clientId, applicationId, userId, scope } = authorization;

      // refresh tokens of public clients have to be sender-constrained using DPoP (RFC 9700 §2.2.2)
      const canCreateRefreshToken = client.type === ClientType.Confidential || dpop !== undefined;

      // refresh tokens of confidential clients are not DPoP-bound, because they are already sender-constrained by the client authentication (RFC 9449 §5)
      const refreshTokenDpopJkt = client.type === ClientType.Public && dpop ? dpop.jkt : '';

      const tokens = await db.$transaction(async (tx) => {
        // mark the code as used, only one request can succeed
        const { count } = await tx.authorization.updateMany({
          where: { id: authorization.id, usedAt: null },
          data: { usedAt: new Date() }
        });

        if(count === 0) {
          return null;
        }

        // create refresh token
        const refreshAuthorization = canCreateRefreshToken
          ? await tx.authorization.create({
              data: { type: AuthorizationType.RefreshToken, clientId, applicationId, userId, scope, dpopJkt: refreshTokenDpopJkt, token: generateRefreshToken() },
            })
          : null;

        // create access token
        const accessAuthorization = await tx.authorization.create({
          data: { type: AuthorizationType.AccessToken, clientId, applicationId, userId, scope, dpopJkt: dpop?.jkt ?? '', token: generateAccessToken(), expiresAt: expiresAt(ACCESS_TOKEN_EXPIRATION), parentAuthorizationId: refreshAuthorization?.id },
        });

        // link the code to the issued token, so it can be revoked if the code is used again
        await tx.authorization.update({
          where: { id: authorization.id },
          data: { parentAuthorizationId: (refreshAuthorization ?? accessAuthorization).id }
        });

        return { refreshAuthorization, accessAuthorization };
      });

      // RFC 6749 §4.1.2: if a code is used more than once, deny the request and revoke all tokens issued for it.
      // This has to happen outside of the transaction, because throwing the error would roll it back.
      if(!tokens) {
        // deleting the parent also deletes all its access tokens and the code
        await db.authorization.deleteMany({
          where: { childAuthorizations: { some: { id: authorization.id }}}
        });

        throw new OAuth2Error(OAuth2ErrorCode.invalid_grant, { description: 'code already used' });
      }

      const { refreshAuthorization, accessAuthorization } = tokens;

      after(deleteExpiredAuthorizations);

      return {
        access_token: accessAuthorization.token,
        issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
        token_type: dpop ? 'DPoP' : 'Bearer',
        expires_in: ACCESS_TOKEN_EXPIRATION,
        refresh_token: refreshAuthorization?.token,
        scope: scope.join(' ')
      };
    }

    case 'refresh_token': {
      // get refresh token
      const refresh_token = params['refresh_token'];
      assert(refresh_token, OAuth2ErrorCode.invalid_request, 'Missing refresh_token');

      const refreshAuthorization = await db.authorization.findUnique({
        where: {
          token: refresh_token,
          type: AuthorizationType.RefreshToken,
          clientId: client.id
        }
      });

      assert(refreshAuthorization, OAuth2ErrorCode.invalid_grant, 'Invalid refresh_token');
      assert(!isExpired(refreshAuthorization.expiresAt), OAuth2ErrorCode.invalid_grant, 'refresh_token expired');

      // public clients can only use DPoP-bound refresh tokens
      assert(client.type === ClientType.Confidential || refreshAuthorization.dpopJkt, OAuth2ErrorCode.invalid_grant, 'refresh_token is not DPoP-bound');

      // DPoP
      const proof = headers.get('dpop');

      // if the authorization is DPoP bound, the DPoP header is required
      if(refreshAuthorization.dpopJkt) {
        assert(proof, OAuth2ErrorCode.invalid_dpop_proof, 'DPoP proof required');
      }

      const dpop = proof
        ? await checkProof(proof, { htm: 'POST', htu: url }, refreshAuthorization.dpopJkt)
        : undefined;

      const { clientId, applicationId, userId, scope } = refreshAuthorization;

      const accessAuthorization = await db.$transaction(async (tx) => {
        // set last used on refresh token
        const { count } = await tx.authorization.updateMany({
          where: { id: refreshAuthorization.id },
          data: { usedAt: new Date() }
        });

        // the refresh token could have been revoked since it was loaded
        assert(count === 1, OAuth2ErrorCode.invalid_grant, 'Invalid refresh_token');

        await tx.applicationGrant.update({
          where: { userId_applicationId: { userId, applicationId }},
          data: { usedAt: new Date() }
        });

        // create new access token, previous access tokens stay valid until they expire
        return tx.authorization.create({
          data: {
            type: AuthorizationType.AccessToken,
            clientId,
            applicationId,
            userId,
            scope,
            dpopJkt: dpop?.jkt ?? '',
            token: generateAccessToken(),
            expiresAt: expiresAt(ACCESS_TOKEN_EXPIRATION),
            parentAuthorizationId: refreshAuthorization.id
          }
        });
      });

      after(deleteExpiredAuthorizations);

      return {
        access_token: accessAuthorization.token,
        issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
        token_type: dpop ? 'DPoP' : 'Bearer',
        expires_in: ACCESS_TOKEN_EXPIRATION,
        refresh_token: refreshAuthorization.token,
        scope: scope.join(' ')
      };
    }
  }
}

/** Opportunistically delete expired authorizations */
async function deleteExpiredAuthorizations() {
  const db = await database();

  await db.authorization.deleteMany({
    where: {
      OR: [
        { type: { not: AuthorizationType.Code }, expiresAt: { lt: new Date() }},
        { type: AuthorizationType.Code, expiresAt: { lt: expiresAt(-EXPIRED_CODE_RETENTION) }},
      ]
    }
  });
}

function isValidGrantType(grant_type: string | undefined): grant_type is 'authorization_code' | 'refresh_token' {
  return grant_type === 'authorization_code' || grant_type === 'refresh_token';
}

// instead of returning false if some check fails, throw OAuth2Error with description why code challenge failed
export function assertPKCECodeChallenge(codeChallenge: string | null, codeVerifier: string | undefined): void {
  // no challenge needs to be completed
  if(!codeChallenge) {
    // a code_verifier without a code_challenge in the authorization request must be rejected
    // to prevent PKCE downgrade attacks (RFC 9700 §2.1.1)
    assert(codeVerifier === undefined, OAuth2ErrorCode.invalid_grant, 'code_verifier provided, but authorization request did not include code_challenge');
    return;
  }

  // handle missing code verifier
  // the grant can not be verified without the code_verifier, so this is invalid_grant like a failed verification (RFC 7636 §4.6)
  if(!codeVerifier) {
    throw new OAuth2Error(OAuth2ErrorCode.invalid_grant, { description: 'code_verifier missing' });
  }

  // parse stored challenge
  const [method, challenge] = codeChallenge.split(':', 2);

  // calculate hash and compare
  switch(method) {
    case 'S256': {
      const hash = createHash('sha256').update(codeVerifier).digest('base64url');
      // RFC 7636 §4.6: a failed verification is an invalid_grant error
      return assert(challenge === hash, OAuth2ErrorCode.invalid_grant, 'code challenge verification failed');
    }
    default:
      throw new OAuth2Error(OAuth2ErrorCode.invalid_grant, { description: 'Unsupported code challenge' });
  }
}
