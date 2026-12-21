'use server';

import { createAction } from '@/lib/actions';
import { database } from '@/lib/database';
import { getFormDataString } from '@/lib/form-data';
import { getEmailVerificationTokenMinCreatedAt, hashEmailVerificationToken, resendEmailVerificationMail } from '@/lib/mail/email-verification';
import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';

export const verifyEmail = createAction(async (_, formData) => {
  const session = await getSession();

  if(!session) {
    return { error: 'Not logged in' };
  }

  const token = getFormDataString(formData, 'token');

  if(!token) {
    return { error: 'This verification link is invalid or has expired.' };
  }

  const db = await database();
  // only verify the email if the token is valid, not expired and belongs to an email of the current user
  const { count } = await db.userEmail.updateMany({
    where: {
      verificationToken: hashEmailVerificationToken(token),
      verified: false,
      verificationTokenCreatedAt: { gt: getEmailVerificationTokenMinCreatedAt() },
      userId: session.userId,
    },
    data: { verified: true, verifiedAt: new Date(), verificationToken: null, verificationTokenCreatedAt: null }
  });

  if(count !== 1) {
    return { error: 'This verification link is invalid or has expired.' };
  }

  // without JavaScript (form submitted before hydration) the browser renders this page again,
  // which can't show the result because the token was used. Redirect to the profile instead,
  // which shows the email as verified. `VerifyEmailForm` only adds the `js` field once hydrated.
  if(getFormDataString(formData, 'js') !== '1') {
    redirect('/profile');
  }

  // no revalidatePath here: it would re-render this page, which can't find the (now used) token anymore
  // and would replace the success message with an error. The profile page is dynamic and always fresh.
  return { success: 'Your email address was verified.' };
});

export const resendVerification = createAction(async (_, formData) => {
  const session = await getSession();

  if(!session) {
    return { error: 'Not logged in' };
  }

  const token = getFormDataString(formData, 'token');

  if(!token) {
    return { error: 'This verification link is invalid.' };
  }

  // the token identifies the email, the helper makes sure it belongs to the current user and is not verified yet
  return resendEmailVerificationMail(session.userId, { verificationToken: hashEmailVerificationToken(token) });
});
