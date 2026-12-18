// Turns the cards into a short vertical video (720x1280, 30 fps) for Reels, Shorts and Status.
// Runs on the device: WebCodecs + mp4-muxer where available, otherwise MediaRecorder.
import { cardToCanvas, loadScript } from './exporter.js';
import { renderMusic } from './music.js';

const W = 720, H = 1280, FPS = 30, T = .45;
// Safe zone. Instagram Reels and Stories and WhatsApp Status draw their own buttons over the top,
// the bottom and the lower right of a vertical video. Every screen is scaled into the area they
// leave clear, and the margins are filled with that screen's own colour, so it still reads as one
// full-screen card with nothing important under the app's buttons.
const SAFE_TOP = .07, SAFE_BOTTOM = .17;
// Every screen, cards included, fits between the safe lines: the card footer carries our Instagram
// handle, so it must not go under the caption.
const K = 1 - SAFE_TOP - SAFE_BOTTOM, SY = H * SAFE_TOP + K * H / 2;
const ease = t => 1 - Math.pow(1 - t, 3);
const tick = () => new Promise(r => setTimeout(r, 0));
const rr = (x, a, b, w, h, r) => x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h);

export const canVideo = () => typeof VideoEncoder !== 'undefined' ||
  (typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream);

async function endFrame(host, brand, tag) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  await Promise.all(['800 72px Unbounded', '700 40px Figtree'].map(f => document.fonts.load(f).catch(() => {})));
  x.fillStyle = '#ffe14d'; x.fillRect(0, 0, W, H);
  const mark = new Image(); mark.src = new URL('../img/mark.svg', import.meta.url).href;
  await mark.decode().catch(() => {});
  if (mark.naturalWidth) x.drawImage(mark, W / 2 - 110, 330, 220, 220);
  x.fillStyle = '#16130d'; x.textAlign = 'center';
  x.font = '800 72px Unbounded, sans-serif'; x.fillText(brand, W / 2, 680);
  x.font = '700 40px Figtree, sans-serif'; x.fillText('Your chat, wrapped.', W / 2, 750);
  x.font = '800 38px Unbounded, sans-serif';
  const tw = x.measureText(host).width + 70;
  x.beginPath(); rr(x, W / 2 - tw / 2, 820, tw, 86, 43); x.fill();
  x.fillStyle = '#ffe14d'; x.fillText(host, W / 2, 878);
  x.fillStyle = '#16130d'; x.font = '700 30px Figtree, sans-serif'; x.fillText(tag ? `Tag us @${tag}` : 'Free. Private. By codewithevilxd.', W / 2, 970);
  return c;
}

// Opening title: tells anyone who gets the video forwarded what they are watching.
const JOKES = ['All receipts collected. No excuses accepted.', 'Real messages. Zero filters. Maximum vibes.',
  'No friendships were harmed in the making of these trophies.', 'Lock your phones. The verdicts are out.', 'Please hold your applause until the final card.',
  'Everyone gets a crown. Some get roasted first.'];
const pick = (arr, seed) => arr[[...String(seed)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % arr.length];
const fmtN = n => Number(n).toLocaleString('en-US');
function fitFont(x, text, font, maxW, max, min) {
  let size = max;
  for (; size > min; size -= 2) { x.font = font(size); if (x.measureText(text).width <= maxW) break; }
  x.font = font(size); return size;
}
function wrap(x, text, maxW, lines = 2) {
  const words = text.split(/\s+/), out = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  out.push(line);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '') + '…'; }
  return out;
}
// Two lines of similar length, so a joke never ends with one word on its own line.
function balanced(x, text, maxW) {
  if (x.measureText(text).width <= maxW) return [text];
  const w = text.split(' '); let best = null;
  for (let i = 1; i < w.length; i++) {
    const a = w.slice(0, i).join(' '), b = w.slice(i).join(' ');
    const m = Math.max(x.measureText(a).width, x.measureText(b).width);
    if (m <= maxW && (!best || m < best[0])) best = [m, [a, b]];
  }
  return best ? best[1] : wrap(x, text, maxW, 2);
}

