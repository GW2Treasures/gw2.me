import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { PageLayout } from '@/components/Layout/PageLayout';
import { LoginForm } from './form';
import { SetLoggedOutStatus } from './SetLoggedOutStatus';
import { cookies } from 'next/headers';
import { getSafeReturnTo } from '@/lib/return-to';
import { getContinueUrl } from '@/lib/interstitials/continue-url';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  // only allow same-origin paths (prevents open redirects)
  const returnTo = getSafeReturnTo((await searchParams).returnTo);

  const session = await getSession();

  if(session) {
    redirect(getContinueUrl(returnTo));
  }

  const cookieStore = await cookies();

  return (
    <PageLayout thin>
      <Headline id="login">Login</Headline>

      {cookieStore.has('logout') && (
        <>
          <Notice>Logout successful</Notice>
          <SetLoggedOutStatus/>
        </>
      )}

      <LoginForm returnTo={returnTo}/>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Login',
  description: 'Log in to gw2.me to manage your Guild Wars 2 accounts and the applications you have authorized.',
  alternates: { canonical: '/login' },
};
