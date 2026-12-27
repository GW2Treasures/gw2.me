import { createOgImage } from '@/lib/og-image';
import { metadata } from './metadata';

export { size, contentType } from '@/lib/og-image';

export default function Image() {
  return createOgImage({ ...metadata, section: 'Developer Documentation' });
}
