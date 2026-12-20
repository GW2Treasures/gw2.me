import 'server-only';

import { getBaseUrl } from '@/lib/url';

export async function getRelyingParty() {
  const url = await getBaseUrl();

  return {
    rpName: 'gw2.me',
    rpID: url.hostname,
    origin: url.origin,
  };
}
