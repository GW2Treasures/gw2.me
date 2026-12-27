import { DocsPage } from '@/components/Docs/DocsPage';
import type { Metadata } from 'next';
import Content, { metadata as frontmatter } from './_content/index.md';

export default function DevDocsIndexPage() {
  return (
    <DocsPage title="Documentation" markdownHref="/dev/docs.md">
      <Content/>
    </DocsPage>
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
