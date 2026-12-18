// The anonymous usage counter: only five event words and two fixed label lists count, nothing else is stored,
// and it never breaks a request (no database bound, bad input, database errors).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequest as count, countOf, EVENTS, DEVICES, BROWSERS, resetSchema } from '../../functions/api/count.js';
import { onRequest as stats } from '../../functions/api/stats.js';

// A tiny in-memory stand-in for Cloudflare D1, enough for the counter's SQL.
function fakeD1({ fail = false } = {}) {
  const rows = new Map(); const sql = [];
  const db = {
    rows, sql,
    async batch(list) { for (const st of list) await st.run(); return []; },
    prepare(q) {
      sql.push(q);
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async run() {
          if (fail) throw new Error('db down');
          if (q.startsWith('INSERT')) { const k = args.join('|'); rows.set(k, (rows.get(k) || 0) + 1); }
          return {};
        },
        async all() {
          const list = [...rows].map(([k, n]) => { const [day, event, country, device, browser] = k.split('|'); return { day, event, country, device, browser, n }; });
          const since = args[0] || '';
          const keep = list.filter(r => !q.includes('day >=') || r.day >= since);
          const by = keys => { const m = new Map(); for (const r of keep) { const k = keys.map(x => r[x]).join('|'); m.set(k, { ...Object.fromEntries(keys.map(x => [x, r[x]])), n: (m.get(k)?.n || 0) + r.n }); } return [...m.values()]; };
          if (q.includes('GROUP BY day, event')) return { results: by(['day', 'event']) };
          if (q.includes('GROUP BY country, event')) return { results: by(['country', 'event']) };
          if (q.includes('GROUP BY device, event')) return { results: by(['device', 'event']) };
          if (q.includes('GROUP BY browser, event')) return { results: by(['browser', 'event']) };
          return { results: by(['event']) };
        },
      };
      return st;
    },
  };
  return db;
}

const req = (body, { method = 'POST', origin = 'https://bakaitiwrapped.lol', country = 'IN' } = {}) => {
  const r = new Request('https://bakaitiwrapped.lol/api/count', { method, body: method === 'POST' ? body : undefined, headers: origin ? { origin } : {} });
  Object.defineProperty(r, 'cf', { value: country ? { country } : undefined });
  return r;
};

test('counts exactly the five events, as daily totals by country, phone and browser', async () => {
  resetSchema();
  const db = fakeD1();
  for (const ev of [...EVENTS, 'open']) {
    const res = await count({ request: req(`${ev} android chrome`), env: { COUNTS: db } });
    assert.equal(res.status, 204);
  }
  await count({ request: req('open iphone instagram'), env: { COUNTS: db } });
  await count({ request: req('open'), env: { COUNTS: db } }); // a page from before the labels
  const day = new Date().toISOString().slice(0, 10);
  assert.deepEqual(Object.fromEntries(db.rows), {
    [`${day}|visit|IN|android|chrome`]: 1, [`${day}|open|IN|android|chrome`]: 2, [`${day}|cards|IN|android|chrome`]: 1,
    [`${day}|video|IN|android|chrome`]: 1, [`${day}|video_saved|IN|android|chrome`]: 1,
    [`${day}|sample|IN|android|chrome`]: 1, [`${day}|leave|IN|android|chrome`]: 1,
    [`${day}|open|IN|iphone|instagram`]: 1, [`${day}|open|IN|unknown|unknown`]: 1,
  });
  assert.equal(db.sql.filter(q => q.startsWith('CREATE')).length, 2, 'the tables are created once, not per request');
});

test('ignores anything that is not one of the seven words', async () => {
  for (const body of ['', 'cards_made', 'share', 'open please', 'open android', 'open android chrome extra', 'open ipad chrome', 'open android Mozilla/5.0',
    'open android  chrome', '{"event":"open","name":"Priya"}', 'x'.repeat(5000)]) {
    assert.equal(await countOf(req(body)), null, body.slice(0, 30));
  }
  assert.equal(await countOf(req('open', { method: 'GET' })), null);
});

test('only the site itself can count', async () => {
  assert.equal(await countOf(req('open', { origin: 'https://example.com' })), null);
  assert.ok(await countOf(req('open')));
});

