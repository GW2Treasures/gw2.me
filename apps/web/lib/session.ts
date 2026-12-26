import 'server-only';

import { cookies, headers } from 'next/headers';
import { database } from '@/lib/database';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { SessionHeaderName } from './session-header';
import { AccessCookieName } from './cookie';
import { verifySessionJwt } from './session-jwt';
import { sessionValidWhere } from './session-expiry';

/**
 * The proxy already checked that the JWT in the header is not expired, but it might expire while the request is handled,
 * so accept recently expired JWTs there (in seconds).
 */
const SESSION_JWT_CLOCK_TOLERANCE = 60;

/**
 * Get the current session from the session JWT. This doesn't access the db.
 * A deleted session can still be returned for up to the lifetime of the session JWT (5 minutes).
 */
export const getSession = cache(async function getSession() {
  // prefer the access cookie: pages see the JWT refreshed by the proxy there,
  // and server actions see a JWT they just issued (e.g. after renaming the user).
  // No clock tolerance: route handlers see the original request cookie, which can be expired if the proxy refresh failed.
  // If it expires while the request is handled, the header still holds the same JWT.
  const cookieJwt = (await cookies()).get(AccessCookieName)?.value;
  const cookieSession = cookieJwt ? await verifySessionJwt(cookieJwt) : undefined;

  if(cookieSession) {
    return cookieSession;
  }

  // route handlers only see the cookies of the request, so use the JWT passed by the proxy
  const headerJwt = (await headers()).get(SessionHeaderName);
  return headerJwt ? await verifySessionJwt(headerJwt, { clockTolerance: SESSION_JWT_CLOCK_TOLERANCE }) : undefined;
});

/**
 * Get the current session, but only if it still exists in the db.
 *
 * `getSession()` still returns a revoked session until its JWT expires. Use this before doing something that would
 * give a revoked session lasting access (e.g. adding a login method or issuing a new session JWT).
 */
export async function getActiveSession() {
  const session = await getSession();

  if(!session) {
    return undefined;
  }

  const db = await database();
  const activeSession = await db.userSession.findFirst({
    where: { id: session.id, userId: session.userId, ...sessionValidWhere() },
    select: { id: true }
  });

  return activeSession ? session : undefined;
}

export async function getSessionOrRedirect() {
  const session = await getSession();

  if (!session) {
    redirect('/login');
  }

  return session;
}

/** Get the user for the current session */
export const getUser = cache(async function getUser() {
  const session = await getSession();

  if(!session) {
    return undefined;
  }

  const db = await database();
  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { defaultEmail: { select: { id: true, email: true }}}
  });

  return user ?? undefined;
});

