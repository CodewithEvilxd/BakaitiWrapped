// Regenerates every image the site and launch need, from the real card engine:
//   public/img: favicons, app icons, og.png (link preview), showcase/*.webp (example cards)
//   marketing/stories: full-size 1080x1920 cards for Instagram and WhatsApp status
// Usage: npm run assets   (needs Playwright: npm i -D playwright && npx playwright install chromium)
import { createRequire } from 'node:module';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = fileURLToPath(new URL('../../public/img/', import.meta.url));
const STORIES = fileURLToPath(new URL('../marketing/stories/', import.meta.url));

// [sample group, card, optional "you are" name] used on the site and in marketing.
export const SHOWCASE = [
  ['hostel', 'player-1'], ['family', 'player-2'], ['office', 'player-2'], ['goa', 'report'], ['hostel', 'report'],
  ['goa', 'poster'], ['family', 'poster'], ['hostel', 'likely'],
  ['goa', 'you', 4], ['hostel', 'you', 6], // 'you' cards: the member at that position
  ['hostel', 'talker'], ['family', 'ghost'], ['office', 'night'], ['goa', 'emoji'], ['office', 'speed'],
  ['family', 'evidence'], ['hostel', 'persona'], ['goa', 'bigday'], ['football', 'awards'], ['goa', 'intro'],
  ['football', 'revival'], ['hostel', 'words'], ['goa', 'receipt'], ['family', 'label'], ['hostel', 'receipt'], ['office', 'label'],
  ['goa', 'news'], ['hostel', 'mixtape'], ['goa', 'boarding'],
];

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, bypassCSP: true });
await page.goto(base + 'index.html');
await page.evaluate(() => document.fonts.ready);
const REGION_IDS = ['in', 'us', 'eu', 'latam', 'me', 'af', 'asia']; // see public/js/sample.js REGIONS
for (const r of REGION_IDS) await mkdir(`${OUT}showcase/${r}`, { recursive: true });
await mkdir(STORIES, { recursive: true });
const save = (path, dataUrl) => writeFile(path, Buffer.from(dataUrl.split(',')[1], 'base64'));

// Icons from the SVG mark
const icons = await page.evaluate(async () => {
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const fav = await load('img/favicon.svg'), mark = await load('img/mark.svg');
  const draw = (size, img, pad, bg) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const x = c.getContext('2d');
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, size, size); }
    x.drawImage(img, pad * size, pad * size, size * (1 - 2 * pad), size * (1 - 2 * pad));
    return c.toDataURL('image/png');
  };
  return {
    'favicon-32.png': draw(32, fav, 0), 'favicon-48.png': draw(48, fav, 0),
    'icon-192.png': draw(192, fav, 0), 'icon-512.png': draw(512, fav, 0),
    'icon-maskable-512.png': draw(512, mark, .2, '#ffe14d'),
    'apple-touch-icon.png': draw(180, mark, .12, '#ffe14d'),
  };
});
for (const [name, url] of Object.entries(icons)) await save(OUT + name, url);

// favicon.ico holding the 32 and 48 px PNGs
const pngs = [32, 48].map(s => Buffer.from(icons[`favicon-${s}.png`].split(',')[1], 'base64'));
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
let off = head.length;
pngs.forEach((p, i) => {
  const s = [32, 48][i], o = 6 + 16 * i;
  head.writeUInt8(s, o); head.writeUInt8(s, o + 1); head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(p.length, o + 8); head.writeUInt32LE(off, o + 12); off += p.length;
});
await writeFile(OUT + '../favicon.ico', Buffer.concat([head, ...pngs]));

