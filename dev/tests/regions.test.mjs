// Regions and age styles: the right names for each part of the world, and the right jokes for each group.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildPlayers, buildReport, buildPoster } from '../../public/js/cards.js';
import { ROASTS, ROLE_ROASTS, YOUNG, GROWN } from '../../public/js/roasts.js';
import { makeChat, GROUPS, REGIONS, groupsFor } from '../../public/js/sample.js';
import { regionOf } from '../../public/js/region.js';

const YEAR = 2026;
const ALL = ['in', ...Object.keys(REGIONS)];
const unescape = s => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const textOf = cards => unescape(cards.map(c => c.html.replace(/<[^>]+>/g, '\n')).join('\n'));
// A roast line as a pattern ({n} is any name), to spot it in card text.
const pat = line => new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{n\\\}/g, '.+?'));
const found = (lines, text) => lines.filter(l => pat(l).test(text));
const hinglish = [...Object.entries(ROASTS), ...Object.entries(ROLE_ROASTS)].filter(([k]) => k.endsWith('H')).flatMap(([, v]) => v);
const youngLines = Object.values(YOUNG).flat(), grownLines = Object.values(GROWN).flat();
const firstNames = g => g.members.map(m => m.n.split(' ')[0]);

// Every card style for one sample group, with the first member as "you".
function everything(g) {
  const S = analyze(parse(makeChat(g, YEAR)), YEAR);
  const o = { group: g.group, me: g.members[0].n };
  return { S, cards: [...buildCards(S, o), ...buildPlayers(S, o), buildReport(S, o), buildPoster(S, o)] };
}
const cache = {};
const run = (r, k) => (cache[r + k] ||= everything(groupsFor(r)[k]));

