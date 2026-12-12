#!/usr/bin/env node
// Rewrites the precache list (ASSETS) and the cache name (VERSION) in sw.js from the files on
// disk, so adding, removing or editing an app file needs no hand edit of sw.js.
//   node tools/sync-sw.mjs          update sw.js
//   node tools/sync-sw.mjs --check  exit 1 if sw.js is stale (used by test/data.test.js)
// VERSION is a hash of every precached file, so a deploy that changes any of them installs a
// fresh cache; vendor/, models and audio stay out of the precache as before.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SW = join(ROOT, 'sw.js');

const walk = (dir) =>
  readdirSync(dir)
    .filter((f) => !f.startsWith('.'))
    .flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : [relative(ROOT, p).split(sep).join('/')];
    });

/** Files the service worker precaches, in a stable order. */
export function assets(root = ROOT) {
  const top = ['index.html', 'styles.css', 'manifest.webmanifest'];
  const under = (d) => walk(join(root, d)).sort();
  return [...top, ...under('icons'), ...under('src')];
}

/** sw.js text with ASSETS and VERSION brought up to date. */
export function render(text, root = ROOT) {
  const files = assets(root);
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update('\0').update(readFileSync(join(root, f))).update('\0');
  const version = `kowairo-${hash.digest('hex').slice(0, 10)}`;
  const list = ["  './',", ...files.map((f) => `  '${f}',`)].join('\n');
  const out = text
    .replace(/^const VERSION = '[^']*';$/m, `const VERSION = '${version}';`)
    .replace(/^const ASSETS = \[\n[\s\S]*?\n\];$/m, `const ASSETS = [\n${list}\n];`);
  if (!out.includes(`'${version}'`) || !out.includes(list)) throw new Error('sw.js: VERSION or ASSETS block not found');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = readFileSync(SW, 'utf8');
  const next = render(text);
  if (process.argv.includes('--check')) {
    if (next !== text) {
      console.error('sw.js is stale: run `npm run sw`');
      process.exit(1);
    }
  } else if (next !== text) {
    writeFileSync(SW, next);
    console.log('sw.js updated');
  } else {
    console.log('sw.js already up to date');
  }
}
