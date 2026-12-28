import { FormatDate } from '@/components/Format/FormatDate';
import { ApiKey } from '@/components/Layout/ApiKey';
import { Code } from '@/components/Layout/Code';
import { PageLayout } from '@/components/Layout/PageLayout';
import { ColumnSelection } from '@/components/Table/ColumnSelection';
import { database } from '@/lib/database';
import { Icon } from '@gw2treasures/ui';
import { CopyButton } from '@gw2treasures/ui/components/Form/Buttons/CopyButton';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { ensureUserIsAdmin } from '../admin';
import { UserLink } from '../components';
import { ListSearch } from '../list';
import { parseSearch } from '../list-params';
import { type Prisma } from '@gw2me/database';
import { Permission } from '@gw2api/types/data/tokeninfo';
import { PermissionCount } from '@/components/Permissions/PermissionCount';
import { Never } from '@/components/Format/Never';

function getSearchWhere(search: string): Prisma.ApiTokenWhereInput {
  if(!search) {
    return {};
  }

  const contains = { contains: search, mode: 'insensitive' } as const;

  return {
    OR: [
      { id: search },
      { name: contains },
      { account: { accountName: contains }},
      { account: { displayName: contains }},
      { account: { user: { name: contains }}},
    ]
  };
}

async function getApiKeys(search: string) {
  const db = await database();
  return db.apiToken.findMany({
    // separate queries are faster than the default `join` strategy when loading all API keys
    relationLoadStrategy: 'query',
    where: getSearchWhere(search),
    include: {
      account: {
        select: {
          accountId: true,
          accountName: true,
          displayName: true,
          verified: true,
          user: { select: { id: true, name: true }},
          _count: { select: { applicationGrants: true }},
        },
      },
    },
    orderBy: { createdAt: 'desc' }
  });
}

export default async function AdminApiKeysPage({ searchParams }: PageProps<'/admin/api-keys'>) {
  await ensureUserIsAdmin();
  const search = parseSearch(await searchParams);
  const apiKeys = await getApiKeys(search);
  const ApiKeys = createDataTable(apiKeys, (apiKey) => apiKey.id);

  return (
    <PageLayout>
      <Headline id="api-keys" actions={<><ListSearch pathname="/admin/api-keys" search={search} placeholder="Name, account, owner…"/><ColumnSelection table={ApiKeys}/></>}>API Keys ({apiKeys.length})</Headline>

      <ApiKeys.Table>
        <ApiKeys.Column id="id" title="Id" hidden>{({ id }) => <Code inline borderless>{id}</Code>}</ApiKeys.Column>
        <ApiKeys.Column id="name" title="Name" sortBy="name">{({ name }) => name}</ApiKeys.Column>
        <ApiKeys.Column id="token" title="Token" hidden>{({ token }) => <FlexRow><ApiKey apiKey={token}/><CopyButton copy={token} icon="copy" iconOnly appearance="tertiary"/></FlexRow>}</ApiKeys.Column>
        <ApiKeys.Column id="permissions" title="Permissions" hidden>{({ permissions }) => <PermissionCount permissions={permissions as Permission[]}/>}</ApiKeys.Column>
        <ApiKeys.Column id="error" title="Error Count" align="right" sortBy="errorCount">{({ errorCount }) => errorCount}</ApiKeys.Column>
        <ApiKeys.Column id="usedAt" title="Last Used" sortBy="usedAt">{({ usedAt }) => usedAt === null ? <Never/> : <FormatDate date={usedAt} relative/>}</ApiKeys.Column>
        <ApiKeys.Column id="accountId" title="Account Id" hidden>{({ accountId }) => <Code inline borderless>{accountId}</Code>}</ApiKeys.Column>
        <ApiKeys.Column id="account" title="Account Name" sortBy={({ account }) => account.accountName}>{({ account }) => account.accountName}</ApiKeys.Column>
        <ApiKeys.Column id="accountDisplay" title="Account Display Name" sortBy={({ account }) => account.displayName}>{({ account }) => account.displayName}</ApiKeys.Column>
        <ApiKeys.Column id="verified" title="Verified" sortBy={({ account }) => account.verified.toString()}>{({ account }) => <Icon icon={account.verified ? 'checkmark' : 'cancel'}/>}</ApiKeys.Column>
        <ApiKeys.Column id="owner" title="Owner" sortBy={({ account }) => account.user.name}>{({ account }) => <UserLink user={account.user}/>}</ApiKeys.Column>
        <ApiKeys.Column id="auths" title="App Grants" sortBy={({ account }) => account._count.applicationGrants} align="right">{({ account }) => account._count.applicationGrants}</ApiKeys.Column>
        <ApiKeys.Column id="createdAt" title="Created" sortBy="createdAt">{({ createdAt }) => <FormatDate date={createdAt} relative/>}</ApiKeys.Column>
      </ApiKeys.Table>
    </PageLayout>
  );
}

export const metadata = {
  title: 'API keys'
};
