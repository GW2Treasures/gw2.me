import { makeLinksAbsolute } from '@/lib/markdown/links';
import { getBaseUrl, getUrl } from '@/lib/url';
import { notFound } from 'next/navigation';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { docSlugs, getDoc, markdownSlugs } from '../../docs';
import { bannerText } from '../../integration-guide/metadata';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

/** Most important docs, linked at the end of every doc */
const footerSlugs = ['access-tokens', 'gw2-api', 'scopes', 'libraries'];

/** Raw markdown of a doc, available at `/dev/docs/:slug.md` and with `Accept: text/markdown` at `/dev/docs/:slug` (see rewrites in next.config.ts) */
export async function GET(_: Request, { params }: RouteContext<'/dev/docs/md/[slug]'>) {
  const { slug } = await params;

  if(slug !== 'index' && !docSlugs.includes(slug)) {
    notFound();
  }

  const markdown = await readFile(join(process.cwd(), 'app/dev/docs/_content', `${slug}.md`), 'utf-8');
  // the banner has no content in markdown
  const withBannerText = markdown.replace(/^::guide$/m, `The [Integration Guide](/dev/docs/integration-guide) ${bannerText}`);
  const content = makeLinksAbsolute(withBannerText, await getBaseUrl(), markdownSlugs);

  return new Response(`${content.trimEnd()}\n\n${await getFooter(slug)}`, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
    },
  });
}

/** Links to other docs, so agents can find them if they only know a single doc */
async function getFooter(currentSlug: string) {
  const links = await Promise.all(footerSlugs.filter((slug) => slug !== currentSlug).map(async (slug) => {
    const { metadata } = await getDoc(slug);
    return `- [${metadata.title}](${await getUrl(`/dev/docs/${slug}.md`)})`;
  }));

  return [
    '---',
    '',
    'More gw2.me documentation:',
    '',
    `- [Integration Guide](${await getUrl('/dev/docs/integration-guide.md')})`,
    ...links,
    `- [All documentation](${await getUrl('/llms.txt')})`,
    '',
  ].join('\n');
}
