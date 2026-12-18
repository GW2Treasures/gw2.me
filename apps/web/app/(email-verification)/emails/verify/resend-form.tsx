'use client';

import { SubmitButton } from '@gw2treasures/ui/components/Form/Buttons/SubmitButton';
import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { useActionState, type FC } from 'react';
import { resendVerification } from './actions';
import styles from './page.module.css';
import { Buttons, ReturnToProfileButton } from './buttons';

export interface ResendVerificationFormProps {
  token: string,
  email: string,
}

/**
 * Shown for expired verification links.
 * After a new mail was sent the old link is invalid, so the button is replaced by a success message.
 */
export const ResendVerificationForm: FC<ResendVerificationFormProps> = ({ token, email }) => {
  const [state, formAction] = useActionState<FormState, FormData>(resendVerification, {});

  if(state.success) {
    return (
      <div>
        <Notice icon="checkmark">A new verification email was sent to <b>{email}</b>. Use the link in the new email to verify your email address.</Notice>
        <Buttons><ReturnToProfileButton/></Buttons>
      </div>
    );
  }

  return (
    <form action={formAction}>
      {state.error && (<Notice type="error">{state.error}</Notice>)}
      <input type="hidden" name="token" value={token}/>
      <Notice icon="cancel" type="error">This verification link for <b>{email}</b> has expired.</Notice>
      <Buttons>
        <ReturnToProfileButton/>
        <SubmitButton icon="mail" flex className={styles.button}>Resend verification</SubmitButton>
      </Buttons>
    </form>
  );
};
