import { getSessionOrRedirect } from '@/lib/session';
import { database } from '@/lib/database';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { Button, LinkButton } from '@gw2treasures/ui/components/Form/Button';
import { Steps } from '@/components/Steps/Steps';
import Link from 'next/link';
import { PageLayout } from '@/components/Layout/PageLayout';
import { Label } from '@gw2treasures/ui/components/Form/Label';
import { TextInput } from '@gw2treasures/ui/components/Form/TextInput';
import { Form } from '@gw2treasures/ui/components/Form/Form';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { SubmitButton } from '@gw2treasures/ui/components/Form/Buttons/SubmitButton';
import { updateEmails, updateSettings } from './actions';
import { logout } from '@/app/logout/action';
import { createDataTable } from '@gw2treasures/ui/components/Table/DataTable';
import { Icon } from '@gw2treasures/ui';

const getUserData = cache(async () => {
  const { userId } = await getSessionOrRedirect();

  const db = await database();
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { emails: { orderBy: { email: 'asc' }}}
  });

  if(!user) {
    notFound();
  }

  return user;
});

export default async function ProfilePage() {
  const user = await getUserData();
  const Emails = createDataTable(user.emails, ({ id }) => id);

  return (
    <PageLayout>
      <Form action={logout}>
        <div style={{ marginBottom: 16 }}>
          <Headline id="profile" actions={<SubmitButton icon="logout">Logout</SubmitButton>}>
            {user.name}
          </Headline>
        </div>
      </Form>

      <p>Thank you for signing up to gw2.me.</p>

      <Steps>
        <div><Link href="/accounts/add">Add your Guild Wars 2 Accounts</Link> by adding API Keys.</div>
        <div><Link href="/discover">Discover</Link> applications that support gw2.me.</div>
        <div>Get our <Link href="/extension">browser extension</Link> to generate subtokens for all other websites.</div>
        <div>Are your a developer? <Link href="/dev/applications">Manage your own applications</Link>.</div>
      </Steps>

      <Headline id="settings">Settings</Headline>
      <Form action={updateSettings}>
        <div style={{ display: 'flex', gap: 16, flexDirection: 'column' }}>
          <Label label="Username">
            <TextInput name="username" defaultValue={user.name}/>
          </Label>
          <FlexRow>
            <SubmitButton>Save</SubmitButton>
          </FlexRow>
        </div>
      </Form>

      <Headline id="emails" actions={(<LinkButton href="/emails/add" icon="add">Add Email</LinkButton>)}>Emails</Headline>
      <Form action={updateEmails}>
        <Emails.Table>
          <Emails.Column id="email" title="Email">{({ email }) => email}</Emails.Column>
          <Emails.Column id="default" title="Default">{({ isDefaultForUserId }) => isDefaultForUserId && <Icon icon="checkmark"/>}</Emails.Column>
          <Emails.Column id="verified" title="Verified">{({ verified }) => verified && <Icon icon="checkmark"/>}</Emails.Column>
          <Emails.Column small title="Actions" id="actions">
            {({ id, isDefaultForUserId, verified }) => (
              <FlexRow>
                <Button icon="checkmark" disabled={!!isDefaultForUserId} type="submit" name="default" value={id}>Set as default</Button>
                {!verified && (<Button icon="mail" type="submit" name="resend" value={id}>Resend verification</Button>)}
              </FlexRow>
            )}
          </Emails.Column>
        </Emails.Table>
      </Form>
    </PageLayout>
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const user = await getUserData();

  return {
    title: user.name,
  };
}
