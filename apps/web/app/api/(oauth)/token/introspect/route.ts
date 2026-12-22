import { assert } from '@/lib/oauth/assert';
import { handleRequest, handleOptionsRequest } from '../../request';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { database } from '@/lib/database';
import { IntrospectTokenResponse, Scope } from '@gw2me/client';
import { isExpired, toTimestamp } from '@/lib/date';
import { AuthorizationType } from '@gw2me/database';
import { getBaseUrl } from '@/lib/url';

export const POST = handleRequest(async ({ params, requestAuthorization }): Promise<IntrospectTokenResponse> => {
  // the introspection endpoint requires client authentication (RFC 7662 §2.1)
  assert(requestAuthorization.method !== 'none', OAuth2ErrorCode.invalid_client, { description: 'Client authentication required', httpStatus: 401 });

  const token = params['token'];
  assert(token, OAuth2ErrorCode.invalid_request, 'Missing token parameter');

  const db = await database();
  // load authorization (authorization codes are not tokens and can't be introspected)
  const authorization = await db.authorization.findFirst({
    where: {
      token,
      type: { in: [AuthorizationType.AccessToken, AuthorizationType.RefreshToken] },
      clientId: requestAuthorization.client.id,
    },
  });

  // verify token exists and is not expired
  if(!authorization || isExpired(authorization.expiresAt)) {
    return { active: false };
  }

  const common: IntrospectTokenResponse.Active.Common = {
    active: true,
    client_id: authorization.clientId,
    scope: authorization.scope.join(' '),
    // the user id is only available to apps with the identify scope
    sub: authorization.scope.includes(Scope.Identify) ? authorization.userId : undefined,
    iss: (await getBaseUrl()).origin,
    exp: authorization.expiresAt ? toTimestamp(authorization.expiresAt) : undefined,
  };

  // `token_type` is the access token type (RFC 7662 §2.2, RFC 6749 §7.1), so it is omitted for refresh tokens
  if(authorization.type === AuthorizationType.RefreshToken) {
    return common;
  }

  return authorization.dpopJkt
    ? { ...common, token_type: 'DPoP', cnf: { jkt: authorization.dpopJkt }}
    : { ...common, token_type: 'Bearer' };
});

export const OPTIONS = handleOptionsRequest();
