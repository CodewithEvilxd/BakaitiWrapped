import { SITE } from './config.js';
import { parse, groupNameFromFile } from './parser.js';
import { analyze, fmt } from './analyze.js';
import { buildCards, buildReceipt, buildLabel, buildPlayers, buildReport, buildPoster, buildNews, buildMixtape, buildBoarding, recap } from './cards.js';
import { makeChat, groupsFor } from './sample.js';
import { region } from './region.js';
const GROUPS = groupsFor(region); // sample groups with names from the visitor's region
import { chatFromZip, cardToBlob, zipFiles, canShareFiles, shareFiles, saveFile, loadScript } from './exporter.js';
import { canVideo, likelyMp4 } from './video.js';
import { VIDEO_CARDS } from './highlights.js';
import { PLACES, VIEW, ICONS, placeGroup, pinCards } from './places.js';
import { symbiote } from './symbiote.js';

const $ = id => document.getElementById(id);
const YEAR = new Date().getFullYear();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const videoOK = canVideo();
const ICON = {
  pic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/></svg>',
};
// Anonymous usage counts (see functions/api/count.js): only the event name and two coarse labels, the
// kind of phone and the browser, are sent, to this site, never anything about the chat or its people.
// The labels are worked out here from the browser's name; the name itself is never sent. A visit counts once per page load. Nothing done with
// the sample chat counts, and saving or sharing cards counts once per chat however many are saved.
// sample (Watch a sample, or a globe pin's Watch their awards, tapped) and leave (a button to get out of Instagram's or Facebook's browser tapped)
// count once per page load, to show where people from those apps stop.
const COUNTED = { visit: 'visit', open: 'open', share: 'cards', save: 'cards', save_all: 'cards', video: 'video', video_saved: 'video_saved', sample: 'sample', leave: 'leave' };
const ONCE = new Set();
const UA = navigator.userAgent;
const DEVICE = /Android/i.test(UA) ? 'android' : /iPhone|iPod/.test(UA) ? 'iphone' : matchMedia('(pointer: fine)').matches ? 'laptop' : 'other';
const BROWSER = /Instagram/.test(UA) ? 'instagram' : /FBAN|FBAV|FB_IAB/.test(UA) ? 'facebook' : /SamsungBrowser/.test(UA) ? 'samsung'
  : /Firefox|FxiOS/.test(UA) ? 'firefox' : /Edg|OPR|Opera/.test(UA) ? 'other' : /Chrome|CriOS/.test(UA) ? 'chrome' : /Safari/.test(UA) ? 'safari' : 'other';
let countedCards = false;
const track = name => {
  const ev = COUNTED[name];
  if (!ev || (state.sample && !['visit', 'sample', 'leave'].includes(ev)) || navigator.onLine === false) return;
  if (ev === 'cards') { if (countedCards) return; countedCards = true; }
  if (ev === 'sample' || ev === 'leave') { if (ONCE.has(ev)) return; ONCE.add(ev); }
  try { navigator.sendBeacon('/api/count', `${ev} ${DEVICE} ${BROWSER}`); } catch { /* counting must never get in the way */ }
};

const state = { all: [], group: '', useYear: true, blur: false, sample: true, style: 'stories', me: '', step3Done: false };
let S = null, CARDS = [], cur = 0;
const blobs = new Map();

document.querySelectorAll('.yr').forEach(e => { e.textContent = YEAR; });
$('r-year').textContent = YEAR;

/* ---------- inline viewer ---------- */
const sc = $('scroller');
function render(keepIndex) {
  S = analyze(state.all, state.useYear ? YEAR : null);
  if (state.useYear && S.total < 30 && state.all.length >= 30) {
    state.useYear = false; setRange();
    S = analyze(state.all, null);
    status(`Not much from ${YEAR} in this chat, so these cards cover all time.`);
  }
  fillMe();
  const opts = { group: state.group || 'Our group', blur: state.blur, host: SITE.display, me: state.me };
  const build = { stories: buildCards, players: buildPlayers, report: (s, o) => [buildReport(s, o)], poster: (s, o) => [buildPoster(s, o)], receipt: (s, o) => [buildReceipt(s, o)], label: (s, o) => [buildLabel(s, o)], news: (s, o) => [buildNews(s, o)], mixtape: (s, o) => [buildMixtape(s, o)], boarding: (s, o) => [buildBoarding(s, o)] };
  CARDS = (build[state.style] || buildCards)(S, opts).filter(Boolean);
  sc.innerHTML = CARDS.map((c, i) => `<div class="slide" data-i="${i}"><div class="slot">${c.html}</div></div>`).join('');
  $('segs').innerHTML = CARDS.map(() => '<i><b></b></i>').join('');
  $('saveall').textContent = (shareCapable ? 'Share all ' : 'Save all ') + CARDS.length;
  $('saveall').hidden = CARDS.length < 2;
  $('share').textContent = CARDS.length < 2 ? 'Share image' : 'Share this card';
  $('save').textContent = CARDS.length < 2 ? 'Save image' : 'Save this card';
  // Story and player cards make a video of up to 7 cards; the one-card styles are a picture to save.
  const one = CARDS.length < 2;
  const vidOn = !one && videoOK;
  $('video').hidden = $('pvideo').hidden = $('musicrow').hidden = $('videohint').hidden = $('orpics').hidden = !vidOn;
  // The next step is always the biggest button: the video, or for a one-card style the picture itself.
  const pic = shareCapable ? $('share') : $('save');
  $('share').classList.toggle('primary', !vidOn && pic === $('share'));
  $('save').classList.toggle('primary', !vidOn && pic === $('save'));
  const n = Math.min(CARDS.length, VIDEO_CARDS), secs = Math.round((n + 1) * 2.9 + 1.8);
  const get = (icon, big, small, off) => `<div class="get${off ? ' off' : ''}">${icon}<b>${big}</b><span>${small}</span></div>`;
  const pics = one ? get(ICON.pic, '1 picture', 'of the whole chat')
    : get(ICON.pic, `${CARDS.length} pictures`, state.style === 'players' ? 'one for each member' : 'to save or share');
  const video = !videoOK ? '' : one ? get(ICON.video, 'No video', 'Story or Player cards make one', true)
    : get(ICON.video, `${secs}-sec video`, CARDS.length > n ? `the best ${n} cards` : `all ${n} cards`);
  $('stylenote').innerHTML = pics + video;
  $('videohint').textContent = likelyMp4() ? `A ${secs}-second video, sized for WhatsApp Status, Reels and Stories.`
    : `A ${secs}-second video. This browser makes it as a WebM file, which WhatsApp and Instagram may not accept: for an MP4, open this page in Chrome.`;
  fit();
  go(keepIndex ? Math.min(cur, CARDS.length - 1) : 0, false);
}
// "You are" picker: everyone in the chat, busiest first.
function fillMe() {
  // The hidden sample never fills this: only the names in the visitor's own chat.
  const sel = $('me'), names = state.sample ? [] : (S.people || []).map(p => p.n);
  const sig = names.join('\n');
  if (sel.dataset.sig !== sig) {
    sel.dataset.sig = sig;
    sel.innerHTML = '<option value="">Pick your name to get your own card</option>' + names.map(n => `<option>${n.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</option>`).join('');
  }
  if (state.me && !names.includes(state.me)) state.me = '';
  sel.value = state.me;
}
function fit() { sc.parentElement.style.setProperty('--k', Math.min(1, (sc.clientWidth - 6) / 360).toFixed(4)); }
function mark() {
  [...$('segs').children].forEach((el, i) => el.classList.toggle('on', i <= cur));
  $('count').textContent = `${cur + 1} / ${CARDS.length}`;
  $('prev').disabled = cur === 0;
  $('next').disabled = cur === CARDS.length - 1;
}
// While go() is scrolling, the scroll listener waits for it to land: otherwise a quick Next then
// Back read a halfway position and showed the wrong card. A swipe takes over again after 1 s.
let aim = null;
function go(i, smooth = true) {
  cur = Math.max(0, Math.min(CARDS.length - 1, i));
  aim = { left: cur * sc.clientWidth, at: performance.now() };
  sc.scrollTo({ left: aim.left, behavior: smooth && !reduced ? 'smooth' : 'auto' });
  mark();
}
let scrollT;
sc.addEventListener('scroll', () => {
  clearTimeout(scrollT);
  scrollT = setTimeout(() => {
    if (aim && performance.now() - aim.at < 1000) { if (Math.abs(sc.scrollLeft - aim.left) > 2) return; }
    aim = null;
    const i = Math.round(sc.scrollLeft / Math.max(1, sc.clientWidth)); if (i !== cur) { cur = i; mark(); }
  }, 60);
});
sc.addEventListener('click', e => {
  const r = sc.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
  // Edges step through the cards; the middle opens this card fullscreen.
  if (x < .3) go(cur - 1); else if (x > .7) go(cur + 1); else openPlayer(cur);
});
sc.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') { go(cur + 1); e.preventDefault(); }
  if (e.key === 'ArrowLeft') { go(cur - 1); e.preventDefault(); }
});
$('prev').onclick = () => go(cur - 1);
$('next').onclick = () => go(cur + 1);
const viewerRO = new ResizeObserver(() => { fit(); sc.scrollTo({ left: cur * sc.clientWidth }); });
viewerRO.observe(sc);

