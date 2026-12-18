// End-to-end smoke test in Chromium with the real security headers.
// Usage: npm run e2e   (screenshots land in tests/out/)
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { serve } from '../tools/serve.mjs';
import { makeChat, GROUPS, groupsFor } from '../../public/js/sample.js';
import { parse } from '../../public/js/parser.js';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
await mkdir(OUT, { recursive: true });
const ok = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok -', msg); };

// A big "with media" style zip: chat text plus 8 MB of fake media, to test the zip reader.
const mod = { exports: {} };
new Function('module', 'exports', await readFile(new URL('../../public/vendor/fflate-0.8.2.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
const { zipSync, strToU8 } = mod.exports;
const chat = makeChat(GROUPS.hostel, new Date().getFullYear());
const zip = zipSync({ '_chat.txt': strToU8(chat), '00000042-PHOTO-2026-01-01.jpg': [new Uint8Array(8e6).map((_, i) => i * 7 % 251), { level: 0 }] });
const zipPath = OUT + 'WhatsApp Chat - Hostel 4B.zip';
await writeFile(zipPath, zip);

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const errors = []; let offline = false;
const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !(offline && /ERR_FAILED/.test(m.text()))) errors.push(m.text()); }); };

// Desktop
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage(); watch(page);
// The anonymous usage counter: every request the page sends to /api/count, by its body.
const counts = [];
const countBodies = [];
page.on('request', r => { if (new URL(r.url()).pathname === '/api/count') { countBodies.push(r.postData()); counts.push(r.postData().split(' ')[0]); } });
const offSite = [];
page.on('request', r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) offSite.push(r.url()); });
await page.goto(base);
await page.waitForFunction(() => document.querySelectorAll('.slide').length >= 11);
await page.waitForTimeout(1200);
await page.screenshot({ path: OUT + 'desktop-top.png' });
await page.screenshot({ path: OUT + 'desktop-full.png', fullPage: true });
ok(await page.locator('#qrbox').isVisible() && await page.locator('#t-pc').getAttribute('aria-pressed') === 'true', 'desktop opens the Computer tab with the phone QR hand-off');
ok(await page.locator('#step3').evaluate(e => e.classList.contains('locked')) && await page.locator('#me option').count() === 1, 'before an upload, steps 3 and 4 are locked and no sample names are offered');
await page.click('#t-ios'); ok(await page.locator('#steps-ios').isVisible() && await page.locator('#steps-pc').isHidden(), 'export tabs switch');
// Guided steps start at step 1 (exporting happens in WhatsApp); "Done" ticks it and lights up step 2.
const c0 = (id, c) => page.locator('#' + id).evaluate((e, c) => e.classList.contains(c), c);
ok(await c0('step1', 'current') && !(await c0('drop', 'current')), 'on arrival, step 1 is the step to do now');
await page.click('#step1done'); await page.waitForTimeout(300);
ok(await c0('step1', 'done') && await c0('drop', 'current'), '"Done, I have my chat file" ticks step 1 and lights up step 2');

await page.click('#hero-sample');
await page.waitForSelector('#player:not([hidden])');
await page.waitForTimeout(900);
await page.screenshot({ path: OUT + 'player-desktop.png' });
await page.keyboard.press('Escape');
ok(await page.locator('#player').isHidden(), 'player opens from the hero and closes with Escape');
ok(await page.locator('#me option').count() === 1, 'watching the sample adds no names to "Which one is you?"');
await page.click('#hero-sample'); await page.waitForSelector('#player:not([hidden])'); await page.keyboard.press('Escape');
ok(counts.join() === 'visit,sample', `opening the site counts one visit, Watch a sample counts once however often it's tapped, and nothing done in the sample counts (${counts.join()})`);

// A wrong file says what's wrong in a dialog and leaves the page ready for the next file.
const shortChat = chat.split('\n').slice(0, 6).join('\n');
const wrong = [
  [{ name: 'SETUP.txt', mimeType: 'text/plain', buffer: Buffer.from('Install the printer driver, then restart.\nStep 2: open settings.\n'.repeat(20)) }, "That file isn't a WhatsApp chat"],
  [{ name: 'photos.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'IMG-1.jpg': new Uint8Array(2000).fill(7) })) }, 'No chat inside that zip'],
  [{ name: 'WhatsApp Chat - Tiny.txt', mimeType: 'text/plain', buffer: Buffer.from(shortChat) }, 'That chat is too short'],
  [{ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('PK\u0003\u0004 not really a zip') }, "We couldn't open that file"],
];
ok(parse(shortChat).length > 0 && parse(shortChat).length < 10, 'the short test chat has between 1 and 9 messages');
for (const [file, title] of wrong) {
  await page.setInputFiles('#file', file);
  await page.waitForSelector('#modal:not([hidden])', { timeout: 10000 }).catch(() => {});
  const shown = await page.locator('#modal').isVisible() ? await page.locator('#mtitle').innerText() : '(no dialog)';
  ok(shown === title && await page.locator('#m-another').isVisible(), `a wrong file (${file.name}) opens a dialog: "${shown}"`);
  ok(!(await page.locator('#status').innerText()).startsWith('Reading') && await page.locator('#status').evaluate(e => e.classList.contains('err')), `after ${file.name}, the page no longer says "Reading…" and shows the problem`);
  await page.keyboard.press('Escape');
}
ok(await page.locator('#modal').isHidden() && await page.locator('#loader').isHidden() && await page.locator('#step3').evaluate(e => e.classList.contains('locked')), 'after wrong files the dialog closes, nothing is half-loaded and steps 3 and 4 stay locked');
ok(counts.join() === 'visit,sample', 'wrong files are never counted');
const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), (async () => { await page.setInputFiles('#file', wrong[0][0]); await page.waitForSelector('#m-another'); await page.click('#m-another'); })()]);
ok(!!chooser, '"Choose another file" opens the file picker again');
await page.keyboard.press('Escape');

