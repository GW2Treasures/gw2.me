import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'API Reference',
    description: 'Reference documentation for the gw2.me API.',
    section: 'Developer Documentation',
  });
}
