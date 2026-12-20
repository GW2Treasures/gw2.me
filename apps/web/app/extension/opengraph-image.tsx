import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Browser Extension',
    description: 'Get the gw2.me browser extension',
  });
}
