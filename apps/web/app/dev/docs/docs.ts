import 'server-only';
import { notFound } from 'next/navigation';

/** Slugs of all docs in `_content`, except for the index */
export const docSlugs = [
  'manage-apps',
  'access-tokens',
  'refresh-tokens',
  'gw2-api',
  'users',
  'scopes',
  'fed-cm',
  'best-practices',
  'branding',
  'api-reference',
  'libraries',
];

/** Slugs of all docs that are available as markdown, including pages that are not in `_content` */
export const markdownSlugs = ['integration-guide', ...docSlugs];

/** Get the compiled markdown of a doc and its frontmatter */
export function getDoc(slug: string) {
  if(!docSlugs.includes(slug)) {
    notFound();
  }

  return import(`./_content/${slug}.md`) as Promise<typeof import('*.md')>;
}
