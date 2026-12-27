import { getUrl } from '@/lib/url';
import type { NextRequest } from 'next/server';
import { createMarkdown } from '../../integration-guide/questions';
import { steps } from '../../integration-guide/steps';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

/** Markdown version of the integration guide, the content depends on the answers in the query */
export async function GET(request: NextRequest) {
  const markdown = createMarkdown(steps, request.nextUrl.searchParams, await getUrl('/dev/docs/integration-guide.md'));

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Vary': 'Accept',
    },
  });
}
