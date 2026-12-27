import { Gw2MeError } from './error.js';

export async function jsonOrError<T = unknown>(response: Response): Promise<T> {
  await okOrError(response);

  if(!isJsonResponse(response)) {
    throw new Gw2MeError('gw2.me did not return a valid JSON response', { status: response.status });
  }

  return response.json();
}

export async function okOrError(response: Response): Promise<void> {
  if(!response.ok) {
    let body: { error?: string, error_description?: string } | undefined;

    // lets check if we can get more details
    if(isJsonResponse(response)) {
      body = await response.json().catch(() => undefined);
    }

    throw new Gw2MeError(`gw2.me returned an error: ${body?.error_description ?? 'Unknown error'}`, {
      error: body?.error,
      status: response.status,
    });
  }
}

function isJsonResponse(response: Response): boolean {
  const contentType = response.headers.get('Content-Type');

  return contentType?.split(';')[0].trim().toLowerCase() === 'application/json';
}
