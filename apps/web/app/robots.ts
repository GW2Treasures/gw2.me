import { MetadataRoute } from 'next';
import { getUrl } from '@/lib/url';

// `BASE_URL` is only available at runtime
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api',
        '/auth',
        '/authorize',
        '/fed-cm',
      ]
    },
    sitemap: getUrl('/sitemap.xml').toString(),
  };
}
