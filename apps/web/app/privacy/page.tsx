import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { ExternalLink } from '@gw2treasures/ui/components/Link/ExternalLink';
import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <PageLayout thin>
      <PageTitle>Privacy Policy</PageTitle>
      <p>Last updated December 27, 2026</p>

      <p>This Privacy Policy explains which personal data gw2.me collects, how we use it, and which rights you have. It applies to the website gw2.me and its APIs. It does not apply to other websites or to third-party applications that use gw2.me.</p>

      <Headline id="info">Information we collect</Headline>

      <p>When you register for an Account, we collect and store your username and, if you or your login provider provide it, your email address. Providing an email address is optional, but some third-party applications may require it.</p>
      <p>When you log in using a login provider (Discord, GitHub, Google, Steam, or Epic Games), we store the account ID, name, and access token we receive from the provider. When you log in using a passkey, we store its public key and related technical information. For each login we store a session, including the name of your browser and operating system and the time of last use.</p>
      <p>If you register your own application, we store the information you provide about it. Your username is displayed to users as the owner of the application.</p>
      <p>If you contact us directly, we receive your email address, the contents of your message, and any other information you choose to provide.</p>

      <Headline id="use">How we use your information</Headline>

      <p>We use the information we collect to:</p>

      <List>
        <li>Provide, operate, and maintain gw2.me, including your Account and the authorization of third-party applications</li>
        <li>Send you emails required for the service, for example to verify your email address or to inform you about accounts shared with you</li>
        <li>Respond to your requests</li>
        <li>Find and fix problems, and prevent abuse</li>
      </List>

      <p>We do not use your information for advertising or marketing, and we do not sell it. We do not use automated decision-making or profiling.</p>

      <Headline id="legal-basis">Legal Basis</Headline>

      <p>We process your information on the following legal bases:</p>

      <List>
        <li><b>Performance of a contract (Art. 6 (1) (b) GDPR):</b> to provide your Account and the features you use, including access to the Guild Wars 2 API and the disclosure to third-party applications you have authorized.</li>
        <li><b>Legitimate interests (Art. 6 (1) (f) GDPR):</b> to operate gw2.me securely and reliably, to find and fix problems, to prevent abuse, and to respond to your requests.</li>
      </List>

      <Headline id="gw2">Guild Wars 2 Accounts and API Keys</Headline>

      <p>If you choose to add a Guild Wars 2 API key to your Account, we collect and store the API key, including its name and permissions, as well as the name and ID of the associated Guild Wars 2 account. We use this information to access the official Guild Wars 2 API on your behalf, including to verify your ownership of the Guild Wars 2 account and to issue temporary access tokens to third-party applications you have authorized.</p>
      <p>You may delete your API keys from gw2.me at any time. To permanently invalidate an API key, you must also delete it on your <ExternalLink href="https://account.arena.net/applications">Guild Wars 2 Account Page</ExternalLink>.</p>

      <Headline id="sharing">Disclosure to Third-Party Applications and Other Users</Headline>

      <p>We disclose your information to third-party applications only if you have authorized the respective application. The disclosed information is limited to the information listed at the time of authorization and the Guild Wars 2 accounts you selected, and may include your username, email address, Guild Wars 2 account names, and temporary access to the Guild Wars 2 API. We do not disclose your API keys to third-party applications. We store a record of your authorizations, including the permissions and accounts you approved, and any settings the application stores on your behalf.</p>
      <p>If you choose to share a Guild Wars 2 account with another user of gw2.me, that user may authorize third-party applications to access the data of the shared account. We do not disclose your API keys to other users.</p>
      <p>You may revoke the access of applications and other users at any time. Revoking access does not affect information that has already been disclosed. The use of such information by third-party applications is subject to their respective privacy policies. For more information, please refer to our <Link href="/security">Security &amp; Trust</Link> page.</p>

      <Headline id="recipients">Service Providers and Other Recipients</Headline>

      <p>We use service providers to operate gw2.me, who process personal data on our behalf. This includes providers for hosting and email delivery, and Cloudflare, which processes all requests to our website, including your IP address, to deliver and protect it.</p>
      <p>When you use a login provider, you are redirected to its website, and the provider learns that you are logging in to gw2.me. When we access the official Guild Wars 2 API, your API key is transmitted to ArenaNet, who issued it. The respective privacy policies of these providers apply.</p>
      <p>Some of these recipients may process personal data outside of the European Union, in particular in the United States. Where required, such transfers are based on an adequacy decision of the European Commission or on standard contractual clauses.</p>

      <Headline id="log">Log Files</Headline>

      <p>gw2.me uses log files to operate the website, to find and fix problems, and to prevent abuse. The information collected in log files may include IP addresses, browser type, date and time, requested pages, and technical information about the requests processed by gw2.me.</p>

      <Headline id="cookies">Cookies and Local Storage</Headline>

      <p>gw2.me only uses cookies that are strictly necessary to operate the website. We do not use cookies for analytics or advertising. The following information is stored in cookies:</p>

      <List>
        <li>Your current session, to keep you logged in (up to one year after your last visit)</li>
        <li>The user you last logged in as, to simplify your next login (up to one year)</li>
        <li>The state of a login in progress and login errors (up to 10 minutes)</li>
      </List>

      <p>If you are logged in, we may also use the local storage of your browser to remember your preferences and inputs, so you don&apos;t have to enter them again. This information stays in your browser, is not used for analytics or advertising, and is kept until you delete it, for example by clearing the website data in your browser settings.</p>

      <Headline id="retention">Retention</Headline>

      <p>We store the information associated with your Account for as long as your Account exists, unless you remove it earlier. Sessions expire if they have not been used for one year. Log files are retained separately for as long as required for the purposes described above, and may contain information you have already removed from your Account.</p>
      <p>To delete your Account, please contact us at <a href="mailto:support@gw2treasures.com">support@gw2treasures.com</a>.</p>

      <Headline id="gdpr">Your Data Protection Rights</Headline>

      <p>Under the GDPR, you have the following rights regarding your personal data:</p>

      <List>
        <li><b>Access (Art. 15):</b> You may request information about and a copy of your personal data.</li>
        <li><b>Rectification (Art. 16):</b> You may request that we correct inaccurate or complete incomplete personal data.</li>
        <li><b>Erasure (Art. 17):</b> You may request that we erase your personal data, under certain conditions.</li>
        <li><b>Restriction of processing (Art. 18):</b> You may request that we restrict the processing of your personal data, under certain conditions.</li>
        <li><b>Data portability (Art. 20):</b> You may request to receive the personal data you provided in a machine-readable format, or to have it transferred to another organization, under certain conditions.</li>
        <li><b>Objection (Art. 21):</b> You may object, on grounds relating to your particular situation, to the processing of your personal data based on legitimate interests.</li>
      </List>

      <p>To exercise any of these rights, please contact us. Requests are free of charge, and we will respond within one month. You can exercise these rights regardless of where you live.</p>
      <p>You also have the right to lodge a complaint with a data protection supervisory authority, in particular in the member state of your residence, your place of work, or the place of the alleged infringement.</p>

      <Headline id="children">Children&apos;s Information</Headline>

      <p>gw2.me is not directed at children under the age of 13, and we do not knowingly collect their personal data. If you believe that your child has provided us with personal data, please contact us, and we will promptly delete it.</p>

      <Headline id="changes">Changes to This Privacy Policy</Headline>

      <p>We may update this Privacy Policy from time to time by posting the new version on this page. The date of the last update is shown at the top. We will inform you about material changes in an appropriate manner before they take effect.</p>

      <Headline id="contact">Contact Us</Headline>

      <p>If you have any questions about this Privacy Policy, please contact us at <a href="mailto:support@gw2treasures.com">support@gw2treasures.com</a>.</p>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Privacy Policy',
  description: 'Learn what information gw2.me collects, how it is used, and your data protection rights.',
  alternates: { canonical: '/privacy' },
};
