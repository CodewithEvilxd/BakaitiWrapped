// Videos carry the highlights only, about 25 seconds. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildPlayers } from '../../public/js/cards.js';
import { readFileSync } from 'node:fs';
import { makeChat, groupsFor } from '../../public/js/sample.js';
import { pickForVideo, VIDEO_CARDS } from '../../public/js/highlights.js';

const YEAR = 2026, REGIONS = ['in', 'us', 'eu', 'latam', 'me', 'af', 'asia'];
const PER = 2.9, END = 1.8; // seconds per card and for the end screen, as in video.js
const length = n => (n + 1) * PER + END; // +1 for the title screen

function* everyGroup() {
  for (const r of REGIONS) for (const g of Object.values(groupsFor(r))) yield { r, g, S: analyze(parse(makeChat(g, YEAR)), YEAR) };
}

test('story video: intro first, awards last, the Legend and your card in, about 25 seconds', () => {
  for (const { r, g, S } of everyGroup()) {
    for (const me of ['', S.people[S.people.length - 1].n]) {
      const cards = buildCards(S, { group: g.group, me });
      const v = pickForVideo('stories', cards, S, me);
      const keys = v.map(c => c.key), where = `${r}/${g.group}${me ? ' (with you)' : ''}`;
      assert.ok(v.length <= VIDEO_CARDS, `${where}: ${v.length} cards`);
      assert.ok(length(v.length) <= 25.1, `${where}: ${length(v.length).toFixed(1)} s`);
      assert.equal(keys[0], 'intro', `${where}: does not open on the intro`);
      assert.equal(keys.at(-1), 'awards', `${where}: does not end on the awards`);
      if (cards.some(c => c.key === 'ghost')) assert.ok(keys.includes('ghost'), `${where}: the Legend is left out`);
      if (me) assert.ok(keys.includes('you'), `${where}: your own card is left out`);
      const order = keys.map(k => cards.findIndex(c => c.key === k));
      assert.deepEqual(order, [...order].sort((a, b) => a - b), `${where}: cards out of story order`);
    }
  }
});

test('player video: you first, every award winner before anyone else, the Legend included', () => {
  for (const { r, g, S } of everyGroup()) {
    const me = S.people[S.people.length - 1].n;
    const cards = buildPlayers(S, { group: g.group, me });
    const v = pickForVideo('players', cards, S, me), where = `${r}/${g.group}`;
    const people = v.map(c => S.people.find(p => `player-${p.rank}` === c.key));
    assert.ok(v.length <= VIDEO_CARDS && length(v.length) <= 25.1, `${where}: ${v.length} players`);
    assert.equal(new Set(v.map(c => c.key)).size, v.length, `${where}: a player appears twice`);
    if (cards.length > 1) assert.equal(people[0].n, me, `${where}: your card is not first`);
    const legend = S.people.find(p => p.role === 'ghost');
    if (legend) assert.ok(people.includes(legend), `${where}: the Legend is left out`);
  }
});

test('short sets are left whole', () => {
  const few = [{ key: 'poster' }];
  assert.deepEqual(pickForVideo('poster', few, null), few);
});

// How many people are named at least once and at least twice across a set of cards.
const vis = h => h.replace(/<[^>]*>/g, ' ');
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function coverage(cards, S) {
  const text = cards.map(c => vis(c.html)).join(' ');
  const n = S.people.map(p => (text.match(new RegExp(`(^|[^\\p{L}\\p{N}])${esc(p.d)}(?![\\p{L}\\p{N}])`, 'gu')) || []).length);
  return { once: n.filter(x => x >= 1).length, twice: n.filter(x => x >= 2).length, of: n.length };
}

test('in every sample group, everyone is named at least twice in the story video', () => {
  for (const { r, g, S } of everyGroup()) {
    const v = pickForVideo('stories', buildCards(S, { group: g.group }), S);
    const c = coverage(v, S);
    assert.equal(c.twice, c.of, `${r}/${g.group}: only ${c.twice} of ${c.of} named twice`);
  }
});

test('with Hide names on, the video still picks cards by real names', () => {
  for (const { g, S } of everyGroup()) {
    const plain = buildCards(S, { group: g.group }), hidden = buildCards(S, { group: g.group, blur: true });
    const a = pickForVideo('stories', plain, S).map(c => c.key), b = pickForVideo('stories', hidden, S, '', plain).map(c => c.key);
    assert.deepEqual(b, a, `${g.group}: Hide names changed which cards are picked`);
  }
});

// A 12-person group where the quiet members do different things: some only revive the chat after a
// quiet night, one posts the photos, one edits, one is up at 2 AM. The fixed pick names only the busy
// six; the picker should name more people, and never fewer.
function bigGroup() {
  const names = ['Aarav', 'Bina', 'Chirag', 'Devika', 'Esha', 'Farhan', 'Gita', 'Harsh', 'Ishaan', 'Jaya', 'Kabir', 'Lata'];
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pad = n => String(n).padStart(2, '0'), lines = [];
  for (let d = 0; d < 200; d++) {
    const t = new Date(2026, 0, 1 + d), day = `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/2026`;
    lines.push(`${day}, 09:00 - ${names[8 + (d % 3)]}: good morning everyone`); // revivers: Ishaan, Jaya, Kabir
    if (d % 4 === 0) lines.push(`${day}, 02:${pad(d % 60)} - ${names[11]}: still up`); // Lata, the night owl
    for (let i = 0; i < 18; i++) {
      let w = rnd() * 78, k = 0; while (w > 12 - k) { w -= 12 - k; k++; } // busier members talk more
      lines.push(`${day}, ${pad(10 + Math.floor(i / 2))}:${pad((i * 7) % 60)} - ${names[Math.min(k, 7)]}: ${['haha', 'ok', 'when?', 'nice', 'sure', 'lol same'][i % 6]}`);
    }
    lines.push(`${day}, 20:10 - ${names[9]}: <Media omitted>`, `${day}, 20:12 - ${names[9]}: <Media omitted>`);
    lines.push(`${day}, 20:30 - ${names[10]}: This message was deleted`);
  }
  return lines.join('\n');
}

test('a 12-person group: the video names more people than the fixed pick, never fewer', () => {
  const S = analyze(parse(bigGroup()), YEAR);
  assert.ok(S.people.length >= 12, `only ${S.people.length} people`);
  const cards = buildCards(S, { group: 'Big group' });
  const fixed = ['intro', 'talker', 'ghost', 'likely', 'night', 'persona', 'awards'];
  const before = coverage(cards.filter(c => fixed.includes(c.key)), S), after = coverage(pickForVideo('stories', cards, S), S);
  assert.ok(after.once > before.once || (after.once === before.once && after.twice >= before.twice),
    `picker named ${after.once} once / ${after.twice} twice, the fixed pick ${before.once} / ${before.twice}`);
  // Nobody named on any card can be reached by any pick, so the video must name everyone the cards do.
  assert.equal(after.once, coverage(cards, S).once, 'the video leaves out someone that a card could have named');
  console.log(`  12-person group: named at least once ${before.once} -> ${after.once} of ${after.of} (every card together: ${coverage(cards, S).once}), at least twice ${before.twice} -> ${after.twice}`);
});
