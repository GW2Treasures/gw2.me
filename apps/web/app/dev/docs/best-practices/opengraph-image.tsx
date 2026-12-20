import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Best Practices',
    description: 'Best practices for integrating gw2.me into your application.',
    section: 'Developer Documentation',
  });
}