// The opening title screen, in the same flat, bold sticker style as the cards that follow:
// solid brand yellow, ink type, the group name on a sticker with a thick outline and a hard shadow.
export async function titleFrame({ group = 'Our group', label = '', total = 0, people = 0, host = '', brand = 'BakaitiWrapped', joke = '' }) {
  const INK = '#16130d', CREAM = '#fffaf0';
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  await Promise.all(['800 72px Unbounded', '700 40px Figtree'].map(f => document.fonts.load(f).catch(() => {})));
  x.fillStyle = '#ffe14d'; x.fillRect(0, 0, W, H);
  // Flat confetti in the cards' colours, kept to the edges so it never covers the words.
  let r = 99; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const cols = ['#ff4a1c', INK, '#2340ff', '#ff6fb5', '#00c2d1', '#c6f432'];
  for (let i = 0; i < 46; i++) {
    const top = i % 2 === 0, px = rnd() * W, py = top ? 30 + rnd() * 150 : 1100 + rnd() * 120;
    x.save(); x.translate(px, py); x.rotate(rnd() * Math.PI); x.fillStyle = cols[i % cols.length];
    x.fillRect(-7, -3, 10 + rnd() * 10, 6 + rnd() * 4); x.restore();
  }
  x.textAlign = 'center';
  x.fillStyle = INK; x.font = '800 30px Figtree, sans-serif';
  x.fillText(label && label !== 'All time' ? `PRESENTING THE ${label}` : 'PRESENTING THE ALL-TIME', W / 2, 225);
  const mark = new Image(); mark.src = new URL('../img/mark.svg', import.meta.url).href;
  await mark.decode().catch(() => {});
  if (mark.naturalWidth) x.drawImage(mark, W / 2 - 85, 255, 170, 170);
  x.fillStyle = INK;
  fitFont(x, brand.toUpperCase(), s => `800 ${s}px Unbounded, sans-serif`, 640, 86, 50);
  x.fillText(brand.toUpperCase(), W / 2, 530);
  x.font = '700 34px Figtree, sans-serif'; x.fillText('for the members of', W / 2, 600);
  // Group name on a sticker: cream panel, thick ink outline, hard offset shadow, like the site's cards.
  let gs = fitFont(x, group, s => `800 ${s}px Unbounded, sans-serif`, 540, 60, 34);
  let gl = [group];
  if (x.measureText(group).width > 540) { gl = wrap(x, group, 540, 2); gs = 34; }
  const bx = 56, by = 630, bw = W - 112, bh = gl.length * gs * 1.2 + 56;
  x.fillStyle = INK; x.beginPath(); rr(x, bx + 10, by + 10, bw, bh, 28); x.fill();
  x.fillStyle = CREAM; x.beginPath(); rr(x, bx, by, bw, bh, 28); x.fill();
  x.strokeStyle = INK; x.lineWidth = 6; x.beginPath(); rr(x, bx, by, bw, bh, 28); x.stroke();
  x.fillStyle = INK;
  gl.forEach((t, i) => x.fillText(t, W / 2, by + 28 + gs * .95 + i * gs * 1.2));
  let y = by + bh + 86;
  x.fillStyle = INK; x.font = '800 40px Figtree, sans-serif';
  x.fillText(`${fmtN(total)} messages · ${people} nominees`, W / 2, y);
  x.font = '600 34px Figtree, sans-serif';
  for (const t of balanced(x, joke || pick(people > 2 ? JOKES : JOKES.filter(j => !/everyone|members/i.test(j)), group), 600)) { y += 54; x.fillText(t, W / 2, y); }
  if (host) { x.fillStyle = INK; x.font = '800 28px Unbounded, sans-serif'; x.fillText(host, W / 2, 1265 - 40); }
  return c;
}

