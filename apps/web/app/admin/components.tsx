import { ApplicationImage } from '@/components/Application/ApplicationImage';
import { Icon } from '@gw2treasures/ui';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import Link from 'next/link';
import { type FC } from 'react';

export interface ApplicationLinkProps {
  application: { id: string, name: string, imageId: string | null },
}

/** Link to the admin detail page of an application */
export const ApplicationLink: FC<ApplicationLinkProps> = ({ application }) => (
  <Link href={`/admin/apps/${application.id}`}><FlexRow><ApplicationImage fileId={application.imageId}/> {application.name}</FlexRow></Link>
);

export interface UserLinkProps {
  user: { id: string, name: string },
}

/** Link to the admin detail page of a user */
export const UserLink: FC<UserLinkProps> = ({ user }) => (
  <Link href={`/admin/users/${user.id}`}><FlexRow><Icon icon="user"/>{user.name}</FlexRow></Link>
);
