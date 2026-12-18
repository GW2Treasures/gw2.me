import { Body, Column, Container, Head, Html, Img, Link, Preview, Row, Section, Text } from 'react-email';

import type { ReactNode } from 'react';

export default function Template({ children, preview }: { children: ReactNode, preview: string }) {
  return (
    <Html>
      <Head/>
      <Preview>{preview}</Preview>
      <Body style={{ ...styles.text, backgroundColor: '#eee', padding: 16 }}>
        <Container style={{ backgroundColor: '#fff', borderRadius: 2, boxShadow: '0 0 2px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.14)' }}>
          <Section>
            <Row style={{ backgroundColor: '#b7000d', color: '#fff', borderRadius: '2px 2px 0 0' }}>
              {/* padding is set on the column (td), because Outlook ignores padding on tables */}
              <Column style={{ padding: 16 }}>
                <Link href="https://gw2.me">
                  <Img src="https://gw2.me/email/assets/header.png" alt="gw2.me" height={48} width={131}/>
                </Link>
              </Column>
            </Row>
            <Row>
              <Column style={{ padding: '8px 28px' }}>
                {children}
              </Column>
            </Row>
          </Section>
        </Container>
        <Container>
          <Text style={styles.footer}>
            <Link href="https://gw2.me" style={styles.footerLink}>gw2.me</Link>
            {' · '}
            <Link href="https://gw2.me/legal" style={styles.footerLink}>Legal Notice</Link>
            {' · '}
            <Link href="https://gw2.me/privacy" style={styles.footerLink}>Privacy Policy</Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const text = {
  fontSize: 16,
  fontFamily: '-apple-system, BlinkMacSystemFont, \'Segoe UI\', \'Roboto\', \'Oxygen\', \'Ubuntu\', \'Cantarell\', \'Fira Sans\', \'Droid Sans\', \'Helvetica Neue\', sans-serif',
};

export const styles = {
  text,

  /** smaller, grey text for fallback links and notes */
  mutedText: {
    ...text,
    fontSize: 14,
    color: '#666',
  },

  /** links in text */
  link: {
    color: '#b7000d',
    textDecoration: 'underline',
  },

  /** primary call to action */
  button: {
    ...text,
    backgroundColor: '#b7000d',
    color: '#fff',
    borderRadius: 2,
    padding: '12px 20px',
    fontWeight: 600,
    textDecoration: 'none',
    display: 'inline-block',
  },

  /** divider before notes at the end of a mail */
  divider: {
    borderColor: '#ddd',
    margin: '24px 0 8px',
  },

  footer: {
    ...text,
    fontSize: 12,
    color: '#666',
    textAlign: 'center' as const,
    margin: '16px 0 0',
  },

  footerLink: {
    color: '#666',
    textDecoration: 'underline',
  },
};
