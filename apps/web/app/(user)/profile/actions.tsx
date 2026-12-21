'use server';

import { createAction } from '@/lib/actions';
import { database } from '@/lib/database';
import { Prisma } from '@gw2me/database';
import { getFormDataString } from '@/lib/form-data';
import { getSession } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import { SignalPasskeys } from '@/components/Passkey/SignalPasskeys';
import { resendEmailVerificationMail } from '@/lib/mail/email-verification';
import { accessCookie } from '@/lib/cookie';
import { createSessionJwt } from '@/lib/session-jwt';
import { cookies } from 'next/headers';
import { sessionValidWhere } from '@/lib/session-expiry';

// setup regex to test username
const usernameRegex = /^[a-z0-9._-]{2,32}$/i;

export const updateSettings = createAction(async (_, formData) => {
  // get current user
  const session = await getSession();

  if(!session) {
    return { error: 'Not logged in' };
  }

  // get form data
  const username = getFormDataString(formData, 'username');

  // validate username
  if(username === undefined || !usernameRegex.test(username)) {
    return { error: 'Invalid username. The username can only contain latin characters (a-z), numbers and the special characters period (.), underscore (_) and dash (-) and must be between 2 and 32 characters long.' };
  }

  const db = await database();
  // check if username is not already taken
  const userExists = await db.user.findFirst({
    where: { name: username, id: { not: session.userId }},
    select: { id: true }
  });

  if(userExists) {
    return { error: 'Invalid username. The username is already taken.' };
  }

  // a new session JWT is issued below, so make sure the session wasn't revoked in the meantime
  // (otherwise renaming could keep a revoked session alive)
  const validSession = await db.userSession.findFirst({
    where: { id: session.id, userId: session.userId, ...sessionValidWhere(new Date()) },
    select: { id: true }
  });

  if(!validSession) {
    return { error: 'Not logged in' };
  }

  // save
  await db.user.update({
    where: { id: session.userId },
    data: { name: username }
  });

  // the session JWT contains the name, so issue a new one. Other sessions of this user get the new name on their next refresh.
  (await cookies()).set(await accessCookie(await createSessionJwt({
    id: session.id,
    userId: session.userId,
    userName: username,
    providerType: session.providerType,
    providerAccountId: session.providerAccountId,
  })));

  revalidatePath('/profile');
  return {
    success: (
      <>
        Saved
        <SignalPasskeys/>
      </>
    )
  };
});

export const updateEmails = createAction(async (_, formData) => {
  const session = await getSession();
  if(!session) {
    return { error: 'Not logged in' };
  }

  const defaultEmailId = getFormDataString(formData, 'default');

  const db = await database();
  if(defaultEmailId) {
    try {
      // only connect emails owned by the current user
      await db.user.update({
        where: { id: session.userId },
        data: { defaultEmail: { connect: { id: defaultEmailId, userId: session.userId }}}
      });
    } catch(e) {
      // P2025: no UserEmail with this id owned by the current user
      if(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        return { error: 'Email not found' };
      }

      throw e;
    }
  }

  const resendEmailId = getFormDataString(formData, 'resend');

  if(resendEmailId) {
    return resendEmailVerificationMail(session.userId, { id: resendEmailId });
  }

  revalidatePath('/profile');
  return { success: 'Email settings updated' };
});
