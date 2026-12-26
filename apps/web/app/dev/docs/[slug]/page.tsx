import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import type { Metadata } from 'next';
import { getDoc } from '../docs';
import styles from '../layout.module.css';

export default async function DevDocsPage({ params }: PageProps<'/dev/docs/[slug]'>) {
  const { slug } = await params;
  const { default: Content, metadata } = await getDoc(slug);

  return (
    <PageLayout className={styles.layout}>
      <PageTitle>{metadata.title}</PageTitle>
      <Content/>
    </PageLayout>
  );
}

export async function generateMetadata({ params }: PageProps<'/dev/docs/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const { metadata: { title, description }} = await getDoc(slug);

  return {
    title,
    description,
    alternates: {
      canonical: `/dev/docs/${slug}`,
      types: { 'text/markdown': `/dev/docs/${slug}.md` },
    },
  };
}
