import { ensureUserIsAdmin } from '@/app/admin/admin';
import { UserLink } from '@/app/admin/components';
import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { FormatDate } from '@/components/Format/FormatDate';
import { Never } from '@/components/Format/Never';
import { Code } from '@/components/Layout/Code';
import { Detail, DetailList } from '@/components/Layout/DetailList';
import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { database } from '@/lib/database';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';

const getApplication = cache(async function getApplication(id: string) {
  const db = await database();
  return db.application.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true }},
      email: { select: { email: true, verified: true }},
      _count: { select: { users: true }},
      clients: {
        select: {
          id: true, name: true, type: true, callbackUrls: true, createdAt: true,
          _count: { select: { secrets: true, authorizations: { where: { type: { not: 'Code' }}}}},
        },
        orderBy: { createdAt: 'asc' }
      },
      users: {
        select: {
          id: true, scope: true, createdAt: true, usedAt: true,
          user: { select: { id: true, name: true }},
          _count: { select: { accounts: true, sharedAccounts: true }},
        },
        orderBy: { usedAt: { sort: 'desc', nulls: 'last' }},
        take: 250
      },
    }
  });
});

export default async function AdminAppDetailPage({ params }: PageProps<'/admin/apps/[id]'>) {
  await ensureUserIsAdmin();
  const { id } = await params;
  const application = await getApplication(id);

  if(!application) {
    notFound();
  }

  const Clients = createDataTable(application.clients, ({ id }) => id);
  const Users = createDataTable(application.users, ({ id }) => id);

  return (
    <PageLayout>
      <PageTitle><FlexRow><ApplicationImage fileId={application.imageId} size={48}/> {application.name}</FlexRow></PageTitle>

      {application.description && <p>{application.description}</p>}

      <DetailList>
        <Detail label="Owner"><UserLink user={application.owner}/></Detail>
        <Detail label="Contact email">{application.email && `${application.email.email}${application.email.verified ? '' : ' (not verified)'}`}</Detail>
        <Detail label="Public">{application.public ? 'Yes' : 'No'}</Detail>
        <Detail label="Created"><FormatDate date={application.createdAt}/></Detail>
        <Detail label="Public URL">{application.publicUrl}</Detail>
        <Detail label="Privacy policy">{application.privacyPolicyUrl}</Detail>
        <Detail label="Terms of service">{application.termsOfServiceUrl}</Detail>
        <Detail label="Id"><Code inline borderless>{application.id}</Code></Detail>
      </DetailList>

      <Headline id="clients" actions={<ColumnSelection table={Clients}/>}>Clients ({application.clients.length})</Headline>
      <Clients.Table collapsed>
        <Clients.Column id="id" title="Client Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Clients.Column>
        <Clients.Column id="name" title="Name" sortBy="name">{({ id, name }) => <Link href={`/admin/clients/${id}`}>{name}</Link>}</Clients.Column>
        <Clients.Column id="type" title="Type" sortBy="type">{({ type }) => type}</Clients.Column>
        <Clients.Column id="callbackUrls" title="Callback URLs" sortBy={({ callbackUrls }) => callbackUrls.length} align="right">{({ callbackUrls }) => callbackUrls.length}</Clients.Column>
        <Clients.Column id="secrets" title="Secrets" sortBy={({ _count }) => _count.secrets} align="right">{({ _count }) => _count.secrets}</Clients.Column>
        <Clients.Column id="auths" title="Authorizations" sortBy={({ _count }) => _count.authorizations} align="right">{({ _count }) => _count.authorizations}</Clients.Column>
        <Clients.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Clients.Column>
      </Clients.Table>

      <Headline id="users" actions={<ColumnSelection table={Users}/>}>Users ({application._count.users})</Headline>
      {application._count.users > application.users.length && <p>Showing the {application.users.length} most recently active users.</p>}
      <Users.Table>
        <Users.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Users.Column>
        <Users.Column id="user" title="User" sortBy={({ user }) => user.name}>{({ user }) => <UserLink user={user}/>}</Users.Column>
        <Users.Column id="scope" title="Scope">{({ scope }) => scope.join(' ')}</Users.Column>
        <Users.Column id="accounts" title="Accounts" sortBy={({ _count }) => _count.accounts} align="right">{({ _count }) => _count.accounts}</Users.Column>
        <Users.Column id="sharedAccounts" title="Shared Accounts" sortBy={({ _count }) => _count.sharedAccounts} align="right" hidden>{({ _count }) => _count.sharedAccounts}</Users.Column>
        <Users.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Users.Column>
        <Users.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</Users.Column>
      </Users.Table>
    </PageLayout>
  );
}

export async function generateMetadata({ params }: PageProps<'/admin/apps/[id]'>): Promise<Metadata> {
  await ensureUserIsAdmin();
  const { id } = await params;
  const application = await getApplication(id);

  return {
    title: `App ${application?.name}`
  };
}
