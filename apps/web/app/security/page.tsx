import { PageLayout } from '@/components/Layout/PageLayout';
import { PageTitle } from '@/components/Layout/PageTitle';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { ExternalLink } from '@gw2treasures/ui/components/Link/ExternalLink';
import Link from 'next/link';

export default function SecurityPage() {
  return (
    <PageLayout thin>
      <PageTitle>Security &amp; Trust</PageTitle>

      <p>
        When you add an API key to gw2.me, you trust it with read access to your Guild Wars 2 account data.
        This page explains what gw2.me does with that key, what applications get to see, and how you stay in control.
      </p>

      <Headline id="who">Who runs gw2.me?</Headline>
      <p>
        gw2.me is an open source project by <ExternalLink href="https://gw2treasures.com/">gw2treasures.com</ExternalLink>, an official ArenaNet Partner.
        Both are developed and run by <ExternalLink href="https://github.com/darthmaim">darthmaim</ExternalLink>. gw2.me is not run by ArenaNet.
      </p>
      <p>
        You can read the source code on <ExternalLink href="https://github.com/GW2Treasures/gw2.me">GitHub</ExternalLink> to check how everything described here works.
      </p>
      <p>
        If you have questions or want to report a security problem, send an email to <a href="mailto:support@gw2treasures.com">support@gw2treasures.com</a>.
      </p>

      <Headline id="api-key">What can an API key do?</Headline>
      <p>
        Guild Wars 2 API keys are read-only. Nobody can use one to log in to your account, trade or delete items, or change anything in the game.
        They can still reveal private information, for example your inventory, wallet, or Trading Post transactions.
        Someone who checks this data regularly can also use it to track your activity, for example when you play and what you do in the game.
        You should only share API keys with services you trust.
      </p>

      <Headline id="storage">What does gw2.me store?</Headline>
      <List>
        <li><b>Your profile:</b> your username, email addresses, and active sessions.</li>
        <li><b>Your login methods:</b> the ID, name, and access token we receive from login providers like Discord or Google, or the public key of your passkey. gw2.me has no passwords and never sees the password you use at a login provider.</li>
        <li><b>Your Guild Wars 2 accounts:</b> account name, account ID, the custom name you set, and your API keys.</li>
        <li><b>Your authorizations:</b> which applications you authorized, for which accounts and permissions, and settings these applications save for you.</li>
      </List>
      <p>
        gw2.me needs your original API key to request data from the Guild Wars 2 API. That is why API keys can&apos;t be stored as an irreversible hash,
        and why the operator of gw2.me is technically able to access them.
      </p>
      <p>
        gw2.me does not access or store your inventory, wallet, or other game data. It only loads your basic account information when you add an API key.
        The only exception is if you choose to verify your account with a Trading Post order: gw2.me then checks your current buy orders, but does not store them.
      </p>
      <p>
        You can delete an API key from gw2.me at any time.
        To make sure a key can never be used again, also delete it on your <ExternalLink href="https://account.arena.net/applications">Guild Wars 2 Account Page</ExternalLink>.
        You can find all details about the data we process in the <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <Headline id="applications">What do authorized applications receive?</Headline>
      <p>
        Applications are websites and tools, usually made by other developers, that you can connect to your gw2.me account. For example, they can show your account value or track your achievements.
        An application can&apos;t access any of your data until you authorize it. You can find some of them on the <Link href="/discover">Discover</Link> page.
      </p>
      <p>
        Authorized applications only receive what is listed when you authorize them, and only for the Guild Wars 2 accounts you select. <b>They never receive your API key.</b>
      </p>
      <p>
        To load data from the Guild Wars 2 API, gw2.me gives authorized applications a <i>subtoken</i>. This is a temporary key that
        is limited to the permissions you approved and expires after 15 minutes.
      </p>

      <Headline id="permissions">Why should my API key have all permissions?</Headline>
      <p>
        The permissions of your API key are the maximum gw2.me can pass on. They are not what applications get: you approve the permissions of each application separately.
        With all permissions, your key works with every application and you don&apos;t have to create a new one later.
      </p>
      <p>
        You can also grant fewer permissions. Applications that only need those will work normally.
        If an application asks for more, gw2.me shows a warning next to the account, and the application might not be able to load some or all of your data.
        You can add another API key with more permissions at any time.
      </p>

      <Headline id="revoke">What happens when I revoke access?</Headline>
      <p>
        You can revoke access on your <Link href="/applications">Applications</Link> page. gw2.me immediately deletes all of its tokens for that application, so it can&apos;t request any new data through gw2.me.
      </p>
      <List>
        <li>Subtokens the application already has can&apos;t be revoked individually. They continue to work until they expire, at most 15 minutes later.</li>
        <li>If you can&apos;t wait that long, delete the API key on your <ExternalLink href="https://account.arena.net/applications">Guild Wars 2 Account Page</ExternalLink>. This also stops all subtokens created from it, for every application.</li>
        <li>gw2.me can&apos;t delete data an application has already loaded and saved. Contact the application to have it removed.</li>
      </List>

      <Headline id="downtime">What happens if gw2.me is down?</Headline>
      <p>
        You can&apos;t log in to applications with gw2.me, and applications can&apos;t get new subtokens.
        Subtokens they already have continue to work until they expire, because applications use them directly with the Guild Wars 2 API.
        Your Guild Wars 2 account itself is not affected.
      </p>

      <Headline id="alternatives">Should I use gw2.me or enter my API key directly?</Headline>
      <p>
        Some applications let you choose between logging in with gw2.me and entering an API key. Some of them say that they only save the key in your browser.
        If that is true, your key is not stored on any server, which is a real advantage.
      </p>
      <p>
        However, you have to trust each application to actually do this. It is hard to check, and an application can change how it handles your key at any time without you noticing.
        Once an application has your API key, it can use all permissions of that key until you delete it.
      </p>
      <p>
        If you use gw2.me instead, applications never see your API key. gw2.me is the only service that has it, no matter how many applications you use.
        Each application only gets temporary access to the accounts and permissions you approve, and you can revoke one application without affecting the others.
      </p>
      <p>
        It is also more convenient. You add your API key to gw2.me once, and then connect new applications with a few clicks instead of creating and copying API keys.
        If you have multiple Guild Wars 2 accounts, you can select which ones to use with each application. And if you ever need to replace an API key, you only have to do it in one place.
      </p>

      <Headline id="more">More information</Headline>
      <p>
        Read the <Link href="/privacy">Privacy Policy</Link>, or the <Link href="/dev/docs">Developer Documentation</Link> if
        you want to use gw2.me in your own application.
      </p>
    </PageLayout>
  );
}

export const metadata = {
  title: 'Security & Trust',
  description: 'Who runs gw2.me, what it stores, what applications can access, and what happens when you revoke access.',
  alternates: { canonical: '/security' },
};
