import 'server-only';
import { createHmac } from 'node:crypto';
import { database } from './database';
import { deriveKey } from './jwt';
import { getSessionExpiresAt, sessionValidWhere } from './session-expiry';
import { createSessionJwt, SessionJwtData } from './session-jwt';
import { hashSessionToken, parseSessionToken } from './session-token';

/**
 * How long the previous refresh token is still accepted after a rotation (in seconds).
 * The browser only sends it if an older request is still in flight while a newer one already rotated the token,
 * so a few seconds are enough. A short period limits how long a stolen token can keep up with the rotation.
 */
export const REFRESH_TOKEN_GRACE_PERIOD = 10;

export interface RefreshSessionOptions {
  /** Logged on refresh token reuse */
  userAgent?: string | null,
}

export type RefreshSessionResult =
  | {
    success: true,
    session: SessionJwtData,
    /** New session JWT for the access cookie */
    accessToken: string,
    /** Refresh token for the refresh cookie */
    refreshToken: { value: string, expires: Date },
  }
  | { success: false };

/**
 * Derive the next refresh token from the current one.
 * This is deterministic, so every request with the same token gets the same next token,
 * and the next token can be sent again if a response got lost.
 */
export async function deriveNextSessionToken(token: string): Promise<string> {
  const sessionId = parseSessionToken(token)?.sessionId;

  if(!sessionId) {
    throw new Error('Invalid session token');
  }

  return `${sessionId}.${createHmac('sha256', await deriveKey('gw2me:session-refresh')).update(token).digest('base64url')}`;
}

/**
 * Refresh a session using the refresh token from the `gw2me-session` cookie and issue a new session JWT.
 *
 * The refresh token is rotated deferred:
 * - Using the current token sends the next token (derived from the current one) to the browser,
 *   but the current token stays valid, so a lost response (aborted request, blocked cookie) is harmless.
 * - Using the next token proves the browser has it, so it replaces the current token, which becomes the previous token.
 * - Using the previous token (the token the current token was derived from) is accepted for a short grace period (parallel requests).
 * - Any other token of the session (the previous token after the grace period, or an even older one)
 *   was most likely stolen, so the session is deleted.
 */
export async function refreshSession(token: string, { userAgent }: RefreshSessionOptions = {}): Promise<RefreshSessionResult> {
  const parsed = parseSessionToken(token);

  if(!parsed) {
    return { success: false };
  }

  // a parallel request can change the session between reading and updating it, then try again with the new state
  for(let attempt = 0; attempt < 3; attempt++) {
    const result = await tryRefreshSession(token, parsed, userAgent);

    if(result) {
      return result;
    }
  }

  // the session kept changing, this isn't a reason to log the user out (the proxy keeps the cookies on errors)
  throw new Error(`Refreshing session ${parsed.sessionId} failed after 3 attempts`);
}

/** Returns `undefined` if the session was changed by a parallel request */
async function tryRefreshSession(
  token: string,
  { sessionId, legacy }: { sessionId: string, legacy: boolean },
  userAgent: string | null | undefined,
): Promise<RefreshSessionResult | undefined> {
  const now = new Date();
  const hash = hashSessionToken(token);

  const db = await database();
  const session = await db.userSession.findFirst({
    where: { id: sessionId, ...sessionValidWhere(now) },
    select: {
      id: true, userId: true, providerType: true, providerAccountId: true,
      refreshToken: true, nextRefreshToken: true, refreshTokenRotatedAt: true,
      user: { select: { name: true }},
    },
  });

  if(!session) {
    return { success: false };
  }

  const nextToken = await deriveNextSessionToken(token);
  const nextHash = hashSessionToken(nextToken);

  // every successful refresh sends the token derived from the used token (the next token, or the current token for the previous token)
  const refreshToken = { value: nextToken, expires: getSessionExpiresAt(now) };

  // legacy sessions (cookie holds the session id) adopt the id as their current refresh token
  if(legacy && session.refreshToken === null) {
    const { count } = await db.userSession.updateMany({
      where: { id: session.id, refreshToken: null },
      data: { refreshToken: hash, nextRefreshToken: nextHash, refreshTokenRotatedAt: now, lastUsed: now },
    });

    return count ? success(session, refreshToken) : undefined;
  }

  // the browser used the next token, so it replaces the current token. The browser gets the token after it.
  if(session.nextRefreshToken === hash) {
    const { count } = await db.userSession.updateMany({
      where: { id: session.id, nextRefreshToken: hash },
      data: { refreshToken: hash, nextRefreshToken: nextHash, refreshTokenRotatedAt: now, lastUsed: now }
    });

    return count ? success(session, refreshToken) : undefined;
  }

  // the browser used the current token (it doesn't have the next token yet), send it the next token
  if(session.refreshToken === hash) {
    const { count } = await db.userSession.updateMany({
      where: { id: session.id, refreshToken: hash },
      data: { nextRefreshToken: nextHash, lastUsed: now }
    });

    return count ? success(session, refreshToken) : undefined;
  }

  // the previous token was used (the current token was derived from it), accept it during the grace period (e.g. parallel requests)
  const isPreviousToken = session.refreshToken === nextHash;
  if(
    isPreviousToken &&
    session.refreshTokenRotatedAt && now.valueOf() - session.refreshTokenRotatedAt.valueOf() <= REFRESH_TOKEN_GRACE_PERIOD * 1000
  ) {
    const { count } = await db.userSession.updateMany({
      where: { id: session.id, refreshToken: nextHash },
      data: { lastUsed: now }
    });

    // this sends the current token again (repairs the cookie if a response got lost)
    return count ? success(session, refreshToken) : undefined;
  }

  // otherwise an old token was reused, so it was most likely stolen
  await db.userSession.deleteMany({ where: { id: session.id }});
  console.log(`[session] Refresh token reuse detected (${isPreviousToken ? 'previous token after the grace period' : 'unknown token'}), deleted session ${session.id} of user ${session.userId} (user agent: ${JSON.stringify(userAgent)})`);

  return { success: false };
}

async function success(
  session: { id: string, userId: string, providerType: SessionJwtData['providerType'], providerAccountId: string | null, user: { name: string }},
  refreshToken: { value: string, expires: Date },
): Promise<RefreshSessionResult> {
  const data: SessionJwtData = {
    id: session.id,
    userId: session.userId,
    userName: session.user.name,
    providerType: session.providerType,
    providerAccountId: session.providerAccountId,
  };

  return { success: true, session: data, accessToken: await createSessionJwt(data), refreshToken };
}
