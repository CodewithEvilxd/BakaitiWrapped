// The globe of made-up groups: its pins, their groups and the land map.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards } from '../../public/js/cards.js';
import { makeChat, GROUPS, groupsFor } from '../../public/js/sample.js';
import { PLACES, VIEW, REGION_IDS, ICONS, PIN_CARDS, placeGroup, pinCards } from '../../public/js/places.js';
import { DOTS, dot } from '../../public/js/globe-points.js';
import { LAND } from '../../public/js/globe-land.js';

const YEAR = 2026;
const R = Math.PI / 180;
const apart = (a, b) => Math.acos(Math.min(1, Math.sin(a.lat * R) * Math.sin(b.lat * R) + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.cos((a.lon - b.lon) * R))) / R;

test('five pins in every region, one for each sample group, with a view to start from', () => {
  for (const r of REGION_IDS) {
    const kinds = PLACES.filter(p => p.region === r).map(p => p.kind).sort();
    assert.deepEqual(kinds, Object.keys(GROUPS).sort(), r);
    assert.ok(VIEW[r], `${r} has a starting view`);
  }
  assert.equal(new Set(PLACES.map(p => p.id)).size, PLACES.length, 'pin ids are unique');
  for (const p of PLACES) assert.ok(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.place, p.id);
});

test('no two pins sit on top of each other', () => {
  for (const [i, a] of PLACES.entries()) for (const b of PLACES.slice(i + 1)) assert.ok(apart(a, b) >= 5, `${a.place} and ${b.place} are ${apart(a, b).toFixed(1)}° apart`);
});

test('the pins show off every format, not just story cards', () => {
  const shown = new Set(PLACES.map(p => p.card));
  for (const k of ['poster', 'receipt', 'report', 'label', 'player-1']) assert.ok(shown.has(k), `some pin shows the ${k}`);
});

test("each pin's group keeps its region's names and gets the card it asks for", () => {
  for (const home of REGION_IDS) for (const p of PLACES) {
    const g = placeGroup(p, home), want = groupsFor(p.region)[p.kind];
    assert.deepEqual(g.members.map(m => m.n), want.members.map(m => m.n), p.id);
    assert.equal(g.group, want.group);
    if (p.region === home) assert.equal(g.seed, want.seed, 'your own region shows the same chat as the hero sample');
  }
  const seeds = PLACES.filter(p => p.kind === 'goa').map(p => placeGroup(p, 'in').seed);
  assert.equal(new Set(seeds).size, seeds.length, 'the trip groups all have different numbers');
  for (const p of PLACES) {
    const g = placeGroup(p, 'in');
    const cards = pinCards(analyze(parse(makeChat(g, YEAR)), YEAR), { group: g.group });
    assert.deepEqual(cards.map(c => c.key), PIN_CARDS, `${p.place}: every card of the watch list, in order`);
    assert.ok(cards.some(c => c.key === p.card), `${p.place}: its pin card "${p.card}" is in what Watch plays`);
    assert.ok(ICONS[p.kind].startsWith('<svg'), `${p.place}: the pin has its own icon`);
  }
});

test('Hinglish stays on the South Asian pins', () => {
  for (const p of PLACES.filter(q => q.region !== 'in')) {
    const g = placeGroup(p, 'in');
    const text = buildCards(analyze(parse(makeChat(g, YEAR)), YEAR), { group: g.group }).map(c => c.html).join(' ');
    assert.ok(!/\b(yaar|bhai|kya|nahi|beta|Doordarshan)\b/i.test(text), `${p.place} has Hinglish`);
  }
});

test('the land map: about a quarter of the dots, land and sea in the right places', () => {
  const bits = Buffer.from(LAND, 'base64');
  assert.equal(bits.length, Math.ceil(DOTS / 8));
  const on = i => (bits[i >> 3] >> (i & 7)) & 1;
  let land = 0;
  for (let i = 0; i < DOTS; i++) land += on(i);
  assert.ok(land / DOTS > 0.22 && land / DOTS < 0.3, `${(land / DOTS * 100).toFixed(1)}% land`);
  // The dot nearest a place says whether it's land.
  const near = (lat, lon) => { let best = 0, bd = 9; for (let i = 0; i < DOTS; i++) { const [a, b] = dot(i); const d = apart({ lat, lon }, { lat: a, lon: b }); if (d < bd) { bd = d; best = i; } } return on(best); };
  for (const [lat, lon, name] of [[28.6, 77.2, 'Delhi'], [52.5, 13.4, 'Berlin'], [19.4, -99.1, 'Mexico City'], [-26.2, 28, 'Johannesburg'], [39.9, 116.4, 'Beijing'], [-25, 134, 'Australia']])
    assert.equal(near(lat, lon), 1, `${name} is land`);
  for (const [lat, lon, name] of [[0, -150, 'Pacific'], [-30, -20, 'South Atlantic'], [-20, 80, 'Indian Ocean'], [35, -40, 'North Atlantic']])
    assert.equal(near(lat, lon), 0, `${name} is sea`);
});
