import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Refreshing Access Tokens',
    description: 'Learn when and how to use refresh tokens to get fresh gw2.me access tokens.',
    section: 'Developer Documentation',
  });
}
