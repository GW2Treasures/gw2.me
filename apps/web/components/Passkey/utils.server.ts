import 'server-only';

import { getBaseUrl } from '@/lib/url';

export function getRelyingParty() {
  const url = getBaseUrl();

  return {
    rpName: 'gw2.me',
    rpID: url.hostname,
    origin: url.origin,
  };
}
