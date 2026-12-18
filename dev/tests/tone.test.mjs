// Tone guard: nothing a person reads on a card may put them down.
// "Tease the habit, crown the person" — so a word that hints something is wrong
// with someone (or that undercuts their award) must never reach a card.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../../public/js/parser.js';
import { analyze } from '../../public/js/analyze.js';
import { buildCards, buildPlayers, buildReport, buildPoster, buildReceipt, buildLabel, buildNews, buildMixtape, buildBoarding, recap, ROLES } from '../../public/js/cards.js';
import { ROASTS, ROLE_ROASTS, YOUNG, GROWN, PRAISE, LIKELY } from '../../public/js/roasts.js';
import { makeChat, groupsFor } from '../../public/js/sample.js';

const YEAR = 2026;
const REGION_IDS = ['in', 'us', 'eu', 'latam', 'me', 'af', 'asia'];

// Whole words only, so "legend"/"legendary" and "deadline" are not caught by
// "dead", and the role ids ghost/lurker stay usable in code.
const BANNED = ['ghost', 'ghosts', 'ghosted', 'lurker', 'lurking', 'dead', 'zinda',
  'regret', 'regretted', 'ignore', 'ignored', 'useless', 'lazy', 'barely', 'absent'];
const RE = new RegExp(`\\b(${BANNED.join('|')})\\b`, 'i');

// Only what a reader actually sees: drop every tag, so class names, role ids and
// SVG path data cannot trip the check (and cannot hide a bad word either).
const visibleText = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('no roast line in the banks uses a word that puts someone down', () => {
  const banks = { ROASTS, ROLE_ROASTS, YOUNG, GROWN };
  for (const [name, bank] of Object.entries(banks)) {
    for (const [key, lines] of Object.entries(bank)) {
      for (const line of lines) {
        const hit = line.match(RE);
        assert.ok(!hit, `${name}.${key}: "${line}" contains "${hit && hit[0]}"`);
      }
    }
  }
  for (const [key, line] of Object.entries(PRAISE)) {
    const hit = line.match(RE);
    assert.ok(!hit, `PRAISE.${key}: "${line}" contains "${hit && hit[0]}"`);
  }
  for (const [key, line] of Object.entries(LIKELY)) {
    const hit = line.match(RE);
    assert.ok(!hit, `LIKELY.${key}: "${line}" contains "${hit && hit[0]}"`);
  }
});

test('every role title and its short line reads as a compliment', () => {
  for (const [key, role] of Object.entries(ROLES)) {
    assert.ok(role.t && role.t.length > 2, `${key} has no title`);
    assert.ok(role.s && role.s.length > 5, `${key} has no short line`);
    for (const field of ['t', 's', 'm']) {
      const hit = role[field].match(RE);
      assert.ok(!hit, `ROLES.${key}.${field}: "${role[field]}" contains "${hit && hit[0]}"`);
    }
  }
});

test('no card, in any region, shows a word that puts someone down', () => {
  let checked = 0;
  for (const region of REGION_IDS) {
    for (const g of Object.values(groupsFor(region))) {
      const S = analyze(parse(makeChat(g, YEAR)), YEAR);
      const me = S.people[0] && S.people[0].n;
      const o = { group: g.group, host: 'bakaitiwrapped.lol', me };
      const cards = [
        ...buildCards(S, o), ...buildPlayers(S, o),
        buildReport(S, o), buildPoster(S, o), buildReceipt(S, o), buildLabel(S, o),
        buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o),
      ].filter(Boolean);
      for (const c of cards) {
        const text = visibleText(c.html);
        const hit = text.match(RE);
        assert.ok(!hit, `${region}/${g.group}/${c.key}: "${hit && hit[0]}" in: ${text.slice(0, 240)}`);
        checked++;
      }
      const hit = recap(S, o).match(RE);
      assert.ok(!hit, `${region}/${g.group} recap contains "${hit && hit[0]}"`);
    }
  }
  assert.ok(checked > 200, `only ${checked} cards checked`);
});

// Titles used to be hardcoded on each card, which is how "Night owl" survived
// next to "The Night Owl". This catches the whole class, not one instance.
test('no card spells an award title differently from ROLES', () => {
  const canonical = [...new Set(Object.values(ROLES).map(r => r.t))];
  for (const region of REGION_IDS) {
    for (const g of Object.values(groupsFor(region))) {
      const S = analyze(parse(makeChat(g, YEAR)), YEAR);
      const o = { group: g.group, host: 'bakaitiwrapped.lol', me: S.people[0] && S.people[0].n };
      const texts = [
        ...[...buildCards(S, o), ...buildPlayers(S, o), buildReport(S, o), buildPoster(S, o),
            buildReceipt(S, o), buildLabel(S, o), buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o)].filter(Boolean).map(c => visibleText(c.html)),
        recap(S, o),
      ];
      for (const text of texts) {
        for (const title of canonical) {
          // Match the title however it is cased, then insist it is cased canonically.
          const bare = title.replace(/^The /, '');
          for (const m of text.matchAll(new RegExp(`\\b(the )?${bare}\\b`, 'gi'))) {
            const hit = m[0];
            // Allowed: the canonical title, the bare title, all-caps (player cards
            // upper-case it), and all-lowercase (the group verdict uses the words
            // as ordinary prose: "Chaotic night owls with..."). Anything else is a
            // half-capitalised variant, i.e. a title that has drifted.
            const ok = hit === title || hit === bare
              || hit === hit.toUpperCase() || hit === hit.toLowerCase();
            assert.ok(ok, `${region}/${g.group}: found "${hit}" but ROLES says "${title}"`);
          }
        }
      }
    }
  }
});

test('the awards card names each award exactly as ROLES does', () => {
  const S = analyze(parse(makeChat(groupsFor('in').hostel, YEAR)), YEAR);
  const card = buildCards(S, { group: 'Hostel 4B', host: 'bakaitiwrapped.lol' }).find(c => c.key === 'awards');
  assert.ok(card, 'no awards card');
  const text = visibleText(card.html);
  // Every title on the card must be the canonical one, articles and casing included.
  for (const key of ['talker', 'ghost', 'owl']) {
    assert.ok(text.includes(ROLES[key].t), `awards card is missing the exact title "${ROLES[key].t}": ${text}`);
  }
  assert.ok(!/\bNight owl\b/.test(text), 'awards card still uses the old sentence-case "Night owl"');
});
