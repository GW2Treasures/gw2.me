import { assert } from '@/lib/oauth/assert';
import { handleRequest, handleOptionsRequest } from '../../request';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { database } from '@/lib/database';
import { AuthorizationType } from '@gw2me/database';

export const POST = handleRequest(async ({ params, requestAuthorization }) => {
  const token = params['token'];
  assert(token, OAuth2ErrorCode.invalid_request, 'Missing token parameter');

  const db = await database();
  // delete authorization, revoking a refresh token also deletes all its access tokens (RFC 7009 §2.1)
  // RFC 7009 §2.2: invalid or unknown tokens do not cause an error response
  await db.authorization.deleteMany({
    where: {
      token,
      type: { in: [AuthorizationType.AccessToken, AuthorizationType.RefreshToken] },
      clientId: requestAuthorization.client.id,
    },
  });

  // return empty response
  return {};
});

export const OPTIONS = handleOptionsRequest();
