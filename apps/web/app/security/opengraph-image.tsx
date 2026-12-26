import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Security & Trust',
    description: 'Who runs gw2.me, what it stores, what applications can access, and what happens when you revoke access.',
  });
}