/* ---------- fullscreen story player ---------- */
const player = $('player'), pslot = $('pslot'), pstage = $('pstage');
const DURATION = 6000;
let pi = 0, pStart = 0, pElapsed = 0, pPaused = false, pRaf = 0, lastFocus = null, holdT = 0, held = false;
function pFit() {
  const w = pstage.clientWidth - 8, h = pstage.clientHeight - 8;
  player.style.setProperty('--pk', Math.max(.4, Math.min(w / 360, h / 640, 1.6)).toFixed(4));
}
function pShow(i) {
  pi = Math.max(0, Math.min(CARDS.length - 1, i));
  pslot.innerHTML = CARDS[pi].html;
  countUp(pslot);
  [...$('psegs').children].forEach((el, j) => { el.classList.toggle('done', j < pi); el.firstChild.style.width = j < pi ? '100%' : '0'; });
  pElapsed = 0; pStart = performance.now();
  if (!borrowed) go(pi, false); // a globe group leaves your own cards where they were
}
function countUp(root) {
  if (reduced) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count;
    if (!(to > 1)) return;
    const t0 = performance.now() + 150, d = 900 + Math.min(500, to / 8);
    el.textContent = '0';
    const step = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / d));
      el.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
function pTick(now) {
  if (!pPaused) {
    const t = pElapsed + (now - pStart);
    const seg = $('psegs').children[pi];
    if (seg) seg.firstChild.style.width = Math.min(100, t / DURATION * 100) + '%';
    if (t >= DURATION) {
      if (pi < CARDS.length - 1) pShow(pi + 1);
      else { pPause(true); }
    }
  }
  pRaf = requestAnimationFrame(pTick);
}
function pPause(on) {
  if (on === pPaused) return;
  if (on) pElapsed += performance.now() - pStart; else pStart = performance.now();
  pPaused = on;
  player.classList.toggle('paused', on && pi < CARDS.length - 1);
}
function openPlayer(start = 0) {
  if (!CARDS.length) return;
  lastFocus = document.activeElement;
  $('pgroup').textContent = state.group || 'Our group';
  $('psegs').innerHTML = CARDS.map(() => '<i><b></b></i>').join('');
  player.hidden = false;
  document.body.style.overflow = 'hidden';
  pPaused = false; player.classList.remove('paused');
  pFit(); pShow(start);
  if (reduced) pPause(true);
  cancelAnimationFrame(pRaf); pRaf = requestAnimationFrame(pTick);
  $('pclose').focus();
  track('play');
}
function closePlayer() {
  player.hidden = true;
  if (borrowed) { CARDS = borrowed.cards; state.group = borrowed.group; borrowed = null; player.classList.remove('borrowed'); }
  document.body.style.overflow = '';
  cancelAnimationFrame(pRaf);
  if (lastFocus) lastFocus.focus();
}
$('pclose').onclick = closePlayer;
$('ptapl').onclick = () => { if (!held) pShow(pi - 1); };
$('ptapr').onclick = () => { if (!held) { if (pi < CARDS.length - 1) pShow(pi + 1); else pPause(true); } };
let downY = 0;
pstage.addEventListener('pointerdown', e => {
  downY = e.clientY; held = false;
  clearTimeout(holdT);
  holdT = setTimeout(() => { held = true; pPause(true); }, 220);
});
const release = e => {
  clearTimeout(holdT);
  if (e && e.clientY - downY > 110) { closePlayer(); return; }
  if (held) { pPause(false); setTimeout(() => { held = false; }, 50); }
};
pstage.addEventListener('pointerup', release);
pstage.addEventListener('pointercancel', () => release());
pstage.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('keydown', e => {
  if (!player.hidden) {
    if (e.key === 'Escape') closePlayer();
    else if (e.key === 'ArrowRight') pShow(pi + 1);
    else if (e.key === 'ArrowLeft') pShow(pi - 1);
    else if (e.key === ' ') { pPause(!pPaused); e.preventDefault(); }
    else if (e.key === 'Tab') { // keep focus inside the player
      const f = [...player.querySelectorAll('button')].filter(b => !b.hidden);
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); }
    }
    return;
  }
  if (e.key === 'Escape' && !$('modal').hidden) closeModal();
});
const playerRO = new ResizeObserver(pFit);
playerRO.observe(pstage);
// Sound only plays while the page is on screen: leaving the tab or the app pauses the player and any
// video preview, and nothing starts again until the person taps play.
const hush = () => { if (!player.hidden) pPause(true); document.querySelectorAll('video').forEach(v => v.pause()); };
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
addEventListener('pagehide', hush);
$('play').onclick = () => openPlayer(cur);
$('hero-sample').onclick = () => { track('sample'); if (!state.sample) loadSample(); openPlayer(0); };