test('stores nothing but day, event, a two-letter country and the two labels', async () => {
  const row = await countOf(req('video iphone safari', { country: 'US' }), new Date('2026-12-25T23:59:00Z'));
  assert.deepEqual(row, { day: '2026-12-25', event: 'video', country: 'US', device: 'iphone', browser: 'safari' });
  assert.equal((await countOf(req('open', { country: 'T1' }))).country, 'XX');
  assert.equal((await countOf(req('open', { country: '' }))).country, 'XX');
});

test('never breaks: no database, or a failing one, still answers 204', async () => {
  assert.equal((await count({ request: req('open'), env: {} })).status, 204);
  resetSchema();
  assert.equal((await count({ request: req('open'), env: { COUNTS: fakeD1({ fail: true }) } })).status, 204);
  assert.equal((await count({ request: req('nope'), env: { COUNTS: fakeD1() } })).status, 204);
});

test('totals are hidden without the right key', async () => {
  const db = fakeD1();
  const get = (q, env) => stats({ request: new Request('https://bakaitiwrapped.lol/api/stats' + q), env });
  assert.equal((await get('', { COUNTS: db })).status, 404, 'no key set means no page');
  assert.equal((await get('?key=wrong', { COUNTS: db, STATS_KEY: 'right-key' })).status, 404);
  resetSchema();
  await count({ request: req('open android instagram'), env: { COUNTS: db } });
  await count({ request: req('cards laptop chrome', { country: 'US' }), env: { COUNTS: db } });
  const res = await get('?key=right-key', { COUNTS: db, STATS_KEY: 'right-key' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.deepEqual(body.allTime, { open: 1, cards: 1 });
  assert.deepEqual(body.byCountry.IN, { visit: 0, open: 1, cards: 0, video: 0, video_saved: 0, sample: 0, leave: 0 });
  assert.deepEqual(body.byDevice.android, { visit: 0, open: 1, cards: 0, video: 0, video_saved: 0, sample: 0, leave: 0 });
  assert.deepEqual(body.byBrowser.chrome, { visit: 0, open: 0, cards: 1, video: 0, video_saved: 0, sample: 0, leave: 0 });
  assert.deepEqual(Object.keys(body.byBrowser).sort(), ['chrome', 'instagram']);
  assert.equal(Object.keys(body.meaning).join(), 'visit,open,cards,video,video_saved,sample,leave,byDevice,byBrowser,unknown');
});

test('the app sends only the event word and the two labels, only to this site, and nothing from the sample but the visit, the sample tap and leaving an in-app browser', () => {
  const app = readFileSync(new URL('../../public/js/app.js', import.meta.url), 'utf8');
  const beacons = app.match(/sendBeacon\([^)]*\)/g) || [];
  assert.deepEqual(beacons, ["sendBeacon('/api/count', `${ev} ${DEVICE} ${BROWSER}`)"]);
  // The labels the page can send are all on the counter's lists (the browser's own name never is).
  const labels = name => [...app.match(new RegExp(`const ${name} = ([^;]+);`))[1].matchAll(/'([a-z]+)'/g)].map(m => m[1]);
  assert.deepEqual([...new Set(labels('DEVICE'))].sort(), [...DEVICES].sort());
  assert.deepEqual([...new Set(labels('BROWSER'))].sort(), [...BROWSERS].sort());
  assert.match(app, /if \(!ev \|\| \(state\.sample && !\['visit', 'sample', 'leave'\]\.includes\(ev\)\) \|\| navigator\.onLine === false\) return;/, 'while the sample is showing, only a visit, the sample tap and leaving count');
  // Every word the page can send is one the counter accepts, and nothing else.
  const sent = [...new Set([...app.match(/const COUNTED = \{([^}]+)\}/)[1].matchAll(/: '([a-z_]+)'/g)].map(m => m[1]))].sort();
  assert.deepEqual(sent, [...EVENTS].sort());
  assert.doesNotMatch(app, /\bfetch\(\s*['"`]https?:/);
  const routes = JSON.parse(readFileSync(new URL('../../public/_routes.json', import.meta.url), 'utf8'));
  assert.ok(routes.include.includes('/api/*'));
});
