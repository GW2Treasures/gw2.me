import { getGw2MeUrl, getPKCEPair } from '@/lib/client';
import { env } from '@/lib/env';
import { Icon } from '@gw2treasures/ui';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FedCm } from './fed-cm';

export default function FedCMPage() {
  return (
    <div>
      <Headline id="fed-cm">Federated Credential Management (FedCM)</Headline>

      <p>
        This page is a demo to try FedCM. You can read more about FedCM in the{' '}
        <Suspense fallback="FedCM Developer Documentation.">
          <DocsLink/>
        </Suspense>
      </p>

      <Suspense fallback={<Icon icon="loading"/>}>
        <FedCmDemo/>
      </Suspense>
    </div>
  );
}

async function DocsLink() {
  const gw2meUrl = await getGw2MeUrl();

  return (
    <Link href={new URL('/dev/docs/fed-cm', gw2meUrl).toString()}>FedCM Developer Documentation.</Link>
  );
}

async function FedCmDemo() {
  const [clientId, gw2meUrl, { challenge }] = await Promise.all([
    env('DEMO_CLIENT_ID'),
    getGw2MeUrl(),
    getPKCEPair(),
  ]);

  return (
    <FedCm clientId={clientId} gw2meUrl={gw2meUrl} pkceChallenge={challenge}/>
  );
}

export const metadata: Metadata = {
  title: 'FedCM'
};
