// The service worker: app code is always checked with the server when online, so a new page
// never runs with old code, and every file it saves for offline use exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

test('app code is fetched past the browser cache when online, cached copy only offline', () => {
  const code = sw.slice(sw.indexOf('css|js|mjs|json'));
  assert.match(code.slice(0, 400), /fetch\(req, \{ cache: 'no-cache' \}\)[\s\S]*catch\(\(\) => caches\.match\(req\)\)/);
});

test('every offline file exists', () => {
  const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of shell) if (f !== './') assert.ok(existsSync(new URL('../../public/' + f, import.meta.url)), f);
});