// Draws frame f of the video onto the 2D context.
function painter(slides, per, endHold) {
  const n = slides.length, total = Math.round((n * per + endHold) * FPS);
  const draw = (x, f) => {
    const t = f / FPS, i = Math.min(n, Math.floor(t / per)), u = t - i * per;
    const sl = i < n ? slides[i] : slides.end;
    const zoom = 1 + .03 * Math.min(1, u / per);
    const put = (o, dx, s) => {
      x.save(); x.translate(dx, 0); x.fillStyle = o.bg; x.fillRect(0, 0, W, H);
      x.translate(W / 2, SY); x.scale(K * s, K * s); x.drawImage(o.img, -W / 2, -H / 2, W, H); x.restore();
    };
    x.fillStyle = '#16130d'; x.fillRect(0, 0, W, H);
    // The first frame must already show the first screen in full: WhatsApp, iPhone Photos and
    // others use it as the video's thumbnail, and a fade from black made that thumbnail black.
    if (i > 0 && u < T) { // push from the right
      const e = ease(u / T), prev = slides[i - 1];
      put(prev, -W * e, 1.03 - .06 * e);
      put(sl, W * (1 - e), .96 + .04 * e);
    } else put(sl, 0, zoom);
  };
  return { draw, total };
}

// Picks an audio codec the browser can encode: AAC plays everywhere; Opus is the fallback (e.g. Linux).
export async function audioConfig(audio) {
  if (!audio || typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  for (const [codec, kind] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const c = { codec, sampleRate: audio.sampleRate, numberOfChannels: 2, bitrate: 160000 };
    try { if ((await AudioEncoder.isConfigSupported(c)).supported) return { cfg: c, kind }; } catch { /* try next */ }
  }
  return null;
}

// The AAC setup the MP4 needs is the short AudioSpecificConfig. Safari (WebKit) hands over a whole
// ES descriptor around it instead, which made its videos' music unreadable: take the config out of it.
export function aacConfig(desc) {
  let b = desc instanceof Uint8Array ? desc : ArrayBuffer.isView(desc) ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength) : new Uint8Array(desc);
  if (b[0] === 0 && b[4] === 0x03) b = b.subarray(4); // the esds box's version and flags came along too
  if (b[0] !== 0x03) return b; // already the bare config
  const len = i => { let n = 0, k = 0; do { n = n * 128 + (b[i + k] & 0x7f); } while (b[i + k++] & 0x80 && k < 4); return [n, k]; };
  let i = 1; const [, l3] = len(i); i += l3; // ES_Descriptor
  const flags = b[i + 2]; i += 3;
  if (flags & 0x80) i += 2;
  if (flags & 0x40) i += 1 + b[i];
  if (flags & 0x20) i += 2;
  if (b[i] !== 0x04) return null; // DecoderConfigDescriptor
  i += 1 + len(i + 1)[1] + 13;
  if (b[i] !== 0x05) return null; // DecoderSpecificInfo: the config itself
  const [n, l5] = len(i + 1);
  return b.slice(i + 1 + l5, i + 1 + l5 + n);
}

const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
// The AAC-LC config written out from the settings themselves, for when the encoder's own is wrong.
export function lcConfig(sampleRate, channels) {
  const f = AAC_RATES.indexOf(sampleRate);
  return f < 0 ? null : new Uint8Array([2 << 3 | f >> 1, (f & 1) << 7 | channels << 3]);
}
// Looks like an AudioSpecificConfig: AAC (LC or HE), a known sample rate, mono or stereo.
export const isAacConfig = b => !!b && b.length >= 2 && b.length <= 8 && [2, 5, 29].includes(b[0] >> 3)
  && ((b[0] & 7) << 1 | b[1] >> 7) < 13 && [1, 2].includes(b[1] >> 3 & 15);
// One AAC frame without its ADTS header (an MP4 wants the bare frame; a header left in plays as noise).
export function bareAac(b) {
  if (b.length < 9 || b[0] !== 0xFF || (b[1] & 0xF6) !== 0xF0) return b;
  if (((b[3] & 3) << 11 | b[4] << 3 | b[5] >> 5) !== b.length) return b; // not exactly one ADTS frame
  return b.subarray(b[1] & 1 ? 7 : 9);
}

