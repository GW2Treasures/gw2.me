import { Button, Hr, Link, Text } from 'react-email';
import Template, { styles } from './template';

export interface VerifyEmailMailProps {
  username: string,
  email: string,
  verifyLink: string,
  profileLink: string,
  expiresInHours: number,
}

export default function VerifyEmailMail({
  username = '{username}',
  email = 'user@example.com',
  verifyLink = 'https://gw2.me/emails/verify?token={token}',
  profileLink = 'https://gw2.me/profile',
  expiresInHours = 24,
}: VerifyEmailMailProps) {
  return (
    <Template preview={`Verify ${email} for your gw2.me account ${username}`}>
      <Text style={styles.text}>Hi {username},</Text>
      <Text style={styles.text}>
        The email address <b>{email}</b> was added to your gw2.me account <b>{username}</b>.
        Please confirm that this address belongs to you:
      </Text>

      <Button href={verifyLink} style={buttonStyle}>Verify email address</Button>

      <Text style={styles.text}>
        You will need to be logged in to your gw2.me account <b>{username}</b> to confirm the verification.
        This link expires in {expiresInHours} hours. After that, you can request a new link on your <Link href={profileLink}>gw2.me profile</Link>.
      </Text>

      <Text style={mutedTextStyle}>
        If the button does not work, copy this link into your browser:<br/>
        <Link href={verifyLink} style={{ wordBreak: 'break-all' }}>{verifyLink}</Link>
      </Text>

      <Hr style={{ borderColor: '#ddd', margin: '24px 0 8px' }}/>

      <Text style={mutedTextStyle}>
        If you did not add this email address to gw2.me, you can safely ignore this email.
        The address will not be verified and no further action is required.
      </Text>
    </Template>
  );
}

const buttonStyle = {
  ...styles.text,
  backgroundColor: '#b7000d',
  color: '#fff',
  borderRadius: 2,
  padding: '12px 20px',
  fontWeight: 600,
  textDecoration: 'none',
  display: 'inline-block',
};

const mutedTextStyle = {
  ...styles.text,
  fontSize: 14,
  color: '#666',
};
