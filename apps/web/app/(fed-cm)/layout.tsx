import type { Metadata } from 'next';

export default function FedCmLayout({ children }: LayoutProps<'/'>) {
  return children;
}

export const metadata: Metadata = {
  robots: { index: false },
};
