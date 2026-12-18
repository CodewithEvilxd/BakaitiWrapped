// Instagram carousels (1080x1350, 4:5) from the sample groups: a cover, the best cards, and a "do yours" slide.
// Run: npm run carousels. Output: marketing/instagram/carousels/<post>/01.jpg …
import { createRequire } from 'node:module';
import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = fileURLToPath(new URL('../marketing/instagram/carousels/', import.meta.url));

// Each post: one sample group (South Asia set), its cover lines, the cards in order, and the slide colours.
export const POSTS = [
  { id: '1-hostel', group: 'hostel', bg: '#ffe14d', fg: '#16130d', accent: '#ff4a1c',
    kicker: 'Hostel 4B', title: 'We gave our hostel group chat awards.', sub: 'Arjun has some explaining to do 💀',
    cards: ['talker', 'ghost', 'night', 'words', 'likely', 'player-1'] },
  { id: '2-family', group: 'family', bg: '#fff3c4', fg: '#16130d', accent: '#ff4a1c',
    kicker: 'Sharma Parivar', title: 'We ran the family WhatsApp group through BakaitiWrapped.', sub: 'Mummy won. Obviously. 🙏',
    cards: ['talker', 'ghost', 'night', 'emoji', 'evidence', 'poster'] },
  { id: '3-goa', group: 'goa', bg: '#16130d', fg: '#fff3c4', accent: '#ffe14d',
    kicker: 'Goa Gang', title: 'The Goa trip never happened. The awards did.', sub: '4,216 messages. 0 flights booked. ✈️',
    cards: ['intro', 'ghost', 'likely', 'bigday', 'receipt', 'report'] },
];

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1, bypassCSP: true });
await page.goto(base + 'index.html');
await page.evaluate(async () => {
  await Promise.all(['800 80px Unbounded', '700 80px Unbounded', '800 40px Figtree', '600 40px Figtree', '700 40px Caveat']
    .map(f => document.fonts.load(f)));
  await document.fonts.ready;
});

// Card images, rendered by the site's own code (same as the example images and the app).
const cards = await page.evaluate(async posts => {
  const { makeChat, groupsFor } = await import('./js/sample.js');
  const { parse } = await import('./js/parser.js');
  const { analyze } = await import('./js/analyze.js');
  const C = await import('./js/cards.js');
  const { cardToBlob } = await import('./js/exporter.js');
  const { SITE } = await import('./js/config.js');
  const G = groupsFor('in'), year = new Date().getFullYear();
  const toUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  const out = {};
  for (const p of posts) {
    const S = analyze(parse(makeChat(G[p.group], year)), year);
    const o = { group: G[p.group].group, host: SITE.display, me: '' };
    const all = [...C.buildCards(S, o), ...C.buildPlayers(S, o), C.buildReport(S, o), C.buildPoster(S, o), C.buildReceipt(S, o), C.buildLabel(S, o)];
    out[p.id] = [];
    for (const key of p.cards) {
      const card = all.find(c => c.key === key);
      if (!card) throw new Error(`${p.group} has no card "${key}"`);
      out[p.id].push(await toUrl(await cardToBlob(card, { scale: 3 })));
    }
  }
  return out;
}, POSTS);