await page.setInputFiles('#file', zipPath);
await page.waitForSelector('#loader:not([hidden])');
// After an upload the page lands on the choices, with the cards and every action right below:
// no fullscreen player opens on top of them.
await page.waitForFunction(() => !document.getElementById('step3').classList.contains('locked'), null, { timeout: 15000 });
await page.waitForTimeout(900);
ok((await page.inputValue('#gname')) === 'Hostel 4B', 'big zip read via its directory; group name taken from the file name');
ok(await page.locator('#player').isHidden(), 'after the upload no fullscreen player covers the choices');
await page.waitForTimeout(300);
ok(counts.join() === 'visit,sample,open', `opening a real chat sends one anonymous count, just the word "open" (${counts.join()})`);
ok(!(await page.locator('#step3').evaluate(e => e.classList.contains('locked'))) && await page.locator('#me option').count() === 8 && (await page.locator('#loaded').innerText()).includes('Hostel 4B'),
  'after the upload, steps 3 and 4 open with the chat\'s own 7 names');
ok(await page.locator('#step3').evaluate(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'the upload lands on step 3, the choices');
ok(await page.locator('.slide').count() >= 11 && await page.locator('#save').isVisible() && await page.locator('#play').isVisible(),
  'the cards and their actions are on the page without opening anything');
// Back and Next are arrows halfway down the card's sides; Back is hidden on the first card.
{
  const card = await page.locator('.slide .slot').first().boundingBox();
  const prev = await page.locator('#prev').boundingBox(), next = await page.locator('#next').boundingBox();
  const mid = card.y + card.height / 2;
  ok(Math.abs(next.y + next.height / 2 - mid) < 4 && next.x > card.x + card.width - 30 && prev.x + prev.width < card.x + 30 && await page.locator('#prev').evaluate(e => getComputedStyle(e).opacity === '0'),
    'Back and Next sit halfway down either side of the card, and Back is hidden on the first card');
}
// Fullscreen is one tap away, and still plays as stories.
await page.click('#play');
await page.waitForSelector('#player:not([hidden])');
const segs = await page.locator('#psegs i').count();
ok(segs >= 11, `Play fullscreen shows ${segs} cards`);
await page.waitForTimeout(6600);
ok(await page.locator('#psegs i.done').count() >= 1, 'player auto-advances');
await page.screenshot({ path: OUT + 'player-yours.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(700);
await page.screenshot({ path: OUT + 'desktop-steps.png', fullPage: true });

// The globe of made-up groups: a pin shows its card, Watch borrows the player, and your own chat comes back untouched.
const mine = async () => page.evaluate(() => ({ count: document.getElementById('count').textContent, slide: document.querySelector('.slide').innerText.slice(0, 60), names: document.querySelectorAll('#me option').length }));
const own = await mine();
await page.locator('#globe').scrollIntoViewIfNeeded();
await page.waitForFunction(() => document.querySelectorAll('.gl-pin').length === 35 && !document.getElementById('gl-panel').hidden);
await page.waitForTimeout(1500);
ok(await page.locator('.gl-pin:not(.back)').count() >= 8, 'the globe draws its pins, with the ones round the back hidden');
ok(await page.locator('#gl-stage canvas').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4 * 97) if (d[i]) n++; return n > 200; }), 'the globe is drawn on its canvas');
await page.locator('.gl-pin[data-id="eu-hostel"]').evaluate(b => b.click());
await page.waitForTimeout(300);
ok(await page.textContent('#gl-place') === 'Paris' && await page.textContent('#gl-group') === groupsFor('eu').hostel.group && await page.locator('#gl-card .card').count() === 1, 'tapping a pin shows that place, its group and one of its cards');
await page.screenshot({ path: OUT + 'globe-desktop.png' });
await page.click('#gl-watch');
await page.waitForSelector('#player:not([hidden])');
ok(await page.textContent('#pgroup') === groupsFor('eu').hostel.group && await page.locator('#pmake').isVisible() && await page.locator('#pshare').isHidden() && await page.locator('#psave').isHidden(),
  'Watch their awards plays that group, with "Make your group\'s" in place of share and save');
await page.keyboard.press('ArrowRight'); await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const back = await mine();
ok(JSON.stringify(back) === JSON.stringify(own), `closing it leaves your own chat's cards exactly as they were (${back.count})`);
ok(counts.join() === 'visit,sample,open', `watching a globe group sends nothing new: "sample" was already counted (${counts.join()})`);

