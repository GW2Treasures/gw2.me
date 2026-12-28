import type { FC } from 'react';
import type { InterstitialType } from '@gw2me/database';
import { Button } from '@gw2treasures/ui/components/Form/Button';
import { Form } from '@gw2treasures/ui/components/Form/Form';
import { skip } from './actions';
import { ConfirmUsername } from './ConfirmUsername';
import styles from './Interstitial.module.css';
import { InterstitialFields } from './InterstitialFields';
import type { InterstitialComponentProps } from './types';

interface InterstitialDefinition {
  title: string,
  component: FC<InterstitialComponentProps>,
}

export const interstitials: Record<InterstitialType, InterstitialDefinition> = {
  ConfirmUsername: {
    title: 'Confirm your username',
    component: ConfirmUsername,
  },
};

export const Interstitial: FC<InterstitialComponentProps> = ({ interstitial, returnTo, actions }) => {
  const { component: Component } = interstitials[interstitial.type];

  if(interstitial.blocking) {
    return <Component interstitial={interstitial} returnTo={returnTo} actions={actions}/>;
  }

  return (
    <div>
      <Component interstitial={interstitial} returnTo={returnTo} actions={(
        <>
          {actions}
          <Button type="submit" form="skip-interstitial" flex appearance="tertiary" className={styles.button}>Not now</Button>
        </>
      )}/>
      <Form id="skip-interstitial" action={skip}>
        <InterstitialFields interstitial={interstitial} returnTo={returnTo}/>
      </Form>
    </div>
  );
};
