import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Branding',
    description: 'Branding guidelines, logos and colors to use when referring to gw2.me in your application.',
    section: 'Developer Documentation',
  });
}
