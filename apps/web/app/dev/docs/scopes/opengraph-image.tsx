import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Scopes',
    description: 'All scopes supported by gw2.me and the permissions they grant your application.',
    section: 'Developer Documentation',
  });
}
