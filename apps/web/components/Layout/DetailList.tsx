import type { FC, ReactNode } from 'react';
import styles from './DetailList.module.css';

export interface DetailListProps {
  children: ReactNode,
}

/** Grid of labeled values, use with `<Detail>` */
export const DetailList: FC<DetailListProps> = ({ children }) => (
  <dl className={styles.list}>{children}</dl>
);

export interface DetailProps {
  label: ReactNode,
  children: ReactNode,
}

export const Detail: FC<DetailProps> = ({ label, children }) => (
  <div className={styles.detail}>
    <dt className={styles.label}>{label}</dt>
    <dd className={styles.value}>{children || '-'}</dd>
  </div>
);
