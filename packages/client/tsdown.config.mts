import { defineConfig, type UserConfig } from 'tsdown';

const CI = !!process.env.CI;

// The entries are defined in the `build` script in package.json. Their file names in `dist` (`index.js`, `dpop.js` and `pkce.js`)
// have to stay stable, because they are loaded from a CDN (see "Without a build step" in README.md).
const config: UserConfig = defineConfig({
  platform: 'neutral',
  minify: CI,
  dts: {
    tsconfig: './tsconfig.src.json',
    sourcemap: !CI
  },
  attw: {
    profile: 'esm-only',
    level: CI ? 'error' : 'warn',
  },
  publint: {
    level: CI ? 'error' : 'warning',
  }
});

export default config;
