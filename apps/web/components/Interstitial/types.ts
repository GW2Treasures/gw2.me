import type { ReactNode } from 'react';
import type { UserInterstitial } from '@gw2me/database';

export interface InterstitialProps {
  interstitial: UserInterstitial,

  /** Where to continue after the interstitial */
  returnTo: string,
}

export interface InterstitialComponentProps extends InterstitialProps {
  /**
   * Other buttons (for example "Not now"), shown next to the submit button.
   * They belong to different forms, otherwise pressing enter in a text input would trigger the first one instead of the submit button.
   */
  actions?: ReactNode,
}
