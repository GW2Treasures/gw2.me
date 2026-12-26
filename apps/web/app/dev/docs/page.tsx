import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import type { Metadata } from 'next';
import Content, { metadata as frontmatter } from './_content/index.md';
import styles from './layout.module.css';

export default function DevDocsIndexPage() {
  return (
    <PageLayout className={styles.layout}>
      <PageTitle>Documentation</PageTitle>
      <Content/>
    </PageLayout>
  );
}

export const metadata: Metadata = {
  title: frontmatter.title,
  description: frontmatter.description,
  alternates: {
    canonical: '/dev/docs',
    types: { 'text/markdown': '/dev/docs.md' },
  },
};
