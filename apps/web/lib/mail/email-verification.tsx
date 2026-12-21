import VerifyEmailMail from '@gw2me/emails/verify-email';
import { database } from '../database';
import { sendMail } from '../mail';
import { createHash, randomBytes } from 'node:crypto';
import { getUrl } from '../url';

/** How long an email verification link is valid (24 hours) */
export const EMAIL_VERIFICATION_TOKEN_LIFETIME = 24 * 60 * 60 * 1000;

/** Minimum time between two verification mails for the same email (5 minutes) */
export const EMAIL_VERIFICATION_RESEND_COOLDOWN = 5 * 60 * 1000;

/** Sends a verification mail with a new token, without checking the resend cooldown */
export async function sendEmailVerificationMail(emailId: string) {
  const token = generateEmailVerificationToken();
  const tokenHash = hashEmailVerificationToken(token);

  const db = await database();
  // only the hash of the token is stored, the token itself is only included in the mail
  await db.userEmail.update({
    where: { id: emailId },
    data: { verificationToken: tokenHash, verificationTokenCreatedAt: new Date() },
  });

  await deliverEmailVerificationMail(token, tokenHash);
}

/**
 * Sends a new verification mail for an unverified email of `userId`, unless one was sent recently.
 * `where` identifies the email (by `id` or by the hashed `verificationToken`).
 */
export async function resendEmailVerificationMail(userId: string, where: { id: string } | { verificationToken: string }): Promise<{ error: string } | { success: string }> {
  const token = generateEmailVerificationToken();
  const tokenHash = hashEmailVerificationToken(token);

  const db = await database();
  // check the cooldown and store the new token in a single query,
  // so concurrent requests can't all pass the cooldown check and send multiple mails
  const { count } = await db.userEmail.updateMany({
    where: {
      ...where,
      userId,
      verified: false,
      OR: [
        { verificationTokenCreatedAt: null },
        { verificationTokenCreatedAt: { lte: new Date(Date.now() - EMAIL_VERIFICATION_RESEND_COOLDOWN) }},
      ]
    },
    data: { verificationToken: tokenHash, verificationTokenCreatedAt: new Date() },
  });

  if(count !== 1) {
    // nothing was updated, check if the email exists to show the right error
    const exists = await db.userEmail.count({ where: { ...where, userId, verified: false }});

    return exists
      ? { error: 'A verification email was sent recently. Please wait a few minutes before requesting a new one.' }
      : { error: 'Email not found' };
  }

  try {
    await deliverEmailVerificationMail(token, tokenHash);
  } catch(e) {
    console.error(e);
    return { error: 'The verification email could not be sent. Please try again later.' };
  }

  return { success: 'Verification email sent' };
}

/**
 * Sends the verification mail for the email that has `tokenHash` stored.
 * If sending fails, the token is removed again (so the cooldown does not block a retry) and the error is rethrown.
 */
async function deliverEmailVerificationMail(token: string, tokenHash: string) {
  const db = await database();
  const { email, user } = await db.userEmail.findUniqueOrThrow({
    where: { verificationToken: tokenHash },
    select: { email: true, user: { select: { name: true }}}
  });

  const verifyLink = await getUrl(`/emails/verify?token=${token}`);
  const profileLink = await getUrl('/profile');

  try {
    await sendMail(
      'Verify your email address for gw2.me',
      { name: user.name, address: email },
      <VerifyEmailMail
        username={user.name}
        email={email}
        verifyLink={verifyLink.toString()}
        profileLink={profileLink.toString()}
        expiresInHours={EMAIL_VERIFICATION_TOKEN_LIFETIME / (60 * 60 * 1000)}/>
    );
  } catch(e) {
    // only reset this token, a newer token might have been created in the meantime
    await db.userEmail.updateMany({
      where: { verificationToken: tokenHash },
      data: { verificationToken: null, verificationTokenCreatedAt: null },
    });

    throw e;
  }
}

function generateEmailVerificationToken(): string {
  return randomBytes(16).toString('base64url');
}

export function hashEmailVerificationToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/** Returns the oldest creation date a verification token can have to still be valid */
export function getEmailVerificationTokenMinCreatedAt(): Date {
  return new Date(Date.now() - EMAIL_VERIFICATION_TOKEN_LIFETIME);
}
