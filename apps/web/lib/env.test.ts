import { afterEach, describe, expect, it, vi } from 'vitest';
import { connection } from 'next/server';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { env } from './env';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('env', () => {
  it('returns the value', async () => {
    vi.stubEnv('TEST_ENV', 'value');

    await expect(env('TEST_ENV')).resolves.toBe('value');
    await expect(env('TEST_ENV', { optional: true })).resolves.toBe('value');
  });

  it('throws if a required variable is not set', async () => {
    vi.stubEnv('TEST_ENV', undefined);
    await expect(env('TEST_ENV')).rejects.toThrow('TEST_ENV');

    vi.stubEnv('TEST_ENV', '');
    await expect(env('TEST_ENV')).rejects.toThrow('TEST_ENV');
  });

  it('returns undefined if an optional variable is not set', async () => {
    vi.stubEnv('TEST_ENV', undefined);

    await expect(env('TEST_ENV', { optional: true })).resolves.toBeUndefined();
  });

  it('waits for a connection during the build', async () => {
    vi.stubEnv('TEST_ENV', 'value');
    vi.stubEnv('NEXT_PHASE', PHASE_PRODUCTION_BUILD);
    vi.mocked(connection).mockClear();

    await env('TEST_ENV');

    expect(connection).toHaveBeenCalled();
  });

  it('does not wait for a connection at runtime', async () => {
    vi.stubEnv('TEST_ENV', 'value');
    vi.stubEnv('NEXT_PHASE', undefined);
    vi.mocked(connection).mockClear();

    await env('TEST_ENV');

    expect(connection).not.toHaveBeenCalled();
  });
});
