// Picks the cards that go into a video. Videos are kept to about 25 seconds: short enough that
// people watch to the end and that it downloads quickly on mobile data, with each card on screen
// long enough to read. Every card stays available as an image and in the fullscreen player.
export const VIDEO_CARDS = 7;

// Story cards: always open on the intro (so a stranger knows what they're watching) and close on
// the awards card. In between, in this order of preference, whichever exist for this group.
const STORY_PICKS = ['you', 'talker', 'ghost', 'likely', 'night', 'persona', 'emoji', 'words', 'revival', 'speed', 'bigday', 'evidence'];

// Players: your own card first, then one per award in award order, so every award winner is in the
// video (the quiet Legend included) rather than only the most active members.
const ROLE_ORDER = ['talker', 'ghost', 'owl', 'fast', 'starter', 'media', 'deleter', 'hype', 'essay', 'planner', 'detective', 'artist', 'lurker', 'regular'];

export function pickForVideo(style, cards, S, me = '', named = cards) {
  if (cards.length <= VIDEO_CARDS) return cards;
  if (style === 'players') return pickPlayers(cards, S, me);
  return pickStories(cards, S, named);
}

// Story video: nobody should be left out if it can be helped. Always the intro first and the awards
// last, always The Legend and your own card; the other places go to the cards that name the most
// people (everyone once if possible, then as many as possible twice), and on a tie to the cards
// higher in STORY_PICKS. A group of 100 can't all fit in 25 seconds, and that's accepted.
// `named` is the same set built without Hide names, so the counting uses real names.
function pickStories(cards, S, named) {
  const has = k => cards.some(c => c.key === k);
  const fixed = ['intro', 'you', 'ghost', 'awards'].filter(has);
  const pool = STORY_PICKS.filter(k => has(k) && !fixed.includes(k));
  const slots = Math.min(pool.length, Math.max(0, VIDEO_CARDS - fixed.length));
  const people = S ? S.people : [];
  const counts = Object.fromEntries((named || cards).map(c => [c.key, mentions(c.html, people)]));
  const score = keys => {
    const t = {};
    for (const k of keys) for (const [n, c] of Object.entries(counts[k] || {})) t[n] = (t[n] || 0) + c;
    const v = people.map(p => t[p.n] || 0);
    return [v.filter(x => x >= 1).length, v.filter(x => x >= 2).length];
  };
  let best = null;
  for (const combo of combos(pool, slots)) {
    const [once, twice] = score([...fixed, ...combo]);
    const pref = combo.reduce((a, k) => a + STORY_PICKS.indexOf(k), 0);
    if (!best || once > best.once || (once === best.once && (twice > best.twice || (twice === best.twice && pref < best.pref)))) best = { combo, once, twice, pref };
  }
  const keep = new Set([...fixed, ...(best ? best.combo : [])]);
  // Keep the cards in their story order, so the video still tells the story in sequence.
  return cards.filter(c => keep.has(c.key));
}

// How many times each member's card name appears on a card, as whole words.
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function mentions(html, people) {
  const text = html.replace(/<[^>]*>/g, ' '), out = {};
  for (const p of people) {
    const n = (text.match(new RegExp(`(^|[^\\p{L}\\p{N}])${esc(p.d)}(?![\\p{L}\\p{N}])`, 'gu')) || []).length;
    if (n) out[p.n] = n;
  }
  return out;
}
function* combos(a, k, start = 0, cur = []) {
  if (cur.length === k) { yield cur; return; }
  for (let i = start; i < a.length; i++) yield* combos(a, k, i + 1, [...cur, a[i]]);
}

function pickPlayers(cards, S, me) {
  const person = c => S.people.find(p => `player-${p.rank}` === c.key);
  const rank = c => { const p = person(c); return p && p.n === me ? -1 : p ? ROLE_ORDER.indexOf(p.role) : 99; };
  return [...cards].sort((a, b) => rank(a) - rank(b)).slice(0, VIDEO_CARDS);
}
