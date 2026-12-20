import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Manage Applications',
    description: 'Register and configure your application and its OAuth clients to start using gw2.me.',
    section: 'Developer Documentation',
  });
}
