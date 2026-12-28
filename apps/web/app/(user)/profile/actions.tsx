'use server';

import { createAction } from '@/lib/actions';
import { database } from '@/lib/database';
import { Prisma } from '@gw2me/database';
import { getFormDataString } from '@/lib/form-data';
import { getSession } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import { SignalPasskeys } from '@/components/Passkey/SignalPasskeys';
import { resendEmailVerificationMail } from '@/lib/mail/email-verification';
import { updateUsername } from '@/lib/username';

export const updateSettings = createAction(async (_, formData) => {
  await updateUsername(getFormDataString(formData, 'username'));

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
