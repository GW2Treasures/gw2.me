import { database } from '@/lib/database';
import { getEmailVerificationTokenMinCreatedAt, hashEmailVerificationToken } from '@/lib/mail/email-verification';
import { getSession } from '@/lib/session';
import { LoginForm } from '@/app/login/form';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { Metadata } from 'next';
import { VerifyEmailForm } from './verify-form';
import { ResendVerificationForm } from './resend-form';
import { Buttons, ReturnToProfileButton } from './buttons';

export default async function VerifyEmailPage({ searchParams }: PageProps<'/emails/verify'>) {
  const { token: tokenParam } = await searchParams;
  const token = Array.isArray(tokenParam) ? tokenParam[0] : tokenParam;

  // look up the unverified email with this token
  // (the email is looked up by the hash of the token, the token itself is never stored)
  const email = token ? await findEmailByToken(token) : null;

  if(!token || !email) {
    return (
      <>
        <Headline id="verify">Verify email address</Headline>
        <div>
          <Notice icon="cancel" type="error">This verification link is invalid or was already used.</Notice>
          <Buttons><ReturnToProfileButton/></Buttons>
        </div>
      </>
    );
  }

  const session = await getSession();

  // the user has to be logged in to verify an email address
  if(!session) {
    return (
      <>
        <Headline id="verify">Verify email address</Headline>
        <p>Log in to the gw2.me account that added this email address to verify it.</p>
        <LoginForm returnTo={`/emails/verify?token=${encodeURIComponent(token)}`}/>
      </>
    );
  }

  // the email can only be verified by the user that added it
  if(session.userId !== email.userId) {
    return (
      <>
        <Headline id="verify">Verify email address</Headline>
        <div>
          <Notice icon="cancel" type="error">
            This verification link belongs to a different gw2.me account. Log in to the account that added this email address to verify it.
            If you did not add this email address to gw2.me, you can ignore the verification email.
          </Notice>
          <Buttons><ReturnToProfileButton/></Buttons>
        </div>
      </>
    );
  }

  // expired links can't be used anymore, but the user can request a new one
  if(!email.verificationTokenCreatedAt || email.verificationTokenCreatedAt <= getEmailVerificationTokenMinCreatedAt()) {
    return (
      <>
        <Headline id="verify">Verify email address</Headline>
        <ResendVerificationForm token={token} email={email.email}/>
      </>
    );
  }

  // the verification only happens after the user confirms it (POST),
  // so opening the link (for example by a link scanner) does not verify the email
  return (
    <>
      <Headline id="verify">Verify email address</Headline>
      <VerifyEmailForm token={token} email={email.email} username={email.user.name}/>
    </>
  );
}

async function findEmailByToken(token: string) {
  const db = await database();
  return db.userEmail.findUnique({
    where: { verificationToken: hashEmailVerificationToken(token), verified: false },
    select: { email: true, userId: true, verificationTokenCreatedAt: true, user: { select: { name: true }}}
  });
}

export const metadata: Metadata = {
  title: 'Verify email address'
};
