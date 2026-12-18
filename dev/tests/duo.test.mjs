// A chat between two people: the cards read as a pair, not a group.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildReceipt, buildLabel } from '../../public/js/cards.js';
import { makeChat, GROUPS } from '../../public/js/sample.js';

const year = 2026;
const chatOf = members => analyze(parse(makeChat({ ...GROUPS.hostel, members }, year)), year);

test('two-person chats skip group wording', () => {
  const S = chatOf(GROUPS.hostel.members.slice(0, 2));
  assert.equal(S.people.length, 2);
  const html = [...buildCards(S, { group: 'Dev & Arjun' }).map(c => c.html), buildReceipt(S, { group: 'Dev & Arjun' }), buildLabel(S, { group: 'Dev & Arjun' })].join(' ');
  const text = html.replace(/<[^>]+>/g, ' ').replace('Make one for your group', '');
  assert.doesNotMatch(text, /\b(group|squad|gang|everyone|members)\b/i);
  assert.match(text, /You two are/);
  assert.doesNotMatch(S.persona, /group/);
});

test('bigger groups keep group wording', () => {
  const S = chatOf(GROUPS.hostel.members);
  const html = buildCards(S, { group: 'Hostel 4B' }).map(c => c.html).join(' ');
  assert.match(html, /Your group is/);
});
