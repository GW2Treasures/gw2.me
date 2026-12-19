import { assert } from '@/lib/oauth/assert';
import { handleRequest, handleOptionsRequest } from '../../request';
import { OAuth2ErrorCode } from '@/lib/oauth/error';
import { db } from '@/lib/db';

export const POST = handleRequest(async ({ params, requestAuthorization }) => {
  const token = params['token'];
  assert(token, OAuth2ErrorCode.invalid_request, 'Missing token parameter');

  // delete authorization
  // RFC 7009 §2.2: invalid or unknown tokens do not cause an error response
  await db.authorization.deleteMany({
    where: { token, clientId: requestAuthorization.client.id },
  });

  // return empty response
  return {};
});

export const OPTIONS = handleOptionsRequest();
