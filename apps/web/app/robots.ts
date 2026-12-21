import { MetadataRoute } from 'next';
import { getUrl } from '@/lib/url';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api',
        '/auth/',
      ]
    },
    sitemap: (await getUrl('/sitemap.xml')).toString(),
  };
}
