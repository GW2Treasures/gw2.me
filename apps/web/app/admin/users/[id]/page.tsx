import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { FormatDate } from '@/components/Format/FormatDate';
import { Code } from '@/components/Layout/Code';
import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { Provider } from '@/components/Provider/Provider';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { isExpired } from '@/lib/date';
import { database } from '@/lib/database';
import { getFormDataString } from '@/lib/form-data';
import { getEmailVerificationTokenMinCreatedAt, sendEmailVerificationMail } from '@/lib/mail/email-verification';
import { AuthorizationRequestState } from '@gw2me/database';
import { isTruthy } from '@gw2treasures/helper/is';
import { Icon } from '@gw2treasures/ui';
import { Button } from '@gw2treasures/ui/components/Form/Button';
import { Form, FormState } from '@gw2treasures/ui/components/Form/Form';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { AuthorizationRequestData } from '@/app/(authorize)/authorize/types';
import { ensureUserIsAdmin } from '@/app/admin/admin';
import { Features, State } from '@/app/admin/authorization-requests/components';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Never } from '@/components/Format/Never';

const getUser = cache(async function getUser(id: string) {
  const db = await database();
  return db.user.findUnique({
    where: { id },
    include: {
      _count: { select: { authorizations: true }},
      authorizations: {
        include: {
          application: { select: { name: true, imageId: true }},
        },
        orderBy: { createdAt: 'desc' },
        take: 250
      },
      accounts: {
        select: { id: true, accountId: true, accountName: true, displayName: true, verified: true, createdAt: true, _count: { select: { apiTokens: true, shares: true }}}
      },
      providers: true,
      emails: {
        include: { _count: { select: { applicationGrants: true }}},
        orderBy: { email: 'asc' }
      },
      sessions: {
        orderBy: { lastUsed: 'desc' }
      },
      authorizationRequests: {
        include: {
          client: { select: { application: { select: { imageId: true, name: true }}}},
        },
        orderBy: { createdAt: 'desc' },
        take: 250
      }
    }
  });
});

