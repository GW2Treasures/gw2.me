import { FormatDate } from '@/components/Format/FormatDate';
import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { Code } from '@/components/Layout/Code';
import { Detail, DetailList } from '@/components/Layout/DetailList';
import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { database } from '@/lib/database';
import { isTruthy } from '@gw2treasures/helper/is';
import { Icon } from '@gw2treasures/ui';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { ensureUserIsAdmin } from '@/app/admin/admin';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Never } from '@/components/Format/Never';

const getClient = cache(async function getClient(id: string) {
  const db = await database();
  return db.client.findUnique({
    where: { id },
    include: {
      application: true,
      _count: { select: { authorizations: true }},
      authorizations: {
        include: {
          user: { select: { id: true, name: true }},
        },
        orderBy: { createdAt: 'desc' },
        take: 250
      },
    }
  });
});

export default async function AdminClientDetailPage({ params }: PageProps<'/admin/clients/[id]'>) {
  await ensureUserIsAdmin();
  const { id } = await params;
  const client = await getClient(id);

  if(!client) {
    notFound();
  }

  const Authorizations = createDataTable(client.authorizations, ({ id }) => id);

  const now = new Date();

  return (
    <PageLayout>
      <PageTitle>
        <FlexRow>
          <ApplicationImage fileId={client.application.imageId} size={48}/>
          <span><Link href={`/admin/apps/${client.applicationId}`}>{client.application.name}</Link> / {client.name}</span>
        </FlexRow>
      </PageTitle>

      <DetailList>
        <Detail label="Type">{client.type}</Detail>
        <Detail label="Created"><FormatDate date={client.createdAt}/></Detail>
        <Detail label="Client Id"><Code inline borderless>{client.id}</Code></Detail>
      </DetailList>

      <Headline id="callbackUrls">Callback URLs</Headline>
      <List>
        {client.callbackUrls.map((url) => <li key={url}>{url}</li>)}
      </List>

      <Headline id="authorizations" actions={<ColumnSelection table={Authorizations}/>}>Authorizations ({client._count.authorizations})</Headline>
      <Authorizations.Table>
        <Authorizations.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Authorizations.Column>
        <Authorizations.Column id="type" title="Type" sortBy="type">{({ type }) => type}</Authorizations.Column>
        <Authorizations.Column id="flags" title="Flags">{({ codeChallenge, dpopJkt }) => [codeChallenge && 'PKCE', dpopJkt && 'DPoP'].filter(isTruthy).join(', ')}</Authorizations.Column>
        <Authorizations.Column id="user" title="User" sortBy="userId">{({ user }) => <Link href={`/admin/users/${user.id}`}><FlexRow><Icon icon="user"/>{user.name}</FlexRow></Link>}</Authorizations.Column>
        <Authorizations.Column id="scope" title="Scope" hidden>{({ scope }) => scope.join(' ')}</Authorizations.Column>
        <Authorizations.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Authorizations.Column>
        <Authorizations.Column id="expiresAt" title="Expires" sortBy="expiresAt">{({ expiresAt }) => expiresAt ? (expiresAt < now ? <s><FormatDate date={expiresAt} relative/></s> : <FormatDate date={expiresAt} relative/>) : <Never/>}</Authorizations.Column>
        <Authorizations.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt ? <FormatDate date={usedAt} relative/> : <Never/>}</Authorizations.Column>
      </Authorizations.Table>
    </PageLayout>
  );
}

export async function generateMetadata({ params }: PageProps<'/admin/clients/[id]'>): Promise<Metadata> {
  await ensureUserIsAdmin();
  const { id } = await params;
  const client = await getClient(id);

  return {
    title: `Client ${client?.application.name} / ${client?.name}`
  };
}
