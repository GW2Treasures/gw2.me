import { database } from '@/lib/database';
import styles from './page.module.css';
import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { PageLayout } from '@/components/Layout/PageLayout';
import { Icon } from '@gw2treasures/ui';
import { PageTitle } from '@/components/Layout/PageTitle';
import { cacheLife, cacheTag } from 'next/cache';
import { runtimeCached } from '@/lib/runtime-cached';
import { Metadata } from 'next';
import { isTruthy } from '@gw2treasures/helper/is';

const getApplications = runtimeCached(async function getApplications() {
  'use cache';
  cacheLife({ revalidate: 300 });
  cacheTag('discover');

  const db = await database();
  const applications = await db.application.findMany({
    where: { public: true },
    select: { id: true, name: true, description: true, publicUrl: true, imageId: true },
    orderBy: { users: { _count: 'desc' }}
  });

  return applications;
});

export default async function DiscoverPage() {
  const applications = await getApplications();

  return (
    <PageLayout>
      <PageTitle>Discover</PageTitle>
      <p>Here are some of the public applications that support gw2.me.</p>
      <div className={styles.apps}>
        {applications.map((app) => (
          <a key={app.id} className={styles.app} href={app.publicUrl} target="_blank" rel="noreferrer noopener">
            <ApplicationImage fileId={app.imageId} size={64}/>
            <div className={styles.title}>{app.name} <Icon icon="external-link"/></div>
            <div className={styles.description}>
              {app.description.split(/(\r\n|\n|\r)+/).map((line) => line.trim()).filter(isTruthy).map((line, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <p key={index}>{line}</p>
              ))}
            </div>
          </a>
        ))}
      </div>
    </PageLayout>
  );
}

export const metadata: Metadata = {
  title: 'Discover',
  description: 'Discover applications with gw2.me integration',
  alternates: { canonical: '/discover' },
};