// Guided steps: after the upload, step 3 is the step to do now, step 2 is ticked, step 4 waits.
const cls = (id, c) => page.locator('#' + id).evaluate((e, c) => e.classList.contains(c), c);
ok(await cls('step3', 'current') && await cls('step4', 'waiting') && await cls('drop', 'done') && !(await cls('drop', 'current')),
  'after the upload, step 3 is marked "do this now", step 2 is ticked and step 4 waits');
// Saving before step 3 asks one quick check, and Continue goes straight on with the save.
await page.click('#save');
await page.waitForSelector('#modal:not([hidden])');
ok((await page.locator('#mtitle').innerText()).includes('quick check'), 'saving before step 3 asks one quick check first');
const [one] = await Promise.all([page.waitForEvent('download'), page.click('#check-go')]);
ok(await cls('step3', 'done') && await cls('step4', 'current'), 'after Continue, step 3 is ticked and step 4 is the step to do now');
const onePath = OUT + one.suggestedFilename(); await one.saveAs(onePath);
ok(/bakaitiwrapped-hostel-4b-.*\.png$/.test(one.suggestedFilename()), 'Save this card downloads ' + one.suggestedFilename());
const [all] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click('#saveall')]);
ok(all.suggestedFilename().endsWith('.zip'), 'Save all downloads ' + all.suggestedFilename());

// Styles
await page.click('[data-style="receipt"]');
ok(await page.locator('.slide').count() === 1 && await page.locator('.slide .receipt').count() === 1, 'Receipt style shows one receipt');
await page.click('[data-style="label"]');
ok(await page.locator('.slide .label').count() === 1, 'Nutrition label style shows one label');
const [lab] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
ok(lab.suggestedFilename().endsWith('-label.png'), 'label saves as an image');
await page.click('[data-style="players"]');
ok(await page.locator('.slide .pc').count() === 7, 'Player cards style shows one card per member (7)');
await page.click('[data-style="report"]');
ok(await page.locator('.slide .report').count() === 1 && await page.locator('.slide .rp-stamp').count() === 1, 'Report card style shows one report with a stamp');
await page.click('[data-style="poster"]');
ok(await page.locator('.slide .poster').count() === 1, 'Movie poster style shows one poster');
await page.click('[data-style="news"]');
ok(await page.locator('.slide .news').count() === 1, 'Front page style shows one newspaper');
await page.click('[data-style="mixtape"]');
ok(await page.locator('.slide .mixtape').count() === 1, 'Mixtape LP style shows one mixtape');
await page.click('[data-style="boarding"]');
ok(await page.locator('.slide .boarding').count() === 1, 'Boarding pass style shows one ticket');
await page.click('[data-style="stories"]');

// You are: adds your own card second, and puts your player card first
const n = await page.locator('.slide').count();
await page.selectOption('#me', 'Ishaan');
ok(await page.locator('.slide').count() === n + 1 && (await page.locator('.slide').nth(1).innerText()).includes('Ishaan, you were'), 'picking your name adds "your card"');
await page.click('[data-style="players"]');
ok((await page.locator('.slide .pc-name').first().innerText()).includes('Ishaan'), 'your player card comes first');
await page.click('[data-style="stories"]');

// Count-up: the intro number starts low in the player and lands on the real total
await page.click('#play');
await page.waitForTimeout(250);
const early = await page.locator('#pslot [data-count]').first().innerText();
await page.waitForTimeout(1600);
const late = await page.locator('#pslot [data-count]').first().innerText();
ok(+early.replace(/,/g, '') < +late.replace(/,/g, '') && late === await page.locator('#pslot [data-count]').first().getAttribute('data-count').then(v => (+v).toLocaleString('en-US')), `numbers count up in the player (${early} → ${late})`);
await page.screenshot({ path: OUT + 'player-countup.png' });
await page.keyboard.press('Escape');

