import { getSession } from '@/lib/session';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { PageLayout } from '@/components/Layout/PageLayout';
import { LoginForm } from '@/app/login/form';
import { SetLoginStatus } from './SetLoginStatus';
import { Icon } from '@gw2treasures/ui';
import { redirect } from 'next/navigation';
import { getPendingInterstitial } from '@/lib/interstitials';
import { getContinueUrl } from '@/lib/interstitials/continue-url';

export const dynamic = 'force-dynamic';

export default async function FedCMLoginPage() {
  const session = await getSession();

  if(session) {
    // `SetLoginStatus` closes the popup, so blocking interstitials have to be shown before
    if(await getPendingInterstitial(session.userId, { blockingOnly: true })) {
      redirect(getContinueUrl('/fed-cm/login'));
    }

    return (
      <PageLayout thin>
        <div style={{ '--icon-size': '64px' }}>
          <Icon icon="loading" color="var(--color-brand)"/>
        </div>
        <SetLoginStatus/>
      </PageLayout>
    );
  }

  return (
    <PageLayout thin>
      <Headline id="login">Login</Headline>
      <LoginForm returnTo="/fed-cm/login"/>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Login'
};
