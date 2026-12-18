// Members in other time zones: a WhatsApp export uses the exporting phone's clock for everyone, so a friend
// abroad chatting in their afternoon shows up at night. Night Owl must go to the real night owl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, clockOffset } from '../../public/js/analyze.js';

// A seeded random, so the test chat is the same every run.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

// One month of messages. hours: the person's own clock; shift: hours their clock is ahead of the export's.
function chat(people) {
  const msgs = [];
  for (let day = 2; day <= 27; day++)
    for (const { who, hours, per, shift = 0, gm } of people) {
      for (let i = 0; i < per; i++) {
        const local = pick(hours) + rnd(), ex = local - shift;
        msgs.push({ who, t: new Date(2026, 1, day, 0, 0).getTime() + Math.round(ex * 60) * 60e3, tx: 'see you there' });
      }
      if (gm) msgs.push({ who, t: new Date(2026, 1, day, 0, 0).getTime() + Math.round((gm + rnd() - shift) * 60) * 60e3, tx: 'Good morning all' });
    }
  return msgs.sort((a, b) => a.t - b.t);
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const day = range(8, 22), owl = [...range(13, 23), 0, 0, 1, 1, 2, 2, 3];

test('a friend abroad does not win Night Owl for chatting in their afternoon', () => {
  const people = [
    { who: 'Maya Lopez', hours: day, per: 10 },
    { who: 'Jordan Lee', hours: owl, per: 9, gm: 11 },     // a real night owl, says good morning late
    { who: 'Priya Nair', hours: day, per: 12, shift: 10.5 }, // in India, 10.5 hours ahead of the export
    { who: 'Oliver Grant', hours: day, per: 4, shift: 5, gm: 7.5 }, // in London: too few messages for the sleep gap, says good morning
  ];
  const S = analyze(chat(people), 2026);
  const by = Object.fromEntries(S.people.map(p => [p.n, p]));
  assert.equal(by['Maya Lopez'].off, 0);
  assert.equal(by['Jordan Lee'].off, 0);
  const gap = Math.abs(((by['Priya Nair'].off - 10.5) % 24 + 36) % 24 - 12); // hours apart on a 24-hour clock
  assert.ok(gap <= 1, `Priya's offset: ${by['Priya Nair'].off}`);
  assert.equal(by['Oliver Grant'].off, 5);
  assert.equal(S.owl.n, 'Jordan Lee');
  assert.ok(by['Priya Nair'].night / by['Priya Nair'].c < .05, 'Priya barely chats at night on her own clock');
  assert.ok(by['Priya Nair'].hr >= 8 && by['Priya Nair'].hr <= 22, `Priya's busiest hour is in her day: ${by['Priya Nair'].hr}`);
});

test('without the guess, the friend abroad would have looked like the night owl', () => {
  // Priya's messages on the export's clock: most fall between 9:30 PM and noon.
  const hf = chat([{ who: 'Priya Nair', hours: day, per: 12, shift: 10.5 }]).map(m => { const d = new Date(m.t); return d.getHours() + d.getMinutes() / 60; });
  assert.ok(hf.filter(h => h < 5).length / hf.length > .25);
  assert.notEqual(clockOffset(hf, []), 0);
});

test('same time zone stays at zero: short chats, no clear sleep gap, or a normal good morning', () => {
  assert.equal(clockOffset(Array(50).fill(3), []), 0);                       // too few messages to judge
  assert.equal(clockOffset(range(0, 23).flatMap(h => Array(10).fill(h + .5)), []), 0); // chats around the clock
  assert.equal(clockOffset(Array(300).fill(1.5), [8.2, 7.9, 9.1, 10.5]), 0);  // odd hours, but mornings are mornings
  assert.ok(Math.abs(clockOffset([], [19.5, 20, 21, 20.5])) >= 11);           // good morning at 8 PM: the other side of the world
});

test('nobody in the sample groups is moved to another time zone', async () => {
  // Every built-in group in every region chats on one clock, so the guess must leave them all alone.
  const { makeChat, groupsFor } = await import('../../public/js/sample.js');
  const { parse } = await import('../../public/js/parser.js');
  for (const r of ['in', 'us', 'eu', 'latam', 'me', 'af', 'asia'])
    for (const [k, g] of Object.entries(groupsFor(r))) {
      const moved = analyze(parse(makeChat(g, 2026)), 2026).people.filter(p => p.off).map(p => `${p.n} (${p.off})`);
      assert.deepEqual(moved, [], `${r} ${k}`);
    }
});
