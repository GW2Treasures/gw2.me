import { getUrl } from '@/lib/url';
import type { IdentityProviderAPIConfig } from '@fedcm/server';
import { NextResponse } from 'next/server';
import icon40 from './fed-cm-40.png';

export function GET() {
  return NextResponse.json<IdentityProviderAPIConfig>({
    accounts_endpoint: getUrl('/fed-cm/accounts'),
    client_metadata_endpoint: getUrl('/fed-cm/client-metadata'),
    id_assertion_endpoint: getUrl('/fed-cm/assert'),
    login_url: getUrl('/fed-cm/login'),
    branding: {
      name: 'gw2.me',
      background_color: '#b7000d',
      color: '#ffffff',
      icons: [{ url: getUrl(icon40.src).toString(), size: 40 }]
    }
  });
}
