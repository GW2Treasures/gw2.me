import { DocsPage } from '@/components/Docs/DocsPage';
import type { Metadata } from 'next';
import { getDoc } from '../docs';

export default async function DevDocsPage({ params }: PageProps<'/dev/docs/[slug]'>) {
  const { slug } = await params;
  const { default: Content, metadata } = await getDoc(slug);

  return (
    <DocsPage title={metadata.title} markdownHref={`/dev/docs/${slug}.md`}>
      <Content/>
    </DocsPage>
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
