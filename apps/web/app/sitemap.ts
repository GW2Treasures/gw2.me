import { MetadataRoute } from 'next';
import { getUrl } from '@/lib/url';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
    '/',
    '/login',
    '/discover',
    '/extension',
    '/dev/docs',
    '/dev/docs/integration-guide',
    '/dev/docs/manage-apps',
    '/dev/docs/access-tokens',
    '/dev/docs/refresh-tokens',
    '/dev/docs/gw2-api',
    '/dev/docs/users',
    '/dev/docs/scopes',
    '/dev/docs/fed-cm',
    '/dev/docs/best-practices',
    '/dev/docs/branding',
    '/dev/docs/api-reference',
    '/dev/docs/libraries',
    '/security',
    '/legal',
    '/privacy',
  ];

  return Promise.all(paths.map(async (path) => ({ url: (await getUrl(path)).toString() })));
}
