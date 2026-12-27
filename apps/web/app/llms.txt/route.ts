import { docSlugs, getDoc } from '@/app/dev/docs/docs';
import { metadata as integrationGuide } from '@/app/dev/docs/integration-guide/metadata';
import { metadata as overview } from '@/app/dev/docs/_content/index.md';
import { getUrl } from '@/lib/url';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

/** Index of the developer docs for LLMs, see https://llmstxt.org/ */
export async function GET() {
  const docs = await Promise.all(docSlugs.map(async (slug) => {
    const { metadata } = await getDoc(slug);
    return getEntry(`/dev/docs/${slug}.md`, metadata);
  }));

  const content = [
    '# gw2.me',
    '',
    '> gw2.me lets users manage their Guild Wars 2 accounts and authorize applications to access the Guild Wars 2 API on their behalf, using OAuth 2.0.',
    '',
    '## Developer Documentation',
    '',
    await getEntry('/dev/docs.md', overview),
    await getEntry('/dev/docs/integration-guide.md', integrationGuide),
    ...docs,
    '',
  ].join('\n');

  return new Response(content, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

async function getEntry(path: string, { title, description }: { title: string, description: string }) {
  return `- [${title}](${await getUrl(path)}): ${description}`;
}
