import { createOgImage } from '@/lib/og-image';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({
    title: 'Federated Credential Management (FedCM)',
    description: 'Use Federated Credential Management (FedCM) to let users sign in to your website with gw2.me.',
    section: 'Developer Documentation',
  });
}
