// Instagram Reels (MP4, 1080x1920, AAC sound) from the sample groups, made by the site's own video code
// (title screen, cards, end frame, generated music). Run: npm run reels. Needs ffmpeg for the final encode.
// Output: marketing/instagram/reels/<id>.mp4
import { createRequire } from 'node:module';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = fileURLToPath(new URL('../marketing/instagram/reels/', import.meta.url));

// Same groups and cards as the carousels (tools/render-carousels.mjs), plus every Hostel player card.
export const REELS = [
  { id: '1-hostel', group: 'hostel', cards: ['talker', 'ghost', 'night', 'words', 'likely', 'player-1'] },
  { id: '2-family', group: 'family', cards: ['talker', 'ghost', 'night', 'emoji', 'evidence', 'poster'] },
  { id: '3-goa', group: 'goa', cards: ['intro', 'ghost', 'likely', 'bigday', 'receipt', 'report'] },
  { id: '4-hostel-players', group: 'hostel', cards: ['player-1', 'player-2', 'player-3', 'player-4', 'player-5', 'player-6', 'player-7'] },
];

const server = await serve(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, bypassCSP: true });
await page.goto(base + 'index.html');
await page.evaluate(() => document.fonts.ready);
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const r of REELS) {
  const b64 = await page.evaluate(async r => {
    const { makeChat, groupsFor } = await import('./js/sample.js');
    const { parse } = await import('./js/parser.js');
    const { analyze } = await import('./js/analyze.js');
    const C = await import('./js/cards.js');
    const { makeVideo } = await import('./js/video.js');
    const { SITE } = await import('./js/config.js');
    const G = groupsFor('in'), year = new Date().getFullYear();
    const S = analyze(parse(makeChat(G[r.group], year)), year);
    const o = { group: G[r.group].group, host: SITE.display, me: '' };
    const all = [...C.buildCards(S, o), ...C.buildPlayers(S, o), C.buildReport(S, o), C.buildPoster(S, o), C.buildReceipt(S, o), C.buildLabel(S, o)];
    const cards = r.cards.map(k => all.find(c => c.key === k) || (() => { throw new Error(`${r.group} has no card ${k}`); })());
    const v = await makeVideo(cards, { host: SITE.display, brand: SITE.name, tag: SITE.instagram, music: true, seed: G[r.group].group,
      intro: { group: G[r.group].group, label: S.label, total: S.total, people: S.people.length, joke: 'A made-up group. Very real energy.' } });
    const buf = new Uint8Array(await v.blob.arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { data: btoa(s), ext: v.ext };
  }, r);
  const raw = `${OUT}${r.id}.raw.${b64.ext}`;
  await writeFile(raw, Buffer.from(b64.data, 'base64'));
  // Instagram's recommended format: 1080x1920 H.264 with AAC sound, fast start.
  const ff = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow',
    '-crf', '24', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', `${OUT}${r.id}.mp4`]);
  if (ff.status !== 0) throw new Error(`ffmpeg failed for ${r.id}: ${ff.stderr}`);
  await rm(raw);
  console.log(`${r.id}.mp4`);
}
await browser.close();
server.close();
