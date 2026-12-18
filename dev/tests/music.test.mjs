// Which music style a chat gets: it suits the chat, varies between groups, and never changes for one group.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STYLES, pickStyle } from '../../public/js/music.js';

const groups = Array.from({ length: 400 }, (_, i) => `Group ${i}`);
const tally = mood => groups.reduce((t, g) => { const s = pickStyle(mood, g); t[s] = (t[s] || 0) + 1; return t; }, {});
const top = t => Object.entries(t).sort((a, b) => b[1] - a[1])[0][0];

test('there are four styles and a pick is always one of them', () => {
  assert.deepEqual(Object.keys(STYLES), ['party', 'dhol', 'arcade', 'comedy']);
  for (const g of groups.slice(0, 50)) assert.ok(pickStyle({}, g) in STYLES);
});

test('the same group always gets the same music', () => {
  for (const g of groups.slice(0, 50)) assert.equal(pickStyle({ young: true }, g), pickStyle({ young: true }, g));
});

test('different groups get different music, so shared videos don\'t all sound alike', () => {
  const t = tally({ region: 'in' });
  assert.equal(Object.keys(t).length, 4, JSON.stringify(t));
  assert.ok(Math.max(...Object.values(t)) < groups.length * .45, `no style takes over: ${JSON.stringify(t)}`);
});

test('the music leans to the chat\'s mood', () => {
  assert.equal(top(tally({ young: true })), 'party', 'slang-heavy chats lean to the party beat');
  assert.equal(top(tally({ hi: true, region: 'in' })), 'dhol', 'Hinglish chats lean to dhol');
  assert.equal(top(tally({ grown: true })), 'comedy', 'good-morning groups lean to comedy');
  assert.equal(top(tally({ perDay: 80 })), 'arcade', 'very busy chats lean to arcade');
  const g = tally({ grown: true });
  assert.ok((g.party || 0) < (g.comedy || 0) / 3, `few heavy 808 beats for the good-morning crowd: ${JSON.stringify(g)}`);
});

test('dhol only comes up for South Asian or Hinglish chats', () => {
  for (const region of ['us', 'eu', 'latam', 'me', 'af', 'asia']) assert.equal(tally({ region }).dhol, undefined, region);
  assert.ok(tally({ hi: true, region: 'us' }).dhol > 0, 'a Hinglish group abroad can still get dhol');
});