/* ---------- globe of made-up example groups ---------- */
// A pin's group is built on the phone like the sample, the first time it's tapped. Watching it borrows the
// player: your own cards (or the sample) are put back untouched when it closes, and nothing is counted
// but the one "sample" word that Watch a sample also sends.
let borrowed = null, pinNow = null, globe = null;
const pinCache = new Map();
function pinGroup(p) {
  if (!pinCache.has(p.id)) {
    const g = placeGroup(p, region), PS = analyze(parse(makeChat(g, YEAR)), YEAR);
    pinCache.set(p.id, { g, S: PS, cards: pinCards(PS, { group: g.group, host: SITE.display }) });
  }
  return pinCache.get(p.id);
}
function pinShow(id, tapped = false) {
  const p = PLACES.find(q => q.id === id);
  if (!p) return;
  const { g, S: PS, cards } = pinGroup(p);
  pinNow = p;
  $('gl-card').innerHTML = (cards.find(c => c.key === p.card) || cards[0]).html;
  $('gl-place').textContent = p.place;
  $('gl-group').textContent = g.group;
  $('gl-meta').textContent = `${PS.people.length} people · ${fmt(PS.total)} messages in ${YEAR}`;
  $('gl-panel').hidden = false;
  // Phones: the card sits under the globe, so bring it into view after a tap (only as far as needed).
  if (tapped && matchMedia('(max-width: 900px)').matches) $('gl-panel').scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
}
$('gl-watch').onclick = () => {
  if (!pinNow) return;
  track('sample');
  const { g, cards } = pinGroup(pinNow);
  if (!borrowed) borrowed = { cards: CARDS, group: state.group };
  CARDS = cards; state.group = g.group;
  player.classList.add('borrowed');
  openPlayer(0);
};
$('pmake').onclick = () => { closePlayer(); $('make').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); };
// The globe's code and land map load only when the section is close to the screen.
new IntersectionObserver(async ([e], obs) => {
  if (!e.isIntersecting || globe) return;
  obs.disconnect();
  const { makeGlobe } = await import('./globe.js');
  const pins = PLACES.map(p => { const g = placeGroup(p, region); return { id: p.id, lat: p.lat, lon: p.lon, label: p.place, name: g.group, icon: ICONS[p.kind] }; });
  globe = makeGlobe($('gl-stage'), { pins, view: VIEW[region] || VIEW.in, onPick: id => pinShow(id, true) });
  const first = PLACES.find(p => p.region === region && p.kind === 'goa') || PLACES[0];
  globe.select(first.id); pinShow(first.id);
}, { rootMargin: '600px 0px' }).observe($('globe'));

/* ---------- loading a chat ---------- */
const status = (t, err) => { $('status').textContent = t; $('status').classList.toggle('err', !!err); };
const sstatus = t => { $('sstatus').textContent = t; };
function setRange() { $('r-year').setAttribute('aria-pressed', state.useYear); $('r-all').setAttribute('aria-pressed', !state.useYear); }

async function reveal(msgs) {
  const L = $('loader'), M = $('lmsg'), F = $('lfill');
  const people = new Set(msgs.map(m => m.who)).size;
  const lines = ['Unlocking your export…', `Scanning ${fmt(msgs.length)} messages…`, `Profiling ${people} group members…`, 'Spotting the 3 AM regulars…', 'Judging emoji habits…', 'Engraving the BakaitiWrapped trophies…'];
  L.hidden = false;
  // Card names are sized by measuring the card font, so make sure it has loaded first.
  const fonts = document.fonts ? Promise.all(['800 40px Unbounded', '700 14px Figtree'].map(f => document.fonts.load(f))).catch(() => {}) : null;
  for (let i = 0; i < lines.length; i++) {
    M.textContent = lines[i];
    F.style.width = ((i + 1) / lines.length * 100) + '%';
    await sleep(reduced ? 120 : 420);
  }
  await fonts;
  L.hidden = true;
}

