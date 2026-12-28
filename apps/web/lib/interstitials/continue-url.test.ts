import { describe, expect, it } from 'vitest';
import { getContinueUrl } from './continue-url';

describe('getContinueUrl', () => {
  it.each([
    [undefined, '/continue'],
    ['/accounts?a=b', '/continue?returnTo=%2Faccounts%3Fa%3Db'],
    ['/fed-cm/login', '/continue?returnTo=%2Ffed-cm%2Flogin'],
    // shows interstitials itself
    ['/authorize/request-id', '/authorize/request-id'],
    ['/authorize/request-id/add-account', '/continue?returnTo=%2Fauthorize%2Frequest-id%2Fadd-account'],
    // unsafe
    ['https://evil.example/authorize/id', '/continue'],
    ['//evil.example', '/continue'],
  ])('%j -> %s', (returnTo, expected) => {
    expect(getContinueUrl(returnTo)).toBe(expected);
  });
});
