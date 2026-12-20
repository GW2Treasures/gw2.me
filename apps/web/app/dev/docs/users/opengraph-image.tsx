import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Users',
    description: 'Get details about users who authorized your application and store per-user settings with the gw2.me API.',
    section: 'Developer Documentation',
  });
}
