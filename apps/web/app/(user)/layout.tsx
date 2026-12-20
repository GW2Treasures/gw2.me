import type { Metadata } from 'next';
import { NavLayout } from '@/components/Layout/NavLayout';
import { ProfileNavigation } from './navigation';

export default function ProfileLayout({ children }: LayoutProps<'/'>) {
  return (
    <NavLayout content={children}>
      <ProfileNavigation/>
    </NavLayout>
  );
}

export const metadata: Metadata = {
  robots: { index: false },
};