test('time zone → region: the main cities of every region', () => {
  const cases = {
    in: ['Asia/Kolkata', 'Asia/Calcutta', 'Asia/Karachi', 'Asia/Dhaka', 'Asia/Colombo', 'Asia/Kathmandu'],
    us: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Toronto', 'America/Vancouver', 'Australia/Sydney', 'Pacific/Auckland', 'Pacific/Honolulu', '', 'UTC', 'Etc/UTC'],
    eu: ['Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Warsaw', 'Europe/Istanbul', 'Atlantic/Reykjavik', 'Asia/Jerusalem'],
    latam: ['America/Mexico_City', 'America/Sao_Paulo', 'America/Bogota', 'America/Lima', 'America/Santiago', 'America/Argentina/Buenos_Aires', 'America/Caracas', 'America/Panama', 'America/Puerto_Rico'],
    me: ['Asia/Dubai', 'Asia/Riyadh', 'Asia/Qatar', 'Asia/Kuwait', 'Asia/Tehran', 'Asia/Baghdad', 'Asia/Amman', 'Asia/Beirut', 'Africa/Cairo', 'Africa/Casablanca'],
    af: ['Africa/Lagos', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Accra', 'Africa/Addis_Ababa', 'Africa/Kampala', 'Africa/Dakar'],
    asia: ['Asia/Tokyo', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Manila', 'Asia/Jakarta', 'Asia/Seoul', 'Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Kuala_Lumpur', 'Asia/Hong_Kong'],
  };
  for (const [want, zones] of Object.entries(cases)) for (const tz of zones) assert.equal(regionOf(tz), want, `${tz || '(none)'} should be ${want}`);
});

test('every region has a full set of sample groups that matches the original shape', () => {
  for (const r of ALL) {
    const G = groupsFor(r);
    assert.deepEqual(Object.keys(G), Object.keys(GROUPS), r);
    for (const k of Object.keys(GROUPS)) {
      assert.equal(G[k].members.length, GROUPS[k].members.length, `${r}/${k} member count`);
      assert.equal(new Set(firstNames(G[k])).size, G[k].members.length, `${r}/${k} first names are all different`);
      assert.ok(G[k].group && G[k].phrases.length >= 10, `${r}/${k} has a group name and phrases`);
    }
  }
});

test('outside South Asia: no Indian sample names, no Hinglish, no India-only words', () => {
  const indian = new Set(Object.values(GROUPS).flatMap(firstNames));
  const words = /\b(Doordarshan|yaar|bhai|beta|Parivar|Diwali|Maggi|kya|nahi|chachu|nani)\b/i;
  for (const r of Object.keys(REGIONS)) for (const k of Object.keys(GROUPS)) {
    const g = groupsFor(r)[k], { S, cards } = run(r, k), text = textOf(cards);
    for (const n of firstNames(g)) assert.ok(!indian.has(n) || ['Leo', 'Sam', 'Adam', 'Ravi'].includes(n), `${r}/${k}: ${n} is from the Indian set`);
    assert.equal(S.hi, false, `${r}/${k} is not read as Hinglish`);
    assert.deepEqual(found(hinglish, text), [], `${r}/${k} has no Hinglish lines`);
    assert.ok(!words.test(text), `${r}/${k} has an India-only word: ${(text.match(words) || [])[0]}`);
    assert.ok(text.includes(S.talker.d), `${r}/${k} shows the region's names on the cards`);
  }
});

test('South Asia keeps its Hinglish where the chat is Hinglish', () => {
  for (const k of ['goa', 'hostel', 'family']) assert.equal(run('in', k).S.hi, true, k);
  assert.equal(run('in', 'office').S.hi, false);
});

test('age style is read from the chat in every region: young, grown-up, or plain', () => {
  const want = { goa: 'young', hostel: 'young', office: 'young', family: 'grown', football: 'plain' };
  for (const r of ALL) for (const [k, w] of Object.entries(want)) {
    const { S } = run(r, k);
    const got = S.young ? 'young' : S.grown ? 'grown' : 'plain';
    assert.equal(got, w, `${r}/${k} should read as ${w}`);
    assert.ok(!(S.young && S.grown), `${r}/${k} is never both`);
  }
});

test('cards only use jokes for the age style the chat has', () => {
  let young = 0, grown = 0;
  for (const r of ALL) for (const k of Object.keys(GROUPS)) {
    const { S, cards } = run(r, k), text = textOf(cards);
    const y = found(youngLines, text), g = found(grownLines, text);
    if (!S.young) assert.deepEqual(y, [], `${r}/${k} (not young) got slang: ${y.join(' / ')}`);
    if (!S.grown) assert.deepEqual(g, [], `${r}/${k} (not grown-up) got grown-up lines: ${g.join(' / ')}`);
    young += y.length; grown += g.length;
  }
  assert.ok(young >= 5, `young groups really get slang lines (${young})`);
  assert.ok(grown >= 5, `grown-up groups really get grown-up lines (${grown})`);
});

test('age style from real-looking chats in other languages', () => {
  const chat = lines => lines.map((t, i) => `0${1 + (i % 9)}/03/2026, 10:${String(i % 60).padStart(2, '0')} - ${['Ana', 'Ben', 'Cy'][i % 3]}: ${t}`).join('\n');
  const many = (arr, n = 60) => Array.from({ length: n }, (_, i) => arr[i % arr.length]);
  const grownChats = [['Buenos días 🙏', 'bendiciones', 'ok gracias'], ['Sabah al khair', 'mashallah', 'thank you'], ['Bom dia', 'ok', 'Deus abençoe'], ['Good morning all 🌸', 'Noted, thanks', 'God bless']];
  for (const c of grownChats) {
    const S = analyze(parse(chat(many(c))), 2026);
    assert.equal(S.grown, true, 'grown-up: ' + c.join(' / '));
    assert.equal(S.young, false, 'not young: ' + c.join(' / '));
  }
  const youngChats = [['bro what 💀', 'lmao', 'ok'], ['fr fr', 'lowkey same', 'ngl'], ['😭😭', 'bruh', 'nah']];
  for (const c of youngChats) assert.equal(analyze(parse(chat(many(c))), 2026).young, true, 'young: ' + c.join(' / '));
  const plain = ['see you at the game tonight', 'ok', 'running late', 'who is bringing the ball'];
  const S = analyze(parse(chat(many(plain))), 2026);
  assert.equal(S.young || S.grown, false, 'plain chat stays plain');
});

test('titles keep their name on the cards: "Uncle Joe", not "Uncle"', () => {
  const lines = ['Uncle Joe', 'Tío Carlos', 'Mr. Schmidt', 'Priya Shah', 'Dr. Mehta'].flatMap((n, j) => Array.from({ length: 5 + j }, (_, i) => `0${1 + i}/03/2026, 1${j}:0${i} - ${n}: hello`));
  const names = analyze(parse(lines.join('\n')), 2026).people.map(p => p.d).sort();
  assert.deepEqual(names, ['Dr. Mehta', 'Mr. Schmidt', 'Priya', 'Tío Carlos', 'Uncle Joe']);
});

test('link preview: country → region agrees with time zone → region', async () => {
  const { regionOfCountry } = await import('../../public/js/region.js');
  const pairs = { IN: 'Asia/Kolkata', PK: 'Asia/Karachi', BD: 'Asia/Dhaka', US: 'America/New_York', CA: 'America/Toronto', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland',
    GB: 'Europe/London', DE: 'Europe/Berlin', FR: 'Europe/Paris', ES: 'Europe/Madrid', TR: 'Europe/Istanbul', IL: 'Asia/Jerusalem', RU: 'Europe/Moscow',
    MX: 'America/Mexico_City', BR: 'America/Sao_Paulo', AR: 'America/Argentina/Buenos_Aires', CO: 'America/Bogota', CL: 'America/Santiago', PE: 'America/Lima',
    AE: 'Asia/Dubai', SA: 'Asia/Riyadh', QA: 'Asia/Qatar', EG: 'Africa/Cairo', MA: 'Africa/Casablanca', IR: 'Asia/Tehran',
    NG: 'Africa/Lagos', KE: 'Africa/Nairobi', ZA: 'Africa/Johannesburg', GH: 'Africa/Accra', ET: 'Africa/Addis_Ababa',
    JP: 'Asia/Tokyo', CN: 'Asia/Shanghai', SG: 'Asia/Singapore', PH: 'Asia/Manila', ID: 'Asia/Jakarta', KR: 'Asia/Seoul', VN: 'Asia/Ho_Chi_Minh' };
  for (const [cc, tz] of Object.entries(pairs)) assert.equal(regionOfCountry(cc), regionOf(tz), `${cc} (${tz})`);
  assert.equal(regionOfCountry(''), 'us', 'unknown country: the mixed English set');
  assert.equal(regionOfCountry('in'), 'in', 'lower case works');
});

test('link preview: the edge script swaps in the region image, and leaves everything else alone', async () => {
  const { onRequest, regionalHtml } = await import('../../functions/_middleware.js');
  const { readFile, stat } = await import('node:fs/promises');
  const html = await readFile(new URL('../../public/index.html', import.meta.url), 'utf8');
  assert.equal((html.match(/\/img\/og\.png"/g) || []).length, 2, 'index.html has og:image and twitter:image');
  for (const r of ALL) {
    const out = regionalHtml(html, r);
    assert.equal((out.match(new RegExp(`/img/og/${r}\\.png"`, 'g')) || []).length, 2, r);
    assert.ok((await stat(new URL(`../../public/img/og/${r}.png`, import.meta.url))).size > 50000, `img/og/${r}.png exists`);
  }
  const page = (body, type = 'text/html; charset=utf-8', status = 200) => async () => new Response(body, { status, headers: { 'content-type': type } });
  const get = (country, method = 'GET') => ({ method, cf: { country }, headers: new Headers() });
  const br = await onRequest({ request: get('BR'), next: page(html) });
  assert.match(await br.text(), /og:image" content="https:\/\/bakaitiwrapped\.lol\/img\/og\/latam\.png"/);
  assert.equal(br.headers.get('vary'), 'CF-IPCountry');
  const ng = await (await onRequest({ request: { method: 'GET', headers: new Headers({ 'cf-ipcountry': 'NG' }) }, next: page(html) })).text();
  assert.match(ng, /\/img\/og\/af\.png"/, 'falls back to the CF-IPCountry header');
  const css = await onRequest({ request: get('BR'), next: page('body{}', 'text/css') });
  assert.equal(await css.text(), 'body{}', 'non-HTML passes through untouched');
  const missing = await onRequest({ request: get('BR'), next: page('<p>gone</p>', 'text/html', 404) });
  assert.equal(missing.status, 404, 'error pages pass through');
  const same = regionalHtml(html, 'us').replace(/\/img\/og\/us\.png"/g, '/img/og.png"');
  assert.equal(same, html, 'only the two image addresses change');
});

test('link preview: edge scripts only run for the home page and the usage counter', async () => {
  const { readFile } = await import('node:fs/promises');
  const routes = JSON.parse(await readFile(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
  assert.deepEqual(routes.include, ['/', '/index.html', '/api/*']);
});
