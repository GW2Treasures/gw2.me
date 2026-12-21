'use server';

import { notFound, redirect } from 'next/navigation';
import { database } from '@/lib/database';
import { loginErrorCookie, userCookie } from '@/lib/cookie';
import { createSession } from '@/lib/session-create';
import { cookies } from 'next/headers';
import { LoginError } from './form';

export async function devLogin(name: string) {
  if(process.env.NODE_ENV === 'production') {
    notFound();
  }

  const cookieStore = await cookies();

  if(!name) {
    cookieStore.set(await loginErrorCookie(LoginError.Unknown));
    redirect('/login');
  }

  const db = await database();
  const { id: userId } = await db.user.upsert({
    where: { name },
    create: { name },
    update: {}
  });

  await createSession({ info: 'Dev Login', userId });

  cookieStore.set(await userCookie(userId));
}
