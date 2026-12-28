import { describe, expect, it } from 'vitest';
import { isValidUsername } from './username-rules';

describe('isValidUsername', () => {
  it.each(['ab', 'a'.repeat(32), 'Some.User_name-123'])('accepts %s', (username) => {
    expect(isValidUsername(username)).toBe(true);
  });

  it.each(['', 'a', 'a'.repeat(33), 'user name', 'üser', 'user\n'])('rejects %j', (username) => {
    expect(isValidUsername(username)).toBe(false);
  });
});
