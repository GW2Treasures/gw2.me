'use server';

import { createAction } from '@/lib/actions';
import { db } from '@/lib/db';
import { Prisma } from '@gw2me/database';
import { getFormDataString } from '@/lib/form-data';
import { getSession } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import { SignalPasskeys } from '@/components/Passkey/SignalPasskeys';
import { resendEmailVerificationMail } from '@/lib/mail/email-verification';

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

  // check if username is not already taken
  const userExists = await db.user.findFirst({
    where: { name: username, id: { not: session.userId }},
    select: { id: true }
  });

  if(userExists) {
    return { error: 'Invalid username. The username is already taken.' };
  }

  // save
  await db.user.update({
    where: { id: session.userId },
    data: { name: username }
  });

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
