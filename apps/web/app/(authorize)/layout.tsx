import type { Metadata } from 'next';
import styles from './layout.module.css';

export default function AuthorizeLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className={styles.wrapper}>
      <main className={styles.box}>
        {children}
      </main>
    </div>
  );
}

export const metadata: Metadata = {
  robots: { index: false },
};