// A file that can't be used: says what went wrong in a dialog, and leaves the page ready for the next file.
const HOW = 'In WhatsApp, open the group, tap Export chat, then Without media. The file it makes is a .zip or .txt whose name starts with "WhatsApp Chat".';
class FileProblem extends Error {
  constructor(title, body) { super(title); this.title = title; this.body = body; }
}
function fileProblem(e, name) {
  const p = e instanceof FileProblem ? e
    : new FileProblem("We couldn't open that file", `Something went wrong reading ${name ? `"${name}"` : 'that file'}. Try exporting the chat from WhatsApp again. ${HOW}`);
  $('loader').hidden = true;
  status(p.title + '. Choose another file to try again.', true);
  const body = document.createElement('p'); body.textContent = p.body;
  modal(p.title, body, [
    { label: 'Choose another file', id: 'm-another', run: () => $('file').click() },
    { label: 'How to export', alt: true, run: () => { $('step1').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); } },
  ]);
}
let reading = false;
async function readFile(file) {
  if (reading) return;
  reading = true;
  status('Reading ' + file.name + '…');
  try {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    const zip = head[0] === 0x50 && head[1] === 0x4b;
    // Even a 40,000-message export is a few MB of text: anything far bigger is a video or photo.
    if (!zip && file.size > 100e6) throw new FileProblem("That file isn't a WhatsApp chat", `"${file.name}" is too big to be a chat. ${HOW}`);
    let text;
    try { text = zip ? await chatFromZip(file) : await file.text(); }
    catch (e) { throw /No chat text/.test(e && e.message) ? new FileProblem('No chat inside that zip', `"${file.name}" has no chat text in it. ${HOW}`) : e; }
    await useText(text, groupNameFromFile(file.name), file.name);
  } catch (e) {
    fileProblem(e, file.name);
  } finally {
    reading = false;
  }
}
async function useText(text, name, fileName = '') {
  const msgs = parse(text);
  const what = fileName ? `"${fileName}"` : 'That text';
  if (!msgs.length) throw new FileProblem("That file isn't a WhatsApp chat", `${what} has no WhatsApp messages in it. ${HOW}`);
  if (msgs.length < 10) throw new FileProblem('That chat is too short', `${what} has only ${msgs.length} message${msgs.length === 1 ? '' : 's'}. BakaitiWrapped needs at least 10 to hand out awards. Try a busier group, or export it again with all its messages.`);
  await reveal(msgs);
  state.all = msgs; state.sample = false; state.useYear = true; state.me = ''; setRange();
  // A chat with one other person is named after that person: show both first names instead.
  const who = [...new Set(msgs.map(m => m.who))];
  const duo = who.length === 2 && (!name || who.some(w => w === name || w.split(/\s+/)[0] === name.split(/\s+/)[0]));
  state.group = duo ? who.map(w => w.trim().split(/\s+/)[0]).join(' & ') : name || 'Our group';
  $('gname').value = state.group;
  blobs.clear();
  $('srcnote').textContent = '';
  status('');
  render(false);
  // Steps 3 and 4 open only for a real chat, so sample names never show up in "Which one is you?".
  ['step3', 'step4'].forEach(id => $(id).classList.remove('locked'));
  ['step1', 'drop'].forEach(id => { $(id).classList.add('done'); $(id).classList.remove('current'); });
  state.step3Done = false; $('step3').classList.remove('done'); $('step3').classList.add('current');
  $('step4').classList.remove('current'); $('step4').classList.add('waiting');
  $('loaded').hidden = false;
  $('loaded').textContent = `✓ ${state.group}: ${fmt(msgs.length)} messages parsed locally on your device.`;
  $('filebtn').textContent = 'Choose a different chat';
  $('drop-hint').hidden = true;
  installTip();
  if (navigator.vibrate) navigator.vibrate(30);
  countedCards = false; track('open');
  // Land on the choices with the cards and every action right below them, instead of opening
  // a fullscreen player on top that hides them. Fullscreen stays one tap away ("Play fullscreen").
  requestAnimationFrame(() => $('step3').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }));
}

