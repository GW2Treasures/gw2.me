import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Getting OAuth Access Tokens',
    description: 'Learn how to authorize users with OAuth 2.0 and PKCE to get gw2.me access tokens for your application.',
    section: 'Developer Documentation',
  });
}
