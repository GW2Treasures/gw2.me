import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@gw2treasures/ui'],
  output: 'standalone',

  // onig.wasm is read from the filesystem by starry-night (see components/Layout/Highlight.tsx)
  // resolve the real path, so the traced `node_modules/vscode-oniguruma` symlink is not replaced with a directory only containing the wasm
  outputFileTracingIncludes: {
    '/dev/docs/**': [path.relative(__dirname, require.resolve('vscode-oniguruma/release/onig.wasm'))],
  },

  cacheComponents: true,
  partialPrefetching: true,

  experimental: {
    agentUpgrade: false,
  },

  // eslint-disable-next-line require-await
  redirects: async () => [
    { source: '/dev/docs/register-app', destination: '/dev/docs/manage-apps', permanent: true },
  ],

  // eslint-disable-next-line require-await
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    },
  ],
};

export default nextConfig;
