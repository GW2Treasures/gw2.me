import { database } from '@/lib/database';
import { OAuth2Error, OAuth2ErrorCode } from '@/lib/oauth/error';
import { assert, fail } from '@/lib/oauth/assert';
import { assertValidRedirectUri, isRegisteredRedirectUri } from '@/lib/oauth/redirect-uri';
import { Scope } from '@gw2me/client';
import { ClientType } from '@gw2me/database';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createRedirectUrl } from '@/lib/redirectUrl';
import { areScopes } from '@/lib/scope';
import type { AuthorizationRequestData } from '@/app/(authorize)/authorize/types';

export const getApplicationByClientId = cache(async function getApplicationByClientId(clientId: string | undefined) {
  assert(clientId, OAuth2ErrorCode.invalid_request, 'client_id is missing');

  const db = await database();
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: {
      callbackUrls: true,
      type: true,
      application: {
        select: {
          id: true,
          name: true,
          privacyPolicyUrl: true,
          termsOfServiceUrl: true,
          imageId: true,
          owner: { select: { name: true }}
        }
      }
    }
  });

  assert(client, OAuth2ErrorCode.invalid_request, 'invalid client_id');

  return client;
});

async function verifyClientId({ client_id }: Partial<AuthorizationRequestData.OAuth2>) {
  await getApplicationByClientId(client_id);
}

/** @see https://datatracker.ietf.org/doc/html/rfc6749#section-3.1.2 */
async function verifyRedirectUri({ client_id, redirect_uri }: Partial<AuthorizationRequestData.OAuth2>, isPAR: boolean) {
  assert(redirect_uri, OAuth2ErrorCode.invalid_request, 'redirect_uri is missing');

  // this has to be verified for all requests, even if the redirect_uri does not have to be registered
  const url = assertValidRedirectUri(redirect_uri);

  const client = await getApplicationByClientId(client_id);

  if(isRegisteredRedirectUri(redirect_uri, client.callbackUrls)) {
    return;
  }

  // Confidential clients are authenticated when using Pushed Authorization Requests (PAR),
  // so the redirect_uri doesn't have to be preregistered (RFC 9126 §2.4).
  // Private-use URI schemes can be claimed by any app and always have to be registered (RFC 8252 §8.4).
  const allowUnregistered = isPAR && client.type === ClientType.Confidential && ['https:', 'http:'].includes(url.protocol);

  assert(allowUnregistered, OAuth2ErrorCode.invalid_request, 'unregistered redirect_uri');
}

/** @see https://datatracker.ietf.org/doc/html/rfc6749#section-3.1.1 */
function verifyResponseType({ response_type }: Partial<AuthorizationRequestData.OAuth2>) {
  const supportedResponseTypes = ['code'];

  assert(response_type, OAuth2ErrorCode.invalid_request, 'missing response_type');
  assert(supportedResponseTypes.includes(response_type), OAuth2ErrorCode.unsupported_response_type, 'response_type is unsupported');
}

/** @see https://datatracker.ietf.org/doc/html/rfc6749#section-3.3 */
function verifyScopes({ scope }: Partial<AuthorizationRequestData.OAuth2>) {
  assert(scope, OAuth2ErrorCode.invalid_request, 'missing scopes');

  // `scope` is already decoded (query string, form body or JSON), decoding it again would accept double encoding
  const scopes = scope.split(' ');

  if(!areScopes(scopes)) {
    throw new OAuth2Error(OAuth2ErrorCode.invalid_scope, { description: 'invalid scope' });
  }
}

/** @see https://datatracker.ietf.org/doc/html/rfc7636#section-4.3 */
async function verifyPKCE({ client_id, code_challenge, code_challenge_method }: Partial<AuthorizationRequestData.OAuth2>) {
  const supportedAlgorithms = ['S256'];

  const hasPKCE = !!code_challenge || !!code_challenge_method;

  fail(hasPKCE && !code_challenge_method, OAuth2ErrorCode.invalid_request, 'missing code_challenge_method');
  fail(hasPKCE && !code_challenge, OAuth2ErrorCode.invalid_request, 'missing code_challenge');
  fail(code_challenge_method && !supportedAlgorithms.includes(code_challenge_method), OAuth2ErrorCode.invalid_request, 'unsupported code_challenge_metod');

  const client = await getApplicationByClientId(client_id);

  fail(client.type === ClientType.Public && !hasPKCE, OAuth2ErrorCode.invalid_request, 'PKCE is required for public clients');
}