export default async function AdminUserDetailPage({ params }: PageProps<'/admin/users/[id]'>) {
  await ensureUserIsAdmin();
  const { id } = await params;
  const user = await getUser(id);

  if(!user) {
    notFound();
  }

  const Authorizations = createDataTable(user.authorizations, ({ id }) => id);
  const Accounts = createDataTable(user.accounts, ({ id }) => id);
  const Providers = createDataTable(user.providers, ({ provider, providerAccountId }) => `${provider}:${providerAccountId}`);
  const Emails = createDataTable(user.emails, ({ id }) => id);
  const Sessions = createDataTable(user.sessions, ({ id }) => id);
  const AuthorizationRequests = createDataTable(user.authorizationRequests, ({ id }) => id);

  return (
    <PageLayout>
      <PageTitle>{user.name}</PageTitle>

      <Headline id="authorizations" actions={<ColumnSelection table={Authorizations}/>}>Authorizations ({user._count.authorizations})</Headline>
      <Authorizations.Table>
        <Authorizations.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Authorizations.Column>
        <Authorizations.Column id="app" title="App">{({ application }) => <FlexRow><ApplicationImage fileId={application.imageId}/> {application.name}</FlexRow>}</Authorizations.Column>
        <Authorizations.Column id="clientId" title="Client Id" hidden>{({ clientId }) => <Code inline borderless>{clientId}</Code>}</Authorizations.Column>
        <Authorizations.Column id="applicationId" title="Application Id" hidden>{({ applicationId }) => <Code inline borderless>{applicationId}</Code>}</Authorizations.Column>
        <Authorizations.Column id="type" title="Type" sortBy="type">{({ type }) => type}</Authorizations.Column>
        <Authorizations.Column id="flags" title="Flags">{({ codeChallenge, dpopJkt }) => [codeChallenge && 'PKCE', dpopJkt && 'DPoP'].filter(isTruthy).join(', ')}</Authorizations.Column>
        <Authorizations.Column id="scope" title="Scope" hidden>{({ scope }) => scope.join(' ')}</Authorizations.Column>
        <Authorizations.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Authorizations.Column>
        <Authorizations.Column id="expiresAt" title="Expires" sortBy="expiresAt">{({ expiresAt }) => expiresAt ? <FormatDate date={expiresAt} relative/> : <Never/>}</Authorizations.Column>
        <Authorizations.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</Authorizations.Column>
      </Authorizations.Table>

      <Headline id="accounts" actions={<ColumnSelection table={Accounts}/>}>Accounts ({user.accounts.length})</Headline>
      <Accounts.Table>
        <Accounts.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Accounts.Column>
        <Accounts.Column id="accountId" title="Account Id" hidden>{({ accountId }) => <Code inline borderless>{accountId}</Code>}</Accounts.Column>
        <Accounts.Column id="name" title="Name">{({ accountName }) => accountName}</Accounts.Column>
        <Accounts.Column id="display" title="Display Name">{({ displayName }) => displayName}</Accounts.Column>
        <Accounts.Column id="verified" title="Verified">{({ verified }) => verified && <Icon icon="checkmark"/>}</Accounts.Column>
        <Accounts.Column id="tokens" title="API keys">{({ _count }) => _count.apiTokens}</Accounts.Column>
        <Accounts.Column id="shares" title="Shares">{({ _count }) => _count.shares}</Accounts.Column>
        <Accounts.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Accounts.Column>
      </Accounts.Table>

      <Headline id="providers" actions={<ColumnSelection table={Providers}/>}>Providers ({user.providers.length})</Headline>
      <Providers.Table>
        <Providers.Column id="provider" title="Provider">{({ provider }) => <Provider provider={provider}/>}</Providers.Column>
        <Providers.Column id="providerId" title="Provider Id" hidden>{({ providerAccountId }) => <Code inline borderless>{providerAccountId}</Code>}</Providers.Column>
        <Providers.Column id="name" title="Name">{({ displayName }) => displayName}</Providers.Column>
        <Providers.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Providers.Column>
        <Providers.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</Providers.Column>
      </Providers.Table>

      <Headline id="emails" actions={<ColumnSelection table={Emails}/>}>Emails ({user.emails.length})</Headline>
      <Form action={emailAction}>
        <Emails.Table>
          <Emails.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Emails.Column>
          <Emails.Column id="email" title="Email">{({ email }) => email}</Emails.Column>
          <Emails.Column id="default" title="Default">{({ isDefaultForUserId }) => isDefaultForUserId && <Icon icon="checkmark"/>}</Emails.Column>
          <Emails.Column id="verified" title="Verified">{({ verified, verificationTokenCreatedAt }) => verified ? <Icon icon="checkmark"/> : !!verificationTokenCreatedAt && verificationTokenCreatedAt > getEmailVerificationTokenMinCreatedAt() && <Icon icon="time"/>}</Emails.Column>
          <Emails.Column id="grants" title="Grants">{({ _count }) => _count.applicationGrants}</Emails.Column>
          <Emails.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Emails.Column>
          <Emails.Column small title="Actions" id="actions">
            {({ id, verified }) => (
              <FlexRow>
                <Button icon="mail" disabled={verified} type="submit" name={EMAIL_ACTION_SEND_VERIFICATION} value={id}>Send Verification</Button>
              </FlexRow>
            )}
          </Emails.Column>
        </Emails.Table>
      </Form>

      <Headline id="sessions" actions={<ColumnSelection table={Sessions}/>}>Sessions ({user.sessions.length})</Headline>
      <Sessions.Table>
        <Sessions.Column id="session" title="Session">{({ info }) => info}</Sessions.Column>
        <Sessions.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Sessions.Column>
        <Sessions.Column id="lastUsedAt" title="Last Used" sortBy="lastUsed">{({ lastUsed }) => <FormatDate date={lastUsed} relative/>}</Sessions.Column>
      </Sessions.Table>

      <Headline id="authRequests" actions={<ColumnSelection table={AuthorizationRequests}/>}>Authorization Requests ({user.authorizationRequests.length})</Headline>
      <AuthorizationRequests.Table>
        <AuthorizationRequests.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="type" title="Type" sortBy="type">{({ type }) => type}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="state" title="Status" sortBy="state">{({ state, expiresAt }) => <State state={state === AuthorizationRequestState.Pending && isExpired(expiresAt) ? 'Expired' : state}/>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="app" title="Application" sortBy="clientId">{({ client }) => <FlexRow><ApplicationImage fileId={client.application.imageId}/> {client.application.name}</FlexRow>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="features" title="Features">{({ type, data }) => <Features type={type} data={(data as unknown as AuthorizationRequestData)}/>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="updatedAt" title="Updated" sortBy="updatedAt" hidden>{({ updatedAt }) => <FormatDate date={updatedAt} relative/>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="expiresAt" title="Expires" sortBy="expiresAt" hidden>{({ expiresAt }) => expiresAt ? <FormatDate date={expiresAt} relative/> : <Never/>}</AuthorizationRequests.Column>
      </AuthorizationRequests.Table>
    </PageLayout>
  );
}

export async function generateMetadata({ params }: PageProps<'/admin/users/[id]'>): Promise<Metadata> {
  await ensureUserIsAdmin();
  const { id } = await params;
  const user = await getUser(id);

  return {
    title: `User ${user?.name}`
  };
}

const EMAIL_ACTION_SEND_VERIFICATION = 'send-verification';

async function emailAction(_: FormState, formData: FormData): Promise<FormState> {
  'use server';

  // server actions can be called directly, so this has to check the admin role itself
  await ensureUserIsAdmin();

  const sendVerification = getFormDataString(formData, EMAIL_ACTION_SEND_VERIFICATION);

  try {
    if(sendVerification) {
      await sendEmailVerificationMail(sendVerification);
      return { success: 'Verification email sent.' };
    }
  } catch(e) {
    console.error(e);
    return { error: 'Internal server error' };
  }

  return { error: 'Unknown action' };
}