// Encodes the music; fmt is how the samples are handed over ('f32-planar', or 's16' as a second try).
async function encodeChunks(audio, cfg, fmt) {
  const chunks = []; let dc = null, failed = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
      chunks.push({ data, ts: chunk.timestamp, dur: chunk.duration });
      if (!dc && meta && meta.decoderConfig) dc = meta.decoderConfig;
    },
    error: e => { failed = e; } });
  enc.configure(cfg);
  const L = audio.getChannelData(0), R = audio.getChannelData(1), sr = audio.sampleRate, N = 1024;
  for (let i = 0; i < L.length; i += N) {
    if (failed) throw failed;
    const n = Math.min(N, L.length - i);
    let data;
    if (fmt === 's16') {
      data = new Int16Array(n * 2);
      for (let k = 0; k < n; k++) { data[2 * k] = Math.max(-1, Math.min(1, L[i + k])) * 32767; data[2 * k + 1] = Math.max(-1, Math.min(1, R[i + k])) * 32767; }
    } else { data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n); }
    const ad = new AudioData({ format: fmt, sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / sr), data });
    enc.encode(ad); ad.close();
    if (enc.encodeQueueSize > 50) await new Promise(r => setTimeout(r, 2));
  }
  await within(enc.flush(), STALL_MS); enc.close();
  if (failed) throw failed;
  if (chunks.length && chunks[0].data[0] === 0xFF) for (const c of chunks) c.data = bareAac(c.data);
  return { chunks, dc: { codec: cfg.codec, sampleRate: cfg.sampleRate, numberOfChannels: 2, ...(dc || {}) } };
}

// Loudness and how often the wave crosses zero: music is low on both, noise from a misread track is high.
export function soundStats(x) {
  let s = 0, z = 0;
  for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i && (x[i] >= 0) !== (x[i - 1] >= 0)) z++; }
  return { rms: Math.sqrt(s / (x.length || 1)), zcr: z / (x.length || 1) };
}
export const soundsLike = (got, ref) => got.rms < ref.rms * 3 + .02 && got.rms > ref.rms / 4 && got.zcr < ref.zcr * 2 + .02;

// Plays the first seconds back through this device's own decoder, set up exactly as the MP4 will be,
// and compares them with the music: 'yes', 'no' (it decodes to noise), or 'unknown' (can't check here).
async function soundsRight(chunks, dc, description, ref) {
  if (typeof AudioDecoder === 'undefined' || typeof EncodedAudioChunk === 'undefined') return 'unknown';
  const conf = { codec: dc.codec, sampleRate: dc.sampleRate, numberOfChannels: dc.numberOfChannels, ...(description ? { description } : {}) };
  try { if (!(await AudioDecoder.isConfigSupported(conf)).supported) return 'unknown'; } catch { return 'unknown'; }
  const got = []; let n = 0, dec;
  try {
    dec = new AudioDecoder({ output: a => { try { const x = new Float32Array(a.numberOfFrames); a.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); got.push(x); n += x.length; } catch { /* unreadable frame */ } a.close(); }, error: () => {} });
    dec.configure(conf);
    for (const c of chunks.slice(0, 200)) dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: c.ts, duration: c.dur || undefined, data: c.data }));
    await within(dec.flush(), STALL_MS);
  } catch { /* judged on what came out */ } finally { try { dec && dec.close(); } catch { /* closed */ } }
  if (!n) return 'no'; // the decoder took the setup but couldn't read a single frame
  const y = new Float32Array(n); let o = 0;
  for (const x of got) { y.set(x, o); o += x.length; }
  return soundsLike(soundStats(y), soundStats(ref.subarray(0, Math.min(ref.length, n)))) ? 'yes' : 'no';
}