/** @see https://datatracker.ietf.org/doc/html/rfc9449#section-10 */
function verifyDPoP({ dpop_jkt }: Partial<AuthorizationRequestData.OAuth2>) {
  if(!dpop_jkt) {
    return;
  }

  // verify that dpop_jkt is a valid sha256 hash (256 bits = 32 bytes = 64 hex chars)
  const decoded = Buffer.from(dpop_jkt, 'base64url').toString('hex');
  assert(decoded.length === 64, OAuth2ErrorCode.invalid_request, 'invalid dpop_jkt');
}

function verifyIncludeGrantedScopes({ include_granted_scopes }: Partial<AuthorizationRequestData.OAuth2>) {
  assert(include_granted_scopes === undefined || include_granted_scopes === 'true', OAuth2ErrorCode.invalid_request, 'invalid include_granted_scopes');
}

function verifyPrompt({ prompt }: Partial<AuthorizationRequestData.OAuth2>) {
  assert([undefined, 'none', 'consent'].includes(prompt), OAuth2ErrorCode.invalid_request, 'invalid prompt');
}

function verifyVerifiedAccountsOnly({ verified_accounts_only }: Partial<AuthorizationRequestData.OAuth2>) {
  assert(verified_accounts_only === undefined || verified_accounts_only === 'true', OAuth2ErrorCode.invalid_request, 'invalid verified_accounts_only');
}

export const validateRequest = cache(async function validateRequest(request: Partial<AuthorizationRequestData.OAuth2>, isPAR: boolean): Promise<{ error: OAuth2Error, request?: undefined } | { error: undefined, request: AuthorizationRequestData.OAuth2 }> {
  try {
    // first verify client_id and redirect_uri
    await verifyClientId(request);
    await verifyRedirectUri(request, isPAR);
  } catch(error) {
    if(error instanceof OAuth2Error) {
      // it is not safe to redirect back to the client, so we show an error
      console.log(error);
      return { error };
    }

    console.log(error);
    return { error: new OAuth2Error(OAuth2ErrorCode.server_error, { description: 'internal server error', cause: error }) };
  }

  try {
    await Promise.all([
      verifyResponseType(request),
      verifyScopes(request),
      verifyPKCE(request),
      verifyPrompt(request),
      verifyIncludeGrantedScopes(request),
      verifyVerifiedAccountsOnly(request),
      verifyDPoP(request),
    ]);

    return { error: undefined, request: request as AuthorizationRequestData.OAuth2 };
  } catch(error) {
    // PAR is a direct request from the client, so errors are returned in the response instead of redirecting (RFC 9126 §2.3)
    if(isPAR) {
      if(error instanceof OAuth2Error) {
        return { error };
      }

      console.log(error);
      return { error: new OAuth2Error(OAuth2ErrorCode.server_error, { description: 'internal server error', cause: error }) };
    }

    let redirect_uri: URL;

    if(error instanceof OAuth2Error) {
      redirect_uri = await createRedirectUrl(request.redirect_uri!, {
        state: request.state,
        error: error.code,
        error_description: error.description
      });
    } else {
      console.log(error);

      redirect_uri = await createRedirectUrl(request.redirect_uri!, {
        state: request.state,
        error: OAuth2ErrorCode.server_error,
        error_description: 'internal server error'
      });
    }

    redirect(redirect_uri.toString());
  }
});


const gw2Scopes = Object.values(Scope).filter((scope) => scope.startsWith('gw2:'));
export function normalizeScopes(scopes: Set<Scope>): void {
  // include `accounts` if any gw2 or sub scope is included
  if(gw2Scopes.some((scope) => scopes.has(scope)) || scopes.has(Scope.Accounts_DisplayName) || scopes.has(Scope.Accounts_Verified)) {
    scopes.add(Scope.Accounts);
  }
}
