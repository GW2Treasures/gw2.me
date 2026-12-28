import { FormatDate } from '@/components/Format/FormatDate';
import { Code } from '@/components/Layout/Code';
import { PageLayout } from '@/components/Layout/PageLayout';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { database } from '@/lib/database';
import { Icon } from '@gw2treasures/ui';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { ensureUserIsAdmin } from '../admin';
import { ApplicationLink, UserLink } from '../components';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { Never } from '@/components/Format/Never';

async function getApps() {
  const db = await database();
  return db.application.findMany({
    select: {
      id: true,
      name: true,
      imageId: true,
      public: true,
      publicUrl: true,
      createdAt: true,
      owner: { select: { id: true, name: true }},
      email: { select: { email: true }},
      users: {
        take: 1,
        where: { usedAt: { not: null }},
        orderBy: { usedAt: 'desc' },
        select: { usedAt: true }
      },
      _count: { select: { clients: true, users: true }},
    },
    orderBy: { createdAt: 'asc' }
  });
}

export default async function AdminAppsPage() {
  await ensureUserIsAdmin();
  const apps = await getApps();
  const Apps = createDataTable(apps, (app) => app.id);

  return (
    <PageLayout>
      <Headline id="apps" actions={<ColumnSelection table={Apps}/>}>Apps ({apps.length})</Headline>

      <Apps.Table>
        <Apps.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Apps.Column>
        <Apps.Column id="name" title="Name" sortBy="name">{(app) => <ApplicationLink application={app}/>}</Apps.Column>
        <Apps.Column id="public" title="Public" sortBy={({ public: isPublic }) => isPublic.toString()}>{({ public: isPublic }) => isPublic && <Icon icon="checkmark"/>}</Apps.Column>
        <Apps.Column id="publicUrl" title="Public URL" sortBy="publicUrl" hidden>{({ publicUrl }) => publicUrl}</Apps.Column>
        <Apps.Column id="owner" title="Owner" sortBy={({ owner }) => owner.name}>{({ owner }) => <UserLink user={owner}/>}</Apps.Column>
        <Apps.Column id="email" title="Email" sortBy={({ email }) => email?.email} hidden>{({ email }) => email?.email}</Apps.Column>
        <Apps.Column id="clients" title="Clients" sortBy={({ _count }) => _count.clients} align="right">{({ _count }) => _count.clients}</Apps.Column>
        <Apps.Column id="users" title="Users" sortBy={({ _count }) => _count.users} align="right">{({ _count }) => _count.users}</Apps.Column>
        <Apps.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Apps.Column>
        <Apps.Column id="lastUsedAt" title="Last Used" sortBy={({ users }) => users[0]?.usedAt}>{({ users }) => users[0]?.usedAt ? <FormatDate date={users[0].usedAt} relative/> : <Never/>}</Apps.Column>
        <Apps.Column id="action" title="Actions" small>{({ id }) => <LinkButton appearance="menu" href={`/admin/apps/${id}`} iconOnly><Icon icon="eye"/></LinkButton>}</Apps.Column>
      </Apps.Table>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Apps'
};
