import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@gw2treasures/ui/components/Form/Button';
import { Form } from '@gw2treasures/ui/components/Form/Form';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { logout } from '@/app/logout/action';
import { Interstitial, interstitials } from '@/components/Interstitial/Interstitial';
import { PageLayout } from '@/components/Layout/PageLayout';
import { getPendingInterstitial } from '@/lib/interstitials';
import { getSafeReturnTo } from '@/lib/return-to';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * Every login redirects here (see `getContinueUrl`) to show pending interstitials before continuing to `returnTo`.
 * Don't add a `loading.tsx`, streamed pages can't send HTTP redirects.
 */
export default async function ContinuePage({ searchParams }: PageProps<'/continue'>) {
  const returnTo = getReturnTo((await searchParams).returnTo);

  const session = await getSession();

  if(!session) {
    redirect(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  // the FedCM login popup only shows blocking interstitials
  const interstitial = await getPendingInterstitial(session.userId, { blockingOnly: returnTo === '/fed-cm/login' });

  if(!interstitial) {
    redirect(returnTo);
  }

  return (
    <PageLayout thin>
      <Headline id="continue" actions={interstitial.blocking && <Button type="submit" form="logout" icon="logout">Logout</Button>}>
        {interstitials[interstitial.type].title}
      </Headline>
      <Interstitial interstitial={interstitial} returnTo={returnTo}/>
      <Form id="logout" action={logout}>{null}</Form>
    </PageLayout>
  );
}

function getReturnTo(param: unknown): string {
  // only allow same-origin paths (prevents open redirects)
  const returnTo = getSafeReturnTo(param);

  // never return to this page
  if(!returnTo || /^\/continue\/?(?:[?#]|$)/.test(returnTo)) {
    return '/profile';
  }

  return returnTo;
}

export const metadata: Metadata = {
  title: 'Continue',
  robots: { index: false },
};
