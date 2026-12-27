import { corsHeaders } from '@/lib/cors-header';
import { database } from '@/lib/database';
import { checkProof, supportedDPoPAlgorithms } from '@/lib/oauth/dpop';
import { getOAuth2ErrorStatus, OAuth2AuthorizationError, OAuth2Error, OAuth2ErrorCode, OAuth2MissingAuthorizationError } from '@/lib/oauth/error';
import { getUrl, getUrlFromRequest } from '@/lib/url';
import { Scope } from '@gw2me/client';
import { Authorization, AuthorizationType, Prisma } from '@gw2me/database';
import { unstable_rethrow as rethrow } from 'next/navigation';
import { NextRequest, NextResponse } from 'next/server';
import { ApiError } from './api-error';

type AuthorizedRouteHandler<Context> =
 | ((authorization: Authorization) => Promise<Response>)
 | ((authorization: Authorization, request: NextRequest) => Promise<Response>)
 | ((authorization: Authorization, request: NextRequest, context: Context) => Promise<Response>);

type RouteHandler<Context> = ((request: NextRequest, context: Context) => Promise<Response>);

export function withAuthorization<Context>(scopes?: Scope[] | { oneOf: Scope[] }): (handler: AuthorizedRouteHandler<Context>) => RouteHandler<Context> {
  return function(handler) {
    return async function(request: NextRequest, context: Context) {
      const db = await database();
      try {
        // get authorization header
        const auth = request.headers.get('Authorization');

        if(!auth) {
          throw new OAuth2MissingAuthorizationError();
        }

        // verify that header is "Bearer <token>" or "DPoP <token>"
        const [scheme, token] = auth.split(' ');
        const tokenType = parseTokenType(scheme);

        // RFC 6750 §3.1: unsupported authentication schemes are handled like missing credentials
        if(!tokenType) {
          throw new OAuth2MissingAuthorizationError();
        }

        if(!token) {
          throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_request, { schema: tokenType, description: 'Invalid authorization' });
        }

        // find authorization in db
        const authorization = await db.authorization.findUnique({
          where: {
            token,
            type: AuthorizationType.AccessToken,
            OR: [
              { expiresAt: { gte: new Date() }},
              { expiresAt: null }
            ]
          },
        });

        if(!authorization) {
          throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_token, { schema: tokenType, description: 'Invalid or expired access token' });
        }

        // verify DPoP
        if(authorization.dpopJkt) {
          // RFC 9449 §7.2: a DPoP-bound token must not be accepted as bearer token
          if(tokenType !== 'DPoP') {
            throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_token, { schema: 'DPoP', description: 'Invalid authorization type (expected DPoP)' });
          }

          const proof = request.headers.get('DPoP');

          if(!proof) {
            throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_dpop_proof, { schema: 'DPoP', description: 'Missing DPoP proof' });
          }

          await checkProof(proof, { htm: request.method, htu: await getUrlFromRequest(request), accessToken: authorization.token }, authorization.dpopJkt).catch((error: unknown) => {
            throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_dpop_proof, {
              schema: 'DPoP',
              description: error instanceof OAuth2Error ? error.description : 'Invalid DPoP proof',
              cause: error
            });
          });
        } else if(tokenType !== 'Bearer') {
          throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_token, { schema: 'Bearer', description: 'Invalid authorization type (expected Bearer)' });
        }

        // verify that the token has the required scopes for the current endpoint
        if(!verifyScopes(authorization.scope as Scope[], scopes)) {
          throw new OAuth2AuthorizationError(OAuth2ErrorCode.insufficient_scope, { schema: tokenType, scope: requiredScopes(scopes), description: 'Missing scopes to access this API' });
        }

        // set last use timestamp
        const usedAt = new Date();
        await db.authorization.update({
          where: { id: authorization.id },
          data: { usedAt, applicationGrant: { update: { usedAt }}}
        }).catch((error: unknown) => {
          // P2025: the token was revoked since it was loaded
          if(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            throw new OAuth2AuthorizationError(OAuth2ErrorCode.invalid_token, { schema: tokenType, description: 'Invalid or expired access token', cause: error });
          }

          throw error;
        });

        // run endpoint handler
        const response = await handler(authorization, request, context);

        // add response headers
        for(const [name, value] of Object.entries(responseHeaders(request))) {
          response.headers.append(name, value);
        }

        return response;
      } catch (error) {
        // rethrow Next.js errors
        rethrow(error);

        console.error(error);

        // create response
        const response = errorToResponse(error, await getUrl('/.well-known/oauth-protected-resource'));

        // add headers
        for(const [name, value] of Object.entries(responseHeaders(request))) {
          response.headers.append(name, value);
        }

        return response;
      }
    };
  };
}

/** Authentication schemes are case-insensitive (RFC 9110 §11.1) */
function parseTokenType(scheme: string): 'Bearer' | 'DPoP' | undefined {
  switch(scheme.toLowerCase()) {
    case 'bearer': return 'Bearer';
    case 'dpop': return 'DPoP';
    default: return undefined;
  }
}

