import 'server-only';
import nodemailer, { Address, type Transporter } from 'nodemailer';
import { render } from '@react-email/render';
import { ReactElement } from 'react';
import { env } from './env';

let transport: Transporter;

async function getTransport() {
  if(transport) {
    return transport;
  }

  const [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS] = await Promise.all([
    env('SMTP_HOST', { optional: true }),
    env('SMTP_PORT', { optional: true }),
    env('SMTP_USER', { optional: true }),
    env('SMTP_PASS', { optional: true }),
  ]);

  if(!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    console.error('SMTP not configured');
    return undefined;
  }

  transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    },
  });

  return transport;
}

export async function sendMail(subject: string, to: string | Address, content: ReactElement) {
  console.log(`Sending mail "${subject}" to`, to);

  const mailTransport = await getTransport();

  await mailTransport?.sendMail({
    subject, to,
    from: '"gw2.me" <noreply@gw2.me>',
    html: await render(content, { plainText: false }),
    text: await render(content, { plainText: true }),
  });
}
