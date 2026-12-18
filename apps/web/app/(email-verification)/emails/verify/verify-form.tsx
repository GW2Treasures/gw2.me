'use client';

import { SubmitButton } from '@gw2treasures/ui/components/Form/Buttons/SubmitButton';
import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { useActionState, useSyncExternalStore, type FC } from 'react';
import { verifyEmail } from './actions';
import styles from './page.module.css';
import { Buttons, ReturnToProfileButton } from './buttons';

export interface VerifyEmailFormProps {
  token: string,
  email: string,
  username: string,
}

/**
 * Asks the user to confirm the verification.
 * After the email was verified the link can't be used again, so the button is replaced by a success message.
 */
export const VerifyEmailForm: FC<VerifyEmailFormProps> = ({ token, email, username }) => {
  const [state, formAction] = useActionState<FormState, FormData>(verifyEmail, {});
  const hydrated = useHydrated();

  if(state.success) {
    return (
      <div>
        <Notice icon="checkmark"><b>{email}</b> was verified for your gw2.me account <b>{username}</b>.</Notice>
        <Buttons><ReturnToProfileButton/></Buttons>
      </div>
    );
  }

  return (
    <form action={formAction}>
      {state.error && (<Notice type="error">{state.error}</Notice>)}
      <input type="hidden" name="token" value={token}/>
      {/* tells the action that JavaScript is loaded and this form can show the result (otherwise it redirects to /profile) */}
      {hydrated && <input type="hidden" name="js" value="1"/>}
      <p>Do you want to verify <b>{email}</b> for your gw2.me account <b>{username}</b>?</p>
      <Buttons>
        <ReturnToProfileButton/>
        <SubmitButton icon="checkmark" flex className={styles.button}>Verify email address</SubmitButton>
      </Buttons>
    </form>
  );
};

const subscribe = () => () => {};

/** `false` during server rendering and hydration, `true` afterwards */
function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
