// Cross-browser journeys: the whole workflow, every button, on a laptop (Chrome, Firefox, Safari's
// WebKit), an Android phone (Chrome) and an iPhone (WebKit). Each journey presses every control a
// visitor can reach and checks what it does.
// Usage: npm run journeys            (all five)
//        npm run journeys -- android (only the journeys whose name contains "android")
import { createRequire } from 'node:module';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { serve } from '../tools/serve.mjs';
import { makeChat, GROUPS } from '../../public/js/sample.js';

const require = createRequire(import.meta.url);
const { chromium, firefox, webkit, devices } = require('playwright');
const OUT = fileURLToPath(new URL('./out/journeys/', import.meta.url));
await mkdir(OUT, { recursive: true });
let fails = 0;
const ok = (who, cond, msg) => { if (!cond) { fails++; console.error(`FAIL [${who}]`, msg); } else console.log(`ok [${who}] -`, msg); };

// The chat: a "with media" style zip, as WhatsApp makes it.
const mod = { exports: {} };
new Function('module', 'exports', await readFile(new URL('../../public/vendor/fflate-0.8.2.min.js', import.meta.url), 'utf8'))(mod, mod.exports);
const { zipSync, strToU8 } = mod.exports;
const zipPath = OUT + 'WhatsApp Chat - Hostel 4B.zip';
await writeFile(zipPath, zipSync({ '_chat.txt': strToU8(makeChat(GROUPS.hostel, new Date().getFullYear())) }));
const MEMBERS = GROUPS.hostel.members.map(m => m.n.split(' ')[0]);

const JOURNEYS = [
  { name: 'laptop-chrome', engine: chromium, ctx: { viewport: { width: 1440, height: 900 } }, tab: 'pc', video: true },
  { name: 'laptop-firefox', engine: firefox, ctx: { viewport: { width: 1440, height: 900 } }, tab: 'pc', video: true },
  { name: 'laptop-safari', engine: webkit, ctx: { viewport: { width: 1440, height: 900 } }, tab: 'pc', video: true },
  { name: 'android-chrome', engine: chromium, ctx: { ...devices['Pixel 7'] }, tab: 'and', android: true, video: true },
  { name: 'iphone-safari', engine: webkit, ctx: { ...devices['iPhone 15'] }, tab: 'ios', video: true },
];
const only = process.argv[2];

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;

