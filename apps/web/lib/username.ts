import 'server-only';
import { Prisma } from '@gw2me/database';
import { cookies } from 'next/headers';
import { error } from './actions';
import { accessCookie } from './cookie';
import { database } from './database';
import { getActiveSession } from './session';
import { createSessionJwt } from './session-jwt';
import { invalidUsernameMessage, isValidUsername, usernameTakenMessage } from './username-rules';

/**
 * Change the username of the current user. This also counts as confirming it, even if it stays the same.
 *
 * This has to be called in an action created with `createAction`, which shows the errors to the user.
 */
export async function updateUsername(username: string | undefined): Promise<void> {
  // get current user. A new session JWT is issued below, so make sure the session wasn't revoked in the meantime
  // (otherwise renaming could keep a revoked session alive)
  const session = await getActiveSession();

  if(!session) {
    error('Not logged in');
  }

  if(username === undefined || !isValidUsername(username)) {
    error(invalidUsernameMessage);
  }

  const db = await database();

  try {
    await db.$transaction([
      db.user.update({
        where: { id: session.userId },
        data: { name: username }
      }),
      db.userInterstitial.deleteMany({
        where: { userId: session.userId, type: 'ConfirmUsername' }
      }),
    ]);
  } catch(e) {
    // P2002: the name is used by another user
    if(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      error(usernameTakenMessage);
    }

    throw e;
  }

  // the session JWT contains the name, so issue a new one. Other sessions of this user get the new name on their next refresh.
  (await cookies()).set(accessCookie(await createSessionJwt({
    id: session.id,
    userId: session.userId,
    userName: username,
    providerType: session.providerType,
    providerAccountId: session.providerAccountId,
  })));
}
