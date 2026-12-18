// Search engines treat structured FAQ data that isn't visible on the page as misleading markup.
// The structured FAQ is rebuilt from the visible one by `npm run release`; this fails if they drift.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visibleFaq, structuredFaq } from '../tools/faq-jsonld.mjs';

const html = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');

test('the FAQ search engines read is exactly the FAQ visitors see', () => {
  const seen = visibleFaq(html), data = structuredFaq(html);
  assert.ok(seen.length >= 5, `only ${seen.length} visible FAQ answers found`);
  assert.deepEqual(data, seen, 'structured FAQ differs from the visible one: run npm run release');
});

test('the visible FAQ says who made it', () => {
  const who = visibleFaq(html).find(f => /who made/i.test(f.q));
  assert.ok(who && /codewithevilxd/.test(who.a), 'no visible "Who made BakaitiWrapped?" answer naming the author');
});

test('the release badge on the home page shows the version in package.json', () => {
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal((html.match(/data-version>v([^<]*)</) || [])[1], version, 'run npm run release after changing the version');
});

// The 404 page is served at any wrong address, even a deep one like /a/b/c, so its own
// links, styles and pictures must start at the site root or it shows up unstyled.
test('the not-found page only uses links from the site root', () => {
  const page = readFileSync(new URL('../../public/404.html', import.meta.url), 'utf8');
  const relative = [...page.matchAll(/(?:href|src)="([^"]*)"/g)].map(m => m[1])
    .filter(u => !/^(\/|https:|mailto:|#)/.test(u));
  assert.deepEqual(relative, [], 'make these start with /');
});