// Example cards: small WebP for the site (one set per region), full PNG for stories (South Asia set)
const renderSet = (region, png) => page.evaluate(async ({ pairs, region, png }) => {
  const { makeChat, groupsFor } = await import('./js/sample.js');
  const GROUPS = groupsFor(region);
  const { parse } = await import('./js/parser.js');
  const { analyze } = await import('./js/analyze.js');
  const { buildCards, buildReceipt, buildLabel, buildPlayers, buildReport, buildPoster, buildNews, buildMixtape, buildBoarding } = await import('./js/cards.js');
  const { cardToBlob } = await import('./js/exporter.js');
  const { SITE } = await import('./js/config.js');
  const year = new Date().getFullYear();
  const toUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  const built = {};
  const out = {};
  for (const [g, key, me] of pairs) {
    const id = g + '|' + (me ?? '');
    if (!built[id]) {
      const S = analyze(parse(makeChat(GROUPS[g], year)), year);
      const o = { group: GROUPS[g].group, host: SITE.display, me: me != null ? GROUPS[g].members[me].n : '' };
      built[id] = [...buildCards(S, o), ...buildPlayers(S, o), buildReport(S, o), buildPoster(S, o), buildReceipt(S, o), buildLabel(S, o), buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o)];
    }
    const card = built[id].find(c => c.key === key);
    out[`${g}-${key}`] = {
      webp: await toUrl(await cardToBlob(card, { scale: 1.5, type: 'image/webp', quality: .86 })),
      png: png ? await toUrl(await cardToBlob(card, { scale: 3 })) : '',
      html: card.html,
    };
  }
  return out;
}, { pairs: SHOWCASE, region, png });
let cards;
const sets = {};
for (const r of REGION_IDS) {
  const set = sets[r] = await renderSet(r, r === 'in');
  for (const [name, c] of Object.entries(set)) {
    await save(`${OUT}showcase/${r}/${name}.webp`, c.webp);
    if (c.png) await save(`${STORIES}${name}.png`, c.png);
  }
  if (r === 'in') cards = set;
}

// Link preview images (1200x630): one per region (img/og/<region>.png, picked by functions/_middleware.js),
// and img/og.png, the South Asia one, used when the edge script isn't running.
await mkdir(OUT + 'og', { recursive: true });
for (const r of REGION_IDS) {
await page.evaluate(({ a, b, c, year }) => {
  const el = document.createElement('div');
  el.id = 'og';
  el.innerHTML = `
  <div style="position:absolute;right:-60px;top:-80px;width:540px;height:540px;border-radius:50%;background:#ffd84d"></div>
  <div style="position:absolute;left:64px;top:64px;width:570px">
    <div style="display:flex;align-items:center;gap:12px;font:800 32px Figtree,Unbounded,sans-serif;letter-spacing:-.03em"><img src="img/mark.svg" width="56" height="56" alt="">BakaitiWrapped</div>
    <div style="font:800 56px/1.02 Figtree,Unbounded,sans-serif;letter-spacing:-.035em;margin-top:42px">Your WhatsApp group's <span style="background:linear-gradient(transparent 58%,#ffd84d 58% 93%,transparent 93%);padding:0 4px">${year} awards.</span></div>
    <div style="font:700 26px/1.3 Figtree;margin-top:26px;color:#3f3929">Who talks too much. Who ghosts. Everyone wins something.</div>
    <div style="display:inline-block;font:800 21px Figtree;margin-top:28px;background:#ffd84d;color:#16130d;border:2.5px solid #16130d;border-radius:6px;transform:skewX(-8deg);box-shadow:4px 4px 0 #16130d;padding:11px 22px"><span style="display:inline-block;transform:skewX(8deg)">Free. Private. No sign-up.</span></div>
  </div>
  ${[[a, 650, 120, -9], [c, 905, 120, 8], [b, 775, 80, 0]].map(([h, x, y, r]) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${360 * .66}px;height:${640 * .66}px;transform:rotate(${r}deg);border-radius:15px;box-shadow:7px 7px 0 #16130d;border:2.5px solid #16130d;overflow:hidden"><div style="transform:scale(.66);transform-origin:0 0">${h}</div></div>`).join('')}`;
  Object.assign(el.style, { position: 'fixed', left: '0', top: '0', width: '1200px', height: '630px', background: '#fdfbf2', color: '#16130d', zIndex: 9999, overflow: 'hidden' });
  document.body.appendChild(el);
}, { a: sets[r]['family-ghost'].html, b: sets[r]['hostel-player-1'].html, c: sets[r]['goa-report'].html, year: new Date().getFullYear() });
await page.waitForTimeout(300);
await page.locator('#og').screenshot({ path: `${OUT}og/${r}.png` });
if (r === 'in') await page.locator('#og').screenshot({ path: OUT + 'og.png' });
await page.evaluate(() => document.getElementById('og').remove());
}

await browser.close();
server.close();
console.log('Rendered icons, og.png,', Object.keys(cards).length, 'showcase cards per region for', REGION_IDS.length, 'regions, and stories.');
