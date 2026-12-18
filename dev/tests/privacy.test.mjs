// Privacy guard: cards are made to be shared, so they must never carry a full phone number.
// Members the exporter hasn't saved as contacts appear in WhatsApp exports as phone numbers.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildPlayers, buildReport, buildPoster, buildReceipt, buildLabel, buildNews, buildMixtape, buildBoarding, recap } from '../../public/js/cards.js';
import { makeChat, GROUPS } from '../../public/js/sample.js';

const YEAR = 2026;
const visibleText = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

// A real sample chat, with three members turned into unsaved numbers in the formats exports use.
function chatWithNumbers() {
  let txt = makeChat(GROUPS.hostel, YEAR);
  const names = analyze(parse(txt), YEAR).people.map(p => p.n);
  const numbers = ['+91 98765 43210', '+1 (415) 555-2671', '+44 7700 900123'];
  names.slice(0, 3).forEach((n, i) => { txt = txt.split(` - ${n}: `).join(` - ${numbers[i]}: `); });
  return { txt, numbers };
}

test('no card, in any style, prints a full phone number', () => {
  const { txt, numbers } = chatWithNumbers();
  const S = analyze(parse(txt), YEAR);
  const shown = S.people.filter(p => numbers.includes(p.n));
  assert.equal(shown.length, 3, 'the three numbers should be members of the chat');
  for (const blur of [false, true]) {
    const o = { group: 'Hostel 4B', host: 'bakaitiwrapped.lol', blur, me: numbers[0] };
    const texts = [
      ...[...buildCards(S, o), ...buildPlayers(S, o), buildReport(S, o), buildPoster(S, o), buildReceipt(S, o), buildLabel(S, o), buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o)]
        .filter(Boolean).map(c => visibleText(c.html)),
      recap(S, o),
    ];
    for (const n of numbers) {
      const digits = n.replace(/\D/g, '');
      for (const t of texts) {
        // Neither the number as written nor any 7-digit run of it may appear.
        assert.ok(!t.includes(n), `full number "${n}" appears (blur=${blur})`);
        assert.ok(!t.replace(/\D/g, ' ').split(/\s+/).some(run => run.length >= 7 && digits.includes(run)),
          `a long run of the digits of "${n}" appears (blur=${blur})`);
      }
    }
  }
});

test('a masked number keeps the country code and last four digits, so the group can tell who it is', () => {
  const { txt } = chatWithNumbers();
  const S = analyze(parse(txt), YEAR);
  const d = Object.fromEntries(S.people.map(p => [p.n, p.d]));
  assert.equal(d['+91 98765 43210'], '+91 •••• 3210');
  assert.equal(d['+1 (415) 555-2671'], '+1 •••• 2671');
  assert.equal(d['+44 7700 900123'], '+44 •••• 0123');
});

test('a message carrying a phone number never becomes the catchphrase', () => {
  const lines = [];
  for (let i = 0; i < 40; i++) {
    const mm = String(i % 60).padStart(2, '0');
    lines.push(`03/0${1 + (i % 9)}/2026, 10:${mm} - Asha: call me on 9876543210`);
    lines.push(`03/0${1 + (i % 9)}/2026, 11:${mm} - Ravi: ok`);
  }
  const S = analyze(parse(lines.join('\n')), YEAR);
  assert.ok(!S.phrase || (S.phrase[0].match(/\d/g) || []).length < 7, `catchphrase carries a number: ${S.phrase && S.phrase[0]}`);
});