$('file').onchange = e => { const f = e.target.files[0]; if (f) readFile(f); e.target.value = ''; };
const drop = $('drop');
['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drop.classList.add('over'); } }));
['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { if (t === 'drop' || !e.relatedTarget) drop.classList.remove('over'); }));
document.addEventListener('drop', e => {
  const f = e.dataTransfer && e.dataTransfer.files[0];
  if (f) { e.preventDefault(); readFile(f); $('make').scrollIntoView(); }
});
document.addEventListener('paste', e => {
  if (e.target.closest('input,textarea')) return;
  const f = e.clipboardData && e.clipboardData.files[0];
  if (f) { e.preventDefault(); readFile(f); return; }
  const t = e.clipboardData && e.clipboardData.getData('text');
  if (t && t.length > 400) { e.preventDefault(); useText(t, '').catch(err => fileProblem(err)); }
});

/* ---------- export steps, install, QR ---------- */
const TABS = { ios: ['t-ios', 'steps-ios'], and: ['t-and', 'steps-and'], pc: ['t-pc', 'steps-pc'] };
const tab = which => Object.entries(TABS).forEach(([k, [b, list]]) => { $(b).setAttribute('aria-pressed', k === which); $(list).hidden = k !== which; });
Object.keys(TABS).forEach(k => { $(TABS[k][0]).onclick = () => tab(k); });
// "iPhone steps" and "Android steps" links in the Computer tab, for when the computer can't export.
document.querySelectorAll('[data-tab]').forEach(a => { a.onclick = e => { e.preventDefault(); tab(a.dataset.tab); $(TABS[a.dataset.tab][0]).focus(); }; });
const isAndroid = /android/i.test(navigator.userAgent);
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
tab(isAndroid ? 'and' : isIOS ? 'ios' : matchMedia('(pointer: fine)').matches ? 'pc' : 'ios');

// Opened inside Instagram's or Facebook's own browser (the usual way in, from a bio link or a Reel):
// it can't install BakaitiWrapped and may not save the video, so point to the phone's own browser. Read
// from the browser's own name on the device; nothing is sent.
// An Android link that opens this page in another browser: the given app, or the default one.
const intentTo = pkg => `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;${pkg ? `package=${pkg};` : ''}S.browser_fallback_url=${encodeURIComponent(location.href)};end`;
const inApp = /Instagram/.test(navigator.userAgent) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(navigator.userAgent) ? 'Facebook' : '';
if (inApp) {
  // Shown at step 1, not at the top of the page: people first see what they'd get, and only meet the
  // "leave this app" step when they set out to make their own.
  // The WhatsApp button opens WhatsApp with this page's link ready to send to yourself (or the group).
  // A link tapped in WhatsApp opens in the phone's own browser, and WhatsApp is where the export starts.
  // It's an ordinary link the person taps: nothing is sent from this page.
  const msg = encodeURIComponent(`BakaitiWrapped: our WhatsApp group's ${new Date().getFullYear()} awards. Open this, then export the group chat: ${location.origin}/`);
  $('inapp-wa').href = isAndroid
    ? `intent://send?text=${msg}#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=${encodeURIComponent(`https://wa.me/?text=${msg}`)};end`
    : `https://wa.me/?text=${msg}`;
  if (isAndroid) {
    $('inapp-text').innerHTML = `<b>You're in ${inApp}'s browser.</b> It can't install BakaitiWrapped or save your video. Open this page in your phone's browser, or send yourself the link on WhatsApp and tap it there.`;
    // No package named, so Android opens the phone's default browser (Chrome, Samsung Internet, …).
    $('inapp-open').href = intentTo('');
    $('inapp-open').hidden = false;
    $('inapp-or').innerHTML = 'Or tap <b>⋮</b> at the top right, then <b>Open in Chrome</b> (or <b>Open in browser</b>).';
    $('and-how').innerHTML = `: ${inApp}'s browser can't install it, so first open this page in your phone's browser with the button above.`;
  } else {
    $('inapp-text').innerHTML = `<b>You're in ${inApp}'s browser.</b> To save your video, open this page in ${isIOS ? 'Safari' : 'your browser'}, or send yourself the link on WhatsApp and tap it there.`;
    $('inapp-or').innerHTML = `To open it in ${isIOS ? 'Safari' : 'your browser'}: tap <b>${isIOS ? '•••' : '⋮'}</b> at the top right, then <b>Open in external browser</b>${isIOS ? ' (or <b>Open in Safari</b>)' : ''}.`;
  }
  $('inapp-open').onclick = $('inapp-wa').onclick = () => track('leave');
  $('inapp').hidden = false;
}

let installEvt = null;
// Android only: once installed, WhatsApp's share menu lists BakaitiWrapped, so the file step goes away. iPhone gains nothing from it.
const installed = matchMedia('(display-mode: standalone)').matches;
// Already on the home screen: step 1 of the Android steps (installing it) is done.
if (installed) { $('and-add').hidden = true; $('and-alt').hidden = true; }
// Samsung Internet and Firefox only make a home-screen shortcut, which never shows in WhatsApp's
// share menu (tested on an emulator; a real Galaxy may differ, and then beforeinstallprompt fires and
// the Install now step below takes over). So: install from Chrome, or save the file and pick it here.
const altHTML = $('and-alt').innerHTML;
const shortcutOnly = { samsung: 'Samsung Internet', firefox: 'Firefox' }[BROWSER];
if (isAndroid && shortcutOnly && !installed && !inApp) {
  $('and-how').innerHTML = `: ${shortcutOnly} can't put it in WhatsApp's share menu, so open this page in <b>Chrome</b> and install it there.`;
  $('and-chrome').href = intentTo('com.android.chrome');
  $('and-chrome').hidden = false;
  $('and-alt').innerHTML = `<b>Staying in ${shortcutOnly}?</b> Skip step 1, and in step 4 save the export to your phone instead. Then come back here, tap <b>Choose your chat export</b> and look in <b>Recent</b>, <b>Downloads</b> or <b>Drive</b>. Can't find it? Use Chrome: it's the sure way.`;
}
const installTip = () => {
  $('installtip').hidden = !(isAndroid && installEvt && !state.sample);
  $('install-now').hidden = !(isAndroid && installEvt);
  // The browser offers its own install dialog: lead with the button, not the menu.
  if (isAndroid && installEvt) {
    $('and-how').innerHTML = `: tap <b>Install now</b>, then <b>Install</b>. That puts BakaitiWrapped in WhatsApp's share menu.`;
    $('and-chrome').hidden = true; $('and-alt').innerHTML = altHTML;
  }
};
const wasInstalled = () => {
  $('installtip').hidden = $('install-now').hidden = true;
  $('and-how').innerHTML = ': done. BakaitiWrapped is on your phone now.';
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installTip(); });
$('install').onclick = $('install-now').onclick = async () => {
  if (!installEvt) return;
  installEvt.prompt();
  const r = await installEvt.userChoice;
  if (r.outcome === 'accepted') { wasInstalled(); sstatus('Added. Next time, export from WhatsApp and choose BakaitiWrapped in the share menu.'); }
  installEvt = null;
};
window.addEventListener('appinstalled', wasInstalled);

if (matchMedia('(pointer: fine) and (min-width: 981px)').matches) {
  loadScript(new URL('../vendor/qrcode-1.4.4.js', import.meta.url).href, 'qrcode').then(qrcode => {
    const q = qrcode(0, 'M'); q.addData(SITE.url); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    $('qrbox').hidden = false;
  }).catch(() => {});
}

/* ---------- tweaks ---------- */
$('r-year').onclick = () => { state.useYear = true; setRange(); render(true); };
$('r-all').onclick = () => { state.useYear = false; setRange(); render(true); };
$('blur').onchange = e => { state.blur = e.target.checked; render(true); };
document.querySelectorAll('[data-style]').forEach(b => b.addEventListener('click', () => {
  state.style = b.dataset.style;
  document.querySelectorAll('[data-style]').forEach(x => x.setAttribute('aria-pressed', x === b));
  render(false);
  track('style_' + state.style);
}));
$('me').onchange = e => { state.me = e.target.value; render(false); if (state.me && state.style === 'stories') go(1); track('me'); };
let nameT;
$('gname').oninput = e => { clearTimeout(nameT); nameT = setTimeout(() => { state.group = e.target.value.trim() || 'Our group'; render(true); }, 250); };

/* ---------- sharing ---------- */
const shareCapable = !matchMedia('(pointer: fine)').matches && canShareFiles([new File(['x'], 'x.png', { type: 'image/png' })]);
if (shareCapable) { $('share').hidden = false; $('psave').hidden = true; } else { $('pshare').hidden = true; }
const fileName = c => `bakaitiwrapped-${(state.group || 'group').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'group'}-${c.key}.png`;
async function cardFile(c) {
  if (!blobs.has(c.html)) blobs.set(c.html, await cardToBlob(c));
  return new File([blobs.get(c.html)], fileName(c), { type: 'image/png' });
}
// Said after a save or share, the moment people decide to post it.
const tagNote = () => SITE.instagram ? ` Posting it? Tag @${SITE.instagram}.` : '';
const shareText = () => `Our group chat's awards are in. Make yours: ${SITE.url}${SITE.instagram ? ` and tag @${SITE.instagram}` : ''}`;

let onModalClose = null, jobOpen = false;
function closeModal() {
  $('modal').hidden = true;
  $('modal').querySelectorAll('video').forEach(v => v.pause()); // a closed dialog stays silent
  const f = onModalClose; onModalClose = null; jobOpen = false;
  if (f) f();
}
// actions: [{ label, id, alt, keep (stay open), run(button) }]. onClose runs when it closes any other way.
function modal(title, node, actions = [{ label: 'Done' }], onClose = null) {
  onModalClose = null; jobOpen = false;
  document.querySelector('.mbox').classList.remove('zoom');
  $('mtitle').textContent = title;
  const b = $('mbody'); b.innerHTML = ''; if (node) b.appendChild(node);
  const row = $('mbtns'); row.innerHTML = '';
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn' + (a.alt ? ' alt' : ''); btn.textContent = a.label;
    if (a.id) btn.id = a.id;
    btn.onclick = () => { if (!a.keep) { onModalClose = null; closeModal(); } if (a.run) a.run(btn); };
    row.appendChild(btn);
  }
  onModalClose = onClose;
  $('modal').hidden = false;
  if (row.firstChild) row.firstChild.focus();
}
$('modal').addEventListener('click', e => { if (e.target.id === 'modal' && !jobOpen) closeModal(); });

// A long job (the video): progress bar and Cancel, centre stage.
function job(title) {
  const ctl = new AbortController();
  const wrap = document.createElement('div'); wrap.className = 'job';
  const bar = document.createElement('div'); bar.className = 'jbar';
  const fill = document.createElement('i'); bar.appendChild(fill);
  const txt = document.createElement('p'); txt.className = 'small'; txt.textContent = 'Starting…';
  wrap.append(bar, txt);
  modal(title, wrap, [{ label: 'Cancel', alt: true, id: 'mcancel', run: () => ctl.abort() }], () => ctl.abort());
  jobOpen = true;
  return { signal: ctl.signal, set(p, t) { fill.style.width = Math.round(p * 100) + '%'; txt.textContent = t; } };
}

