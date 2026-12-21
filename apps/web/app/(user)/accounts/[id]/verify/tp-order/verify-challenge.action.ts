'use server';

import { verifyJwt } from '@/lib/jwt';
import { TpOrderChallengeJwtPayload, getAccountForChallenge } from './challenge';
import { fetchGw2Api } from '@/lib/gw2-api-request';
import { database } from '@/lib/database';
import { getSessionOrRedirect } from '@/lib/session';

type VerifyChallengeActionErrorMessageId = 'invalid_challenge' | 'account_not_found' | 'account_already_verified' | 'api_key_not_found' | 'gw2api_error' | 'pending' | 'unknown';
type VerifyChallengeActionSuccessMessageId = 'verified';

export type VerifyChallengeActionResults = VerifyChallengeActionErrorMessageId | VerifyChallengeActionSuccessMessageId;

export type VerifyChallengeActionResult =
  | { error: VerifyChallengeActionErrorMessageId, success?: never }
  | { error?: never, success: VerifyChallengeActionSuccessMessageId }
  | { success?: undefined, error?: undefined };

export async function verifyChallenge(challengeJwt: string): Promise<VerifyChallengeActionResult> {
  const db = await database();
  try {
    // get userId from session
    const { userId } = await getSessionOrRedirect();

    // verify challenge jwt
    let challenge: TpOrderChallengeJwtPayload;
    try {
      challenge = await verifyJwt(challengeJwt, { requiredClaims: ['sub', 'itm', 'cns', 'exp'] });
    } catch(e) {
      console.error(e);
      return { error: 'invalid_challenge' };
    }

    // get account thats supposed to be verified
    const account = await getAccountForChallenge(challenge.sub);

    if(!account) {
      return { error: 'account_not_found' };
    }

    if(account.verified) {
      return { error: 'account_already_verified' };
    }

    if(account.apiTokens.length === 0) {
      return { error: 'api_key_not_found' };
    }

    // get an api key with tradingpost permission
    const apiKey = account.apiTokens[0].token;

    // fetch transaction from gw2 api
    let transactions;
    try {
      transactions = await fetchGw2Api('/v2/commerce/transactions/current/buys', { accessToken: apiKey });
    } catch(e) {
      console.error(e);
      return { error: 'gw2api_error' };
    }

    // check if transactions include the challenge item
    const challengeCompleted = transactions.some(({ item_id, price }) => item_id === challenge.itm && price === challenge.cns);

    // if challenge is not yet completed, return pending error
    if(!challengeCompleted) {
      return { error: 'pending' };
    }

    // remove this account from all other users
    await db.account.deleteMany({
      where: { accountId: account.accountId, userId: { not: userId }},
    });

    // verify account
    await db.account.update({
      where: { id: account.id },
      data: { verified: true },
    });

    return { success: 'verified' };
  } catch(e) {
    console.error(e);
    return { error: 'unknown' };
  }
}
