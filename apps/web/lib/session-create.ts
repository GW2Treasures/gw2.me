import 'server-only';
import { randomUUID } from 'node:crypto';
import type { UserProviderType } from '@gw2me/database';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { accessCookie, authCookie, deleteLegacyUserCookie } from './cookie';
import { database } from './database';
import { getSessionExpiresAt, sessionExpiredWhere } from './session-expiry';
import { createSessionJwt } from './session-jwt';
import { generateSessionToken, hashSessionToken } from './session-token';

export interface CreateSessionOptions {
  userId: string,
  /** Display name of the session (e.g. the browser) */
  info: string,
  providerType?: UserProviderType,
  providerAccountId?: string,
}

/**
 * Create a new session and set the session cookies (refresh token and access JWT).
 * Every login has to use this.
 */
export async function createSession({ userId, info, providerType, providerAccountId }: CreateSessionOptions): Promise<void> {
  const now = new Date();
  const id = randomUUID();
  const refreshToken = generateSessionToken(id);

  const db = await database();
  const session = await db.userSession.create({
    data: {
      id,
      info,
      userId,
      providerType,
      providerAccountId,
      refreshToken: hashSessionToken(refreshToken),
      refreshTokenRotatedAt: now,
      lastUsed: now,
    },
    select: {
      id: true, userId: true, providerType: true, providerAccountId: true,
      user: { select: { name: true }}
    }
  });

  const cookieStore = await cookies();
  cookieStore.set(authCookie(refreshToken, getSessionExpiresAt(now)));
  cookieStore.set(accessCookie(await createSessionJwt({
    id: session.id,
    userId: session.userId,
    userName: session.user.name,
    providerType: session.providerType,
    providerAccountId: session.providerAccountId,
  })));

  // every login also sets the new user cookie
  await deleteLegacyUserCookie(cookieStore);

  // opportunistically delete expired sessions
  after(() => db.userSession.deleteMany({ where: sessionExpiredWhere(now) }));
}
