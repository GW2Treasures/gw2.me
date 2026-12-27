import createMDX from '@next/mdx';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createServerInsertedMetadata } from 'next/dist/server/app-render/metadata-insertion/create-server-inserted-metadata';
import { rehypePlugins, remarkPlugins } from './lib/markdown/plugins';

// compiles the developer docs (see app/dev/docs/_content), elements are mapped to components in mdx-components.tsx
const withMDX = createMDX({
  extension: /\.md$/,
  options: { remarkPlugins, rehypePlugins },
});

/** Matches requests with `Accept: text/markdown`, which browsers never send */
const acceptsMarkdown = { type: 'header' as const, key: 'accept', value: '(.*)text/markdown(.*)' };

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@gw2treasures/ui'],
  output: 'standalone',

  // required to compile markdown in server components, Next.js only uses the server version of React for these extensions
  pageExtensions: ['tsx', 'ts', 'jsx', 'js', 'md'],

  // compile markdown again if the plugins change, webpack only tracks this config file and would use outdated files from its cache
  webpack: (config) => {
    config.cache?.buildDependencies?.config?.push(path.join(__dirname, 'lib/markdown/plugins.ts'));
    return config;
  },

  // the raw markdown of the docs is read from the filesystem (see app/dev/docs/md/[slug]/route.ts)
  // onig.wasm is read from the filesystem by starry-night (see components/Layout/Highlight.tsx)
  // resolve the real path, so the traced `node_modules/vscode-oniguruma` symlink is not replaced with a directory only containing the wasm
  outputFileTracingIncludes: {
    '/dev/docs/md/**': ['app/dev/docs/_content/*.md'],
    '/dev/docs/**': [path.relative(__dirname, require.resolve('vscode-oniguruma/release/onig.wasm'))],
  },

  experimental: {
    agentUpgrade: false,

    // add `integrity` hashes to scripts, so the CSP does not need a per-request nonce (which requires rendering every page dynamically)
    sri: { algorithm: 'sha256' },

    // stream React instructions and the flight payload as data instead of inline scripts, so the CSP does not need `unsafe-inline`
    externalBrowserRuntime: true,
  },

  // eslint-disable-next-line require-await
  redirects: async () => [
    { source: '/dev/docs/register-app', destination: '/dev/docs/manage-apps', permanent: true },
  ],

  // eslint-disable-next-line require-await
  rewrites: async () => ({
    beforeFiles: [
      // `/dev/docs` is not a dynamic route, so it would be used before the rewrites in `afterFiles`
      { source: '/dev/docs', destination: '/dev/docs/md/index', has: [acceptsMarkdown] },
      // has its own `page.tsx`, the query is included in the rewrite
      { source: '/dev/docs/integration-guide', destination: '/dev/docs/md/integration-guide', has: [acceptsMarkdown] },
    ],
    afterFiles: [
      // raw markdown of the docs
      { source: '/dev/docs.md', destination: '/dev/docs/md/index' },
      { source: '/dev/docs/:slug.md', destination: '/dev/docs/md/:slug' },
      // agents can request markdown at the normal URL (docs with their own `page.tsx` need a rewrite in `beforeFiles`)
      { source: '/dev/docs/:slug', destination: '/dev/docs/md/:slug', has: [acceptsMarkdown] },
    ],
    fallback: [],
  }),
};

export default async function config(phase: string): Promise<NextConfig> {
  // the dev server renders additional inline scripts and needs eval
  // (browsers ignore `unsafe-inline` if a hash is set, so only one of them is used)
  const scriptSrc = phase === PHASE_DEVELOPMENT_SERVER
    ? '\'unsafe-inline\' \'unsafe-eval\''
    : await getNextReinsertIconScriptHash();

  // static policy: there are no inline scripts (`experimental.externalBrowserRuntime`) and scripts have `integrity` (`experimental.sri`).
  // `form-action` is not set, because server actions redirect to login providers and to the redirect_uri of OAuth clients,
  // and browsers apply `form-action` to redirects after a form submission (forms are submitted natively before hydration).
  const contentSecurityPolicy = [
    'default-src \'self\'',
    `script-src 'self' ${scriptSrc}`,
    'style-src \'self\' \'unsafe-inline\'',
    'img-src \'self\' render.guildwars2.com gravatar.com',
    'font-src \'self\'',
    'connect-src \'self\'',
    'object-src \'none\'',
    'base-uri \'self\'',
    'frame-ancestors \'none\'',
    'upgrade-insecure-requests',
  ].join('; ');

  return withMDX({
    ...nextConfig,

    // eslint-disable-next-line require-await
    headers: async () => [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
      {
        // the response depends on the `Accept` header. Not all shared caches support `Vary`, so they must not store the markdown for this URL.
        source: '/dev/docs/:slug?',
        has: [acceptsMarkdown],
        headers: [{ key: 'Cache-Control', value: 'private, no-cache' }],
      },
    ],
  });
}

/**
 * Returns the CSP hash (`'sha256-…'`) of the only inline script Next.js still renders: when metadata is streamed into `<body>`,
 * it moves icons back to `<head>`.
 *
 * The script is rendered with Next.js' own `createServerInsertedMetadata`, so the hash always matches the installed version.
 * Throws if the script can't be extracted, so the build fails if Next.js changes it.
 */
async function getNextReinsertIconScriptHash(): Promise<string> {
  const html = await createServerInsertedMetadata(undefined)();
  const script = html.match(/^<script>(.*)<\/script>$/s)?.[1];

  if(script === undefined) {
    throw new Error(`Could not extract the inline icon script of Next.js to calculate its CSP hash: ${html}`);
  }

  return `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
}
