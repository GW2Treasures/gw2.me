import Link from 'next/link';
import { database } from '@/lib/database';
import { getSessionOrRedirect } from '@/lib/session';
import { ApplicationForm } from './form';
import { editApplication } from '../../_actions/edit';
import { getApplicationById } from '../helper';
import { Metadata } from 'next';


export default async function EditApplicationPage({ params }: PageProps<'/dev/applications/[id]'>) {
  const { id } = await params;
  const session = await getSessionOrRedirect();
  const application = await getApplicationById(id, session.userId);

  const db = await database();
  const emails = await db.userEmail.findMany({
    where: { userId: application.ownerId, verified: true },
  });

  return (
    <>
      <p>Check the <Link href="/dev/docs/manage-apps#settings">documentation</Link> for more information on how to manage your application.</p>

      <ApplicationForm application={application} applicationId={application.id} emails={emails}
        editApplicationAction={editApplication.bind(null, application.id)}/>
    </>
  );
}

export async function generateMetadata({ params }: PageProps<'/dev/applications/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const session = await getSessionOrRedirect();
  const application = await getApplicationById(id, session.userId);

  return {
    title: `Edit ${application.name}`
  };
}
