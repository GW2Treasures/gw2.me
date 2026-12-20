import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Access the Guild Wars 2 API',
    description: 'Get the Guild Wars 2 accounts a user shared with your app and request short-lived subtokens to access the Guild Wars 2 API.',
    section: 'Developer Documentation',
  });
}
