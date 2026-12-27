import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import type { FC, ReactNode } from 'react';
import { CopyMarkdownButton } from './CopyMarkdownButton';
import styles from './DocsPage.module.css';

interface DocsPageProps {
  title: string,
  /** Path of the raw markdown, shows buttons to view and copy it */
  markdownHref?: string,
  children: ReactNode,
}

/** Layout of docs written in markdown */
export const DocsPage: FC<DocsPageProps> = ({ title, markdownHref, children }) => (
  <PageLayout className={styles.page}>
    <div className={styles.header}>
      <PageTitle>{title}</PageTitle>
      {markdownHref && (
        <div className={styles.actions}>
          <LinkButton href={markdownHref} external appearance="tertiary" icon={markdownIcon}>View as Markdown</LinkButton>
          <CopyMarkdownButton href={markdownHref}/>
        </div>
      )}
    </div>
    {children}
  </PageLayout>
);

const markdownIcon = (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 16 16">
    <path stroke="currentColor" d="M3 12.5h11a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 14 4.5H3A1.5 1.5 0 0 0 1.5 6v5A1.5 1.5 0 0 0 3 12.5Z"/>
    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" d="M3.5 10.5v-4l2 2.5 2-2.5v4m4-4v4m2-2-2 2-2-2"/>
  </svg>
);
