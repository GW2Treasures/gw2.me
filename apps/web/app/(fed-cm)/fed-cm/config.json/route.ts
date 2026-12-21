import { getUrl } from '@/lib/url';
import type { IdentityProviderAPIConfig } from '@fedcm/server';
import { NextResponse } from 'next/server';
import icon40 from './fed-cm-40.png';

export async function GET() {
  return NextResponse.json<IdentityProviderAPIConfig>({
    accounts_endpoint: await getUrl('/fed-cm/accounts'),
    client_metadata_endpoint: await getUrl('/fed-cm/client-metadata'),
    id_assertion_endpoint: await getUrl('/fed-cm/assert'),
    login_url: await getUrl('/fed-cm/login'),
    branding: {
      name: 'gw2.me',
      background_color: '#b7000d',
      color: '#ffffff',
      icons: [{ url: (await getUrl(icon40.src)).toString(), size: 40 }]
    }
  });
}
