// Video file details that players and apps depend on: the AAC setup in an MP4, and a WebM's length.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ||= globalThis;
globalThis.document ||= { createElement: () => ({}) };
const { aacConfig, lcConfig, isAacConfig, bareAac, soundStats, soundsLike, webmWithDuration } = await import('../../public/js/video.js');

test('the AAC config is taken out of the ES descriptor Safari gives', () => {
  const safari = new Uint8Array([3, 128, 128, 128, 34, 0, 0, 0, 4, 128, 128, 128, 20, 64, 20, 0, 24, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 128, 128, 128, 2, 17, 144, 6, 128, 128, 128, 1, 2]);
  assert.deepEqual([...aacConfig(safari)], [0x11, 0x90], 'AAC-LC, 48 kHz, stereo');
  assert.deepEqual([...aacConfig(safari.buffer)], [0x11, 0x90]);
  assert.deepEqual([...aacConfig(new Uint8Array([0x11, 0x90]))], [0x11, 0x90], 'a bare config (Chrome) is kept as it is');
});

test('the AAC config also comes out of a descriptor that kept the esds version and flags', () => {
  const box = new Uint8Array([0, 0, 0, 0, 3, 25, 0, 0, 0, 4, 17, 64, 21, 0, 0, 0, 0, 2, 113, 0, 0, 2, 113, 0, 5, 2, 18, 16, 6, 1, 2]);
  assert.deepEqual([...aacConfig(box)], [0x12, 0x10], 'AAC-LC, 44.1 kHz, stereo');
});

test('an AAC-LC config can be written from the settings, and told apart from anything else', () => {
  assert.deepEqual([...lcConfig(48000, 2)], [0x11, 0x90]);
  assert.deepEqual([...lcConfig(44100, 2)], [0x12, 0x10]);
  assert.equal(lcConfig(12345, 2), null);
  assert.ok(isAacConfig(new Uint8Array([0x11, 0x90])) && isAacConfig(new Uint8Array([0x12, 0x10])));
  assert.ok(!isAacConfig(new Uint8Array([0, 0, 0, 0, 3])), 'esds bytes are not a config');
  assert.ok(!isAacConfig(new Uint8Array([3, 128])) && !isAacConfig(null));
});

test('an ADTS header is taken off an AAC frame, and a bare frame is left alone', () => {
  const body = [0x21, 0x10, 0x05, 0x00, 0xa0, 0x19, 0x33];
  const len = 7 + body.length;
  const adts = new Uint8Array([0xFF, 0xF1, 0x4C, 0x80 | len >> 11, len >> 3 & 0xFF, (len & 7) << 5 | 0x1F, 0xFC, ...body]);
  assert.deepEqual([...bareAac(adts)], body);
  assert.deepEqual([...bareAac(new Uint8Array(body))], body);
  const wrongLength = adts.slice(); wrongLength[4] = 0;
  assert.equal(bareAac(wrongLength).length, adts.length, 'a frame that only starts like ADTS is kept whole');
});

test('music and noise are told apart', () => {
  const sr = 48000, music = new Float32Array(sr * 2), noise = new Float32Array(sr * 2);
  let r = 1; const rnd = () => ((r = Math.imul(r, 48271) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < music.length; i++) { const t = i / sr; music[i] = .3 * Math.sin(2 * Math.PI * 55 * t) + .1 * Math.sin(2 * Math.PI * 440 * t); noise[i] = 3 * rnd(); }
  const m = soundStats(music), n = soundStats(noise);
  assert.ok(m.zcr < .03 && n.zcr > .3, `zero crossings ${m.zcr} vs ${n.zcr}`);
  assert.ok(soundsLike(m, m), 'music decoded back is like the music');
  assert.ok(soundsLike(soundStats(music.map(x => x * .7)), m), 'a bit quieter after encoding is fine');
  assert.ok(!soundsLike(n, m), 'loud hiss is not the music');
  assert.ok(!soundsLike(soundStats(new Float32Array(sr)), m), 'silence is not the music');
});

// A tiny WebM like MediaRecorder writes: EBML header, then a Segment of unknown size with an Info
// (TimecodeScale only, no Duration) and a Cluster.
const ebml = (id, data) => { const n = data.length; return [...id, 0x80 | n, ...data]; };
const recorded = () => new Uint8Array([
  ...ebml([0x1A, 0x45, 0xDF, 0xA3], ebml([0x42, 0x82], [...Buffer.from('webm')])),
  0x18, 0x53, 0x80, 0x67, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
  ...ebml([0x15, 0x49, 0xA9, 0x66], ebml([0x2A, 0xD7, 0xB1], [0x0F, 0x42, 0x40])),
  0x1F, 0x43, 0xB6, 0x75, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xE7, 0x81, 0x00,
]);

test('a recorded WebM gets its duration in the Info element, the rest unchanged', () => {
  const before = recorded();
  const after = webmWithDuration(before, 25000);
  assert.ok(after, 'the file was fixed');
  assert.equal(after.length, before.length + 11 + 7, 'an 11-byte Duration plus a longer Info size');
  const at = after.findIndex((v, i) => v === 0x44 && after[i + 1] === 0x89 && after[i + 2] === 0x88);
  assert.ok(at > 0, 'a Duration element is there');
  assert.equal(new DataView(after.buffer, at + 3, 8).getFloat64(0), 25000, 'in milliseconds, at the 1 ms timecode scale');
  assert.deepEqual([...after.subarray(after.length - 15)], [...before.subarray(before.length - 15)], 'the Cluster is untouched');
  assert.equal(webmWithDuration(after, 25000), null, 'a file that has a duration is left alone');
  assert.equal(webmWithDuration(new Uint8Array([1, 2, 3, 4]), 1000), null, 'anything else is left alone');
});
