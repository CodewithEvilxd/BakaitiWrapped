import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, groupNameFromFile } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildPlayers, buildReport, buildPoster, buildReceipt, buildLabel, buildNews, buildMixtape, buildBoarding, recap, ROLES } from '../../public/js/cards.js';
import { ROASTS, ROLE_ROASTS, YOUNG, GROWN } from '../../public/js/roasts.js';
import { makeChat, GROUPS } from '../../public/js/sample.js';

const NNBSP = ' ', LRM = '‎';

test('iPhone export, US dates, 12h clock with narrow space, system lines, media, edits, multi-line', () => {
  const txt = [
    `[03/14/26, 9:15:03${NNBSP}PM] Goa Gang: ${LRM}Messages and calls are end-to-end encrypted.`,
    `[03/14/26, 9:15:10${NNBSP}PM] Sam Lee: hey all 😂`,
    `[03/14/26, 9:16:10${NNBSP}PM] Jo: ${LRM}image omitted`,
    `[03/14/26, 9:17:10${NNBSP}PM] Jo: line one`, 'line two',
    `[03/14/26, 11:17:10${NNBSP}PM] Sam Lee: ${LRM}This message was deleted.`,
    `[03/15/26, 1:17:10${NNBSP}AM] Jo: late night ${LRM}<This message was edited>`,
  ].join('\n');
  const m = parse(txt);
  assert.equal(m.length, 5);
  assert.equal(m[0].who, 'Sam Lee');
  assert.equal(new Date(m[0].t).getMonth(), 2);
  assert.equal(new Date(m[0].t).getHours(), 21);
  assert.equal(m[1].media, true);
  assert.equal(m[2].tx, 'line one\nline two');
  assert.equal(m[3].del, true);
  assert.equal(m[4].tx, 'late night');
  assert.equal(new Date(m[4].t).getHours(), 1);
});

test('Android export, day-first dates, 24h clock, system lines skipped', () => {
  const txt = [
    '25/12/2026, 10:02 - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.',
    '25/12/2026, 10:02 - Priya created group "Fam"',
    '25/12/2026, 10:05 - Priya: Merry Christmas',
    '25/12/2026, 22:40 - Rahul: <Media omitted>',
    '26/12/2026, 00:01 - Rahul: ok: fine',
  ].join('\n');
  const m = parse(txt);
  assert.equal(m.length, 3);
  assert.equal(new Date(m[0].t).getDate(), 25);
  assert.equal(new Date(m[0].t).getMonth(), 11);
  assert.equal(m[1].media, true);
  assert.equal(m[2].tx, 'ok: fine');
});

test('Android 12h lowercase am/pm and dotted European dates', () => {
  assert.equal(new Date(parse('5/1/26, 9:05 pm - A: hi\n13/1/26, 7:00 am - B: yo')[0].t).getHours(), 21);
  const de = parse('24.12.26, 18:30 - Oma: Frohe Weihnachten\n25.12.26, 09:00 - Max: danke');
  assert.equal(de.length, 2);
  assert.equal(new Date(de[0].t).getMonth(), 11);
});

test('group name from export file names', () => {
  assert.equal(groupNameFromFile('WhatsApp Chat - Goa Gang.zip'), 'Goa Gang');
  assert.equal(groupNameFromFile('WhatsApp Chat with Hostel 4B.txt'), 'Hostel 4B');
  assert.equal(groupNameFromFile('WhatsApp Chat - Fam (1).zip'), 'Fam');
  assert.equal(groupNameFromFile('_chat.txt'), '');
});

test('every sample group builds a full set of cards', () => {
  for (const g of Object.values(GROUPS)) {
    const S = analyze(parse(makeChat(g, 2026)), 2026);
    assert.ok(S.total > 500, g.group);
    const cards = buildCards(S, { group: g.group, host: 'example.com' });
    assert.ok(cards.length >= 11, g.group + ' ' + cards.length);
    assert.ok(recap(S, { group: g.group }).includes('The Heartbeat'));
  }
});

