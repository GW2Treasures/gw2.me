import type { FC } from 'react';
import { SubmitButton } from '@gw2treasures/ui/components/Form/Buttons/SubmitButton';
import { Form } from '@gw2treasures/ui/components/Form/Form';
import { Label } from '@gw2treasures/ui/components/Form/Label';
import { TextInput } from '@gw2treasures/ui/components/Form/TextInput';
import { database } from '@/lib/database';
import { getUser } from '@/lib/session';
import { confirmUsername } from './actions';
import styles from './Interstitial.module.css';
import { InterstitialFields } from './InterstitialFields';
import type { InterstitialComponentProps } from './types';

export const ConfirmUsername: FC<InterstitialComponentProps> = async ({ interstitial, returnTo, actions }) => {
  const user = await getUser();

  // if the username was already taken on signup, suggest it anyway but let the user know if it is still taken
  const { requestedUsername } = interstitial;
  const isTaken = requestedUsername !== null && await isUsernameTaken(requestedUsername);

  return (
    <Form action={confirmUsername}>
      <InterstitialFields interstitial={interstitial} returnTo={returnTo}/>
      <div className={styles.form}>
        <p className={styles.intro}>Before continuing, please confirm your username.</p>
        <Label label="Username">
          <TextInput name="username" defaultValue={requestedUsername ?? user?.name} autoComplete="username"/>
        </Label>
        {isTaken && (
          <p className={styles.description}><b>{requestedUsername}</b> is already taken. Please choose a different name.</p>
        )}
        <p className={styles.description}>Applications you authorize can see your username. You can change it at any time in your profile.</p>
        <div className={styles.buttons}>
          {actions}
          <SubmitButton icon="checkmark" flex className={styles.button}>Confirm Username</SubmitButton>
        </div>
      </div>
    </Form>
  );
};

async function isUsernameTaken(name: string): Promise<boolean> {
  const db = await database();
  const user = await db.user.findUnique({ where: { name }, select: { id: true }});

  return user !== null;
}
