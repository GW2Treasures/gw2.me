// This file is also used in client components, everything that needs the database is in `./username`.

const usernameRegex = /^[a-z0-9._-]{2,32}$/i;

export const invalidUsernameMessage = 'Invalid username. The username can only contain latin characters (a-z), numbers and the special characters period (.), underscore (_) and dash (-) and must be between 2 and 32 characters long.';
export const usernameTakenMessage = 'Invalid username. The username is already taken.';

export function isValidUsername(username: string): boolean {
  return usernameRegex.test(username);
}
