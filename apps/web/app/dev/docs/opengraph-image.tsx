import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Developer Documentation',
    description: 'Documentation for integrating gw2.me',
  });
}
