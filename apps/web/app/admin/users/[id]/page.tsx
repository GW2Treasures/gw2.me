import { FormatDate } from '@/components/Format/FormatDate';
import { Code } from '@/components/Layout/Code';
import { Detail, DetailList } from '@/components/Layout/DetailList';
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
import { ApplicationLink, UserLink } from '@/app/admin/components';
import { PermissionCount } from '@/components/Permissions/PermissionCount';
import { Permission } from '@gw2api/types/data/tokeninfo';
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
      _count: { select: { authorizations: true, authorizationRequests: true }},
      applications: {
        select: { id: true, name: true, imageId: true, public: true, createdAt: true, _count: { select: { clients: true, users: true }}},
        orderBy: { createdAt: 'asc' }
      },
      applicationGrants: {
        select: {
          id: true, scope: true, createdAt: true, usedAt: true,
          application: { select: { id: true, name: true, imageId: true }},
          email: { select: { email: true }},
          _count: { select: { accounts: true, sharedAccounts: true }},
        },
        orderBy: { usedAt: { sort: 'desc', nulls: 'last' }}
      },
      sharedAccounts: {
        select: {
          id: true, state: true, createdAt: true,
          account: { select: { accountName: true, user: { select: { id: true, name: true }}}},
          _count: { select: { applicationGrants: true }},
        },
        orderBy: { createdAt: 'asc' }
      },
      authorizations: {
        include: {
          application: { select: { id: true, name: true, imageId: true }},
        },
        orderBy: { createdAt: 'desc' },
        take: 250
      },
      accounts: {
        select: {
          id: true, accountId: true, accountName: true, displayName: true, verified: true, createdAt: true,
          apiTokens: {
            select: { id: true, name: true, permissions: true, errorCount: true, createdAt: true, usedAt: true },
            orderBy: { createdAt: 'asc' }
          },
          shares: {
            select: { id: true, state: true, createdAt: true, user: { select: { id: true, name: true }}, _count: { select: { applicationGrants: true }}},
            orderBy: { createdAt: 'asc' }
          },
        },
        orderBy: { createdAt: 'asc' }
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
          client: { select: { application: { select: { id: true, imageId: true, name: true }}}},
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

  const apiKeys = user.accounts.flatMap(({ apiTokens, accountName }) => apiTokens.map((apiToken) => ({ ...apiToken, accountName })));

  // accounts shared by this user (outgoing) and accounts shared with this user (incoming)
  const sharedAccounts = [
    ...user.accounts.flatMap(({ shares, accountName }) => shares.map((share) => ({ ...share, accountName, direction: 'Outgoing' }))),
    ...user.sharedAccounts.map(({ account, ...share }) => ({ ...share, accountName: account.accountName, user: account.user, direction: 'Incoming' })),
  ];

  const Applications = createDataTable(user.applications, ({ id }) => id);
  const Grants = createDataTable(user.applicationGrants, ({ id }) => id);
  const ApiKeys = createDataTable(apiKeys, ({ id }) => id);
  const SharedAccounts = createDataTable(sharedAccounts, ({ id }) => id);
  const Authorizations = createDataTable(user.authorizations, ({ id }) => id);
  const Accounts = createDataTable(user.accounts, ({ id }) => id);
  const Providers = createDataTable(user.providers, ({ provider, providerAccountId }) => `${provider}:${providerAccountId}`);
  const Emails = createDataTable(user.emails, ({ id }) => id);
  const Sessions = createDataTable(user.sessions, ({ id }) => id);
  const AuthorizationRequests = createDataTable(user.authorizationRequests, ({ id }) => id);

  return (
    <PageLayout>
      <PageTitle>{user.name}</PageTitle>

      <DetailList>
        <Detail label="Created"><FormatDate date={user.createdAt}/></Detail>
        <Detail label="Last access">{user.sessions.length > 0 ? <FormatDate date={user.sessions[0].lastUsed} relative/> : <Never/>}</Detail>
        <Detail label="Roles">{user.roles.join(', ')}</Detail>
        <Detail label="Id"><Code inline borderless>{user.id}</Code></Detail>
      </DetailList>

      <Headline id="grants" actions={<ColumnSelection table={Grants}/>}>Authorized Apps ({user.applicationGrants.length})</Headline>
      <Grants.Table collapsed>
        <Grants.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Grants.Column>
        <Grants.Column id="app" title="App" sortBy={({ application }) => application.name}>{({ application }) => <ApplicationLink application={application}/>}</Grants.Column>
        <Grants.Column id="scope" title="Scope">{({ scope }) => scope.join(' ')}</Grants.Column>
        <Grants.Column id="email" title="Email" hidden>{({ email }) => email?.email}</Grants.Column>
        <Grants.Column id="accounts" title="Accounts" sortBy={({ _count }) => _count.accounts} align="right">{({ _count }) => _count.accounts}</Grants.Column>
        <Grants.Column id="sharedAccounts" title="Shared Accounts" sortBy={({ _count }) => _count.sharedAccounts} align="right">{({ _count }) => _count.sharedAccounts}</Grants.Column>
        <Grants.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Grants.Column>
        <Grants.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</Grants.Column>
      </Grants.Table>

      <Headline id="authorizations" actions={<ColumnSelection table={Authorizations}/>}>Authorizations ({user._count.authorizations})</Headline>
      <Authorizations.Table collapsed>
        <Authorizations.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Authorizations.Column>
        <Authorizations.Column id="app" title="App">{({ application }) => <ApplicationLink application={application}/>}</Authorizations.Column>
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
      <Accounts.Table collapsed>
        <Accounts.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Accounts.Column>
        <Accounts.Column id="accountId" title="Account Id" hidden>{({ accountId }) => <Code inline borderless>{accountId}</Code>}</Accounts.Column>
        <Accounts.Column id="name" title="Name">{({ accountName }) => accountName}</Accounts.Column>
        <Accounts.Column id="display" title="Display Name">{({ displayName }) => displayName}</Accounts.Column>
        <Accounts.Column id="verified" title="Verified">{({ verified }) => verified && <Icon icon="checkmark"/>}</Accounts.Column>
        <Accounts.Column id="tokens" title="API keys">{({ apiTokens }) => apiTokens.length}</Accounts.Column>
        <Accounts.Column id="shares" title="Shares">{({ shares }) => shares.length}</Accounts.Column>
        <Accounts.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Accounts.Column>
      </Accounts.Table>

      <Headline id="sharedAccounts" actions={<ColumnSelection table={SharedAccounts}/>}>Shared Accounts ({sharedAccounts.length})</Headline>
      <SharedAccounts.Table collapsed>
        <SharedAccounts.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</SharedAccounts.Column>
        <SharedAccounts.Column id="direction" title="Direction" sortBy="direction">{({ direction }) => direction}</SharedAccounts.Column>
        <SharedAccounts.Column id="account" title="Account" sortBy="accountName">{({ accountName }) => accountName}</SharedAccounts.Column>
        <SharedAccounts.Column id="user" title="Shared with / by" sortBy={({ user }) => user.name}>{({ user }) => <UserLink user={user}/>}</SharedAccounts.Column>
        <SharedAccounts.Column id="state" title="Status" sortBy="state">{({ state }) => state}</SharedAccounts.Column>
        <SharedAccounts.Column id="grants" title="Apps" sortBy={({ _count }) => _count.applicationGrants} align="right">{({ _count }) => _count.applicationGrants}</SharedAccounts.Column>
        <SharedAccounts.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</SharedAccounts.Column>
      </SharedAccounts.Table>

      <Headline id="apiKeys" actions={<ColumnSelection table={ApiKeys}/>}>API Keys ({apiKeys.length})</Headline>
      <ApiKeys.Table collapsed>
        <ApiKeys.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</ApiKeys.Column>
        <ApiKeys.Column id="name" title="Name" sortBy="name">{({ name }) => name}</ApiKeys.Column>
        <ApiKeys.Column id="account" title="Account" sortBy="accountName">{({ accountName }) => accountName}</ApiKeys.Column>
        <ApiKeys.Column id="permissions" title="Permissions">{({ permissions }) => <PermissionCount permissions={permissions as Permission[]}/>}</ApiKeys.Column>
        <ApiKeys.Column id="error" title="Error Count" sortBy="errorCount" align="right">{({ errorCount }) => errorCount}</ApiKeys.Column>
        <ApiKeys.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</ApiKeys.Column>
        <ApiKeys.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</ApiKeys.Column>
      </ApiKeys.Table>

      <Headline id="applications" actions={<ColumnSelection table={Applications}/>}>Owned Apps ({user.applications.length})</Headline>
      <Applications.Table collapsed>
        <Applications.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Applications.Column>
        <Applications.Column id="app" title="App" sortBy="name">{(application) => <ApplicationLink application={application}/>}</Applications.Column>
        <Applications.Column id="public" title="Public">{({ public: isPublic }) => isPublic && <Icon icon="checkmark"/>}</Applications.Column>
        <Applications.Column id="clients" title="Clients" sortBy={({ _count }) => _count.clients} align="right">{({ _count }) => _count.clients}</Applications.Column>
        <Applications.Column id="users" title="Users" sortBy={({ _count }) => _count.users} align="right">{({ _count }) => _count.users}</Applications.Column>
        <Applications.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Applications.Column>
      </Applications.Table>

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
      <Sessions.Table collapsed>
        <Sessions.Column id="session" title="Session">{({ info }) => info}</Sessions.Column>
        <Sessions.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Sessions.Column>
        <Sessions.Column id="lastUsedAt" title="Last Used" sortBy="lastUsed">{({ lastUsed }) => <FormatDate date={lastUsed} relative/>}</Sessions.Column>
      </Sessions.Table>

      <Headline id="authRequests" actions={<ColumnSelection table={AuthorizationRequests}/>}>Authorization Requests ({user._count.authorizationRequests})</Headline>
      <AuthorizationRequests.Table>
        <AuthorizationRequests.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="type" title="Type" sortBy="type">{({ type }) => type}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="state" title="Status" sortBy="state">{({ state, expiresAt }) => <State state={state === AuthorizationRequestState.Pending && isExpired(expiresAt) ? 'Expired' : state}/>}</AuthorizationRequests.Column>
        <AuthorizationRequests.Column id="app" title="Application" sortBy="clientId">{({ client }) => <ApplicationLink application={client.application}/>}</AuthorizationRequests.Column>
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
