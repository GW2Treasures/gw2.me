import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Legal Notice',
    description: 'Legal notice for gw2.me, including contact details, liability and copyright information.',
  });
}
