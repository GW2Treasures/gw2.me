import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { zipFiles } from 'node:zlib';

const artifactsDir = path.resolve('artifacts');

await fs.rm(artifactsDir, { recursive: true, force: true });
await fs.mkdir(artifactsDir, { recursive: true });

await Promise.all([
  createZip('extension-chromium.zip', 'dist/chromium'),
  createZip('extension-firefox.zip', 'dist/firefox'),
  createZip('source.zip', '.', ['artifacts/**', 'dist/**', 'node_modules/**', '.turbo/**']),
]);

/**
 * Creates a zip file in the artifacts directory containing all files in `cwd`.
 * @param {string} name
 * @param {string} cwd
 * @param {string[]} [exclude]
 */
async function createZip(name, cwd, exclude = []) {
  const files = [];

  for await (const entry of fs.glob('**', { cwd, exclude, withFileTypes: true })) {
    if(entry.isFile()) {
      const sourcePath = path.join(entry.parentPath, entry.name);
      files.push([sourcePath, path.relative(cwd, sourcePath).split(path.sep).join('/')]);
    }
  }

  files.sort(([, a], [, b]) => a.localeCompare(b));

  await pipeline(zipFiles(files), createWriteStream(path.join(artifactsDir, name)));
}
