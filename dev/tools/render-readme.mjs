// Retakes the three phone screenshots at the top of the README (docs/media/phone-*.png):
// the landing page, the export steps and the cards, on a 390px-wide phone at 2x, India region.
// Then builds the README's banner from them (docs/media/banner.webp) and the big Try it button
// (docs/media/try-it.webp). A README can't use CSS, so the whole layout is in the images.
// Usage: node tools/render-readme.mjs   (after changing the page or the cards)
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { serve } from './serve.mjs';
import { makeChat, GROUPS } from '../../public/js/sample.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = fileURLToPath(new URL('../docs/media/', import.meta.url));
await mkdir(OUT, { recursive: true });

// The sample group as a WhatsApp export, like a visitor would choose it.
const mod = { exports: {} };
new Function('module', 'exports', await readFile(new URL('../../public/vendor/fflate-0.8.2.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
const { zipSync, strToU8 } = mod.exports;
const zip = `${tmpdir()}/WhatsApp Chat - Hostel 4B.zip`;
await writeFile(zip, zipSync({ '_chat.txt': strToU8(makeChat(GROUPS.hostel, new Date().getFullYear())) }));

const server = await serve(0);
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const page = await browser.newPage({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kolkata' });
await page.goto(`http://localhost:${server.address().port}/?region=in`);
await page.evaluate(() => document.fonts.ready);
// Puts an element a set distance below the top, under the sticky header.
const place = (sel, y) => page.evaluate(([s, y]) => { const e = document.querySelector(s); scrollTo({ top: e.getBoundingClientRect().top + scrollY - y, behavior: 'instant' }); }, [sel, y]);
const shot = async name => { await page.waitForTimeout(500); await page.screenshot({ path: OUT + name }); };

// The hero down to the privacy promise, which is the reason to trust the site.
await page.evaluate(() => { const b = document.querySelector('.promise').getBoundingClientRect(); scrollTo({ top: Math.max(0, b.bottom + scrollY + 24 - innerHeight), behavior: 'instant' }); });
await shot('phone-1-landing.png');
await place('#step1', 230); await shot('phone-2-export.png');
await page.setInputFiles('#file', zip);
await page.waitForFunction(() => !document.getElementById('step3').classList.contains('locked'), null, { timeout: 20000 });
await page.click('#step3done');
// A whole card, footer and all.
await place('#scroller', 84); await shot('phone-3-cards.png');

// The banner at the top of the README (docs/media/banner.webp): a yellow sticker panel with the logo and the
// tagline, the three phone screens in the middle and example cards fanned on both sides. Outside the panel
// the image is see-through, so it sits well on GitHub's light and dark themes.
const base = `http://localhost:${server.address().port}`;
const phone = async n => 'data:image/png;base64,' + (await readFile(OUT + n)).toString('base64');
const [p2, p3] = await Promise.all(['phone-2-export.png', 'phone-3-cards.png'].map(phone));
// The middle phone shows the top of the home page, headline and all.
await page.goto(`${base}/?region=in`); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
const p1 = 'data:image/png;base64,' + (await page.screenshot()).toString('base64');
// [card, left, top, height, tilt]
const FAN = [
  ['in/hostel-talker', 48, 160, 256, -10], ['latam/family-ghost', 170, 182, 256, -4],
  ['af/hostel-player-1', 658, 182, 256, 4], ['us/goa-poster', 780, 160, 256, 10]
];
const banner = await browser.newPage({ viewport: { width: 1000, height: 540 }, deviceScaleFactor: 2 });
await banner.goto(`${base}/robots.txt`);
await banner.setContent(`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${base}/css/site.css">
<style>
  html,body{margin:0;background:transparent!important;width:1000px;height:540px;overflow:hidden}
  .panel{position:absolute;left:10px;top:10px;width:972px;height:512px;box-sizing:border-box;background:#ffe14d;border:3px solid #16130d;border-radius:36px;box-shadow:8px 8px 0 #ff4a1c;overflow:hidden}
  .dots{position:absolute;inset:0;background:radial-gradient(#16130d22 1.6px,transparent 1.8px) 0 0/22px 22px}
  .head{position:absolute;left:0;right:0;top:26px;text-align:center;color:#16130d}
  .brand{display:inline-flex;align-items:center;gap:12px;font:800 38px/1 Unbounded,sans-serif;letter-spacing:-.5px}
  .brand img{width:52px;height:52px}
  .tag{margin-top:10px;font:700 21px/1.2 Figtree,sans-serif}
  .bn-phone{position:absolute;box-sizing:border-box;border:7px solid #16130d;border-radius:30px;overflow:hidden;background:#16130d;box-shadow:6px 6px 0 #16130d}
  .bn-phone img{display:block;width:100%}
  .bn-card{position:absolute;box-sizing:border-box;border:6px solid #fff6d8;border-radius:20px;overflow:hidden;box-shadow:0 0 0 2.5px #16130d,5px 6px 0 2.5px #16130d;background:#16130d}
  .bn-card img{display:block;width:100%}
  .pill{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);white-space:nowrap;background:#16130d;color:#ffe14d;border-radius:8px;padding:9px 20px;font:700 16px/1 Figtree,sans-serif;box-shadow:4px 4px 0 #ff4a1c}
  .pill b{color:#fff3c4}
</style>
<div class="panel"><div class="dots"></div>
  <div class="head"><div class="brand"><img src="${base}/img/mark.svg" alt="">BakaitiWrapped</div>
    <div class="tag">Your WhatsApp group's awards. Everyone wins something.</div></div>
  ${FAN.map(([c, l, t, h, r]) => `<div class="bn-card" style="left:${l}px;top:${t}px;height:${h}px;width:${Math.round(h * 9 / 16)}px;transform:rotate(${r}deg)"><img src="${base}/img/showcase/${c}.webp"></div>`).join('')}
  <div class="bn-phone" style="left:300px;top:150px;width:168px;transform:rotate(-5deg)"><img src="${p2}"></div>
  <div class="bn-phone" style="left:504px;top:150px;width:168px;transform:rotate(5deg)"><img src="${p3}"></div>
  <div class="bn-phone" style="left:392px;top:132px;width:188px;z-index:2"><img src="${p1}"></div>
  <div class="pill"><b>bakaitiwrapped.lol</b> · free · runs in your browser · your chat never leaves your phone</div>
</div>`);
await banner.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); });
const png = await banner.screenshot({ omitBackground: true });
const webp = await banner.evaluate(async b64 => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/webp', .9);
}, png.toString('base64'));
await writeFile(OUT + 'banner.webp', Buffer.from(webp.split(',')[1], 'base64'));

// The big "Try it" button under the banner (docs/media/try-it.webp), in the site's own button style, so
// nobody misses that it's a live site. Same width as the banner, with its edges on the panel's edges, and
// see-through around it.
const btn = await browser.newPage({ viewport: { width: 1000, height: 132 }, deviceScaleFactor: 2 });
await btn.goto(`${base}/robots.txt`);
await btn.setContent(`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${base}/css/site.css">
<style>
  html,body{margin:0;background:transparent!important;width:1000px;height:132px;overflow:hidden}
  .ti-go{position:absolute;left:10px;top:8px;width:972px;height:108px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:22px;padding:0 30px;
    background:#ffe14d;color:#16130d;border:3px solid #16130d;border-radius:14px;box-shadow:8px 8px 0 #ff4a1c}
  .ti-go img{width:66px;height:66px;flex:none}
  .ti-t{font:800 34px/1.05 Figtree,Unbounded,sans-serif;letter-spacing:-.03em}
  .ti-s{margin-top:7px;font:700 18px/1 Figtree,sans-serif;opacity:.8}
  .ti-arrow{margin-left:14px;flex:none;width:52px;height:52px;border-radius:10px;background:#16130d;color:#ffe14d;display:grid;place-items:center;font:800 30px/1 Figtree,sans-serif}
</style>
<div class="ti-go"><img src="${base}/img/mark.svg" alt=""><div><div class="ti-t">Try BakaitiWrapped free</div><div class="ti-s">No sign-up · on your phone or laptop · your chat never leaves it</div></div><div class="ti-arrow"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ffe14d" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></div></div>`);
await btn.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode())); });
const bpng = await btn.screenshot({ omitBackground: true });
const bwebp = await btn.evaluate(async b64 => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/webp', .92);
}, bpng.toString('base64'));
await writeFile(OUT + 'try-it.webp', Buffer.from(bwebp.split(',')[1], 'base64'));

await browser.close(); server.close();
console.log('Saved docs/media/phone-1-landing.png, phone-2-export.png, phone-3-cards.png, banner.webp and try-it.webp.');
