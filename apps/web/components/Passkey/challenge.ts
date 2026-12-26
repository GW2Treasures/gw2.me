import { expiresAt, toTimestamp } from '@/lib/date';
import { createJwt, verifyJwt } from '@/lib/jwt';
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';

/** Additional time (in seconds) to submit the response, if the user only completes the passkey prompt just before its timeout */
const CHALLENGE_LEEWAY = 30;

export function createChallengeJwt(data: PublicKeyCredentialCreationOptionsJSON | PublicKeyCredentialRequestOptionsJSON) {
  const challenge = data.challenge;
  const userId = 'user' in data ? data.user.id : undefined;

  // `timeout` is in milliseconds
  const expiration = data.timeout ? expiresAt(data.timeout / 1000 + CHALLENGE_LEEWAY) : undefined;

  const challengeJwt = createJwt({ sub: userId, challenge, exp: expiration && toTimestamp(expiration) });

  return challengeJwt;
}

export async function verifyChallengeJwt(challengeJwt: string): Promise<{ webAuthnUserId?: string, challenge: string }> {
  try {
    const { sub, challenge }: { sub?: string, challenge: string } = await verifyJwt(challengeJwt, { requiredClaims: ['challenge'] });
    return { webAuthnUserId: sub, challenge };
  } catch(e) {
    throw new Error('Passkey challenge invalid', { cause: e });
  }
}
