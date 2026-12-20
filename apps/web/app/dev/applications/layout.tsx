import type { Metadata } from 'next';

export default function DevApplicationsLayout({ children }: LayoutProps<'/dev/applications'>) {
  return children;
}

export const metadata: Metadata = {
  robots: { index: false },
};
