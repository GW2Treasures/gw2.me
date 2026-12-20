import { MetadataRoute } from 'next';
import { getUrl } from '@/lib/url';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    '/',
    '/login',
    '/discover',
    '/extension',
    '/dev/docs',
    '/legal',
    '/privacy',
  ].map((path) => ({ url: getUrl(path).toString() }));
}