// Only story and player cards make a video; the one-card styles are a picture to save, and say so.
for (const st of ['poster', 'report', 'receipt', 'label', 'news', 'mixtape', 'boarding']) {
  await page.click(`[data-style="${st}"]`); await page.waitForTimeout(200);
  ok(await page.locator('#save').evaluate(e => e.classList.contains('primary')) && await page.locator('#orpics').isHidden(), `"${st}" makes the picture the big button (no video to make)`);
  ok(await page.locator('#video').isHidden() && await page.locator('#musicrow').isHidden() && await page.locator('#save').isVisible() && await page.locator('#stylenote .get').count() === 2 && /1 picture\s+of the whole chat\s+No video\s+Story or Player cards make one/.test(await page.locator('#stylenote').innerText()),
    `"${st}" offers Save, no video, and points to the styles that make one`);
}
await page.click('[data-style="stories"]'); await page.waitForTimeout(200);
ok(await page.locator('#video').isVisible() && /^\d+ pictures\s+to save or share\s+25-sec video\s+the best 7 cards$/.test(await page.locator('#stylenote').innerText()), 'story cards show what you get: ' + (await page.locator('#stylenote').innerText()).replace(/\s+/g, ' '));
// With story or player cards, the video is the one big button, with a hint saying what it's for.
{
  const big = await page.locator('#video').evaluate(e => e.offsetWidth);
  const others = await page.locator('.share .btn:visible').evaluateAll(bs => Math.max(...bs.map(b => b.offsetWidth)));
  ok(big > others && /^A 25-second video, sized for WhatsApp Status, Reels and Stories\.$/.test(await page.locator('#videohint').innerText()) && await page.locator('#orpics').isVisible() && !(await page.locator('#save').evaluate(e => e.classList.contains('primary'))),
    'story cards: Make the video is the biggest button, with what it is for, and pictures come after "Or keep the cards as pictures"');
}
// Video
await page.click('[data-style="players"]');
ok(/^7 pictures\s+one for each member\s+25-sec video\s+all 7 cards$/.test(await page.locator('#stylenote').innerText()), 'player cards show what you get: ' + (await page.locator('#stylenote').innerText()).replace(/\s+/g, ' '));
ok(await page.locator('#video').isVisible(), 'Make video button shows');
await page.click('#video');
ok(await page.locator('#mcancel').isVisible() && await page.locator('.jbar').isVisible(), 'video progress shows centre stage with Cancel');
await page.click('#mcancel');
await page.waitForFunction(() => document.getElementById('sstatus').textContent === 'Video cancelled.', null, { timeout: 30000 });
ok(await page.locator('#modal').isHidden(), 'Cancel stops the video and closes the dialog');
await page.click('#video');
await page.waitForSelector('#mdownload', { timeout: 120000 });
ok(await page.locator('#modal video').count() === 1 && /WhatsApp Status/.test(await page.locator('#modal .next-step').innerText()), 'finished video shows a preview, says where to post it, and offers Download');
await page.screenshot({ path: OUT + 'video-ready.png' });
const [vid] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#mdownload')]);
const vidPath = OUT + vid.suggestedFilename(); await vid.saveAs(vidPath);
const vbytes = await readFile(vidPath);
ok(/\.(mp4|webm)$/.test(vid.suggestedFilename()) && vbytes.length > 50000, `video saved: ${vid.suggestedFilename()}, ${Math.round(vbytes.length / 1024)} KB`);
if (vid.suggestedFilename().endsWith('.mp4')) ok(vbytes.subarray(4, 8).toString() === 'ftyp', 'video is a real MP4 file');
// Sound stops when the person leaves: hiding the page pauses the video preview (test Chromium can't
// play H.264, so count the pause calls instead of listening).
await page.locator('#modal video').evaluate(v => { window.__pauses = 0; v.pause = () => { window.__pauses++; }; });
await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
const pausedHidden = await page.evaluate(() => window.__pauses);
await page.evaluate(() => dispatchEvent(new Event('pagehide')));
ok(pausedHidden >= 1 && await page.evaluate(() => window.__pauses) >= 2, 'the video preview pauses when the page is hidden or left');
ok(counts.join() === 'visit,sample,open,cards,video,video_saved', `saving cards counts once per chat; a finished video counts as made, then saved when downloaded; a cancelled one is not counted (${counts.join()})`);
ok(countBodies.every(b => / laptop chrome$/.test(b)), `each count carries only the phone and browser labels (${countBodies[0]})`);
ok(offSite.length === 0, 'the page made no request to any other address' + (offSite.length ? ': ' + offSite.slice(0, 3).join(' ') : ''));
try { // check the file with ffprobe when it's installed (test Chromium can't play H.264)
  const info = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height:format=duration', '-of', 'compact', vidPath], { encoding: 'utf8' });
  ok(/width=720\|height=1280/.test(info) && /duration=\d/.test(info), 'video plays: ' + info.replace(/\n/g, ' ').trim());
  const secs = +(info.match(/duration=([\d.]+)/) || [])[1];
  ok(secs > 12 && secs <= 26, `the video is a highlights cut of about 25 seconds (${secs.toFixed(1)} s)`);
  ok(/codec_type=audio/.test(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'compact', vidPath], { encoding: 'utf8' })), 'video has the music track');
  const vol = spawnSync('ffmpeg', ['-hide_banner', '-i', vidPath, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
  const peak = parseFloat((vol.match(/max_volume: (-?[\d.]+) dB/) || [])[1]);
  ok(peak > -12 && peak < 0, `music is audible and not clipping (peak ${peak} dB)`);
  // A misread AAC track plays as loud hiss (an iPhone did this): music is quieter and its wave crosses zero far less.
  const st = spawnSync('ffmpeg', ['-hide_banner', '-i', vidPath, '-vn', '-af', 'astats', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
  const zcr = +(st.match(/Zero crossings rate: ([\d.]+)/) || [])[1], rms = +(st.match(/RMS level dB: (-?[\d.]+)/) || [])[1];
  ok(zcr < .15 && rms < -3, `the music decodes as music, not noise (zero crossings ${zcr}, ${rms} dB)`);
  // WhatsApp, iPhone Photos and others use the first frame as the thumbnail, so it must not be dark.
  const first = spawnSync('ffmpeg', ['-hide_banner', '-i', vidPath, '-frames:v', '1', '-vf', 'signalstats,metadata=print', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
  const yavg = +(first.match(/signalstats\.YAVG=([\d.]+)/) || [])[1];
  ok(yavg > 100, `the first frame (the thumbnail apps show) is the title screen, not black (brightness ${Math.round(yavg)})`);
  // Android shows the biggest of the first 20 keyframes as the thumbnail: it must be the title screen.
  if (vidPath.endsWith('.mp4')) {
    const keys = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=size,flags', '-of', 'csv=p=0', vidPath], { encoding: 'utf8' })
      .trim().split('\n').map(l => l.split(',')).filter(([, fl]) => fl && fl.includes('K')).map(([n]) => +n).slice(0, 20);
    ok(keys.length > 0 && keys[0] === Math.max(...keys), `the title screen is the keyframe Android picks as the thumbnail (${keys.length} keyframe(s): ${keys.slice(0, 4).join(', ')} bytes)`);
  }
} catch (e) { if (e.code !== 'ENOENT') ok(false, 'ffprobe could not read the video: ' + e.message); else console.log('  (ffprobe not installed, skipped playback check)'); }
await page.click('#mdone');
ok(await page.evaluate(() => window.__pauses) >= 3, 'closing the video dialog pauses the preview too');
console.log('- after video');
await page.click('[data-style="stories"]');
await page.selectOption('#me', '');

console.log('- offline check');
// Offline: service worker serves the page
await page.goto(base);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await page.waitForFunction(() => !!navigator.serviceWorker.controller);
offline = true;
await ctx.setOffline(true);
await page.reload();
ok(await page.locator('h1').isVisible(), 'page loads offline from the service worker');
await ctx.setOffline(false);
offline = false;

console.log('- share target check');
// Android share target: POST the file the way the share menu does, then open the app
await page.evaluate(async text => {
  const fd = new FormData();
  fd.append('chat', new File([text], 'WhatsApp Chat with Office Chai.txt', { type: 'text/plain' }));
  await fetch('share-target', { method: 'POST', body: fd });
}, makeChat(GROUPS.office, new Date().getFullYear()));
await page.goto(base + '?shared=1');
await page.waitForFunction(() => !document.getElementById('step3').classList.contains('locked'), null, { timeout: 15000 });
ok((await page.inputValue('#gname')) === 'Office Chai', 'shared file from WhatsApp opens straight into cards');
// A new chat starts the steps again, and "Done, show my cards" moves on to step 4.
ok(await page.locator('#step3').evaluate(e => e.classList.contains('current')), 'a new chat makes step 3 the step to do now again');
await page.click('#step3done'); await page.waitForTimeout(400);
ok(await page.locator('#step4').evaluate(e => e.classList.contains('current')) && await page.locator('#step3').evaluate(e => e.classList.contains('done')),
  '"Done, show my cards" ticks step 3 and moves on to step 4');
await ctx.close();

console.log('- phone check');
// Phone
const mctx = await browser.newContext({ ...devices['Pixel 7'] });
const m = await mctx.newPage(); watch(m);
await m.goto(base);
await m.waitForFunction(() => document.querySelectorAll('.slide').length >= 11);
await m.screenshot({ path: OUT + 'phone-top.png' });
await m.screenshot({ path: OUT + 'phone-full.png', fullPage: true });
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
ok(overflow <= 0, 'no sideways scroll on a phone (' + overflow + 'px)');
await m.click('#hero-sample');
await m.waitForTimeout(1200);
await m.screenshot({ path: OUT + 'player-phone.png' });
await mctx.close();

console.log('- in-app browsers (Instagram, Facebook)');
const IG_AND = devices['Pixel 7'].userAgent + ' Instagram 350.0.0.0 Android';
const IG_IOS = devices['iPhone 13'].userAgent.replace('Safari/', 'Instagram 350.0.0 Safari/');
const FB_AND = devices['Pixel 7'].userAgent + ' [FB_IAB/FB4A;FBAV/480.0.0.0;]';
for (const [name, dev, userAgent, want] of [
  ['Instagram on Android', 'Pixel 7', IG_AND, { app: 'Instagram', where: 'Open in Chrome', button: true }],
  ['Instagram on iPhone', 'iPhone 13', IG_IOS, { app: 'Instagram', where: 'Open in external browser', button: false }],
  ['Facebook on Android', 'Pixel 7', FB_AND, { app: 'Facebook', where: 'Open in Chrome', button: true }],
  ['Chrome on Android', 'Pixel 7', devices['Pixel 7'].userAgent, null],
]) {
  const ictx = await browser.newContext({ ...devices[dev], userAgent });
  const ip = await ictx.newPage(); watch(ip);
  const sent = [];
  await ip.route('**/api/count', r => { sent.push(r.request().postData()); r.fulfill({ status: 204 }); });
  await ip.goto(base);
  await ip.waitForTimeout(300);
  const label = `visit ${dev === 'Pixel 7' ? 'android' : 'iphone'} ${want ? want.app.toLowerCase() : 'chrome'}`;
  ok(sent.join() === label, `${name}: the visit is counted as "${label}" (${sent.join()})`);
  const shown = await ip.locator('#inapp').isVisible();
  if (!want) { ok(!shown, `${name}: no in-app browser tip`); await ictx.close(); continue; }
  const text = await ip.locator('#inapp').innerText();
  ok(shown && text.includes(`in ${want.app}'s browser`) && text.includes(want.where), `${name}: a tip says how to leave ${want.app}'s browser ("${want.where}")`);
  ok(await ip.locator('#step1 #inapp').count() === 1, `${name}: the tip sits in step 1, not across the top of the page`);
  const wa = await ip.locator('#inapp-wa').getAttribute('href');
  const waOk = dev === 'Pixel 7'
    ? /^intent:\/\/send\?text=[^#]+#Intent;scheme=whatsapp;package=com\.whatsapp;S\.browser_fallback_url=https%3A%2F%2Fwa\.me%2F%3Ftext%3D[^;]+;end$/.test(wa)
    : /^https:\/\/wa\.me\/\?text=/.test(wa);
  ok(waOk && await ip.locator('#inapp-wa').isVisible() && decodeURIComponent(wa).includes(new URL(base).origin + '/'),
    `${name}: a Send me the link on WhatsApp button opens WhatsApp with this page's address`);
  // Tapping a way out counts one "leave" per page load (the navigation itself is stopped here).
  await ip.evaluate(() => { for (const id of ['inapp-wa', 'inapp-open']) { const a = document.getElementById(id); a.addEventListener('click', e => e.preventDefault()); a.click(); a.click(); } });
  await ip.waitForTimeout(200);
  const kind = `${dev === 'Pixel 7' ? 'android' : 'iphone'} ${want.app.toLowerCase()}`;
  ok(sent.filter(x => x.startsWith('leave')).join() === `leave ${kind}`, `${name}: leaving the in-app browser counts once, as "leave ${kind}" (${sent.join(' | ')})`);
  const href = await ip.locator('#inapp-open').getAttribute('href');
  ok(want.button ? (await ip.locator('#inapp-open').isVisible()) && /^intent:\/\/localhost:\d+\/#Intent;scheme=https;S\.browser_fallback_url=[^;]+;end$/.test(href) && !href.includes('package=') : await ip.locator('#inapp-open').isHidden(),
    want.button ? `${name}: an Open in your browser button opens this page in the phone's default browser` : `${name}: no Chrome button on iPhone`);
  if (want.button) ok((await ip.locator('#and-how').innerText()).includes("can't install it"), `${name}: the Android step 1 says to switch browsers first`);
  if (dev === 'Pixel 7' && want.app === 'Instagram') await ip.locator('#inapp').screenshot({ path: OUT + 'inapp-instagram.png' });
  const over = await ip.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 0, `${name}: no sideways scroll with the tip`);
  await ictx.close();
}

console.log('- Samsung Internet');
{
  const SAMSUNG = 'Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36';
  const sctx = await browser.newContext({ ...devices['Pixel 7'], userAgent: SAMSUNG });
  const sp = await sctx.newPage(); watch(sp);
  const sent = [];
  await sp.route('**/api/count', r => { sent.push(r.request().postData()); r.fulfill({ status: 204 }); });
  await sp.goto(base);
  await sp.waitForTimeout(300);
  ok(sent.join() === 'visit android samsung', `Samsung Internet: the visit is counted as "visit android samsung" (${sent.join()})`);
  ok(await sp.locator('#inapp').isHidden(), 'Samsung Internet: no in-app browser tip');
  ok((await sp.locator('#and-how').innerText()).includes("Samsung Internet can't") && await sp.locator('#and-chrome').isVisible()
    && /package=com\.android\.chrome;/.test(await sp.locator('#and-chrome').getAttribute('href')), 'Samsung Internet: step 1 says to install from Chrome, with an Open in Chrome button');
  ok(/Staying in Samsung Internet[\s\S]*save the export[\s\S]*Choose your chat export[\s\S]*Recent[\s\S]*Use Chrome/.test(await sp.locator('#and-alt').innerText()), 'Samsung Internet: the fallback saves the file and picks it, with Chrome as the sure way');
  await sp.locator('#step1').screenshot({ path: OUT + 'samsung-steps.png' });
  // A Galaxy that can really install fires beforeinstallprompt: then the Install now step takes over.
  await sp.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(e); });
  await sp.waitForTimeout(100);
  ok(await sp.locator('#install-now').isVisible() && await sp.locator('#and-chrome').isHidden() && (await sp.locator('#and-alt').innerText()).includes('No BakaitiWrapped in the share menu'),
    'Samsung Internet: if it can really install, the Install now step replaces the Chrome way');
  await sctx.close();
}

console.log('- Firefox on Android');
{
  const FF = 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0';
  const fctx = await browser.newContext({ ...devices['Pixel 7'], userAgent: FF });
  const fp = await fctx.newPage(); watch(fp);
  const sent = [];
  await fp.route('**/api/count', r => { sent.push(r.request().postData()); r.fulfill({ status: 204 }); });
  await fp.goto(base);
  await fp.waitForTimeout(300);
  ok(sent.join() === 'visit android firefox', `Firefox on Android: the visit is counted as "visit android firefox" (${sent.join()})`);
  ok((await fp.locator('#and-how').innerText()).includes("Firefox can't") && await fp.locator('#and-chrome').isVisible()
    && /Staying in Firefox\?/.test(await fp.locator('#and-alt').innerText()), 'Firefox on Android: step 1 says to install from Chrome, or save the file and pick it');
  await fctx.close();
}

console.log('- a browser that can only make WebM (like Firefox on Android)');
{
  const wctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await wctx.addInitScript(() => {
    delete window.VideoEncoder;
    const can = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = t => !t.startsWith('video/mp4') && can(t);
  });
  const wp = await wctx.newPage(); watch(wp);
  await wp.route('**/api/count', r => r.fulfill({ status: 204 }));
  await wp.goto(base);
  await wp.setInputFiles('#file', zipPath);
  await wp.waitForFunction(() => !document.getElementById('step3').classList.contains('locked'), null, { timeout: 15000 });
  await wp.click('[data-style="players"]');
  ok(/WebM[\s\S]*Chrome/.test(await wp.locator('#videohint').innerText()), 'before making it, the page says this browser makes WebM and Chrome makes MP4');
  await wp.click('#video');
  await wp.click('#check-go'); // the one quick check before step 3 is done
  await wp.waitForSelector('#mdownload', { timeout: 180000 });
  ok(/WebM[\s\S]*Chrome/.test(await wp.locator('#modal .next-step').innerText()), 'the finished WebM video says WhatsApp and Instagram may not take it, and to use Chrome');
  const [wv] = await Promise.all([wp.waitForEvent('download', { timeout: 60000 }), wp.click('#mdownload')]);
  const wpath = OUT + 'webm-' + wv.suggestedFilename(); await wv.saveAs(wpath);
  ok(wv.suggestedFilename().endsWith('.webm'), `the video is a WebM (${wv.suggestedFilename()})`);
  try {
    const secs = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wpath], { encoding: 'utf8' }).trim());
    ok(secs > 15 && secs < 30, `the WebM knows its length, so players can show it and seek (${secs} s)`);
    const frames = execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', wpath], { encoding: 'utf8' }).trim();
    ok(Number(frames) > 100, `the WebM still reads to the end after the fix (${frames} video frames)`);
  } catch (e) { if (e.code !== 'ENOENT') ok(false, 'ffprobe could not read the WebM: ' + e.message); }
  ok((await wp.locator('.ready [role=status]').innerText()).includes('Once your browser saves it'), 'the download note does not claim it is saved before the browser saves it');
  await wctx.close();
}