// The music as MP4-ready chunks plus the setup that plays them, checked on this device first.
// null when every way of writing it decodes to noise here: then the video is made without music.
export async function musicTrack(audio, ac) {
  const ref = audio.getChannelData(0);
  let fallback = null;
  for (const fmt of ['f32-planar', 's16']) {
    let enc;
    try { enc = await encodeChunks(audio, ac.cfg, fmt); } catch (e) { if (fmt === 'f32-planar') continue; throw e; }
    const { chunks, dc } = enc;
    if (!chunks.length) continue;
    const descs = [];
    if (ac.kind === 'aac') {
      const parsed = dc.description ? aacConfig(dc.description) : null, made = lcConfig(dc.sampleRate, dc.numberOfChannels);
      // The encoder's own config first, unless its sample rate or channels disagree with what it reported.
      const order = isAacConfig(parsed) && made && (parsed[0] & 7) === (made[0] & 7) && parsed[1] >> 3 === made[1] >> 3 ? [parsed, made] : [made, parsed];
      for (const d of order) if (isAacConfig(d) && !descs.some(x => x.join() === d.join())) descs.push(d);
    } else descs.push(dc.description || null);
    for (const d of descs) {
      const v = await soundsRight(chunks, dc, d, ref);
      if (v === 'yes') return { chunks, dc, description: d, checked: true };
      if (v === 'unknown' && !fallback) fallback = { chunks, dc, description: d, checked: false };
    }
    if (fallback) return fallback; // couldn't check on this device: keep the usual setup
  }
  return null;
}

const STALL_MS = 8000;
// Rejects if a promise takes longer than ms (an encoder that never answers).
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('The video encoder stopped responding.')), ms))]);
// Some browsers say a codec is supported but never output a frame (iOS Safari with H.264 High
// profile): encode a few frames first and only use the codec if they come out.
async function encodes(cfg) {
  let out = 0, enc;
  try {
    enc = new VideoEncoder({ output: () => { out++; }, error: () => {} });
    enc.configure(cfg);
    const cv = document.createElement('canvas'); cv.width = cfg.width; cv.height = cfg.height;
    const x = cv.getContext('2d');
    for (let f = 0; f < 3; f++) {
      x.fillStyle = f % 2 ? '#ffe14d' : '#16130d'; x.fillRect(0, 0, cfg.width, cfg.height);
      const frame = new VideoFrame(cv, { timestamp: Math.round(f * 1e6 / FPS) });
      enc.encode(frame, { keyFrame: f === 0 }); frame.close();
    }
    await within(enc.flush(), 1500);
    return out > 0;
  } catch { return false; }
  finally { try { enc && enc.close(); } catch { /* already closed */ } }
}

async function withWebCodecs(draw, total, onP, audio) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const ac = await audioConfig(audio);
  if (audio && !ac) return null; // can't add sound here: let MediaRecorder try, it records sound too
  const tries = [['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42001f', 'avc'], ['vp09.00.31.08', 'vp9'], ['av01.0.05M.08', 'av1']];
  // Test every codec at once (a broken one only costs its timeout once), then take the best that works.
  const ok = await Promise.all(tries.map(async ([codec, k]) => {
    const c = { codec, width: W, height: H, bitrate: 2.5e6, framerate: FPS };
    if (k === 'avc') c.avc = { format: 'avc' };
    try { return (await VideoEncoder.isConfigSupported(c)).supported && await encodes(c) ? [c, k] : null; } catch { return null; }
  }));
  const pick = ok.find(Boolean);
  if (!pick) return null;
  const [cfg, kind] = pick;
  const M = await loadScript(new URL('../vendor/mp4-muxer-5.2.2.js', import.meta.url).href, 'Mp4Muxer');
  const track = ac ? await musicTrack(audio, ac) : null;
  const target = new M.ArrayBufferTarget();
  const muxer = new M.Muxer({ target, video: { codec: kind, width: W, height: H, frameRate: FPS },
    ...(track ? { audio: { codec: ac.kind, numberOfChannels: track.dc.numberOfChannels, sampleRate: track.dc.sampleRate } } : {}),
    fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  if (track) track.chunks.forEach((c, i) => muxer.addAudioChunkRaw(c.data, 'key', c.ts, c.dur,
    i ? undefined : { decoderConfig: { ...track.dc, ...(track.description ? { description: track.description } : {}) } }));
  let failed = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failed = e; } });
  enc.configure(cfg);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  try {
    for (let f = 0; f < total; f++) {
      if (failed) throw failed;
      draw(x, f);
      const frame = new VideoFrame(cv, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      // Only the title screen is a keyframe: Android (and apps that use its thumbnails, like WhatsApp)
      // shows the biggest of the first keyframes as the thumbnail, and a busy card would beat the title.
      enc.encode(frame, { keyFrame: f === 0 });
      frame.close();
      // Wait for the encoder to catch up, but never forever: a stalled encoder ends in an error.
      for (let waited = 0; enc.encodeQueueSize > 6; waited += 5) {
        if (waited > STALL_MS) throw new Error('The video encoder stopped responding.');
        if (waited % 100 === 0) onP(f / total); // also notices Cancel
        await new Promise(r => setTimeout(r, 5));
      }
      if (f % 10 === 0) { onP(f / total); await tick(); }
    }
    await within(enc.flush(), STALL_MS);
  } catch (e) { try { enc.close(); } catch { /* already closed */ } throw e; }
  enc.close();
  if (failed) throw failed;
  muxer.finalize();
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', codec: kind, audio: track ? ac.kind : '', checked: !!(track && track.checked) };
}

