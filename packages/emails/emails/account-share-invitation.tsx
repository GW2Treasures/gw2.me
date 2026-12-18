import { Button, Hr, Link, Text } from 'react-email';
import Template, { styles } from './template';

export interface AccountShareInvitationProps {
  username: string,
  owner: string,
  accountName: string,
  accountsLink: string,
}

export default function AccountShareInvitation({
  username = '{username}',
  owner = '{owner}',
  accountName = 'darthmaim.1234',
  accountsLink = 'https://gw2.me/accounts'
}: AccountShareInvitationProps) {
  return (
    <Template preview={`${owner} wants to share their Guild Wars 2 account ${accountName} with you`}>
      <Text style={styles.text}>Hi {username},</Text>
      <Text style={styles.text}>
        <b>{owner}</b> wants to share their Guild Wars 2 account <b>{accountName}</b> with your gw2.me account <b>{username}</b>.
      </Text>

      <Button href={accountsLink} style={styles.button}>View invitation</Button>

      <Text style={styles.text}>
        You can accept or decline the invitation on your accounts page.
        Once you accept, you can use the account in applications that use gw2.me.
      </Text>

      <Text style={styles.mutedText}>
        If the button does not work, copy this link into your browser:<br/>
        <Link href={accountsLink} style={{ ...styles.link, wordBreak: 'break-all' }}>{accountsLink}</Link>
      </Text>

      <Hr style={styles.divider}/>

      <Text style={styles.mutedText}>
        If you don't know {owner} or don't want to use this account, you can decline the invitation or simply ignore this email.
      </Text>
    </Template>
  );
}