const MARK = `<svg viewBox="0 0 64 64" width="100%" height="100%"><path d="M20 12H44a14 14 0 0 1 14 14v7a14 14 0 0 1-14 14H29l-15 10 3-10.5A14 14 0 0 1 6 33v-7A14 14 0 0 1 20 12Z" fill="#16130d"/><g fill="#ffe14d"><path d="M23 17h18v7c0 6-4 10-9 10s-9-4-9-10Z"/><rect x="30" y="33" width="4" height="5"/><rect x="25" y="37.5" width="14" height="4.5" rx="1.5"/></g><path d="M23.5 19.5H19c0 5 2 8 5.5 8.5M40.5 19.5H45c0 5-2 8-5.5 8.5" fill="none" stroke="#ffe14d" stroke-width="2.6" stroke-linecap="round"/><path d="M50.0 3.0L52.4 8.8L58.6 9.2L53.8 13.2L55.3 19.3L50.0 16.0L44.7 19.3L46.2 13.2L41.4 9.2L47.6 8.8Z" fill="#ff4a1c" stroke="#16130d" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const frame = (p, inner) => `<div id="slide" style="position:fixed;inset:0 auto auto 0;z-index:2147483647;width:1080px;height:1350px;overflow:hidden;background:${p.bg};color:${p.fg};font-family:Figtree,sans-serif">${inner}</div>`;
const brand = (p, size = 64) => `<div style="display:flex;align-items:center;gap:16px;font:800 ${size * .5}px Figtree,Unbounded,sans-serif;letter-spacing:-.03em">
  <span style="display:inline-block;width:${size}px;height:${size}px;${p.bg === '#16130d' ? 'background:#ffe14d;border-radius:18px;padding:6px;box-sizing:border-box' : ''}">${MARK}</span>BakaitiWrapped</div>`;
const shadow = p => `box-shadow:14px 14px 0 ${p.fg === '#16130d' ? '#16130d' : '#ffe14d'};`;

const cover = (p, imgs) => frame(p, `
  <div style="position:absolute;inset:0;display:flex;flex-direction:column">
    <div style="padding:84px 84px 0">
      ${brand(p, 60)}
      <div style="margin-top:54px;display:inline-block;background:${p.accent};color:${p.accent === '#ffe14d' ? '#16130d' : '#fff'};font:800 30px Figtree;padding:10px 22px;border-radius:999px;border:4px solid ${p.fg}">${esc(p.kicker)} · ${new Date().getFullYear()}</div>
      <div style="margin-top:30px;font:800 74px/1.04 Unbounded,sans-serif;letter-spacing:-.035em;text-wrap:balance">${esc(p.title)}</div>
      <div style="margin-top:22px;font:700 50px/1.1 Caveat,cursive">${esc(p.sub)}</div>
    </div>
    <div style="flex:1;position:relative">
      ${[[1, -9, 70, 70], [0, 3, 370, 30], [2, 11, 680, 90]].map(([i, rot, x, y]) =>
        `<img src="${imgs[i]}" style="position:absolute;left:${x}px;top:${y}px;width:340px;height:604px;border-radius:24px;transform:rotate(${rot}deg);border:5px solid ${p.fg};${shadow(p)}">`).join('')}
    </div>
  </div>
  <div style="position:absolute;right:56px;top:96px;transform:rotate(8deg);background:#ffffff;color:#16130d;border:4px solid #16130d;border-radius:999px;font:800 30px Figtree;padding:12px 26px;box-shadow:6px 6px 0 #16130d">Swipe →</div>`);

const cardSlide = (p, img, n, total) => frame(p, `
  <img src="${img}" style="position:absolute;left:50%;top:58px;transform:translateX(-50%);width:676px;height:1202px;border-radius:34px;border:5px solid ${p.fg};${shadow(p)}">
  <div style="position:absolute;right:40px;bottom:34px;font:800 24px Figtree;opacity:.55">${n}/${total}</div>`);

const end = p => frame(p, `
  <div style="position:absolute;inset:84px">
    ${brand(p, 60)}
    <div style="margin-top:70px;font:800 84px/1.02 Unbounded,sans-serif;letter-spacing:-.035em">Your group chat deserves awards too.</div>
    <div style="margin-top:56px;display:grid;gap:26px;font:700 40px/1.2 Figtree">
      ${['Open your WhatsApp group → ⋮ or tap the name → <b>Export chat</b> (without media)', 'Go to <b>BakaitiWrapped</b> and drop the file in', 'Get your cards and video. Post them in the group 😈']
        .map((t, i) => `<div style="display:flex;gap:24px;align-items:flex-start"><span style="flex:none;width:64px;height:64px;border-radius:50%;background:${p.accent};color:${p.accent === '#ffe14d' ? '#16130d' : '#fff'};border:4px solid ${p.fg};display:grid;place-items:center;font:800 32px Unbounded">${i + 1}</span><span style="padding-top:6px">${t}</span></div>`).join('')}
    </div>
    <div style="position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:center">
      <div style="font:800 32px/1.35 Figtree;opacity:.8">Free. Nothing is uploaded.<br>Your chat never leaves your phone.</div>
      <div style="transform:rotate(-6deg);background:#ffe14d;color:#16130d;border:4px solid #16130d;border-radius:20px;font:800 40px Unbounded;padding:18px 28px;box-shadow:8px 8px 0 ${p.bg === '#16130d' ? '#ff4a1c' : '#16130d'}">Link in bio ↑</div>
    </div>
  </div>`);

await rm(OUT, { recursive: true, force: true });
const shoot = async (html, path) => {
  await page.evaluate(h => { document.getElementById('slide')?.remove(); document.body.insertAdjacentHTML('beforeend', h); }, html);
  await page.evaluate(() => Promise.all([...document.querySelectorAll('#slide img')].map(i => i.decode())));
  await page.locator('#slide').screenshot({ path, type: 'jpeg', quality: 93 });
};
for (const p of POSTS) {
  const dir = `${OUT}${p.id}/`, imgs = cards[p.id], total = imgs.length + 2;
  await mkdir(dir, { recursive: true });
  await shoot(cover(p, imgs), `${dir}01.jpg`);
  for (const [i, img] of imgs.entries()) await shoot(cardSlide(p, img, i + 2, total), `${dir}${String(i + 2).padStart(2, '0')}.jpg`);
  await shoot(end(p), `${dir}${String(total).padStart(2, '0')}.jpg`);
  console.log(`${p.id}: ${total} slides`);
}
await browser.close();
server.close();
