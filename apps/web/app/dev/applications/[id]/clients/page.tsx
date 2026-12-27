import { FormatDate } from '@/components/Format/FormatDate';
import { Code } from '@/components/Layout/Code';
import { database } from '@/lib/database';
import { notExpired } from '@/lib/db/helper';
import { getSessionOrRedirect } from '@/lib/session';
import { Icon } from '@gw2treasures/ui';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import Link from 'next/link';
import { getApplicationById } from '../helper';
import styles from './page.module.css';
import { Metadata } from 'next';

const getClients = async (applicationId: string, ownerId: string) => {
  const db = await database();
  const [clients, activeUsers] = await Promise.all([
    db.client.findMany({
      where: { applicationId, application: { ownerId }},
    }),

    // users can have multiple tokens for the same client, this returns one row per client and user
    db.authorization.groupBy({
      by: ['clientId', 'userId'],
      where: { ...notExpired(), type: { in: ['AccessToken', 'RefreshToken'] }, application: { id: applicationId, ownerId }},
    }),
  ]);

  return clients.map((client) => ({
    ...client,
    activeUsers: activeUsers.filter(({ clientId }) => clientId === client.id).length,
  }));
};

export default async function ClientsPage({ params }: PageProps<'/dev/applications/[id]/clients'>) {
  const { id } = await params;
  const session = await getSessionOrRedirect();
  const clients = await getClients(id, session.userId);

  return (
    <>
      <p>Check the <Link href="/dev/docs/manage-apps#client">documentation</Link> for more information on how to manage your OAuth2 clients.</p>

      <div className={styles.clients}>
        {clients.map((client) => (
          <Link key={client.id} className={styles.client} href={`/dev/applications/${id}/clients/${client.id}`} aria-label={`Manage client ${client.name}`}>
            <div className={styles.title}>{client.name} <span className={styles.type}>{client.type}</span></div>
            <div>Client ID: <Code inline borderless>{client.id}</Code></div>
            <div>{client.activeUsers} active Users</div>
            <div>Created at <FormatDate date={client.createdAt}/></div>
            <Icon className={styles.chevron} icon="chevron-right"/>
          </Link>
        ))}
      </div>

      <FlexRow>
        <LinkButton icon="add" href={`/dev/applications/${id}/clients/add`}>Create Client</LinkButton>
      </FlexRow>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<'/dev/applications/[id]/clients'>): Promise<Metadata> {
  const { id } = await params;
  const session = await getSessionOrRedirect();
  const application = await getApplicationById(id, session.userId);

  return {
    title: `Edit ${application.name} / Clients`
  };
}