for (const J of JOURNEYS.filter(j => !only || j.name.includes(only))) {
  const who = J.name;
  const browser = await J.engine.launch();
  const ctx = await browser.newContext({ ...J.ctx, acceptDownloads: true });
  if (J.engine === chromium) await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await ctx.newPage();
  const errors = [];
  // Not ours: a harmless browser notice, and the test build of WebKit can't play H.264 in the preview.
  const NOISE = /ResizeObserver loop|iconName = [\w-]+-placard/;
  page.on('pageerror', e => { if (!NOISE.test(e.message)) errors.push(e.message); });
  page.on('requestfailed', r => { if (!/\/(log|_)/.test(r.url())) console.log(`  [${who}] request failed: ${r.url().slice(0, 90)} ${r.failure()?.errorText}`); });
  page.on('console', m => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text()); });
  const $ = s => page.locator(s);
  const has = (id, c) => $('#' + id).evaluate((e, c) => e.classList.contains(c), c);
  const tap = async s => { await $(s).scrollIntoViewIfNeeded(); await $(s).click(); };
  // A download, or (where the browser can't download) the "ready" dialog with a preview.
  let lastPath = null;
  const saved = async (s, timeout = 60000) => {
    const dl = page.waitForEvent('download', { timeout }).then(async d => { lastPath = OUT + who + '-' + d.suggestedFilename(); await d.saveAs(lastPath); return d.suggestedFilename(); }).catch(() => null);
    await tap(s);
    const r = await Promise.race([dl, $('#mdownload').waitFor({ timeout }).then(() => 'dialog').catch(() => null)]);
    if (r === 'dialog') await $('#mdone').click();
    return r;
  };
  try {
    await page.goto(base);
    await page.waitForFunction(() => document.querySelectorAll('.slide').length >= 11);
    await page.waitForTimeout(500);

    // Landing
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(who, overflow <= 0, `no sideways scroll (${overflow}px)`);
    ok(who, await $('.promise').isVisible() && (await $('.promise').innerText()).includes('never leaves your device'), 'the privacy promise shows in the hero');
    ok(who, await $('#t-' + J.tab).getAttribute('aria-pressed') === 'true', `export steps open on the ${J.tab} tab for this device`);
    await page.screenshot({ path: OUT + who + '-top.png' });

    // Example strip: a scroll track shows where you are (and reaches the end on the last example);
    // laptops also get Back/More, which wraps round to the start at the end.
    const sx = () => $('#strip').evaluate(e => e.scrollLeft);
    const thumbAt = () => page.evaluate(() => { const t = document.getElementById('strip-track').getBoundingClientRect(), h = document.getElementById('strip-thumb').getBoundingClientRect(); return { l: h.left - t.left, r: t.right - h.right }; });
    await $('#strip').scrollIntoViewIfNeeded();
    ok(who, (await thumbAt()).l < 2, 'example strip: the scroll track starts at the left');
    await $('#strip').evaluate(e => e.scrollTo({ left: e.scrollWidth })); await page.waitForTimeout(600);
    ok(who, (await thumbAt()).r < 2, 'example strip: at the last example the track reaches the right end');
    const box = await $('#strip-track').boundingBox();
    if (J.ctx.hasTouch) await page.touchscreen.tap(box.x + 4, box.y + 4); else await page.mouse.click(box.x + 4, box.y + 4);
    await page.waitForTimeout(600);
    ok(who, (await sx()) < 10, 'example strip: tapping the start of the track goes back to the first example');
    if (await $('#strip-next').isVisible()) {
      ok(who, !J.ctx.hasTouch, 'Back/More only show where there is no touch screen');
      await tap('#strip-next'); await page.waitForTimeout(700);
      const after = await sx();
      await tap('#strip-prev'); await page.waitForTimeout(700);
      ok(who, after > 0 && (await sx()) < after, 'example strip: More scrolls on, Back scrolls back');
      for (let i = 0; i < 12 && (await $('#strip-next').innerText()) === 'More'; i++) { await tap('#strip-next'); await page.waitForTimeout(1000); }
      ok(who, (await $('#strip-next').innerText()) === 'Start again', 'at the last example, More becomes "Start again"');
      await tap('#strip-next'); await page.waitForFunction(() => document.getElementById('strip').scrollLeft < 30, null, { timeout: 4000 }).catch(() => {});
      ok(who, (await sx()) < 30, '"Start again" goes back to the first example');
    } else ok(who, !!J.ctx.hasTouch, 'phones swipe the strip, with the track instead of Back/More');

    // Hero "Make your cards" goes to the steps
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await tap('#hero-cta'); await page.waitForTimeout(900);
    ok(who, await $('#make').evaluate(e => e.getBoundingClientRect().top < innerHeight), '"Make your cards" goes to the steps');

    // Step 1: every export tab, then Done
    for (const [t, s] of [['ios', '#steps-ios'], ['and', '#steps-and'], ['pc', '#steps-pc']]) {
      await tap('#t-' + t);
      ok(who, await $(s).isVisible() && await $('#t-' + t).getAttribute('aria-pressed') === 'true', `export tab ${t} shows its steps`);
    }
    await tap('#t-and');
    ok(who, /Install and create shortcut[\s\S]*not Create shortcut[\s\S]*Export chat[\s\S]*tap BakaitiWrapped[\s\S]*No BakaitiWrapped in the share menu\? Do step 1 first/.test(await $('#steps-and').innerText()), 'the Android tab starts with installing it (Install, not a shortcut), then the share menu, and what to do if BakaitiWrapped is missing there');
    await tap('#t-pc');
    ok(who, /Windows[\s\S]*Mac[\s\S]*Export chat[\s\S]*Message yourself/.test(await $('#steps-pc').innerText()), 'the Computer tab shows the Windows, Web and Mac steps, and how to move the file from a phone');
    for (const [t, s] of [['ios', '#steps-ios'], ['and', '#steps-and']]) {
      await tap('#t-pc'); await tap(`#steps-pc [data-tab="${t}"]`);
      ok(who, await $(s).isVisible() && await $('#steps-pc').isHidden(), `the Computer tab's ${t} link opens the phone steps when the computer can't export`);
    }
    ok(who, await has('step1', 'current') && !(await has('drop', 'current')), 'step 1 is the step to do now on arrival');
    const badge = await $('#step1').evaluate(e => getComputedStyle(e, '::before').content);
    ok(who, /Do this now/i.test(badge), 'the current step wears the "Do this now" badge');
    await tap('#step1done'); await page.waitForTimeout(300);
    ok(who, await has('step1', 'done') && await has('drop', 'current'), '"Done, I have my chat file" ticks step 1 and lights up step 2');

    // The sample player: next, back, close
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await tap('#hero-sample');
    await $('#player:not([hidden])').waitFor();
    const doneSegs = () => $('#psegs i.done').count();
    await $('#ptapr').click(); await $('#ptapr').click(); await page.waitForTimeout(200);
    const fwd = await doneSegs();
    await $('#ptapl').click(); await page.waitForTimeout(200);
    ok(who, fwd >= 2 && (await doneSegs()) === fwd - 1, `player: tap right goes on (${fwd}), tap left goes back`);
    ok(who, await $('#pclose svg').isVisible(), 'player close button shows its cross (an icon, not a font character)');
    await $('#pclose').click();
    ok(who, await $('#player').isHidden(), 'player closes with the close button');

    // Step 2: choose the file
    await $('#file').setInputFiles(zipPath);
    await page.waitForFunction(() => !document.getElementById('step3').classList.contains('locked'), null, { timeout: 20000 });
    await page.waitForTimeout(600);
    ok(who, await has('step3', 'current') && await has('drop', 'done') && await has('step4', 'waiting'), 'after the upload: step 2 ticked, step 3 now, step 4 waits');
    ok(who, (await $('#me option').count()) === MEMBERS.length + 1 && (await page.inputValue('#gname')) === 'Hostel 4B', 'names and group name come from the chat');
    ok(who, (await $('#filebtn').innerText()).includes('different'), 'the file button offers to choose a different chat');

    // Saving from the player before step 3 asks the quick check, and "Go to step 3" goes there
    await tap('#play');
    await $('#player:not([hidden])').waitFor();
    await $('#pshare').isVisible() ? await $('#pshare').click() : await $('#psave').click();
    await $('#modal:not([hidden])').waitFor();
    ok(who, (await $('#mtitle').innerText()).includes('quick check') && await $('#player').isHidden(), 'sharing from the player before step 3 closes it and asks the quick check');
    await page.getByRole('button', { name: 'Go to step 3' }).click(); await page.waitForTimeout(800);
    ok(who, await $('#modal').isHidden() && await page.evaluate(() => document.activeElement.id) === 'me', '"Go to step 3" closes the check and puts you on "Which one is you?"');

    // Step 3: every choice
    await page.selectOption('#me', MEMBERS[3]);
    ok(who, (await $('.slide').nth(1).innerText()).includes(`${MEMBERS[3]}, you were`), 'picking your name adds your own card');
    await $('#gname').fill('Room 12'); await $('#gname').dispatchEvent('input'); await page.waitForTimeout(500);
    ok(who, (await $('.slide').first().innerText()).includes('Room 12'), 'renaming the group changes the cards');
    await $('#gname').fill('Hostel 4B'); await $('#gname').dispatchEvent('input');
    await tap('#r-all');
    ok(who, await $('#r-all').getAttribute('aria-pressed') === 'true' && await $('#r-year').getAttribute('aria-pressed') === 'false', 'All time switches the date range');
    await tap('#r-year');
    ok(who, await $('#r-year').getAttribute('aria-pressed') === 'true', 'the year switches it back');
    const plain = await $('#scroller').innerText();
    await tap('#blur'); await page.waitForTimeout(400);
    const hidden = await $('#scroller').innerText();
    ok(who, plain !== hidden && MEMBERS.filter(n => hidden.includes(n)).length < MEMBERS.filter(n => plain.includes(n)).length, 'Hide names takes the names off the cards');
    await tap('#blur'); await page.waitForTimeout(400);
    await tap('#step3done'); await page.waitForTimeout(500);
    ok(who, await has('step3', 'done') && await has('step4', 'current'), '"Done, show my cards" ticks step 3 and lights up step 4');

    // Step 4: card navigation
    const count = () => $('#count').innerText();
    const settle = v => page.waitForFunction(v => document.getElementById('count').textContent !== v, v, { timeout: 3000 }).catch(() => {});
    const c0 = await count();
    await tap('#next'); await settle(c0); await page.waitForTimeout(80);
    const c1 = await count();
    await tap('#prev'); await settle(c1); await page.waitForTimeout(400);
    const c2 = await count();
    ok(who, c0 !== c1 && c2 === c0, `Next and Back move between cards (${c0} → ${c1} → ${c2})`);

    // Every style
    for (const [st, sel] of [['players', '.pc'], ['poster', '.poster'], ['report', '.report'], ['receipt', '.receipt'], ['label', '.label'], ['stories', '.slide']]) {
      await tap(`[data-style="${st}"]`); await page.waitForTimeout(300);
      ok(who, (await $(`.slide ${st === 'stories' ? '' : sel}`.trim()).count()) > 0 && await $(`[data-style="${st}"]`).getAttribute('aria-pressed') === 'true', `style "${st}" shows its cards`);
    }

    ok(who, (await $('.slide').first().innerText()).includes('by @codewithevilxd'), 'cards carry "by @codewithevilxd" in the footer');
    // Save, Save all (Share opens the system share sheet, which a test browser can't show: covered on the simulator)
    const one = await saved('#save');
    ok(who, !!one, `Save this card works (${one})`);
    if (one && one.endsWith('.png')) { // a real 1080x1920 card, not an unstyled page (the old Firefox bug)
      const png = await readFile(lastPath);
      const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
      ok(who, w === 1080 && h === 1920, `the saved card is a 1080x1920 image (${w}x${h})`);
    }
    const st = await $('#sstatus').innerText();
    if (/^Saved/.test(st)) ok(who, st.includes('Saved'), 'after saving, status updates');
    // Where the browser can share files, Save all opens the share sheet (which a test browser can't
    // show), so check the sheet would get every card; elsewhere it downloads a zip.
    const shares = await page.evaluate(() => { try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } });
    if (shares) {
      await page.evaluate(() => { navigator.share = async d => { window.__shared = d.files.length; }; });
      await tap('#saveall');
      await page.waitForFunction(() => window.__shared, null, { timeout: 90000 }).catch(() => {});
      const n = await page.evaluate(() => window.__shared);
      ok(who, n === +(await $('#count').innerText()).split('/')[1], `Share all hands every card to the share sheet (${n})`);
    } else {
      const all = await saved('#saveall', 90000);
      ok(who, !!all, `Save all works (${all})`);
    }
    await page.screenshot({ path: OUT + who + '-cards.png' });

    // Copy recap: copied, or shown to copy by hand where the clipboard is blocked
    await tap('#copy'); await page.waitForTimeout(500);
    const copied = (await $('#sstatus').innerText()).includes('copied');
    const manual = await $('#modal:not([hidden]) textarea').count();
    ok(who, copied || manual === 1, `Copy recap text works (${copied ? 'copied' : 'shown to copy by hand'})`);
    if (manual) { await page.keyboard.press('Escape'); ok(who, await $('#modal').isHidden(), 'Escape closes the copy dialog'); }

    // Music toggle and video: the video must finish or say it can't, never hang
    if (await $('#video').isVisible()) {
      await tap('#music'); ok(who, !(await $('#music').isChecked()), 'Music in the video can be turned off');
      await tap('#music');
      await tap('#video');
      const t0 = Date.now();
      const outcome = await Promise.race([
        $('#mdownload').waitFor({ timeout: 150000 }).then(() => 'ready'),
        page.waitForFunction(() => /Could not make a video/.test(document.getElementById('sstatus').textContent), null, { timeout: 150000 }).then(() => 'unsupported'),
      ]).catch(() => 'hung');
      ok(who, outcome !== 'hung', `Make video finishes (${outcome}, ${Math.round((Date.now() - t0) / 1000)} s)`);
      if (outcome === 'ready') {
        ok(who, (await $('.ready').isVisible()), 'the video is ready with preview and download');
        const dl = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), $('#mdownload').click()]).then(r => r[0]);
        const f = dl && dl.suggestedFilename();
        ok(who, /\.(mp4|webm)$/.test(f || ''), `the video downloads (${f})`);
        if (dl) try { // the file knows its own length (MediaRecorder's WebM doesn't, unless we add it)
          const path = OUT + `${who}-${f}`;
          await dl.saveAs(path);
          const secs = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf8' }).trim());
          ok(who, secs > 15 && secs < 40, `the video has its length (${secs.toFixed ? secs.toFixed(1) : secs} s)`);
          const audio = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name,channels', '-of', 'csv=p=0', path], { encoding: 'utf8' }).trim();
          ok(who, /^(aac|opus|vorbis),2$/.test(audio), `the video's music track reads (${audio || 'none'})`);
          const st = spawnSync('ffmpeg', ['-hide_banner', '-i', path, '-vn', '-af', 'astats', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '';
          const zcr = +(st.match(/Zero crossings rate: ([\d.]+)/) || [])[1], rms = +(st.match(/RMS level dB: (-?[\d.]+)/) || [])[1];
          ok(who, zcr < .15 && rms < -3, `the music decodes as music, not noise (zero crossings ${zcr}, ${rms} dB)`);
          // Android shows the biggest of the first 20 keyframes as the thumbnail: it must be the title screen.
          if (path.endsWith('.mp4')) {
            const keys = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=size,flags', '-of', 'csv=p=0', path], { encoding: 'utf8' })
              .trim().split('\n').map(l => l.split(',')).filter(([, fl]) => fl && fl.includes('K')).map(([n]) => +n).slice(0, 20);
            const msg = `the title screen is the keyframe Android picks as the thumbnail (${keys.length} keyframe(s): ${keys.slice(0, 4).join(', ')} bytes)`;
            // Firefox's encoder adds keyframes of its own (about one a second) and a page can't stop it.
            if (/firefox/.test(who)) console.log(`  [${who}] note: ${keys[0] === Math.max(...keys) ? '' : 'not '}${msg}`);
            else ok(who, keys.length > 0 && keys[0] === Math.max(...keys), msg);
          }
        } catch (e) { if (e.code !== 'ENOENT') ok(who, false, 'ffprobe could not read the video: ' + e.message); }
        if (f && f.endsWith('.webm')) ok(who, /WebM[\s\S]*Chrome/.test(await $('.ready').innerText()), 'a WebM video comes with a note that WhatsApp may not take it, and to use Chrome');
        if (await $('#mdone').isVisible()) await $('#mdone').click();
      }
    } else console.log(`  [${who}] video not offered in this browser`);

    // Android only: "Add to phone" (the share-menu shortcut) appears and works
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt');
      e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await page.waitForTimeout(200);
    const tip = await $('#installtip').isVisible();
    if (J.android) {
      ok(who, tip, 'Android: "Add to phone" shows after an upload');
      ok(who, await $('#install-now').isVisible() && (await $('#and-how').innerText()).includes('tap Install now'), 'Android: step 1 leads with the Install now button');
      await tap('#install'); await page.waitForTimeout(300);
      ok(who, await $('#installtip').isHidden() && (await $('#sstatus').innerText()).includes('share menu'), 'Android: after adding, it explains the WhatsApp share menu');
      ok(who, await $('#install-now').isHidden() && (await $('#and-how').innerText()).includes('done'), 'Android: once installed, step 1 says it is done');
    } else ok(who, !tip && await $('#install-now').isHidden(), 'no "Add to phone" outside Android (it only helps there)');

    // The floating "Make your cards" button shows lower down the page
    await page.evaluate(() => document.getElementById('privacy').scrollIntoView({ behavior: 'instant', block: 'center' }));
    await page.waitForTimeout(500);
    ok(who, !(await has('dock', 'away')), 'the floating "Make your cards" button shows away from the steps');

    ok(who, errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));

    // Offline (last: going offline makes the browser log the failed network request it falls back from)
    if (J.engine !== firefox) { // Playwright's Firefox does not run service workers offline reliably
      await page.goto(base);
      await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready);
      await page.reload();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
      await ctx.setOffline(true);
      await page.reload().catch(() => {});
      ok(who, await $('h1').isVisible().catch(() => false), 'the page loads offline');
      await ctx.setOffline(false);
    }
  } catch (e) {
    ok(who, false, 'journey stopped: ' + e.message.split('\n')[0]);
    await page.screenshot({ path: OUT + who + '-stopped.png' }).catch(() => {});
  }
  await browser.close();
}
server.close();
console.log(fails ? `\n${fails} check(s) failed` : '\nall journeys passed');
process.exitCode = fails ? 1 : 0;
