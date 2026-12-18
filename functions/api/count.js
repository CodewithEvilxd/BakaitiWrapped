// Anonymous usage counter: visits, samples watched, in-app browsers left, chats opened, card sets saved,
// and videos made and saved.
// The app sends the event name (see EVENTS) and two coarse labels worked out on the device: the
// kind of phone (DEVICES) and the browser (BROWSERS), e.g. "open android chrome". Nothing about
// the chat, the people in it or the visitor is sent or stored: no names, no message text, no group
// size, no IP address, no browser string, no ID and no cookie. Cloudflare adds the visitor's country,
// kept as a two-letter code. Each row is a daily total: (day, event, country, device, browser) -> n.
// Nothing done with the sample chat is counted, only that Watch a sample was tapped.
// Needs a D1 database bound as COUNTS in the Pages project settings; without it, this does nothing.

// visit: the site was opened. open: a chat was read (its cards are made right then).
// cards: cards were saved or shared (once per chat). video: a video was made.
// video_saved: a finished video was downloaded or shared (once per video).
// sample: Watch a sample was tapped (once per page load).
// leave: in Instagram's or Facebook's own browser, a button to open the page elsewhere (the phone's
// browser, or WhatsApp) was tapped (once per page load).
export const EVENTS = ['visit', 'open', 'cards', 'video', 'video_saved', 'sample', 'leave'];
// laptop means any computer. instagram and facebook are their apps' own built-in browsers.
export const DEVICES = ['android', 'iphone', 'laptop', 'other'];
export const BROWSERS = ['chrome', 'safari', 'samsung', 'firefox', 'instagram', 'facebook', 'other'];

// usage holds the totals with labels. counts is the first table (before the labels), kept as it is
// so older totals still add up; stats.js reads it with both labels as "unknown".
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, event TEXT NOT NULL, country TEXT NOT NULL, device TEXT NOT NULL, browser TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, event, country, device, browser))',
  'CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, event TEXT NOT NULL, country TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, event, country))',
];
const UPSERT = 'INSERT INTO usage (day, event, country, device, browser, n) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT (day, event, country, device, browser) DO UPDATE SET n = n + 1';
// Every row from both tables, for reading.
export const ALL_ROWS = "(SELECT day, event, country, device, browser, n FROM usage UNION ALL SELECT day, event, country, 'unknown' AS device, 'unknown' AS browser, n FROM counts)";

let ready = null; // one CREATE TABLE per worker instance
export const schemaFor = db => (ready ||= db.batch(SCHEMA.map(q => db.prepare(q))).catch(e => { ready = null; throw e; }));
export const resetSchema = () => { ready = null; }; // for tests

// Turns a request into the one row it adds to, or null if it should not count.
export async function countOf(request, now = new Date()) {
  if (request.method !== 'POST') return null;
  // Only the site itself can count: a request from another site (or no browser at all) is ignored.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return null;
  // "event device browser", each from its fixed list; a page from before the labels sends the event alone.
  const parts = (await request.text()).slice(0, 48).trim().split(' ');
  const [event, device = 'unknown', browser = 'unknown'] = parts;
  if (!EVENTS.includes(event)) return null;
  if (parts.length !== 1 && (parts.length !== 3 || !DEVICES.includes(device) || !BROWSERS.includes(browser))) return null;
  const cc = String((request.cf && request.cf.country) || '').toUpperCase();
  return { day: now.toISOString().slice(0, 10), event, country: /^[A-Z]{2}$/.test(cc) ? cc : 'XX', device, browser };
}

export async function onRequest({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  try {
    const row = await countOf(request);
    const db = env && env.COUNTS;
    if (!row || !db) return done;
    const write = schemaFor(db).then(() => db.prepare(UPSERT).bind(row.day, row.event, row.country, row.device, row.browser).run()).catch(() => {});
    if (waitUntil) waitUntil(write); else await write;
  } catch { /* counting must never break the site */ }
  return done;
}
