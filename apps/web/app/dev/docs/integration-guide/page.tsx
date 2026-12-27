import { DocsPage } from '@/components/Docs/DocsPage';
import { getSession } from '@/lib/session';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Guide } from './guide';
import { metadata as guideMetadata } from './metadata';
import { steps } from './steps';

export default async function DevDocsIntegrationGuidePage() {
  const session = await getSession();

  return (
    <DocsPage title={guideMetadata.title}>
      <p>
        Answer a few questions about your app to get the steps for adding gw2.me, whether you are starting from scratch or already have a login or API keys.
        The guide only covers the basics, so you might have to handle some edge cases specific to your app yourself.
        If you get stuck, <Link href="/dev/docs#support">ask for help</Link>.
      </p>

      <Guide steps={steps} rememberAnswers={session !== undefined}/>
    </DocsPage>
  );
}

export const metadata: Metadata = {
  title: guideMetadata.title,
  description: guideMetadata.description,
  alternates: {
    canonical: '/dev/docs/integration-guide',
    types: { 'text/markdown': '/dev/docs/integration-guide.md' },
  },
};
