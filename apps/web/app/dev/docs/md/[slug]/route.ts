import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { docSlugs } from '../../docs';

// the files are only read during the build
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return ['index', ...docSlugs].map((slug) => ({ slug }));
}

/** Raw markdown of a doc, available at `/dev/docs/:slug.md` and with `Accept: text/markdown` at `/dev/docs/:slug` (see rewrites in next.config.ts) */
export async function GET(_: Request, { params }: RouteContext<'/dev/docs/md/[slug]'>) {
  const { slug } = await params;
  const markdown = await readFile(join(process.cwd(), 'app/dev/docs/_content', `${slug}.md`), 'utf-8');

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
    },
  });
}
