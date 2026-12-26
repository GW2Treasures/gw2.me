import 'server-only';
import { notFound } from 'next/navigation';

/** Slugs of all docs in `_content` */
export const docSlugs = ['access-tokens'];

/** Get the compiled markdown of a doc and its frontmatter */
export function getDoc(slug: string) {
  if(!docSlugs.includes(slug)) {
    notFound();
  }

  return import(`./_content/${slug}.md`) as Promise<typeof import('*.md')>;
}