/**
 * The scopes listed in the `scope` attribute of an `insufficient_scope` challenge.
 * Only includes scopes that are always required, `oneOf` scopes are alternatives and not all of them are required.
 */
function requiredScopes(condition: undefined | Scope[] | { every?: Scope[], oneOf?: Scope[] }): string | undefined {
  const scopes = Array.isArray(condition) ? condition : condition?.every ?? [];

  return scopes.length > 0 ? scopes.join(' ') : undefined;
}

/**
 * Converts an error to a response of a protected resource.
 *
 * Challenges include the URL of the protected resource metadata (`resource_metadata`) so clients can discover the authorization server.
 *
 * @see https://datatracker.ietf.org/doc/html/rfc6750#section-3
 * @see https://datatracker.ietf.org/doc/html/rfc9449#section-7.1
 * @see https://datatracker.ietf.org/doc/html/rfc9728#section-5.1
 */
export function errorToResponse(error: unknown, resourceMetadata: URL): NextResponse {
  if(error instanceof OAuth2MissingAuthorizationError) {
    // no error code if the request did not include credentials (RFC 6750 §3.1)
    return NextResponse.json(
      { error_description: error.message },
      { status: 401, headers: challenges(['Bearer', 'DPoP'], [['resource_metadata', resourceMetadata.toString()]]) }
    );
  }

  if(error instanceof OAuth2AuthorizationError) {
    const status = error.httpStatus ?? getResourceErrorStatus(error.code);

    const params: [string, string | undefined][] = [
      ['error', error.code],
      ['error_description', error.description],
      ['scope', error.scope],
      ['resource_metadata', resourceMetadata.toString()],
    ];

    return NextResponse.json(
      { error: error.code, error_description: error.description ?? 'Unknown error' },
      { status, headers: challenges(error.schema ? [error.schema] : ['Bearer', 'DPoP'], params) }
    );
  }

  if(error instanceof OAuth2Error) {
    return NextResponse.json(
      { error: error.code, error_description: error.description ?? 'Unknown error' },
      { status: getOAuth2ErrorStatus(error) }
    );
  }

  if(error instanceof ApiError) {
    return NextResponse.json(
      { error: error.code, error_description: error.description },
      { status: error.httpStatus }
    );
  }

  return NextResponse.json(
    { error: OAuth2ErrorCode.server_error, error_description: 'Internal server error' },
    { status: 500 }
  );
}

/** RFC 6750 §3.1 and RFC 9449 §7.1: all other errors of protected resources are 401 */
function getResourceErrorStatus(code: OAuth2ErrorCode): number {
  switch(code) {
    case OAuth2ErrorCode.invalid_request: return 400;
    case OAuth2ErrorCode.insufficient_scope: return 403;
    default: return 401;
  }
}

function challenges(schemes: ('Bearer' | 'DPoP')[], params: [string, string | undefined][]): Headers {
  const headers = new Headers();

  for(const scheme of schemes) {
    const schemeParams: [string, string | undefined][] = scheme === 'DPoP'
      ? [['algs', supportedDPoPAlgorithms.join(' ')], ...params]
      : params;

    const attributes = schemeParams
      .filter((param): param is [string, string] => param[1] !== undefined)
      .map(([key, value]) => `${key}="${value.replace(/["\\]/g, '\\$&')}"`);

    headers.append('WWW-Authenticate', attributes.length > 0 ? `${scheme} ${attributes.join(', ')}` : scheme);
  }

  return headers;
}

export const Gw2Scopes = [Scope.GW2_Account, Scope.GW2_Inventories, Scope.GW2_Characters, Scope.GW2_Tradingpost, Scope.GW2_Wallet, Scope.GW2_Unlocks, Scope.GW2_Pvp, Scope.GW2_Wvw, Scope.GW2_Builds, Scope.GW2_Progression, Scope.GW2_Guilds];

export function verifyScopes(authorized: Scope[], condition: undefined | Scope[] | { every?: Scope[], oneOf?: Scope[] }): boolean {
  if(!condition) {
    return true;
  }

  const { every, oneOf } = Array.isArray(condition)
    ? { every: condition, oneOf: [] }
    : { every: [], oneOf: [], ...condition };

  const hasEvery = every.every((scope) => authorized.includes(scope));

  if(!hasEvery) {
    return false;
  }

  const hasOneOf = oneOf.length === 0 || oneOf.some((scope) => authorized.includes(scope));

  if(!hasOneOf) {
    return false;
  }

  return true;
}

/** Include CORS headers and `Cache-Control: no-store` */
function responseHeaders(request: NextRequest) {
  return {
    ...corsHeaders(request),
    'Cache-Control': 'no-store'
  };
}

export async function getApplicationGrantByAuthorization(authorization: Authorization) {
  const db = await database();
  return db.applicationGrant.findUnique({
    where: { userId_applicationId: { userId: authorization.userId, applicationId: authorization.applicationId }}
  });
}

export function OptionsHandler(request: NextRequest) {
  return new NextResponse(null, { headers: corsHeaders(request), status: 204 });
}
