import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Privacy Policy',
    description: 'Learn what information gw2.me collects, how it is used, and your rights under GDPR and CCPA.',
  });
}