test('names are escaped in card HTML', () => {
  const txt = Array.from({ length: 12 }, (_, i) => `01/02/2026, 10:${String(i).padStart(2, '0')} - <img src=x onerror=alert(1)>: hi`).join('\n');
  const S = analyze(parse(txt), 2026), o = { group: '<b>x</b>', me: '<img src=x onerror=alert(1)>' };
  const cards = [...buildCards(S, o), ...buildPlayers(S, o), buildReport(S, o), buildPoster(S, o), buildReceipt(S, o), buildLabel(S, o), buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o)];
  assert.ok(cards.every(c => !c.html.includes('<img src=x') && !c.html.includes('<b>x</b>')));
});

test('everyone gets a role, a rating and stats; player cards and report build', () => {
  for (const g of Object.values(GROUPS)) {
    const S = analyze(parse(makeChat(g, 2026)), 2026);
    for (const p of S.people) {
      assert.ok(ROLES[p.role], `${p.d} has role ${p.role}`);
      assert.ok(p.ovr >= 40 && p.ovr <= 99, `${p.d} ovr ${p.ovr}`);
      assert.equal(p.stats.length, 6);
      assert.ok(p.stats.every(([, v]) => v >= 1 && v <= 99));
    }
    assert.equal(S.talker.role, 'talker');
    const players = buildPlayers(S, { group: g.group });
    assert.equal(players.length, Math.min(12, S.people.length));
    assert.ok(buildReport(S, { group: g.group }).html.includes('PROMOTED'));
    assert.ok(buildPoster(S, { group: g.group }).html.includes('STARRING'));
    assert.ok(buildNews(S, { group: g.group }).html.includes('DAILY BAKAITI'));
    assert.ok(buildMixtape(S, { group: g.group }).html.includes('SIDE A'));
    assert.ok(buildBoarding(S, { group: g.group }).html.includes('BAKAITI AIRWAYS'));
  }
});

test('picking your name adds your card and puts your player card first', () => {
  const S = analyze(parse(makeChat(GROUPS.hostel, 2026)), 2026);
  const me = S.people[3].n;
  const plain = buildCards(S, { group: 'H' }), mine = buildCards(S, { group: 'H', me });
  assert.equal(mine.length, plain.length + 1);
  assert.equal(mine[1].key, 'you');
  assert.ok(mine[1].html.includes(S.people[3].d));
  assert.ok(buildPlayers(S, { group: 'H', me })[0].html.includes(S.people[3].d));
});

test('roast bank: at least 4 lines per key, Hinglish only for Hinglish chats', () => {
  for (const [k, v] of Object.entries({ ...ROASTS, ...ROLE_ROASTS })) if (!k.endsWith('H')) assert.ok(v.length >= 4, k);
  const total = Object.values(ROASTS).flat().length + Object.values(ROLE_ROASTS).flat().length + Object.values(YOUNG).flat().length;
  assert.ok(total >= 200, 'roast lines: ' + total);
  assert.equal(analyze(parse(makeChat(GROUPS.hostel, 2026)), 2026).hi, true);
  const en = Array.from({ length: 40 }, (_, i) => `01/02/2026, 10:${String(i).padStart(2, '0')} - ${i % 2 ? 'Ann' : 'Bob'}: see you at the game tonight`).join('\n');
  assert.equal(analyze(parse(en), 2026).hi, false);
  // Slang lines only for chats that talk that way: the family group gets plain English.
  assert.equal(analyze(parse(makeChat(GROUPS.family, 2026)), 2026).young, false);
  assert.equal(analyze(parse(makeChat(GROUPS.hostel, 2026)), 2026).young, true);
  assert.equal(analyze(parse(en), 2026).young, false);
  // Grown-up jokes for good-morning-and-blessings groups, not for the hostel.
  assert.equal(analyze(parse(makeChat(GROUPS.family, 2026)), 2026).grown, true);
  assert.equal(analyze(parse(makeChat(GROUPS.hostel, 2026)), 2026).grown, false);
  for (const v of Object.values(GROWN).flat()) assert.ok(!Object.values(ROASTS).flat().includes(v), 'grown-up line also in plain bank: ' + v);
  for (const v of Object.values(YOUNG).flat()) assert.ok(!Object.values(ROASTS).flat().includes(v), 'slang line also in plain bank: ' + v);
});