// Tap the image to see it bigger; tap again to go back.
const imgPreview = blob => { const i = new Image(); i.src = URL.createObjectURL(blob); i.alt = 'Your card. Tap to enlarge.'; i.className = 'zoomable'; i.onclick = () => document.querySelector('.mbox').classList.toggle('zoom'); return i; };
const vidPreview = blob => {
  const v = document.createElement('video');
  // '#t=0.01' makes iPhones show the first frame (the title screen) instead of a black box.
  v.src = URL.createObjectURL(blob) + '#t=0.01'; v.preload = 'metadata'; v.controls = true; v.playsInline = true; v.loop = true;
  return v;
};
// Something is made: a preview, Download (always works) and Share (where this device can share files).
function ready(title, files, { preview = null, zipName = 'bakaitiwrapped-cards.zip', kind = 'image', silent = false } = {}) {
  const wrap = document.createElement('div'); wrap.className = 'ready';
  if (preview) wrap.appendChild(preview);
  if (kind === 'video') { // say where it goes, so the next tap is obvious
    const g = document.createElement('p'); g.className = 'next-step';
    g.textContent = files[0].name.endsWith('.webm')
      ? 'This browser can only make a WebM video, which WhatsApp and Instagram may not accept. For an MP4 you can post anywhere, make it in Chrome.'
      : shareCapable ? 'Tap Share and post it to your WhatsApp Status, send it to the group, or post it as a Reel.' : 'Download it, then post it to your WhatsApp Status, send it to the group, or post it as a Reel.';
    if (silent) g.textContent += " This phone couldn't add the music properly, so the video has no sound.";
    wrap.appendChild(g);
  }
  const note = document.createElement('p'); note.className = 'small'; note.setAttribute('role', 'status');
  wrap.appendChild(note);
  if (SITE.instagram) { // posting it is the moment to ask for a tag
    const t = document.createElement('p'); t.className = 'tag-cta';
    t.innerHTML = `Posting it on Instagram? Tag <a href="https://www.instagram.com/${SITE.instagram}" target="_blank" rel="noopener">@${SITE.instagram}</a>`;
    wrap.appendChild(t);
  }
  const download = async () => {
    try {
      const one = files.length === 1;
      const blob = one ? files[0] : await zipFiles(files);
      const r = await saveFile(blob, one ? files[0].name : zipName);
      if (r === 'saved') keep();
      note.textContent = r === 'saved' ? 'Once your browser saves it, find it in Downloads (on iPhone: the Files app, then Downloads).'
        : r === 'cancelled' ? 'Download cancelled.'
        : kind === 'video' ? 'Downloading is blocked here: use the video menu (⋮) to save it.'
        : 'Downloading is blocked here: press and hold the image (phone) or right-click it (computer) to save it.';
    } catch { note.textContent = 'Could not download it. Try again.'; }
  };
  let kept = false; // a finished video counts as saved once, however many times it is shared or downloaded
  const keep = () => { if (kind === 'video' && !kept) { kept = true; track('video_saved'); } };
  const actions = [];
  if (shareCapable && canShareFiles(files)) actions.push({ label: 'Share', id: 'mshare', keep: true, run: async () => {
    const r = await shareFiles(files, shareText());
    if (r === 'shared') { note.textContent = 'Shared.'; keep(); }
    else if (r === 'failed') { note.textContent = "Sharing didn't open on this device, so here's a download instead."; await download(); }
  } });
  actions.push({ label: files.length > 1 ? `Download all ${files.length}` : 'Download', id: 'mdownload', alt: actions.length > 0, keep: true, run: download });
  actions.push({ label: 'Done', id: 'mdone', alt: true });
  modal(title, wrap, actions);
}

