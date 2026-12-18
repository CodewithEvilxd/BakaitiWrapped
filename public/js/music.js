// Background music for the video, composed on the device with the Web Audio API.
// Nothing is downloaded: every sound (kick, clap, hats, 808 bass, chords, hook) is synthesised here,
// so the track is ours, free to use, and the "nothing leaves your phone" promise holds.
// Four styles, all with one bar per card, a sound on each card change and a big finish on the end frame:
// Party (a punchy half-time 808 beat), Dhol (a bhangra dhol groove with a twangy one-string riff),
// Arcade (bouncy 8-bit chiptune) and Comedy (sneaky pizzicato and marimba, like a cartoon caper).
// Each group gets its own key and chord progression (picked from the group name).

const A3 = 220;
const hz = semi => A3 * Math.pow(2, semi / 12);
// 808 notes kept between 40 and 80 Hz, whatever the key: deep, but still heard on phone speakers.
const sub = semi => { let f = hz(semi); while (f > 80) f /= 2; while (f < 40) f *= 2; return f; };
// Chords as semitones from the key's root (minor key): i, iv, V, VI, III, VII.
const CH = { i: [0, 3, 7], iv: [5, 8, 12], V: [7, 11, 14], VI: [-4, 0, 3], III: [3, 7, 10], VII: [-2, 2, 5] };
const PROGS = [['i', 'VI', 'III', 'VII'], ['VI', 'VII', 'i', 'i'], ['i', 'iv', 'VI', 'V'], ['i', 'VII', 'VI', 'VII']];
const KEYS = [0, 2, -2, 3, -4]; // A, B, G, C, F minor

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s >>>= 0) / 4294967296)); }
const hash = str => [...String(str)].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619), 2166136261) >>> 0;

// Major-key chords, for the cheerful styles.
const MAJ = { I: [0, 4, 7], IV: [5, 9, 12], V: [7, 11, 14], vi: [-3, 0, 4], bVII: [-2, 2, 5] };
const DHOL_PROGS = [['I', 'bVII', 'IV', 'I'], ['I', 'IV', 'V', 'IV'], ['I', 'I', 'bVII', 'IV']];
const ARCADE_PROGS = [['I', 'V', 'vi', 'IV'], ['I', 'IV', 'I', 'V'], ['vi', 'IV', 'I', 'V']];
const COMEDY_PROGS = [['i', 'iv', 'V', 'i'], ['i', 'i', 'iv', 'V'], ['i', 'VI', 'iv', 'V']];

export const STYLES = { party: 'Party beat', dhol: 'Dhol party', arcade: 'Arcade', comedy: 'Comedy' };

/**
 * Picks a style that suits the chat. Slang-heavy chats lean to Party, Hinglish or South Asian ones to Dhol,
 * good-morning family groups to Comedy, very busy chats to Arcade. Only a lean: the group name decides,
 * so two similar groups can get different music, and the same group always gets the same one.
 */
export function pickStyle({ hi = false, young = false, grown = false, perDay = 0, region = '' } = {}, seed = '') {
  const w = { party: young ? 3 : 1, dhol: hi ? 3 : region === 'in' ? 1.5 : 0, arcade: perDay > 40 ? 2.5 : 1, comedy: grown ? 3 : 1 };
  if (grown) w.party = .5; // no heavy 808 for the good-morning crowd
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  let r = rng(hash(seed + '|style') || 3)() * total;
  for (const [k, v] of Object.entries(w)) { if ((r -= v) < 0) return k; }
  return 'party';
}

/**
 * Renders the track. Returns an AudioBuffer (stereo, 48 kHz).
 * per: seconds each card is on screen; cards: how many cards; endHold: seconds of the end frame;
 * style: one of STYLES (Party if unknown).
 */
