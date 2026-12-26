import { createOgImage } from '@/lib/og-image';
import { docSlugs, getDoc } from '../docs';

export { size, contentType } from '@/lib/og-image';

// render the images during the build, the fonts are not available at runtime
export function generateStaticParams() {
  return docSlugs.map((slug) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { metadata: { title, description }} = await getDoc(slug);

  return createOgImage({ title, description, section: 'Developer Documentation' });
}
