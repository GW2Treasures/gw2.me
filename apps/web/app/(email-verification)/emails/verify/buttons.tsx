import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import type { FC, ReactNode } from 'react';
import styles from './page.module.css';

/** Row of equally sized buttons at the bottom of the verify page */
export const Buttons: FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <div className={styles.buttons}>{children}</div>
  );
};

export const ReturnToProfileButton: FC = () => {
  return (
    <LinkButton href="/profile" appearance="tertiary" flex className={styles.button}>Return to Profile</LinkButton>
  );
};