// Whether this browser will most likely make an MP4. Otherwise it is a WebM (Firefox), which WhatsApp
// and Instagram may refuse.
export const likelyMp4 = () => typeof VideoEncoder !== 'undefined' ||
  (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4'));

// MediaRecorder writes WebM without a duration, so players can't show the length or seek. This adds
// one to the Segment's Info element (EBML: element ID, then a variable-length size, then the data).
export function webmWithDuration(bytes, ms) {
  const b = bytes;
  const idLen = i => (b[i] & 0x80 ? 1 : b[i] & 0x40 ? 2 : b[i] & 0x20 ? 3 : b[i] & 0x10 ? 4 : 0);
  const id = i => { let v = 0; for (let k = 0; k < idLen(i); k++) v = v * 256 + b[i + k]; return v; };
  const size = i => { // { len, v, unknown }
    let len = 1; while (len <= 8 && !(b[i] & (0x100 >> len))) len++;
    if (len > 8) return null;
    let v = b[i] & ((0x100 >> len) - 1), all = v === (0x100 >> len) - 1;
    for (let k = 1; k < len; k++) { v = v * 256 + b[i + k]; all = all && b[i + k] === 0xff; }
    return { len, v, unknown: all };
  };
  const size8 = n => { const o = new Uint8Array(8); o[0] = 1; for (let k = 7; k >= 1; k--) { o[k] = n % 256; n = Math.floor(n / 256); } return o; };
  const el = i => { const il = idLen(i); if (!il || i + il >= b.length) return null; const s = size(i + il); return s && { id: id(i), start: i, sizeAt: i + il, data: i + il + s.len, size: s }; };
  const head = el(0); // EBML header
  if (!head || head.id !== 0x1A45DFA3) return null;
  const seg = el(head.data + head.size.v);
  if (!seg || seg.id !== 0x18538067) return null;
  for (let i = seg.data; i < b.length;) {
    const e = el(i);
    if (!e || e.size.unknown) return null;
    if (e.id === 0x1F43B675) return null; // a Cluster before any Info: leave the file alone
    if (e.id !== 0x1549A966) { i = e.data + e.size.v; continue; }
    let scale = 1e6;
    for (let j = e.data; j < e.data + e.size.v;) {
      const c = el(j); if (!c) return null;
      if (c.id === 0x4489) return null; // already has a duration
      if (c.id === 0x2AD7B1) { scale = 0; for (let k = 0; k < c.size.v; k++) scale = scale * 256 + b[c.data + k]; }
      j = c.data + c.size.v;
    }
    const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]);
    new DataView(dur.buffer).setFloat64(3, ms * 1e6 / (scale || 1e6));
    const parts = [b.subarray(0, seg.sizeAt)];
    parts.push(seg.size.unknown ? b.subarray(seg.sizeAt, seg.data) : size8(seg.size.v + 11 + (8 - e.size.len)));
    parts.push(b.subarray(seg.data, e.sizeAt), size8(e.size.v + 11), b.subarray(e.data, e.data + e.size.v), dur, b.subarray(e.data + e.size.v));
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  return null;
}

