'use server';

import { database } from '@/lib/database';
import { getFormDataString } from '@/lib/form-data';
import { OAuth2Error } from '@/lib/oauth/error';
import { assertReverseDomainNameScheme, assertValidRedirectUri, stripLoopbackPort } from '@/lib/oauth/redirect-uri';
import { getSession } from '@/lib/session';
import { FormState } from '@gw2treasures/ui/components/Form/Form';
import { revalidatePath } from 'next/cache';

export async function editOAuth2Client(applicationId: string, clientId: string, _: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if(!session) {
    return { error: 'Not logged in' };
  }

  const db = await database();
  // get the existing application and verify ownership
  const application = await db.application.findUnique({
    where: { id: applicationId, ownerId: session.userId },
    include: {
      clients: { select: { id: true, name: true, callbackUrls: true }}
    }
  });

  if(!application) {
    return { error: 'Application not found' };
  }

  // get form data
  const name = getFormDataString(form, 'name');
  const callbackUrlsRaw = getFormDataString(form, 'callbackUrls');

  if(!name) {
    return { error: 'Name is required' };
  }

  if(application.clients.some((other) => other.id !== clientId && other.name === name)) {
    return { error: 'Name has to be unique' };
  }

  const client = application.clients.find(({ id }) => id === clientId);

  if(!client) {
    return { error: 'Client not found' };
  }

  if(callbackUrlsRaw === undefined) {
    return { error: 'Invalid redirect URLs' };
  }

  // verify callbackUrls
  let callbackUrls: string[];
  try {
    callbackUrls = callbackUrlsRaw
      .split(/\r|\n/g)
      .map((url) => url.trim())
      .filter((url) => url !== '')
      .map((url) => {
        const parsed = assertValidRedirectUri(url);

        // already registered redirect URIs with a private-use scheme without period keep working for now
        if(!client.callbackUrls.includes(url)) {
          assertReverseDomainNameScheme(parsed);
        }

        // store the url as entered, because it is compared without normalization
        return stripLoopbackPort(url);
      });
  } catch(error) {
    return { error: `Invalid redirect URLs${error instanceof OAuth2Error ? `: ${error.description}` : ''}` };
  }

  revalidatePath(`/dev/applications/${applicationId}/clients`);

  await db.client.update({
    where: { id: clientId, applicationId },
    data: {
      name,
      callbackUrls
    },
  });

  return { success: 'Application saved' };
}
