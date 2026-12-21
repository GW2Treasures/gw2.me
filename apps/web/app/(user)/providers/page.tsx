import { getSession, getSessionOrRedirect } from '@/lib/session';
import { database } from '@/lib/database';
import { cache } from 'react';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Table } from '@gw2treasures/ui/components/Table/Table';
import { PageLayout } from '@/components/Layout/PageLayout';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { Button, LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { revalidatePath } from 'next/cache';
import { FormatDate } from '@/components/Format/FormatDate';
import { UserProviderType } from '@gw2me/database';
import { getProviders } from '@/app/auth/providers';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { Form } from '@gw2treasures/ui/components/Form/Form';
import { login } from '@/app/login/action';
import { Notice } from '@gw2treasures/ui/components/Notice/Notice';
import { LoginError, getLoginErrorCookieValue } from '@/app/login/form';
import { PasskeyRegistrationButton } from '@/components/Passkey/PasskeyRegistrationButton';
import { NoticeContext } from '@/components/NoticeContext/NoticeContext';
import { ProviderIcon, ProviderName } from '@/components/Provider/Provider';
import styles from './page.module.css';
import { SignalPasskeys } from '@/components/Passkey/SignalPasskeys';
import { sessionValidWhere } from '@/lib/session-expiry';

const getUserData = cache(async () => {
  const currentSession = await getSessionOrRedirect();

  const db = await database();
  const [sessions, providers] = await Promise.all([
    db.userSession.findMany({
      where: { userId: currentSession.userId, ...sessionValidWhere(new Date()) },
      select: { id: true, info: true, createdAt: true, lastUsed: true },
      orderBy: { lastUsed: 'desc' }
    }),

    db.userProvider.findMany({
      where: { userId: currentSession.userId },
      orderBy: { createdAt: 'asc' }
    }),
  ]);

  return {
    currentSession,
    sessions,
    providers
  };
});

export default async function ProfilePage() {
  const { currentSession, sessions, providers } = await getUserData();
  const providerError = await getLoginErrorCookieValue();
  const availableProviders = await getProviders();

  const Providers = createDataTable(providers, ({ provider, providerAccountId }) => `${provider}.${providerAccountId}`);

  return (
    <PageLayout>
      <Headline id="providers">Login Providers</Headline>

      <SignalPasskeys/>

      {providers.length <= 1 && (
        <Notice>You currently only have one login provider. For added security, it&apos;s recommended to have at least one backup login method.</Notice>
      )}

      <p>You can login with any of the login providers listed below.</p>

      <Providers.Table>
        <Providers.Column id="provider" title="Provider" sortBy="displayName">
          {({ provider, displayName }) => (
            <div className={styles.provider}>
              <span className={styles.providerIcon}><ProviderIcon provider={provider}/></span>
              <div>
                <b>{displayName}</b>
                <div className={styles.providerType}><ProviderName provider={provider}/></div>
              </div>
            </div>
          )}
        </Providers.Column>
        <Providers.Column id="createdAt" title="Created" sortBy="createdAt">
          {({ createdAt }) => <FormatDate date={createdAt} relative/>}
        </Providers.Column>
        <Providers.Column id="usedAt" title="Last Used" sortBy="usedAt">
          {({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : 'never'}
        </Providers.Column>
        <Providers.Column id="actions" title="Actions" small>
          {({ provider, providerAccountId }) => (
            <FlexRow>
              {providers.length <= 1 || (currentSession.providerType === provider && currentSession.providerAccountId === providerAccountId) ? (
                <Button disabled icon="delete">Remove</Button>
              ) : (
                <LinkButton
                  icon="delete"
                  href={`/providers/remove?provider=${provider}&providerAccountId=${encodeURIComponent(providerAccountId)}`}
                >
                  Remove
                </LinkButton>
              )}
            </FlexRow>

          )}
        </Providers.Column>
      </Providers.Table>

      <p>Add additional login providers to make sure you can always login.</p>

      <Form action={login.bind(null, 'add', {})}>
        {providerError === LoginError.Unknown && (<Notice type="error">Unknown error</Notice>)}
        {providerError === LoginError.Expired && (<Notice type="error">Adding the login provider expired or was started in a different browser. Please try again.</Notice>)}
        {providerError === LoginError.WrongUser && (<Notice type="error">The login provider you tried to add is already linked to a different user.</Notice>)}

        <NoticeContext>
          <FlexRow wrap>
            <PasskeyRegistrationButton/>
            {availableProviders[UserProviderType.discord] && (<Button type="submit" name="provider" value="discord" icon={<ProviderIcon provider={UserProviderType.discord}/>}>Add Discord</Button>)}
            {availableProviders[UserProviderType.google] && (<Button type="submit" name="provider" value="google" icon={<ProviderIcon provider={UserProviderType.google}/>}>Add Google</Button>)}
            {availableProviders[UserProviderType.github] && (<Button type="submit" name="provider" value="github" icon={<ProviderIcon provider={UserProviderType.github}/>}>Add GitHub</Button>)}
            {availableProviders[UserProviderType.steam] && (<Button type="submit" name="provider" value="steam" icon={<ProviderIcon provider={UserProviderType.steam}/>}>Add Steam</Button>)}
            {availableProviders[UserProviderType.epicgames] && (<Button type="submit" name="provider" value="epicgames" icon={<ProviderIcon provider={UserProviderType.epicgames}/>}>Add Epic Games</Button>)}
          </FlexRow>
        </NoticeContext>
      </Form>

      <Headline id="sessions" actions={<form action={revokeAllSessions}><Button type="submit" icon="delete">Revoke all</Button></form>}>Sessions</Headline>
      <Table>
        <thead>
          <tr>
            <Table.HeaderCell>Session</Table.HeaderCell>
            <Table.HeaderCell>Started</Table.HeaderCell>
            <Table.HeaderCell>Last Active</Table.HeaderCell>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.id}>
              <td>{session.info}{session.id === currentSession.id && ' (Current Session)'}</td>
              <td><FormatDate date={session.createdAt} relative/></td>
              <td><FormatDate date={session.lastUsed} relative/></td>
            </tr>
          ))}
        </tbody>
      </Table>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Login Providers'
};

async function revokeAllSessions() {
  'use server';

  const session = await getSession();

  if(!session) {
    return;
  }

  const db = await database();
  await db.userSession.deleteMany({
    where: { id: { not: session.id }, userId: session.userId }
  });

  revalidatePath('/providers');
}
