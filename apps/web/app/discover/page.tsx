import { database } from '@/lib/database';
import styles from './page.module.css';
import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { PageLayout } from '@/components/Layout/PageLayout';
import { Icon } from '@gw2treasures/ui';
import { PageTitle } from '@/components/Layout/PageTitle';
import { unstable_cache } from 'next/cache';
import { runtimeCached } from '@/lib/runtime-cached';
import { Metadata } from 'next';
import { getAccentColor } from '@/lib/accent-color';
import { isTruthy } from '@gw2treasures/helper/is';

const getApplications = runtimeCached(unstable_cache(async function getApplications() {
  const db = await database();
  const applications = await db.application.findMany({
    where: { public: true },
    select: { id: true, name: true, description: true, publicUrl: true, imageId: true, image: { select: { data: true }}, owner: { select: { name: true }}},
    orderBy: { users: { _count: 'desc' }}
  });

  // don't include the image data in the cached result
  return Promise.all(applications.map(async ({ image, ...application }) => ({
    ...application,
    accentColor: image ? await getAccentColor(image.data) : undefined,
  })));
}, ['discover'], { revalidate: 300, tags: ['discover'] }));

export default async function DiscoverPage() {
  const applications = await getApplications();

  return (
    <PageLayout>
      <PageTitle>Discover</PageTitle>
      <p>Here are some of the public applications that support gw2.me.</p>
      <div className={styles.apps}>
        {applications.map((app) => {
          const description = app.description.split(/[\r\n]+/).map((line) => line.trim()).filter(isTruthy);

          return (
            <a key={app.id} className={styles.app} href={app.publicUrl} target="_blank" rel="noreferrer noopener" style={app.accentColor ? { '--accent-color': app.accentColor } : undefined}>
              <div className={styles.header}>
                <ApplicationImage fileId={app.imageId} size={48}/>
                <div>
                  <div className={styles.title}>{app.name}</div>
                  <div className={styles.owner}>by {app.owner.name}</div>
                </div>
                <Icon icon="external"/>
              </div>
              {description.length > 0 && (
                <div className={styles.description}>
                  {description.map((line, index) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <p key={index}>{line}</p>
                  ))}
                </div>
              )}
            </a>
          );
        })}
      </div>
    </PageLayout>
  );
}

export const metadata: Metadata = {
  title: 'Discover',
  description: 'Discover applications with gw2.me integration',
  alternates: { canonical: '/discover' },
};
