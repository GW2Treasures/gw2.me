import styles from '../(authorize)/layout.module.css';

export default function EmailVerificationLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className={styles.wrapper}>
      <main className={styles.box}>
        {children}
      </main>
    </div>
  );
}
