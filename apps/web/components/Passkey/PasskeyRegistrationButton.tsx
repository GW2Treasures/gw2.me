'use client';

import { Button } from '@gw2treasures/ui/components/Form/Button';
import { startRegistration } from '@simplewebauthn/browser';
import { unstable_rethrow as rethrow } from 'next/navigation';
import { useCallback, useTransition, type FC } from 'react';
import { useShowNotice } from '../NoticeContext/NoticeContext';
import { getRegistrationOptions, submitRegistration } from './actions';
import { useBrowserSupportsPasskeys } from './use-browser-supports-passkeys';

export const PasskeyRegistrationButton: FC = () => {
  const supportsPasskeys = useBrowserSupportsPasskeys();
  const [pending, startTransition] = useTransition();
  const notice = useShowNotice();

  const handleClick = useCallback(() => startTransition(async () => {
    // hide any notice that might still be visible
    notice.show(null);

    try {
      // get registration options from server
      const registrationOptions = await getRegistrationOptions({ type: 'add' });

      if('error' in registrationOptions) {
        notice.show({ type: 'error', children: registrationOptions.error });
        return;
      }

      // start passkey registration
      const registration = await startRegistration({ optionsJSON: registrationOptions.options });

      // submit registration to server to verify challenge and store passkey
      const { error } = await submitRegistration({ type: 'add' }, registrationOptions.challenge, registration);

      // successful registrations redirect, so this is only reached if there was an error
      notice.show({ type: 'error', children: error });
    } catch (e) {
      rethrow(e);
      console.error(e);

      if(e instanceof Error) {
        if(e.name === 'InvalidStateError') {
          // don't show any error, local device is already registered
          return;
        } else if(e.name === 'NotAllowedError') {
          // user has canceled
          notice.show({ type: 'error', children: 'Passkey registration canceled.' });

          return;
        }
      }

      notice.show({ type: 'error', icon: 'warning', children: 'Unknown error during passkey registration.' });
    }
  }), [notice]);

  return (
    <Button icon={pending ? 'loading' : 'passkey'} disabled={!supportsPasskeys || pending} onClick={handleClick}>Add Passkey</Button>
  );
};
