import { createLandingOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createLandingOgImage({ tagline: 'Securely manage your Guild Wars 2 API keys' });
}
