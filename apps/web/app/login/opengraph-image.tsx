import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Login',
    description: 'Log in to gw2.me to manage your Guild Wars 2 accounts and the applications you have authorized.',
  });
}
