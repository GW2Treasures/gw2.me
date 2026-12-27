import { bannerText } from '@/app/dev/docs/integration-guide/metadata';
import { Icon } from '@gw2treasures/ui';
import Link from 'next/link';
import type { FC } from 'react';
import styles from './IntegrationGuideBanner.module.css';

/** Links to the integration guide, available as `::guide` in markdown */
export const IntegrationGuideBanner: FC = () => (
  <Link href="/dev/docs/integration-guide" className={styles.banner}>
    <span className={styles.icon}><Icon icon="developer"/></span>
    <span className={styles.text}>The <b>Integration Guide</b> {bannerText}</span>
    <Icon icon="chevron-right" className={styles.chevron}/>
  </Link>
);