async function shareOne(c, out) {
  try {
    out('Making the image…'); const f = await cardFile(c); out('');
    const r = await shareFiles([f], shareText());
    if (r === 'shared') out('Shared.' + tagNote());
    if (r === 'failed') ready('Your card is ready', [f], { preview: imgPreview(f) });
    track('share');
  } catch { out('Could not make the image. Take a screenshot of the card instead.'); }
}
async function saveOne(c, out) {
  try {
    out('Making the image…');
    const f = await cardFile(c);
    const r = await saveFile(f, f.name);
    if (r === 'manual') { out(''); ready('Your card is ready', [f], { preview: imgPreview(f) }); }
    // iPhones put downloads in Files, not Photos, so say where it went and how to get it into Photos.
    else out(r === 'saved' ? (isIOS && shareCapable ? 'Saved to Files, in Downloads. For Photos, tap Share this card, then Save Image.' : 'Saved. Send it to the group.') + tagNote() : 'Save cancelled.');
    track('save');
  } catch { out('Could not make the image. Take a screenshot of the card instead.'); }
}
// Step 3 first. Its choices change what gets shared (your own card, hidden names), so the first save,
// share or video asks once if step 3 hasn't been done. It never blocks: Continue goes straight on.
function finishStep3() {
  state.step3Done = true;
  $('step3').classList.remove('current'); $('step3').classList.add('done');
  $('step4').classList.remove('waiting'); $('step4').classList.add('current');
}
function afterStep3(action) {
  if (state.step3Done || state.sample) return action();
  const p = document.createElement('p');
  p.textContent = 'Pick your name to get your own card, and turn on Hide names if you will post outside the group.';
  modal('One quick check first', p, [
    { label: 'Continue', id: 'check-go', run: () => { finishStep3(); action(); } },
    { label: 'Go to step 3', alt: true, run: () => { $('step3').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); $('me').focus({ preventScroll: true }); } },
  ]);
}
// Step 1 happens in WhatsApp, outside the site: "Done" ticks it and lights up step 2. Choosing a
// file at any point ticks both anyway, so people who already have the file are never held up.
$('step1done').onclick = () => {
  $('step1').classList.remove('current'); $('step1').classList.add('done'); $('drop').classList.add('current');
  $('drop').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
};
$('step3done').onclick = () => { finishStep3(); $('step4').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); };
$('share').onclick = () => afterStep3(() => shareOne(CARDS[cur], sstatus));
$('save').onclick = () => afterStep3(() => saveOne(CARDS[cur], sstatus));
// In the fullscreen player too, step 3 comes first: if it isn't done, close the player and ask.
const fromPlayer = run => { pPause(true); const c = CARDS[pi]; if (state.step3Done || state.sample) return run(c); closePlayer(); afterStep3(() => run(c)); };
$('pshare').onclick = () => fromPlayer(c => shareOne(c, () => {}));
$('psave').onclick = () => fromPlayer(c => saveOne(c, sstatus));
$('saveall').onclick = () => afterStep3(saveAll);
async function saveAll() {
  try {
    const files = [];
    for (let i = 0; i < CARDS.length; i++) { sstatus(`Making images: ${i + 1} of ${CARDS.length}…`); files.push(await cardFile(CARDS[i])); }
    sstatus('');
    if (shareCapable) {
      const r = await shareFiles(files, shareText());
      if (r === 'failed') ready(`Your ${files.length} cards are ready`, files, { zipName: `bakaitiwrapped-${CARDS.length}-cards.zip` });
      return;
    }
    sstatus('Zipping…');
    const zip = await zipFiles(files);
    const r = await saveFile(zip, `bakaitiwrapped-${CARDS.length}-cards.zip`);
    sstatus(r === 'saved' ? 'Saved all cards as a zip.' + tagNote() : r === 'manual' ? 'Saving all at once is blocked here. Save the cards one by one.' : 'Save cancelled.');
    track('save_all');
  } catch { sstatus('Could not make the images. Try one card at a time.'); }
};
// Video for Reels, Shorts and Status.
let videoBusy = false;
async function makeVid(out) {
  if (videoBusy || !CARDS.length) return;
  videoBusy = true;
  // Phones only allow sound that starts from a tap, so make the audio context now, before any waiting.
  const music = $('music').checked;
  let audioContext = null;
  if (music) try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) audioContext = new AC(); } catch { /* silent video */ }
  const j = job('Making your video');
  try {
    const { makeVideo } = await import('./video.js');
    const { pickForVideo } = await import('./highlights.js');
    const { STYLES, pickStyle } = await import('./music.js');
    const forced = new URLSearchParams(location.search).get('music'); // ?music=dhol, for testing each style
    // Count names on the real cards even when Hide names is on, so nobody is left out by accident.
    const named = state.blur && state.style === 'stories' ? buildCards(S, { group: state.group || 'Our group', host: SITE.display, me: state.me }) : CARDS;
    const v = await makeVideo(pickForVideo(state.style, CARDS, S, state.me, named), { host: SITE.display, brand: SITE.name, tag: SITE.instagram, music, seed: state.group, audioContext,
      // The music suits the chat: Hinglish, slang, good-morning groups and busy chats each lean to a style.
      musicStyle: forced in STYLES ? forced : pickStyle({ hi: S.hi, young: S.young, grown: S.grown, perDay: S.perDay, region }, state.group), signal: j.signal,
      intro: { group: state.group || 'Our group', label: S.label, total: S.total, people: S.people.length },
      onProgress: p => j.set(p, p < .3 ? 'Drawing the cards…' : `Putting it together… ${Math.round(p * 100)}%`) });
    const slug = (state.group || 'group').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'group';
    const f = new File([v.blob], `bakaitiwrapped-${slug}-${state.style}.${v.ext}`, { type: v.blob.type });
    out('');
    ready('Your video is ready', [f], { preview: vidPreview(f), kind: 'video', silent: music && !v.audio });
    track('video');
  } catch (e) {
    if (e && e.name === 'AbortError') out('Video cancelled.');
    else { closeModal(); out('Could not make a video on this device. Save the images instead.'); }
  } finally {
    if (audioContext) audioContext.close().catch(() => {});
    videoBusy = false;
  }
}
$('video').onclick = () => afterStep3(() => makeVid(sstatus));
$('pvideo').onclick = () => { closePlayer(); afterStep3(() => makeVid(sstatus)); };

$('copy').onclick = async () => {
  const t = recap(S, { group: state.group || 'Our group', blur: state.blur, host: SITE.url });
  try { await navigator.clipboard.writeText(t); sstatus('Recap copied. Paste it in the group.'); }
  catch { const ta = document.createElement('textarea'); ta.value = t; ta.readOnly = true; modal('Copy this recap', ta); ta.select(); }
};

/* ---------- page chrome ---------- */
const strip = $('strip');
// Back and More jump to an exact card (a page of cards at a time), so snapping can't undo a short
// scroll in phone in-app browsers. At the end More becomes "Start again"; at the start Back goes to
// the end. Every tap visibly does something.
const stripMax = () => strip.scrollWidth - strip.clientWidth;
const stripStep = dir => {
  const max = stripMax(), x = strip.scrollLeft, figs = [...strip.children];
  let left;
  if (dir > 0 && x >= max - 4) left = 0;
  else if (dir < 0 && x <= 4) left = max;
  else {
    const r0 = strip.getBoundingClientRect().left, pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0;
    const lefts = figs.map(f => x + f.getBoundingClientRect().left - r0 - pad);
    const step = figs.length > 1 ? lefts[1] - lefts[0] : strip.clientWidth;
    const per = Math.max(1, Math.floor((strip.clientWidth + 1) / step));
    const now = lefts.findIndex(l => l >= x - 4);
    const to = Math.max(0, Math.min(figs.length - 1, (now < 0 ? figs.length - 1 : now) + dir * per));
    left = Math.max(0, Math.min(max, lefts[to]));
  }
  strip.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' });
};
const stripLabel = () => {
  const end = strip.scrollLeft >= stripMax() - 4;
  $('strip-next').innerHTML = `<span>${end ? 'Start again' : 'More'}</span>`;
  $('strip-next').setAttribute('aria-label', end ? 'Back to the first example' : 'Scroll examples forward');
};
$('strip-prev').onclick = () => stripStep(-1);
$('strip-next').onclick = () => stripStep(1);
const stripTrack = $('strip-track'), thumb = $('strip-thumb');
const stripThumb = () => {
  const w = strip.clientWidth / Math.max(1, strip.scrollWidth), max = stripMax();
  thumb.style.width = (w * 100).toFixed(2) + '%';
  thumb.style.left = (max > 0 ? strip.scrollLeft / max * (1 - w) * 100 : 0).toFixed(2) + '%';
};
let stripT, stripF = 0;
strip.addEventListener('scroll', () => {
  if (!stripF) stripF = requestAnimationFrame(() => { stripF = 0; stripThumb(); });
  clearTimeout(stripT); stripT = setTimeout(stripLabel, 80);
}, { passive: true });
new ResizeObserver(stripThumb).observe(strip);
// Tap or drag along the track: the thumb's centre follows the finger.
const trackTo = e => {
  const r = stripTrack.getBoundingClientRect(), w = thumb.offsetWidth;
  const f = Math.max(0, Math.min(1, (e.clientX - r.left - w / 2) / Math.max(1, r.width - w)));
  strip.scrollTo({ left: f * stripMax(), behavior: 'auto' });
};
stripTrack.addEventListener('pointerdown', e => {
  stripTrack.setPointerCapture(e.pointerId); strip.style.scrollSnapType = 'none'; trackTo(e);
  const move = ev => trackTo(ev);
  const up = () => { stripTrack.removeEventListener('pointermove', move); strip.style.scrollSnapType = ''; };
  stripTrack.addEventListener('pointermove', move);
  stripTrack.addEventListener('pointerup', up, { once: true }); stripTrack.addEventListener('pointercancel', up, { once: true });
});
const nav = document.querySelector('.nav');
const burger = $('nb-burger');
const drawer = $('nb-drawer');
const setDrawer = open => {
  if (!burger || !drawer) return;
  drawer.hidden = !open;
  burger.setAttribute('aria-expanded', String(open));
  const io1 = burger.querySelector('.i-open'); const io2 = burger.querySelector('.i-close');
  if (io1) io1.hidden = open; if (io2) io2.hidden = !open;
};
burger?.addEventListener('click', () => setDrawer(drawer.hidden));
drawer?.addEventListener('click', e => { if (e.target.closest('a')) setDrawer(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer && !drawer.hidden) setDrawer(false); });