// Fallback: plays the frames in real time into MediaRecorder.
async function withRecorder(draw, total, onP, audio, actx, signal) {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  const sound = !!(audio && actx && actx.createMediaStreamDestination);
  const types = sound ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const type = types.find(t => MediaRecorder.isTypeSupported(t));
  if (!type) return null;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); draw(x, 0);
  const stream = cv.captureStream(FPS);
  let src = null;
  if (sound) {
    const dest = actx.createMediaStreamDestination();
    src = actx.createBufferSource(); src.buffer = audio; src.connect(dest);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    await actx.resume().catch(() => {});
  }
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2.5e6, audioBitsPerSecond: 160000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  rec.start(500);
  if (src) src.start();
  const t0 = performance.now();
  await new Promise(done => {
    const step = () => {
      const f = Math.floor((performance.now() - t0) / 1000 * FPS);
      if (f >= total || (signal && signal.aborted)) { done(); return; }
      draw(x, f); onP(f / total);
      setTimeout(step, 1000 / FPS / 2);
    };
    step();
  });
  rec.stop(); await stopped;
  stream.getTracks().forEach(t => t.stop());
  if (src) try { src.stop(); } catch { /* already ended */ }
  if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const mp4 = type.startsWith('video/mp4');
  let blob = new Blob(chunks, { type: mp4 ? 'video/mp4' : 'video/webm' });
  if (!mp4) try { // give the WebM its length (a failure keeps the file as it is)
    const fixed = webmWithDuration(new Uint8Array(await blob.arrayBuffer()), total / FPS * 1000);
    if (fixed) blob = new Blob([fixed], { type: 'video/webm' });
  } catch { /* keep the recording as it is */ }
  return { blob, ext: mp4 ? 'mp4' : 'webm', codec: type, audio: sound ? 'recorded' : '' };
}

// music: add the generated soundtrack. seed: picks the beat's key and chords (the group name).
// audioContext: an AudioContext made during the tap (needed by phones for the MediaRecorder fallback).
// intro: { group, label, total, people } for the opening title screen (left out if not given).
// musicStyle: one of STYLES in music.js (Party if unknown).
export async function makeVideo(cards, { host = '', brand = 'BakaitiWrapped', tag = '', music = true, seed = '', musicStyle = 'party', audioContext = null, intro = null, signal = null, onProgress = () => {} } = {}) {
  // signal: an AbortSignal. Cancelling throws an AbortError and stops the encoder.
  const stop = () => { if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError'); };
  const one = cards.length === 1;
  // Seconds per card: long enough to read a dense card. Videos carry up to 7 cards (highlights.js), about 25 s.
  const per = one ? 3.4 : 2.9;
  const slides = [];
  if (intro) slides.push({ img: await titleFrame({ ...intro, host, brand }), bg: '#ffe14d', fg: '#16130d', title: true });
  for (let i = 0; i < cards.length; i++) {
    stop();
    const cv = await cardToCanvas(cards[i], 2);
    slides.push({ img: cv, bg: cards[i].bg || '#16130d', fg: cards[i].fg || '#ffffff' });
    onProgress(.3 * (i + 1) / cards.length);
  }
  slides.end = { img: await endFrame(host, brand, tag), bg: '#ffe14d' };
  const endHold = 1.8;
  const { draw, total } = painter(slides, per, endHold);
  let audio = null;
  if (music) try { audio = await renderMusic({ per, cards: slides.length, endHold, seed, style: musicStyle }); } catch { audio = null; }
  stop();
  const p = f => { stop(); onProgress(.3 + .7 * f); };
  // Best: fast WebCodecs with sound. Then real-time recording with sound. Last resort: a silent video.
  // A method that fails (not cancelled) hands over to the next one.
  const attempt = async fn => { try { return await fn(); } catch (e) { if (e && e.name === 'AbortError') throw e; return null; } };
  const out = await attempt(() => withWebCodecs(draw, total, p, audio)) || await attempt(() => withRecorder(draw, total, p, audio, audioContext, signal))
    || (audio ? await attempt(() => withWebCodecs(draw, total, p, null)) : null);
  if (audioContext) audioContext.close().catch(() => {});
  if (!out) throw new Error('Video is not supported in this browser.');
  onProgress(1);
  return out;
}
