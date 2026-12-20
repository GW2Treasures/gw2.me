import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Discover',
    description: 'Discover applications with gw2.me integration',
  });
}