// Venom-inspired Symbiote dark mode toggle (true black #000000 OLED theme)
const syncThemeIcons = dark => {
  ['theme-toggle', 'theme-toggle-m'].forEach(id => {
    const b = $(id); if (!b) return;
    b.setAttribute('aria-pressed', String(dark));
    const m = b.querySelector('.i-moon'); const s = b.querySelector('.i-sun');
    if (m) m.hidden = dark; if (s) s.hidden = !dark;
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#000000' : '#ffd84d');
};
let savedTheme = '';
try { savedTheme = localStorage.getItem('bw-theme') || ''; } catch {}
const startDark = savedTheme ? savedTheme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
document.documentElement.dataset.theme = startDark ? 'dark' : 'light';
syncThemeIcons(startDark);
const themeBtns = ['theme-toggle', 'theme-toggle-m'].map(id => $(id)).filter(Boolean);
themeBtns.forEach(btn => symbiote(btn, { storageKey: 'bw-theme', duration: 1100 }));
new MutationObserver(() => syncThemeIcons(document.documentElement.dataset.theme === 'dark'))
  .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
themeBtns.forEach(btn => btn.addEventListener('click', () => syncThemeIcons(btn.getAttribute('aria-pressed') === 'true')));

const dock = $('dock');
const seen = new Set();
const io = new IntersectionObserver(es => {
  es.forEach(e => e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id));
  dock.classList.toggle('away', seen.size > 0);
  nav.classList.toggle('stuck', !seen.has('top'));
});
['top', 'hero-cta', 'make'].forEach(id => io.observe($(id)));
io.observe(document.querySelector('.foot'));
document.querySelector('.foot').id = 'foot';

// Scroll highlighter progress + active section nav tracking
const prog = $('nb-progress');
const navLinks = [...document.querySelectorAll('.nb-links a')];
const updateScrollUI = () => {
  const docH = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  if (prog) prog.style.setProperty('--p', Math.min(1, Math.max(0, scrollY / docH)).toFixed(4));
};
addEventListener('scroll', updateScrollUI, { passive: true });
updateScrollUI();
const secIo = new IntersectionObserver(es => {
  for (const e of es) {
    if (!e.isIntersecting) continue;
    const h = '#' + e.target.id;
    navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === h));
  }
}, { rootMargin: '-40% 0px -50% 0px' });
['formats', 'sticker-pack', 'how', 'privacy', 'faq'].forEach(id => $(id) && secIo.observe($(id)));

// Live rotating award teaser button + interactive hero parallax & format tile clicks
const TEASERS = [
  ['mirchi-flame', '“Reply Rocket: texts back in 11 seconds flat”'],
  ['meme-crown', '“The Legend: 2 messages all year. Both iconic.”'],
  ['night-owl', '“3 AM Owl: peaks long after the group sleeps”'],
  ['popcorn-tub', '“Silent Lurker: read 14,200 chats, sent 4 emojis”'],
  ['cricket-bat', '“Meme Dealer: drops 42 clips before anyone wakes up”'],
];
let teaserI = 0;
const roastBtn = $('roast-cycle'); const roastTxt = $('roast-text'); const roastIco = $('roast-ico');
const nextTeaser = () => {
  teaserI = (teaserI + 1) % TEASERS.length;
  const [stk, txt] = TEASERS[teaserI];
  if (roastTxt) roastTxt.textContent = txt;
  roastIco?.dispatchEvent(new CustomEvent('bw:swap', { detail: stk }));
};
roastBtn?.addEventListener('click', nextTeaser);
if (!reduced) setInterval(nextTeaser, 4200);

const heroVis = document.querySelector('.hero-visual');
if (heroVis && !reduced && matchMedia('(pointer:fine)').matches) {
  heroVis.addEventListener('pointermove', e => {
    const r = heroVis.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width - 0.5) * 20;
    const py = ((e.clientY - r.top) / r.height - 0.5) * 16;
    heroVis.style.setProperty('--px', px.toFixed(1) + 'px');
    heroVis.style.setProperty('--py', py.toFixed(1) + 'px');
  });
  heroVis.addEventListener('pointerleave', () => {
    heroVis.style.setProperty('--px', '0px');
    heroVis.style.setProperty('--py', '0px');
  });
}
document.querySelectorAll('.hp-tile').forEach(t => t.addEventListener('click', () => $('formats')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })));

/* ---------- start ---------- */
function loadSample() {
  state.all = parse(makeChat(GROUPS.goa, YEAR));
  state.group = GROUPS.goa.group; state.sample = true; state.useYear = true; state.me = ''; setRange();
  $('gname').value = state.group;
  $('srcnote').textContent = `Previewing demo group: ${state.group}. Drop your export above to wrap yours.`;
  render(false);
}
loadSample();

// Opened from the Android share menu after installing (see sw.js).
if (new URLSearchParams(location.search).has('shared') && 'caches' in window) {
  caches.open('bakaitiwrapped-share').then(async c => {
    const r = await c.match('shared-file');
    if (!r) return;
    const name = decodeURIComponent(r.headers.get('x-name') || 'chat.txt');
    const f = new File([await r.blob()], name);
    await c.delete('shared-file');
    history.replaceState(null, '', location.pathname + '#make');
    $('make').scrollIntoView();
    readFile(f);
  });
}

track('visit');

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
