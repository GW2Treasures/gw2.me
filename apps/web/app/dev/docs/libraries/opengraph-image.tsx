import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Client Libraries',
    description: 'Official and third-party client libraries and example projects for integrating gw2.me.',
    section: 'Developer Documentation',
  });
}
