import type { Metadata, Viewport } from 'next';
import { Bitter } from 'next/font/google';
import localFont from 'next/font/local';

import './global.css';
import './variables.css';

import styles from './layout.module.css';
import Link from 'next/link';
import { io } from 'next/cache';
import { getSession } from '@/lib/session';
import { getBaseUrl } from '@/lib/url';
import { Icon, cx } from '@gw2treasures/ui';
import { LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { DataTableContext } from '@gw2treasures/ui/components/Table/DataTableContext';
import { LoginButton } from '@/components/User/LoginButton';

const bitter = Bitter({
  subsets: ['latin' as const],
  weight: '700',
  variable: '--font-bitter',
});

const wotfard = localFont({
  src: [
    { path: '../fonts/wotfard-regular-webfont.woff2', weight: '400' },
    { path: '../fonts/wotfard-medium-webfont.woff2', weight: '500' },
  ],
  variable: '--font-wotfard',
});

// allow all routes to block instead of streaming, so pages work without JavaScript
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const session = await getSession();

  // the footer reads the current year
  await io();

  return (
    <html lang="en" className={cx(bitter.variable, wotfard.variable)}>
      <body>
        <div className={styles.viewport}>
          <div className={styles.header}>
            <Icon icon="gw2me" color="var(--color-brand)"/>
            <Link href="/" className={styles.title}>gw2.me</Link>
            <div className={styles.mobileHidden}>by <a href="https://gw2treasures.com/">gw2treasures.com</a></div>
            <nav>
              <LinkButton appearance="menu" href="/discover" className={styles.mobileHidden}>Discover</LinkButton>
              <LinkButton appearance="menu" href="/extension" className={styles.mobileHidden}>Extension</LinkButton>
            </nav>
            <div className={styles.right}>
              {session ? (
                <LinkButton appearance="menu" href="/profile" icon="user">{session.userName}</LinkButton>
              ) : (
                <LoginButton/>
              )}
            </div>
          </div>
          <hr className={styles.border}/>
          <DataTableContext>
            {children}
          </DataTableContext>
          <div className={styles.footer}>
            <div className={styles.copyright}><b>gw2.me</b> by <a href="https://gw2treasures.com/">gw2treasures.com</a> © {new Date().getFullYear()}</div>
            <div className={styles.footerLinks}>
              <Link href="/dev/docs">Developer Documentation</Link>
              <Link href="/legal">Legal Notice</Link>
              <Link href="/privacy">Privacy Policy</Link>
            </div>
          </div>
        </div>
        <div className={styles.disclaimer}>
          <p>This site is not affiliated with ArenaNet, Guild Wars 2, or any of their partners. All copyrights reserved to their respective owners.</p>
          <p>© ArenaNet LLC. All rights reserved. NCSOFT, ArenaNet, Guild Wars, Guild Wars 2, GW2, Guild Wars 2: Heart of Thorns, Guild Wars 2: Path of Fire, Guild Wars 2: End of Dragons, and Guild Wars 2: Secrets of the Obscure and all associated logos, designs, and composite marks are trademarks or registered trademarks of NCSOFT Corporation.</p>
        </div>
      </body>
    </html>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: await getBaseUrl(),
    applicationName: 'gw2.me',
    title: {
      template: '%s · gw2.me',
      default: ''
    },
    description: 'Securely manage GW2 API access',
    keywords: ['gw2.me', 'Guild Wars 2', 'GW2', 'API key', 'GW2 API', 'OAuth', 'OAuth 2', 'login', 'authorization', 'subtoken', 'FedCM'],
    openGraph: {
      type: 'website',
      siteName: 'gw2.me',
      locale: 'en_US',
    },
    formatDetection: { address: false, date: false, email: false, telephone: false, url: false },
  };
}

export const viewport: Viewport = {
  // Browsers use the first theme-color with matching media, discord always uses the last one for the link preview.
  // This way we can use the brand color for discord, while using the background color in browsers.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fff' },
    { media: '(prefers-color-scheme: dark)', color: '#36393f' },
    { color: '#b7000d' },
  ],
};