console.log('- music the phone writes wrongly is repaired, or left out (never saved as noise)');
{
  // An iPhone once saved its music as loud hiss. Act out what a phone's encoder might do wrong.
  const broken = {
    adts: (d, meta) => { const len = d.length + 7; return [new Uint8Array([0xFF, 0xF1, 0x4C, 0x80 | len >> 11, len >> 3 & 0xFF, (len & 7) << 5 | 0x1F, 0xFC, ...d]),
      meta && meta.decoderConfig ? { decoderConfig: { ...meta.decoderConfig, description: new Uint8Array([0, 0, 0, 0, 3, 25, 0, 0, 0, 4, 17, 64, 21, 0, 0, 0, 0, 2, 113, 0, 0, 2, 113, 0, 5, 2, 18, 16, 6, 1, 2]) } } : meta]; },
    garbage: (d, meta, ts) => [d.map((_, i) => (i * 73 + ts) & 255), meta],
  };
  const bctx = await browser.newContext();
  const bp = await bctx.newPage();
  await bp.goto(base);
  const run = kind => bp.evaluate(async ([kind, src]) => {
    const fault = eval(src), E = window.__E || (window.__E = window.AudioEncoder);
    window.AudioEncoder = class extends E { constructor(init) { super({ ...init, output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
      const [data, m] = fault(d, meta, chunk.timestamp);
      init.output(new EncodedAudioChunk({ type: chunk.type, timestamp: chunk.timestamp, duration: chunk.duration, data }), m); } }); } };
    const { renderMusic } = await import('./js/music.js'), v = await import('./js/video.js');
    const audio = await renderMusic({ per: 2.7, cards: 4, endHold: 2, seed: kind });
    const ac = await v.audioConfig(audio);
    if (kind === 'adts' && ac.kind !== 'aac') return 'no-aac';
    const t = await v.musicTrack(audio, ac);
    return t && { checked: t.checked, first: t.chunks[0].data[0], desc: [...t.description] };
  }, [kind, broken[kind].toString()]);
  const fixed = await run('adts');
  // Chromium on Linux (GitHub's test machines) has no AAC encoder and writes Opus, which has no ADTS to go wrong.
  if (fixed === 'no-aac') console.log('  (this browser writes Opus music, not AAC: skipped the ADTS repair check)');
  else ok(fixed && fixed.checked && fixed.first !== 0xFF && fixed.desc.join() === '17,144', `frames with ADTS headers and a wrong config are repaired and checked by decoding (${JSON.stringify(fixed)})`);
  ok(await run('garbage') === null, 'music that decodes to nothing is left out, so the video is silent instead of noisy');
  await bctx.close();
}

