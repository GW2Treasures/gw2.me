import type { FC } from 'react';
import type { InterstitialProps } from './types';

/** The form fields required by every interstitial action */
export const InterstitialFields: FC<InterstitialProps> = ({ interstitial, returnTo }) => {
  return (
    <>
      <input type="hidden" name="id" value={interstitial.id}/>
      <input type="hidden" name="returnTo" value={returnTo}/>
    </>
  );
};
