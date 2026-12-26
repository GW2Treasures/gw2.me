import { Code } from '@/components/Layout/Code';
import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Table } from '@gw2treasures/ui/components/Table/Table';
import Link from 'next/link';
import styles from '../layout.module.css';

export default function DevDocsRefreshTokensPage() {
  return (
    <PageLayout className={styles.layout}>
      <PageTitle>Refreshing Access Tokens</PageTitle>
      <p>
        Access tokens will expire after some time.
        When you get a token, the <Code inline>expires_in</Code> field indicates how long, in seconds,
        the token is valid for. When a token expires, it becomes invalid.
        If you call a API endpoint with an invalid token, the request returns 401 Unauthorized.
      </p>

      <p>
        Only confidential applications can refresh an expired access token using
        the <Code inline>refresh_token</Code> you received along with your access token.
      </p>

      <Headline id="public-applications">Public Applications</Headline>
      <p>
        Public applications do not receive a refresh token. To get a new access token, send the user through
        the <Link href="/dev/docs/access-tokens#user-authorization">authorization flow</Link> again.
        This usually requires no user interaction: If the user is still logged in to gw2.me and has already authorized
        all requested scopes, the consent screen is skipped and the user is immediately redirected back to your application.
      </p>

      <p>
        Set <Code inline>prompt=none</Code> if you never want to show a login or consent screen, for example when getting a new token
        without the user having clicked a login button. If the user is not logged in or has not authorized all requested scopes,
        they are redirected back to your application with <Code inline>error=access_denied</Code>.
        In this case, show a login button that starts the flow without <Code inline>prompt=none</Code>.
      </p>

      <Headline id="when-to-refresh">When to Refresh</Headline>
      <p>
        You should not proactively get a new access token when the old token expires,
        because you might not need the access token in the near future. Instead you should only
        get a fresh token when you need it and the access token is invalid.
        Access tokens can also become invalid for other reasons, before the expiration is reached,
        so it is a good practice to handle the 401 Unauthorized response and get a new token only when required.
      </p>

      <Headline id="refresh-token">Using a Refresh Token</Headline>
      <p>
        To get a fresh access token as a confidential application, send a POST request with <Code inline>Content-Type: application/x-www-form-urlencoded</Code> to <Code inline>https://gw2.me/api/token</Code> with the following parameters included in the body.
      </p>

      <Table>
        <thead>
          <tr>
            <Table.HeaderCell>Parameter</Table.HeaderCell>
            <Table.HeaderCell small>Type</Table.HeaderCell>
            <Table.HeaderCell>Description</Table.HeaderCell>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><Code inline>grant_type</Code></td>
            <td><Code inline borderless>&quot;refresh_token&quot;</Code></td>
            <td>Must be <Code inline>refresh_token</Code> to receive a fresh access token.</td>
          </tr>
          <tr>
            <td><Code inline>refresh_token</Code></td>
            <td><Code inline borderless>String</Code></td>
            <td>The <Code inline>refresh_token</Code>.</td>
          </tr>
          <tr>
            <td><Code inline>client_id</Code></td>
            <td><Code inline borderless>String</Code></td>
            <td>The <Code inline>client_id</Code> of your application.</td>
          </tr>
          <tr>
            <td><Code inline>client_secret</Code></td>
            <td><Code inline borderless>String</Code></td>
            <td>The <Code inline>client_secret</Code> of your application.</td>
          </tr>
        </tbody>
      </Table>

      <p>
        The response will contain a fresh access token and also a new refresh token.
      </p>

      <p>
        Each refresh token can only be used once.
        For this reason you should make sure that your application,
        when it is multi-threaded or using multiple workers or processes,
        only makes one single request to refresh the token. Using a refresh token
        multiple times could mean that the refresh token is compromised and might lead
        to gw2.me invalidating your authorization.
      </p>

      <p>
        If the request to refresh the access token fails, the refresh token might have become invalid.
        You then should use the normal <Link href="/dev/docs/access-tokens">OAuth flow</Link> again to
        get a new access and refresh token.
      </p>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Refreshing Access Tokens',
  description: 'Learn when and how to use refresh tokens to get fresh gw2.me access tokens.',
  alternates: { canonical: '/dev/docs/refresh-tokens' },
};
