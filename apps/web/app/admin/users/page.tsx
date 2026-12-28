import { FormatDate } from '@/components/Format/FormatDate';
import { Code } from '@/components/Layout/Code';
import { PageLayout } from '@/components/Layout/PageLayout';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { database } from '@/lib/database';
import { Icon } from '@gw2treasures/ui';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { ensureUserIsAdmin } from '../admin';
import { UserLink } from '../components';
import { ListSearch } from '../list';
import { parseSearch } from '../list-params';
import { type Prisma } from '@gw2me/database';
import { Tip } from '@gw2treasures/ui/components/Tip/Tip';
import { ProviderIcon } from '@/components/Provider/Provider';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { Never } from '@/components/Format/Never';

const include = {
  _count: { select: { applications: true, applicationGrants: true, accounts: true }},
  sessions: { take: 1, orderBy: { lastUsed: 'desc' }, select: { lastUsed: true }},
  defaultEmail: { select: { email: true }},
  providers: { select: { provider: true, providerAccountId: true, displayName: true }, orderBy: { provider: 'asc' }}
} satisfies Prisma.UserInclude;

function getSearchWhere(search: string): Prisma.UserWhereInput {
  if(!search) {
    return {};
  }

  const contains = { contains: search, mode: 'insensitive' } as const;

  return {
    OR: [
      { id: search },
      { name: contains },
      { emails: { some: { email: contains }}},
      { accounts: { some: { accountName: contains }}},
      { providers: { some: { displayName: contains }}},
    ]
  };
}

async function getUsers(search: string) {
  const db = await database();
  return db.user.findMany({
    // separate queries are faster than the default `join` strategy when loading all users
    relationLoadStrategy: 'query',
    where: getSearchWhere(search),
    include,
    orderBy: { createdAt: 'desc' }
  });
}

export default async function AdminUserPage({ searchParams }: PageProps<'/admin/users'>) {
  await ensureUserIsAdmin();
  const search = parseSearch(await searchParams);
  const users = await getUsers(search);
  const Users = createDataTable(users, (user) => user.id);

  return (
    <PageLayout>
      <Headline id="users" actions={<><ListSearch pathname="/admin/users" search={search} placeholder="Name, email, account…"/><ColumnSelection table={Users}/></>}>Users ({users.length})</Headline>

      <Users.Table>
        <Users.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</Users.Column>
        <Users.Column id="name" title="Username" sortBy="name">{(user) => <UserLink user={user}/>}</Users.Column>
        <Users.Column id="providers" title="Providers">
          {({ providers }) => (
            <FlexRow wrap>
              {providers.map((provider) => <Tip key={`${provider.provider}-${provider.providerAccountId}`} tip={provider.displayName}><ProviderIcon provider={provider.provider}/></Tip>)}
            </FlexRow>
          )}
        </Users.Column>
        <Users.Column id="email" title="Email" sortBy={({ defaultEmail }) => defaultEmail?.email} hidden>{({ defaultEmail }) => defaultEmail?.email}</Users.Column>
        <Users.Column id="roles" title="Roles" sortBy={({ roles }) => roles.length} hidden>{({ roles }) => roles.join(', ')}</Users.Column>
        <Users.Column id="apps" title="Owned Apps" sortBy={({ _count }) => _count.applications} align="right" hidden>{({ _count }) => _count.applications}</Users.Column>
        <Users.Column id="grants" title="Authorized Apps" sortBy={({ _count }) => _count.applicationGrants} align="right">{({ _count }) => _count.applicationGrants}</Users.Column>
        <Users.Column id="accounts" title="Accounts" sortBy={({ _count }) => _count.accounts} align="right">{({ _count }) => _count.accounts}</Users.Column>
        <Users.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</Users.Column>
        <Users.Column id="session" title="Last access" sortBy={({ sessions }) => sessions[0]?.lastUsed}>{({ sessions }) => sessions.length > 0 ? <FormatDate date={sessions[0].lastUsed} relative/> : <Never/>}</Users.Column>
        <Users.Column id="action" title="Actions" small>{({ id }) => <LinkButton appearance="menu" href={`/admin/users/${id}`} iconOnly><Icon icon="eye"/></LinkButton>}</Users.Column>
      </Users.Table>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Users'
};
