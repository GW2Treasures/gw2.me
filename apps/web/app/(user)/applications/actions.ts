'use server';

import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { database } from '@/lib/database';
import { getSession } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import { getFormDataString } from '@/lib/form-data';

export async function revokeAccess(_: FormState, formData: FormData): Promise<FormState> {
  const applicationId = getFormDataString(formData, 'applicationId');

  if(!applicationId) {
    return { error: 'Invalid application id' };
  }

  const session = await getSession();
  if(!session) {
    return { error: 'Not logged in' };
  }

  const db = await database();
  await db.$transaction([
    // Deleting the grant also deletes its authorizations, including tokens issued while this transaction is running.
    // Existing authorizations are still deleted first, so rows are locked in the same order as by API requests (authorization, then grant).
    db.authorization.deleteMany({
      where: { userId: session.userId, client: { applicationId }}
    }),
    db.applicationGrant.deleteMany({
      where: { userId: session.userId, applicationId }
    })
  ]);

  revalidatePath('/applications');

  return { success: 'Access revoked. The application might still be able to access the Guild Wars 2 API for up to 15 minutes.' };
}
