'use server';

import { redirect } from 'next/navigation';
import { createAction, error } from '@/lib/actions';
import { database } from '@/lib/database';
import { getFormDataString } from '@/lib/form-data';
import { skipInterstitial } from '@/lib/interstitials';
import { getContinueUrl } from '@/lib/interstitials/continue-url';
import { getSession } from '@/lib/session';
import { updateUsername } from '@/lib/username';

/** Handle "Not now" of any interstitial */
export const skip = createAction(async (_, formData) => {
  const { userId, id, returnTo } = await getInterstitialFormData(formData);

  await skipInterstitial(userId, id);

  redirect(getContinueUrl(returnTo));
});

export const confirmUsername = createAction(async (_, formData) => {
  const { userId, id, returnTo } = await getInterstitialFormData(formData);

  const db = await database();
  const interstitial = await db.userInterstitial.findFirst({
    where: { id, userId, type: 'ConfirmUsername' },
    select: { id: true }
  });

  // if the username was already confirmed (for example in a different tab) just continue without renaming the user again
  if(interstitial) {
    await updateUsername(getFormDataString(formData, 'username'));
  }

  redirect(getContinueUrl(returnTo));
});

async function getInterstitialFormData(formData: FormData) {
  const session = await getSession();

  if(!session) {
    error('Not logged in');
  }

  const id = getFormDataString(formData, 'id');

  if(!id) {
    error('Invalid request');
  }

  return { userId: session.userId, id, returnTo: getFormDataString(formData, 'returnTo') };
}
