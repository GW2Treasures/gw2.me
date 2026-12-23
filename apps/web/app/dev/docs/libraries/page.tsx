import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { Table } from '@gw2treasures/ui/components/Table/Table';
import styles from '../layout.module.css';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { ExternalLink } from '@gw2treasures/ui/components/Link/ExternalLink';

const testedLibraries = [
  { language: '.NET', name: 'ASP.NET Core OAuth', href: 'https://learn.microsoft.com/dotnet/api/microsoft.aspnetcore.authentication.oauth', description: 'Built-in authentication handler of ASP.NET Core.' },
  { language: '.NET', name: 'OpenIddict Client', href: 'https://documentation.openiddict.com/', description: 'OpenID Connect client for ASP.NET Core.' },
  { language: 'Go', name: 'golang.org/x/oauth2', href: 'https://pkg.go.dev/golang.org/x/oauth2', description: 'Client package maintained by the Go team.' },
  { language: 'Java', name: 'Spring Security OAuth2 Client', href: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/client/index.html', description: 'Login with Spring Security for Spring Boot applications.' },
  { language: 'JavaScript/TypeScript', name: 'Auth.js', href: 'https://authjs.dev/', description: 'Authentication for Next.js (NextAuth.js) and other web frameworks.' },
  { language: 'JavaScript/TypeScript', name: 'Better Auth', href: 'https://better-auth.com/', description: 'Authentication framework for TypeScript, using the Generic OAuth plugin.' },
  { language: 'JavaScript/TypeScript', name: 'oauth4webapi', href: 'https://github.com/panva/oauth4webapi', description: 'Low-level client for all JavaScript runtimes.' },
  { language: 'JavaScript/TypeScript', name: 'openid-client', href: 'https://github.com/panva/openid-client', description: 'OpenID Connect client for all JavaScript runtimes.' },
  { language: 'JavaScript/TypeScript', name: 'passport-oauth2', href: 'https://www.passportjs.org/packages/passport-oauth2/', description: 'Strategy for Passport (Express).' },
  { language: 'PHP', name: 'league/oauth2-client', href: 'https://oauth2-client.thephpleague.com/', description: 'Client library by The PHP League.' },
  { language: 'Python', name: 'Authlib', href: 'https://authlib.org/', description: 'OpenID Connect library, supporting Flask, Django and more.' },
  { language: 'Python', name: 'Requests-OAuthlib', href: 'https://requests-oauthlib.readthedocs.io/', description: 'Extension for the Requests HTTP library.' },
  { language: 'Ruby', name: 'oauth2', href: 'https://github.com/ruby-oauth/oauth2', description: 'Client library for Ruby.' },
  { language: 'Ruby', name: 'omniauth-oauth2', href: 'https://github.com/omniauth/omniauth-oauth2', description: 'Strategy for OmniAuth (Rails, Sinatra).' },
  { language: 'Rust', name: 'oauth2', href: 'https://docs.rs/oauth2', description: 'Strongly typed client library for Rust.' },
];

export default function DevDocsScopePage() {
  return (
    <PageLayout className={styles.layout}>
      <PageTitle>Client Libraries</PageTitle>
      <p>gw2.me provides the following client libraries to use instead of manually making all the requests. For the authentication flow, existing OAuth 2.0 libraries will also work, though they don&apos;t provide the gw2.me specific requests like getting the accounts or creating a Guild Wars 2 API subtoken.</p>

      <Table>
        <thead>
          <tr>
            <Table.HeaderCell small>Language</Table.HeaderCell>
            <Table.HeaderCell>Library</Table.HeaderCell>
            <Table.HeaderCell>Description</Table.HeaderCell>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>JavaScript/TypeScript</th>
            <td><ExternalLink href="https://www.npmjs.com/package/@gw2me/client">@gw2me/client</ExternalLink></td>
            <td>Fully typed JavaScript library for Node.js and browsers to access all gw2.me APIs and to create authorization URLs.</td>
          </tr>
        </tbody>
      </Table>

      <Headline id="tested-libraries">Tested OAuth 2.0 libraries</Headline>

      <p>gw2.me is tested daily against common OAuth 2.0 client libraries to ensure compatibility. The tests are available in the <ExternalLink href="https://github.com/GW2Treasures/gw2.me-integration">GW2Treasures/gw2.me-integration</ExternalLink> repository.</p>

      <Table>
        <thead>
          <tr>
            <Table.HeaderCell small>Language</Table.HeaderCell>
            <Table.HeaderCell>Library</Table.HeaderCell>
            <Table.HeaderCell>Description</Table.HeaderCell>
          </tr>
        </thead>
        <tbody>
          {testedLibraries.map((library) => (
            <tr key={`${library.language}-${library.name}`}>
              <th>{library.language}</th>
              <td><ExternalLink href={library.href}>{library.name}</ExternalLink></td>
              <td>{library.description}</td>
            </tr>
          ))}
        </tbody>
      </Table>

      <p>If you are using a different library and run into problems, or want it to be tested as well, please open an issue or create a Pull Request in the <ExternalLink href="https://github.com/GW2Treasures/gw2.me-integration">integration repository</ExternalLink>.</p>

      <Headline id="examples">Example projects</Headline>

      <p>This is a list of small example projects in different languages or frameworks that can be used as reference when adding gw2.me to your own project.</p>

      <Table>
        <thead>
          <tr>
            <Table.HeaderCell small>Language</Table.HeaderCell>
            <Table.HeaderCell>Library</Table.HeaderCell>
            <Table.HeaderCell>Description</Table.HeaderCell>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Java</th>
            <td><ExternalLink href="https://github.com/darthmaim/gw2.me-example-spring-boot">darthmaim/gw2.me-example-spring-boot</ExternalLink></td>
            <td>Spring Boot project using Spring Security to integrate gw2.me.</td>
          </tr>
        </tbody>
      </Table>

      <Headline id="third-party">Third-party Libraries</Headline>

      <p>If you made your own client library to access gw2.me, please create a Pull Request or Issue in the <ExternalLink href="https://github.com/GW2Treasures/gw2.me">GitHub repository</ExternalLink> to have it included on this page.</p>

    </PageLayout>
  );
}

export const metadata = {
  title: 'Client Libraries',
  description: 'Official and third-party client libraries and example projects for integrating gw2.me.',
  alternates: { canonical: '/dev/docs/libraries' },
};
