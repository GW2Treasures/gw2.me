import { vi } from 'vitest';

// mock after
vi.mock('next/server', () => ({
  __esModule: true,
  after: vi.fn((cb) => cb()),
  connection: vi.fn(() => Promise.resolve()),
}));

vi.mock('server-only', () => ({}));