console.log('- the four music styles');
{
  const mctx2 = await browser.newContext();
  const mp = await mctx2.newPage();
  await mp.goto(base);
  const levels = await mp.evaluate(async () => {
    const { STYLES, renderMusic } = await import('./js/music.js');
    const out = {};
    for (const style of Object.keys(STYLES)) {
      const a = await renderMusic({ per: 2.7, cards: 5, endHold: 2.5, seed: 'Hostel 4B', style });
      const L = a.getChannelData(0); let pk = 0, s = 0;
      for (const x of L) { pk = Math.max(pk, Math.abs(x)); s += x * x; }
      out[style] = { peak: +(20 * Math.log10(pk)).toFixed(1), rms: +(10 * Math.log10(s / L.length)).toFixed(1) };
    }
    return out;
  });
  for (const [style, { peak, rms }] of Object.entries(levels)) ok(peak < -.5 && peak > -9 && rms > -19 && rms < -10, `${style}: loud enough and not clipping (peak ${peak} dB, average ${rms} dB)`);
  const rmss = Object.values(levels).map(l => l.rms);
  ok(Math.max(...rmss) - Math.min(...rmss) < 5, `the styles are about as loud as each other (${rmss.join(', ')} dB)`);
  await mctx2.close();
}

console.log('- regions: the site as seen from each part of the world (real time zone, no ?region)');
const ZONES = { in: 'Asia/Kolkata', us: 'America/New_York', eu: 'Europe/Berlin', latam: 'America/Sao_Paulo', me: 'Asia/Dubai', af: 'Africa/Lagos', asia: 'Asia/Singapore' };
const plainName = g => g.replace(/\s*\p{Extended_Pictographic}️?/gu, '').trim();
for (const [r, timezoneId] of Object.entries(ZONES)) {
  const rctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId });
  const p = await rctx.newPage(); watch(p);
  await p.goto(base);
  await p.waitForFunction(() => document.querySelectorAll('.slide').length >= 11);
  const G = groupsFor(r);
  const info = await p.evaluate(() => ({
    region: document.documentElement.dataset.region,
    srcs: [...document.querySelectorAll('img[data-show]')].map(i => i.getAttribute('src')),
    caps: [...document.querySelectorAll('figcaption[data-g]')].map(c => [c.dataset.g, c.textContent]),
    alts: [...document.querySelectorAll('img[data-alt]')].map(i => i.alt),
    group: document.querySelector('#gname').value, note: document.querySelector('#srcnote').textContent,
    cards: [...document.querySelectorAll('.slide')].map(s => s.innerText).join('\n'),
  }));
  ok(info.region === r, `${timezoneId} → region ${r}`);
  ok(info.srcs.length >= 16 && info.srcs.every(s => s && s.startsWith(`img/showcase/${r}/`)), `${r}: all ${info.srcs.length} example images come from the ${r} set`);
  const bad = [];
  for (const src of new Set(info.srcs)) if ((await rctx.request.get(base + src)).status() !== 200) bad.push(src);
  ok(!bad.length, `${r}: every example image exists` + (bad.length ? ': missing ' + bad.join(', ') : ''));
  ok(info.caps.every(([k, t]) => t.startsWith(plainName(G[k].group))), `${r}: captions use the region's group names (${plainName(G.hostel.group)}, ${plainName(G.family.group)}…)`);
  ok(info.alts.every(a => !a.includes('{g}')), `${r}: image descriptions are filled in`);
  ok(info.group === G.goa.group && info.note.includes(G.goa.group), `${r}: the sample chat is "${G.goa.group}"`);
  const names = G.goa.members.map(m => m.n.split(' ')[0]);
  ok(names.filter(n => info.cards.includes(n)).length >= 3, `${r}: sample cards show ${r} names (${names.slice(0, 3).join(', ')})`);
  if (r !== 'in') {
    const indian = GROUPS.goa.members.map(m => m.n.split(' ')[0]);
    const leak = indian.filter(n => new RegExp('\\b' + n + '\\b').test(info.cards));
    ok(!leak.length, `${r}: no Indian sample names on the cards` + (leak.length ? ': ' + leak.join(', ') : ''));
    ok(!/\b(yaar|bhai|kya|nahi|Doordarshan)\b/i.test(info.cards), `${r}: no Hinglish on the cards`);
  }
  await p.locator('#globe').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => !document.getElementById('gl-panel').hidden);
  await p.waitForTimeout(2200);
  const gl = await p.evaluate(() => ({ group: document.getElementById('gl-group').textContent, on: document.querySelector('.gl-pin.on')?.dataset.id, front: !document.querySelector('.gl-pin.on')?.classList.contains('back') }));
  ok(gl.on === `${r}-goa` && gl.group === G.goa.group && gl.front, `${r}: the globe turns to ${r} and starts on ${G.goa.group}`);
  await p.screenshot({ path: OUT + `region-${r}.png` });
  await rctx.close();
}
const octx = await browser.newContext({ timezoneId: 'Asia/Kolkata' });
const op = await octx.newPage(); watch(op);
await op.goto(base + '?region=latam');
await op.waitForFunction(() => document.querySelectorAll('.slide').length >= 11);
ok(await op.evaluate(() => document.documentElement.dataset.region) === 'latam' && (await op.inputValue('#gname')) === groupsFor('latam').goa.group, '?region=latam overrides the time zone (for testing and sharing)');
await octx.close();

await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]);
server.closeAllConnections?.();
server.close();
ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