export async function renderMusic({ per, cards, endHold, seed = '', style = 'party' }) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) return null;
  const sr = 48000, end = cards * per, dur = end + endHold;
  const ac = new OAC(2, Math.ceil(dur * sr), sr);
  const rand = rng(hash(seed) || 7);
  const h = hash(seed);
  const key = KEYS[h % KEYS.length], prog = PROGS[(h >>> 3) % PROGS.length];

  // One bar per card, unless cards stay up longer (then two bars), so beats always land on the cuts.
  const barsPer = Math.max(1, Math.round(per / 2.7));
  const bar = per / barsPer, step = bar / 16;
  const bars = cards * barsPer;

  // Master chain: bus → glue compressor → limiter-ish gain → out, plus a shared reverb.
  // Drums and mallets (Dhol, Comedy) are all short peaks: squeeze them harder and turn them up after.
  const punchy = style === 'dhol' || style === 'comedy', level = punchy ? 1.6 : .8;
  const master = ac.createGain(); master.gain.value = level;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18;
  const bus = ac.createGain(); bus.connect(comp); comp.connect(master); master.connect(ac.destination);
  master.gain.setValueAtTime(level, Math.max(0, dur - .6)); master.gain.linearRampToValueAtTime(0, dur);

  const noise = ac.createBuffer(1, sr, sr);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1; }
  const verb = ac.createConvolver();
  { const len = sr * 2.2, ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    verb.buffer = ir; }
  const verbIn = ac.createGain(); verbIn.gain.value = .35; verbIn.connect(verb); verb.connect(bus);

  const out = (node, gain = 1, pan = 0, send = 0) => {
    const g = ac.createGain(); g.gain.value = gain;
    node.connect(g);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(bus); if (send) { const s = ac.createGain(); s.gain.value = send; p.connect(s); s.connect(verbIn); } }
    else { g.connect(bus); if (send) { const s = ac.createGain(); s.gain.value = send; g.connect(s); s.connect(verbIn); } }
    return g;
  };
  const env = (param, t, peak, attack, decay, floor = .0001) => {
    param.setValueAtTime(floor, t); param.linearRampToValueAtTime(peak, t + attack); param.exponentialRampToValueAtTime(floor, t + attack + decay);
  };
  const noiseSrc = t => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, rand() * .5); return s; };

  // ---- Instruments ----
  const kick = (t, v = 1) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(44, t + .11);
    env(g.gain, t, 1, .002, .42); o.connect(g); out(g, .95 * v); o.start(t); o.stop(t + .5);
    const n = noiseSrc(t), f = ac.createBiquadFilter(), ng = ac.createGain(); // click
    f.type = 'highpass'; f.frequency.value = 2500; env(ng.gain, t, .5, .001, .015);
    n.connect(f); f.connect(ng); out(ng, .5 * v); n.stop(t + .05);
  };
  const clap = (t, v = 1) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = .9;
    g.gain.setValueAtTime(.0001, t);
    for (const d of [0, .011, .023]) { g.gain.setValueAtTime(1, t + d); g.gain.exponentialRampToValueAtTime(.2, t + d + .009); }
    g.gain.setValueAtTime(.9, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .24);
    n.connect(f); f.connect(g); out(g, .55 * v, 0, .5); n.stop(t + .3);
  };
  const hat = (t, v = 1, open = false, pan = 0) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 7600; env(g.gain, t, 1, .001, open ? .22 : .035);
    n.connect(f); f.connect(g); out(g, .16 * v, pan, .08); n.stop(t + (open ? .3 : .06));
  };
  const crash = (t, v = 1) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 4800; env(g.gain, t, 1, .002, 1.6);
    n.connect(f); f.connect(g); out(g, .13 * v, 0, .3); n.stop(t + 1.8);
  };
  const shaper = ac.createWaveShaper();
  { const c = new Float32Array(1024); for (let i = 0; i < c.length; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(2.4 * x); } shaper.curve = c; }
  const bassBus = ac.createGain(); bassBus.connect(shaper); out(shaper, .42);
  const bass = (t, f, len, glide) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + .09);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .006);
    g.gain.setValueAtTime(1, t + len * .6); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); g.connect(bassBus); o.start(t); o.stop(t + len + .02);
  };
  const pluck = (t, f, v = 1, pan = 0) => { // bright hook synth
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(700, t + .22);
    env(g.gain, t, 1, .003, .3);
    for (const [type, det, lvl] of [['sawtooth', -7, .5], ['sawtooth', 7, .5], ['square', 0, .3]]) {
      const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; og.gain.value = lvl;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + .36);
    }
    lp.connect(g); out(g, .1 * v, pan, .35);
  };
  const pad = (t, notes, len, v = 1) => {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1500;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .25); g.gain.setValueAtTime(1, t + len - .2); g.gain.linearRampToValueAtTime(.0001, t + len + .3);
    notes.forEach((n, j) => {
      for (const det of [-10, 10]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det + j; o.connect(lp); o.start(t); o.stop(t + len + .35); }
    });
    lp.connect(g); out(g, .028 * v, 0, .6);
  };
  const whoosh = (t, len = .45) => { // matches the card sliding in
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(4500, t); f.frequency.exponentialRampToValueAtTime(600, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + len * .25); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    n.connect(f); f.connect(g); out(g, .14, .2, .3); n.stop(t + len + .05);
  };
  const riser = (t, len) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(7000, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(1, t + len);
    n.connect(f); f.connect(g); out(g, .1, 0, .2); n.stop(t + len);
  };

  // ---- Party: the half-time 808 beat ----
  const party = () => {
    const HOOK = [0, null, 2, 1, null, 2, 0, null, 1, null, 2, null, 3, 2, 1, null]; // chord-tone index per 16th
    const KICKS = [[0, 7, 10], [0, 3, 10, 11], [0, 7, 10, 14], [0, 6, 10]];
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar, chord = CH[prog[b % prog.length]].map(n => n + key);
      const intro = b === 0, last = b === bars - 1;
      pad(t0, chord.map(n => n - 12), bar, intro ? 1.4 : 1);
      // Hook: chord tones an octave up, the 4th "tone" is the root two octaves up.
      const tones = [...chord, chord[0] + 12].map(n => hz(n + 12));
      HOOK.forEach((k, s) => { if (k !== null && !(intro && s % 2)) pluck(t0 + s * step, tones[k], intro ? .8 : 1, s % 4 === 0 ? 0 : (s % 2 ? .25 : -.25)); });
      if (intro) { // build into the first drop
        riser(t0 + bar * .5, bar * .5);
        for (let s = 8; s < 16; s += s < 12 ? 2 : 1) clap(t0 + s * step, .35 + s * .03);
        kick(t0, .8);
        continue;
      }
      if (b % barsPer === 0) { whoosh(t0); if ((b / barsPer) % 2 === 1 || b === 1) crash(t0, b === 1 ? 1.3 : .8); }
      const kp = KICKS[(b + (h & 3)) % KICKS.length];
      const root = sub(chord[0]);
      kp.forEach((s, j) => {
        kick(t0 + s * step);
        const next = kp[j + 1] ?? 16;
        bass(t0 + s * step, root, (next - s) * step * .95, j === kp.length - 1 && b % 2 ? root * 2 : 0);
      });
      clap(t0 + 8 * step);
      if (b % 4 === 3) clap(t0 + 15 * step, .5);
      // Rolling hats: 16ths, with 32nd-note rolls at the end of every other bar.
      for (let s = 0; s < 16; s++) {
        const acc = s % 4 === 0 ? 1 : s % 2 ? .55 : .75;
        if (b % 2 === 1 && s >= 12) { hat(t0 + s * step, acc, false, .3); hat(t0 + (s + .5) * step, .5, false, -.3); }
        else if (b % 4 === 2 && s >= 13) { for (let r = 0; r < 3; r++) hat(t0 + (s + r / 3) * step, .6, false, .2); }
        else hat(t0 + s * step, acc, s === 14 && b % 2 === 0, s % 2 ? .25 : -.15);
      }
      if (last) riser(t0 + bar * .5, bar * .5);
    }
    // End frame: one big hit and a ringing chord.
    const fin = CH[prog[0]].map(n => n + key);
    kick(end, 1.1); crash(end, 1.5); clap(end, .8);
    bass(end, sub(fin[0]), Math.min(1.4, endHold));
    pad(end, fin.map(n => n - 12), Math.max(.4, endHold - .5), 1.8);
    [...fin, fin[0] + 12].forEach((n, j) => pluck(end + j * .06, hz(n + 12), 1.1, (j - 1.5) * .3));
  };

  // Swung 16ths: every other 16th comes a little late, which makes a groove bounce.
  const swung = (t0, s, sw, st = step) => t0 + (s + (s % 2 ? sw : 0)) * st;
  const pick = list => list[(h >>> 5) % list.length];

  // ---- Dhol: a bhangra groove ----
  const dagga = (t, v = 1) => { // the dhol's bass side: a deep boom that drops in pitch
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(56, t + .09);
    env(g.gain, t, 1, .002, .36); o.connect(g); out(g, .9 * v); o.start(t); o.stop(t + .42);
    const n = noiseSrc(t), f = ac.createBiquadFilter(), ng = ac.createGain();
    f.type = 'lowpass'; f.frequency.value = 380; env(ng.gain, t, 1, .001, .06);
    n.connect(f); f.connect(ng); out(ng, .5 * v); n.stop(t + .1);
  };
  const tilli = (t, v = 1, pan = .15) => { // the thin stick on the treble side: a sharp, bright slap
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 1.3; env(g.gain, t, 1, .001, .055);
    n.connect(f); f.connect(g); out(g, .42 * v, pan, .12); n.stop(t + .08);
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(560, t); o.frequency.exponentialRampToValueAtTime(400, t + .035);
    env(og.gain, t, 1, .002, .07); o.connect(og); out(og, .16 * v, pan); o.start(t); o.stop(t + .1);
  };
  const chimta = (t, v = 1) => { // jingles
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 6500; env(g.gain, t, 1, .001, .1);
    n.connect(f); f.connect(g); out(g, .11 * v, -.35, .1); n.stop(t + .14);
  };
  const tumbi = (t, f, v = 1, pan = .12) => { // a twangy one-string pluck
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(6200, t); lp.frequency.exponentialRampToValueAtTime(1300, t + .13);
    env(g.gain, t, 1, .002, .24);
    for (const [type, mul, det, lvl] of [['sawtooth', 1, 0, .6], ['square', 2, 6, .25]]) {
      const o = ac.createOscillator(), og = ac.createGain(); o.type = type; o.detune.value = det; og.gain.value = lvl;
      o.frequency.setValueAtTime(f * mul * .97, t); o.frequency.exponentialRampToValueAtTime(f * mul, t + .03);
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + .3);
    }
    lp.connect(g); out(g, .12 * v, pan, .22);
  };
  const softBass = (t, f, len, v = 1) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); out(g, .5 * v); o.start(t); o.stop(t + len + .02);
  };
  const dhol = () => {
    const dprog = pick(DHOL_PROGS), SW = .26;
    const RIFF = [2, null, 0, 0, null, 0, 1, null, 2, null, 0, 0, null, 0, 1, 0]; // root, fifth, octave
    const BOOM = { 0: 1, 3: .55, 8: 1, 11: .55, 14: .45 };
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar, chord = MAJ[dprog[b % dprog.length]].map(n => n + key);
      const intro = b === 0, last = b === bars - 1;
      pad(t0, chord.map(n => n - 12), bar, .55);
      const tones = [chord[0], chord[0] + 7, chord[0] + 12].map(n => hz(n + 12));
      RIFF.forEach((k, s) => { if (k !== null && !(intro && s < 8)) tumbi(swung(t0, s, SW), tones[k], s % 4 === 0 ? 1 : .75, s % 2 ? .2 : -.1); });
      if (intro) { // a dhol roll that builds into the first card
        for (let s = 0; s < 16; s++) tilli(swung(t0, s, SW), .25 + s * .045, s % 2 ? .2 : -.2);
        dagga(t0, .7); dagga(t0 + 12 * step, .6); dagga(t0 + 14 * step, .8);
        continue;
      }
      if (b % barsPer === 0) { whoosh(t0, .35); if ((b / barsPer) % 2 === 1 || b === 1) crash(t0, b === 1 ? 1.2 : .7); }
      const fill = b % 4 === 3;
      for (let s = 0; s < 16; s++) {
        const t = swung(t0, s, SW);
        if (BOOM[s] && !(fill && s > 11)) { dagga(t, BOOM[s]); softBass(t, sub(chord[0]) * 2, step * 1.6, BOOM[s]); }
        if (fill && s >= 12) dagga(t, .55 + (s - 12) * .12);
        if (s !== 0 && s !== 8) tilli(t, s % 4 === 0 ? 1 : s % 2 ? .45 : .7, s % 2 ? .22 : -.12);
        if (s % 2 === 0) chimta(t, s % 8 === 4 ? 1 : .6);
      }
      if (last) riser(t0 + bar * .5, bar * .5);
    }
    const fin = MAJ[dprog[0]].map(n => n + key);
    dagga(end, 1.2); tilli(end, 1); tilli(end + .03, .8); crash(end, 1.4); chimta(end, 1);
    softBass(end, sub(fin[0]) * 2, Math.min(1.2, endHold));
    pad(end, fin.map(n => n - 12), Math.max(.4, endHold - .5), 1.4);
    [...fin, fin[0] + 12].forEach((n, j) => tumbi(end + j * .07, hz(n + 12), 1, (j - 1.5) * .3));
  };

  // ---- Arcade: bouncy 8-bit chiptune at double speed ----
  const pulseWave = duty => { // a square wave with a thinner pulse: the classic handheld-console sound
    const N = 40, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) im[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
    return ac.createPeriodicWave(re, im);
  };
  const P25 = pulseWave(.25), P12 = pulseWave(.125);
  const chip = (t, f, len, wave, lvl, pan = 0, send = .12) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.setPeriodicWave(wave); o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .003);
    g.gain.setValueAtTime(1, t + len * .8); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); out(g, lvl, pan, send); o.start(t); o.stop(t + len + .02);
  };
  const triBass = (t, f, len) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .004);
    g.gain.setValueAtTime(1, t + len * .7); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); out(g, .55); o.start(t); o.stop(t + len + .02);
  };
  const chipKick = (t, v = 1) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle';
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(48, t + .07);
    env(g.gain, t, 1, .001, .14); o.connect(g); out(g, .9 * v); o.start(t); o.stop(t + .18);
  };
  const chipSnare = (t, v = 1) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 1400; env(g.gain, t, 1, .001, .11);
    n.connect(f); f.connect(g); out(g, .32 * v, 0, .1); n.stop(t + .14);
  };
  const chipHat = (t, v = 1) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'highpass'; f.frequency.value = 9000; env(g.gain, t, 1, .001, .02);
    n.connect(f); f.connect(g); out(g, .12 * v, .25); n.stop(t + .04);
  };
  const arcade = () => {
    const aprog = pick(ARCADE_PROGS), hs = bar / 32; // 32 steps a bar: twice as fast as the others
    // The tune: chord-tone index per step (4 = the root an octave up), with how many steps each note lasts.
    const TUNE = [[0, 0, 2], [3, 2, 1], [4, 1, 2], [6, 0, 2], [8, 4, 3], [12, 2, 2], [14, 1, 2], [16, 0, 2], [19, 1, 1], [20, 2, 2], [22, 4, 2], [24, 3, 3], [28, 2, 2], [30, 1, 2]];
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar, chord = MAJ[aprog[b % aprog.length]].map(n => n + key);
      const intro = b === 0, last = b === bars - 1;
      const tones = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12].map(n => hz(n + 12));
      const alt = b % 2 ? 1 : 0; // every other bar the tune answers itself a step higher
      TUNE.forEach(([s, k, len]) => chip(t0 + s * hs, tones[Math.min(4, k + (alt && s >= 16 ? 1 : 0))], len * hs, P25, .055, .08, .15));
      for (let s = 0; s < 32; s++) chip(t0 + s * hs, hz(chord[s % 3] + 24), hs * .7, P12, .018, -.3, 0); // the fizzy arpeggio
      if (intro) { chipKick(t0 + 24 * hs, .7); chipKick(t0 + 28 * hs, .8); for (let s = 28; s < 32; s++) chipSnare(t0 + s * hs, .5 + (s - 28) * .12); continue; }
      if (b % barsPer === 0) { // a quick rising blip on each new card
        chord.concat(chord[0] + 12).forEach((n, j) => chip(t0 + j * .035, hz(n + 24), .05, P12, .05, .2, .1));
        if ((b / barsPer) % 2 === 1 || b === 1) crash(t0, .7);
      }
      for (let s = 0; s < 32; s++) {
        const t = t0 + s * hs;
        if (s % 16 === 0 || s % 16 === 10) chipKick(t);
        if (s % 8 === 4) chipSnare(t);
        if (s % 2 === 0) chipHat(t, s % 4 === 0 ? 1 : .6);
        if (s % 2 === 0) triBass(t, sub(chord[0]) * (s % 4 === 0 ? 2 : 4), hs * 1.8);
      }
      if (b % 4 === 3) for (let s = 28; s < 32; s++) chipSnare(t0 + s * hs, .7);
      if (last) riser(t0 + bar * .5, bar * .5);
    }
    const fin = MAJ[aprog[0]].map(n => n + key);
    [...fin, fin[0] + 12, fin[1] + 12, fin[2] + 12].forEach((n, j) => chip(end + j * .045, hz(n + 12), .1, P25, .06, (j - 2.5) * .2));
    chipKick(end, 1.1); crash(end, 1.3);
    [fin[0], fin[1], fin[2]].forEach((n, j) => chip(end + .3, hz(n + 12 * (j ? 1 : 2)), Math.max(.4, endHold - .6), j ? P12 : P25, .04, (j - 1) * .3, .3));
    triBass(end, sub(fin[0]) * 2, Math.min(1.2, endHold));
  };

  // ---- Comedy: a sneaky cartoon caper ----
  const marimba = (t, f, v = 1, pan = 0) => {
    for (const [mul, lvl, dec] of [[1, 1, .45], [4, .22, .12], [9.9, .06, .03]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * mul;
      env(g.gain, t, lvl, .002, dec); o.connect(g); out(g, .24 * v, pan, .18); o.start(t); o.stop(t + dec + .05);
    }
  };
  const pizz = (t, f, v = 1) => { // a plucked double bass
    const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(300, t + .15);
    env(g.gain, t, 1, .003, .26); o.connect(lp); lp.connect(g); out(g, .7 * v, -.05, .08); o.start(t); o.stop(t + .3);
  };
  const block = (t, high, v = 1) => { // woodblock: tick, tock
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = high ? 1250 : 880;
    env(g.gain, t, 1, .001, .045); o.connect(g); out(g, .16 * v, high ? .3 : -.3, .1); o.start(t); o.stop(t + .07);
  };
  const shaker = (t, v = 1) => {
    const n = noiseSrc(t), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 6500; f.Q.value = .7; env(g.gain, t, 1, .012, .05);
    n.connect(f); f.connect(g); out(g, .07 * v, .35); n.stop(t + .08);
  };
  const whistle = (t, len = .5) => { // a slide whistle going up, on each new card
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1500, t + len);
    lfo.frequency.value = 7; lg.gain.value = 14; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(1, t + .05); g.gain.setValueAtTime(1, t + len * .8); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); out(g, .06, .15, .3); o.start(t); o.stop(t + len + .02); lfo.start(t); lfo.stop(t + len + .02);
  };
  const comedy = () => {
    const cprog = pick(COMEDY_PROGS), SW = .32;
    const MEL = [0, null, 1, 2, null, 1, 0, null, 2, null, 3, 2, 1, null, 0, null]; // chord-tone index per 16th
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar, chord = CH[cprog[b % cprog.length]].map(n => n + key);
      const next = CH[cprog[(b + 1) % cprog.length]].map(n => n + key);
      const intro = b === 0, last = b === bars - 1;
      const tones = [...chord, chord[0] + 12].map(n => hz(n + 12));
      const sneak = b % 2 === 1; // every other bar the tune sneaks up with a little grace note
      MEL.forEach((k, s) => {
        if (k === null || (intro && s >= 12)) return;
        const t = swung(t0, s, SW);
        if (sneak && s % 4 === 2) marimba(t - .045, tones[k] / Math.pow(2, 1 / 12), .5, .15);
        marimba(t, tones[k], s % 4 === 0 ? 1 : .8, s % 2 ? .2 : -.1);
      });
      // Walking pizzicato bass: root, fifth, octave, fifth, then a step into the next chord.
      const r = sub(chord[0]) * 2;
      [[0, 1], [4, 1.5], [8, 2], [12, 1.5]].forEach(([s, m]) => pizz(swung(t0, s, SW), r * m, s ? .8 : 1));
      pizz(swung(t0, 14, SW), sub(next[0]) * 2 * Math.pow(2, -1 / 12), .6);
      for (let s = 2; s < 16; s += 4) block(swung(t0, s, SW), s % 8 === 2, intro ? .6 : 1);
      if (intro) { marimba(t0 + 12 * step, tones[3], .9); marimba(t0 + 13 * step, tones[2], .8); marimba(t0 + 14 * step, tones[1], .8); marimba(t0 + 15 * step, tones[0], .9); continue; }
      if (b % barsPer === 0) { whistle(t0 - .2, .45); if (b === 1) crash(t0, .6); }
      for (let s = 0; s < 16; s += 2) shaker(swung(t0, s, SW), s % 4 === 0 ? 1 : .6);
      kick(t0, .38); kick(t0 + 8 * step, .3);
      if (last) riser(t0 + bar * .5, bar * .5);
    }
    // Ta-da: the last chord turns major, a happy ending.
    const root = CH[cprog[0]][0] + key, fin = [root, root + 4, root + 7, root + 12];
    whistle(end - .3, .35); crash(end, 1);
    fin.forEach((n, j) => marimba(end + j * .05, hz(n + 12), 1.1, (j - 1.5) * .3));
    for (let i = 0; i < 10; i++) marimba(end + .3 + i * .055, hz(fin[i % 4] + 24), .35, i % 2 ? .3 : -.3);
    pizz(end, sub(root) * 2, 1.1);
    pad(end + .2, fin.slice(0, 3).map(n => n - 12), Math.max(.4, endHold - .6), 1);
  };

  // Lighter styles play into the bus louder, so every style ends up about as loud as Party.
  bus.gain.value = { dhol: 2.8, comedy: 3.2 }[style] || 1;
  if (punchy) { comp.threshold.value = -30; comp.ratio.value = 8; comp.attack.value = .001; }
  ({ dhol, arcade, comedy }[style] || party)();
  return ac.startRendering();
}
