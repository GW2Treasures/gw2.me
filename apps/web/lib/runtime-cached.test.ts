import { describe, expect, it, vi } from 'vitest';
import { connection } from 'next/server';
import { runtimeCached } from './runtime-cached';

describe('runtimeCached', () => {
  it('waits for a connection before calling the cached function', async () => {
    vi.mocked(connection).mockClear();

    const cached = vi.fn((a: number, b: string) => {
      expect(connection).toHaveBeenCalled();
      return Promise.resolve(`${a}-${b}`);
    });

    await expect(runtimeCached(cached)(1, 'x')).resolves.toBe('1-x');
    expect(cached).toHaveBeenCalledWith(1, 'x');
  });

  it('does not call the cached function if the connection never resolves', async () => {
    vi.mocked(connection).mockReturnValueOnce(new Promise(() => {}));
    const cached = vi.fn(() => Promise.resolve('value'));

    void runtimeCached(cached)();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(cached).not.toHaveBeenCalled();
  });
});
