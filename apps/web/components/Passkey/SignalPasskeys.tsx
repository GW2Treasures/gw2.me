import 'server-only';

import { database } from '@/lib/database';
import { getUser } from '@/lib/session';
import { getRelyingParty } from './utils.server';
import { type FC, Suspense } from 'react';
import { SignalPasskeysClient } from './SignalPasskeys.client';

async function getAvailablePasskeyIds(userId: string) {
  const db = await database();
  const passkeys = await db.passkey.findMany({
    where: { userId },
    select: { id: true },
  });

  return passkeys.map(({ id }) => id);
}

export const SignalPasskeys: FC = async () => {
  const user = await getUser();

  // if the user is not logged in or doesn't have a WebAuthn user ID, there are no passkeys to signal
  if (!user || !user.webAuthnUserId) {
    return null;
  }

  const { rpID } = await getRelyingParty();
  const availablePasskeyIdsPromise = getAvailablePasskeyIds(user.id);

  return (
    <Suspense>
      <SignalPasskeysClient rpId={rpID} webAuthnUserId={user.webAuthnUserId} userName={user.name} availablePasskeyIds={availablePasskeyIdsPromise}/>
    </Suspense>
  );
};
