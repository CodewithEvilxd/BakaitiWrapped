// Turns parsed messages into the stats the cards show. Pure: no DOM, runs in Node for tests.

import { STOP as STOP_LANG, LAUGH } from './lang.js';
const STOP = new Set(("the a an and or but to of in on at for is are was were be been it its this that i im i'm you u ur your me my we our they them he she him her his so do did does dont don't not no yes ya yeah ok okay just like have has had get got can will would should what with from up all if as then than there here when how who why where one also too oh " +
  "hai raha rahi rahe gaya gayi gaye diya liya kiya de le ja jaa hoga hogi tha thi ab kab ka ki ke ko se me mein main hum tum tu to na ni nahi nhi ho hua hoga kya kyu bhi aur toh tha thi the hi ye yeh wo woh vo kar karo kr ek h k bas abhi sab mai mera meri tera teri apna re ha haan han hain hu hoon wala wali " +
  "omitted media message deleted edited null http https www com").split(' '));
export const EMOJI = /(?:\p{Regional_Indicator}{2})|(?:\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*)/gu;

const HI = /\b(?:hai|nahi|nhi|kya|yaar|bhai|kal|karo|chal|haan|accha|acha|theek|kaise|kab|kaun|bhi|mein|aaja|bol|abhi)\b/;
// Younger, online slang. Cards only use slang lines when the chat itself talks like this.
const SLANG = /\b(?:fr|ngl|lowkey|highkey|bruh|slay|sus|no cap|bestie|vibes?|rizz|deadass|istg|iykyk|delulu|mid|goated|based|tbh|imo|ikr|lmao+|lmfao|bro+|ded|ate)\b|💀|😭|🫠/u;
// Grown-up group habits: good-morning wishes, blessings, "noted", formal thanks. Cards add grown-up jokes for these chats.
const GROWN = /\b(?:good ?morning|good ?night|gm|gn|ji|god bless|bless(?:ings)?|regards|noted|kindly|namaste|jai shri \w+|radhe radhe|om sai ram|happy birthday|many happy returns|congratulations|congrats|thank you|thanks|forwarded|shubh \w+|suprabhat|buenos d[ií]as|bom dia|bendiciones|sabah al khair|masha ?allah|alhamdulillah|god is good|amen)\b|🙏|🌹|🌸|💐|🌺|☕/iu;
// "Good morning" in the group's languages: when someone says it shows where their morning is.
const GM = /\b(?:good ?morning|gm|g'?morning|suprabhat|buenos d[ií]as|bom dia|bonjour|guten morgen|buongiorno|selamat pagi|günaydın|sabah al khair|subah bakhair)\b/iu;
const PLAN = /\b(?:plan|when|where|what time|tomorrow|tonight|weekend|kab|kaha|kidhar|kitne baje|book(?:ed)?|let'?s|who(?:'s| is) (?:in|coming)|kaun aa)\b/;

export const fmt = n => Math.round(n).toLocaleString('en-US');
export const dkey = t => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export const keyDate = k => new Date(Math.floor(k / 1e4), Math.floor(k / 100) % 100 - 1, k % 100);
const mean = a => a.length ? a.reduce((x, y) => x + Math.min(y, 3600), 0) / a.length : null;
const top = obj => Object.entries(obj).sort((p, q) => q[1] - p[1]);

// "room" and "rooms" are one word: fold each plural into its singular when both were used, under the form
// the group typed more (counts added). Only -s, -es and -ies endings, and only when both forms appear, so
// "bus", "class" or "news" stay as they are.
const KEEP_S = new Set(['news', 'series', 'species', 'always', 'perhaps', 'thanks']);
export function mergePlurals(words) {
  const out = { ...words };
  for (const w of Object.keys(words)) {
    if (w.length < 4 || !w.endsWith('s') || /(ss|us|is)$/.test(w) || KEEP_S.has(w)) continue;
    const base = [w.endsWith('ies') && w.slice(0, -3) + 'y', w.endsWith('es') && w.slice(0, -2), w.slice(0, -1)].find(b => b && b.length >= 3 && out[b]);
    if (!base || !out[w]) continue;
    const keep = out[w] > out[base] ? w : base, drop = keep === w ? base : w;
    out[keep] = out[w] + out[base]; delete out[drop];
  }
  return out;
}

export function dur(s) {
  s = Math.round(s);
  if (s < 60) return s + ' sec';
  if (s < 3600) return Math.round(s / 60) + ' min';
  const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60);
  return h + ' h' + (m ? ' ' + m + ' m' : '');
}
// Android exports have no seconds, so anything under a minute is reported as such.
export const replyTime = (S, s) => S.minP && s < 60 ? 'under 1 min' : dur(s);
export const hourName = h => h === 0 ? '12 AM' : h < 12 ? h + ' AM' : h === 12 ? '12 PM' : (h - 12) + ' PM';
export const dayName = (k, withYear) => keyDate(k).toLocaleDateString('en-US', withYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// A WhatsApp export stamps every message with the clock of the phone that exported it, and says nothing about
// where each member is. A friend abroad chatting at 2 PM can show up at 1:30 AM and win Night Owl. So guess
// each member's own clock from how they chat, in hours to add to the export's clock (0: same as the export):
// 1. "Good morning" (3 or more): people say it around 8 AM their time. When the median is 4 hours or more
//    away from that, they are elsewhere; when it's closer, they're not, even if they chat all night and say
//    it at 11.
// 2. Otherwise the sleep gap: everyone has a quiet stretch. If someone's quietest 5 hours start 7 or more hours
//    away from 1:30 AM, they are almost surely in another country (India and the US are 9.5 to 13.5 hours apart).
//    A real night owl's quiet stretch starts nearer 5 to 8 AM, so they keep their nights.
// hf: the person's message times as hours on the export's clock, gm: the same for their good mornings.
const wrap = h => ((h % 24) + 24) % 24, near = h => wrap(h + 12) - 12; // near: -12 to 12
export function clockOffset(hf, gm) {
  if (gm.length >= 3) {
    const d = gm.map(h => near(h - 8)).sort((a, b) => a - b), med = d[d.length >> 1];
    return Math.abs(med) >= 4 ? -Math.round(med * 2) / 2 : 0;
  }
  if (hf.length < 100) return 0;
  const hrs = Array(24).fill(0);
  for (const h of hf) hrs[Math.floor(h)]++;
  // The quietest 5 hours; in a longer gap, the ones in its middle (quietest 9 hours around them).
  const sum = (h, n) => { let t = 0; for (let i = 0; i < n; i++) t += hrs[wrap(h + i)]; return t; };
  let start = 0, low = Infinity, wide = Infinity;
  for (let h = 0; h < 24; h++) {
    const a = sum(h, 5), b = sum(h - 2, 9);
    if (a < low || (a === low && b < wide)) { low = a; wide = b; start = h; }
  }
  if (low > hf.length * .05) return 0; // no clear sleep gap: don't guess
  const off = near(1.5 - start); // most people's quietest 5 hours run from about 1:30 to 6:30 AM
  return Math.abs(off) >= 7 ? off : 0;
}

export function analyze(all, year) {
  const msgs = year ? all.filter(m => new Date(m.t).getFullYear() === year) : all;
  const S = { year, yearMode: !!year, label: year ? String(year) : 'All time', total: msgs.length };
  if (!msgs.length) return S;

  const P = {};
  const person = n => P[n] || (P[n] = { n, c: 0, night: 0, media: 0, del: 0, rep: [], start: 0, emo: {}, tc: 0, ch: 0, lol: 0, q: 0, plan: 0, emoN: 0, hrs: Array(24).fill(0), to: {}, hf: [], gm: [] });
  const hours = Array(24).fill(0), months = Array(12).fill(0), wd = Array(7).fill(0);
  const days = {}, emo = {}, words = {}, phr = {};
  let prev = null, hi = 0, txt = 0, slang = 0, grown = 0;

  for (const m of msgs) {
    const p = person(m.who), d = new Date(m.t), hr = d.getHours();
    p.c++; hours[hr]++; months[d.getMonth()]++; wd[(d.getDay() + 6) % 7]++;
    const k = dkey(m.t); days[k] = (days[k] || 0) + 1;
    if (hr < 5) p.night++;
    p.hrs[hr]++;
    const hf = hr + d.getMinutes() / 60;
    p.hf.push(hf);
    if (!prev || m.t - prev.t >= 6 * 3600e3) p.start++;
    else if (prev.who !== m.who) { p.rep.push((m.t - prev.t) / 1000); p.to[prev.who] = (p.to[prev.who] || 0) + 1; }
    prev = m;
    if (m.media) { p.media++; continue; }
    if (m.del) { p.del++; continue; }
    const low = m.tx.toLowerCase();
    p.tc++; p.ch += m.tx.length; txt++;
    if (HI.test(low)) hi++;
    if (SLANG.test(low)) slang++;
    if (GROWN.test(low)) grown++;
    if (LAUGH.test(low)) p.lol++;
    if (m.tx.includes('?')) p.q++;
    if (PLAN.test(low)) p.plan++;
    if (GM.test(low)) p.gm.push(hf);
    for (const e of m.tx.match(EMOJI) || []) { emo[e] = (emo[e] || 0) + 1; p.emo[e] = (p.emo[e] || 0) + 1; p.emoN++; }
    // \p{M}: vowel signs, without which Hindi, Tamil or Bengali words fall apart.
    for (const w of m.tx.toLowerCase().match(/[\p{L}\p{M}']{2,}/gu) || []) if (!STOP.has(w) && !STOP_LANG.has(w)) words[w] = (words[w] || 0) + 1;
    const ph = m.tx.toLowerCase().replace(EMOJI, '').replace(/\s+/g, ' ').trim().replace(/[?!.]+$/, '');
    if (ph.length >= 2 && ph.length <= 36 && /\p{L}/u.test(ph) && (ph.match(/\d/g) || []).length < 7) phr[ph] = (phr[ph] || 0) + 1;
  }

  const people = Object.values(P).sort((p, q) => q.c - p.c);
  // Members in another time zone: count their nights and their busiest hour on their own clock.
  for (const p of people) {
    p.off = clockOffset(p.hf, p.gm);
    if (p.off) {
      p.hrs = Array(24).fill(0); p.night = 0;
      for (const h of p.hf) { const l = Math.floor(wrap(h + p.off)); p.hrs[l]++; if (l < 5) p.night++; }
    }
    delete p.hf; delete p.gm;
  }
  // First names on the cards, but a title keeps its name: "Uncle Joe", "Dr. Mehta", "Tía Rosa".
  const TITLE = /^(uncle|aunt|auntie|aunty|mr\.?|mrs\.?|ms\.?|miss|dr\.?|sir|madam|don|doña|tío|tio|tía|tia|tante|onkel|tito|tita|uncle-ji|aunty-ji)$/i;
  // Members the exporter hasn't saved as contacts appear as phone numbers. Cards are made to be
  // shared, so never print a full number: keep the country code and the last four digits, enough for
  // the group to tell who it is and useless to anyone else.
  const isPhone = n => /^\+?[\d\s()\-.\u2011\u2013]+$/.test(n) && (n.match(/\d/g) || []).length >= 7;
  const maskPhone = n => { const cc = (n.trim().match(/^\+(\d{1,3})[\s\-(]/) || [])[1]; return `${cc ? '+' + cc + ' ' : ''}•••• ${n.replace(/\D/g, '').slice(-4)}`; };
  const first = n => { if (/^[+\d]/.test(n)) return n; const w = n.split(/\s+/); return TITLE.test(w[0]) && w[1] ? w[0] + ' ' + w[1] : w[0]; };
  const fc = {};
  people.forEach(p => { const f = first(p.n); fc[f] = (fc[f] || 0) + 1; });
  people.forEach(p => {
    p.d = isPhone(p.n) ? maskPhone(p.n) : fc[first(p.n)] > 1 ? p.n : first(p.n);
    p.avg = p.rep.length >= 5 ? mean(p.rep) : null;
    p.sig = top(p.emo)[0]?.[0] || '';
    p.len = p.tc ? p.ch / p.tc : 0;
    p.hr = p.hrs.indexOf(Math.max(...p.hrs));
    const b = top(p.to)[0];
    p.bestie = b ? b[0] : null;
  });
  const byName = Object.fromEntries(people.map(p => [p.n, p]));
  people.forEach(p => { p.bestie = p.bestie ? byName[p.bestie] : null; p.rank = people.indexOf(p) + 1; });

  Object.assign(S, {
    people, hours, months, wd, dayCounts: days,
    minP: !msgs.some(m => new Date(m.t).getSeconds()),
    days: Object.keys(days).length,
    firstT: msgs[0].t, lastT: msgs[msgs.length - 1].t,
  });
  S.hi = txt > 0 && hi / txt > .04; // Hinglish chat: mix in Hinglish roasts
  S.young = txt > 0 && slang / txt > .06; // slang-heavy chat: mix in slang roasts
  S.grown = !S.young && txt > 0 && grown / txt > .05; // good-morning-and-blessings chat: mix in grown-up roasts
  S.perDay = msgs.length / Math.max(1, S.days);
  S.peak = hours.indexOf(Math.max(...hours));
  S.loudDay = wd.indexOf(Math.max(...wd));
  S.talker = people[0];
  S.talkerShare = people[0].c / msgs.length;
  S.ghost = people.length > 1 ? people[people.length - 1] : null;

  const regulars = people.filter(p => p.c >= Math.max(20, msgs.length * .03));
  S.owl = regulars.length ? [...regulars].sort((p, q) => q.night / q.c - p.night / p.c)[0] : null;
  if (S.owl && !S.owl.night) S.owl = null;
  const speed = people.filter(p => p.avg != null).sort((p, q) => p.avg - q.avg);
  S.fast = speed[0] || null;
  S.slow = speed.length > 1 ? speed[speed.length - 1] : null;
  S.starter = [...people].sort((p, q) => q.start - p.start)[0];
  S.mediaKing = [...people].sort((p, q) => q.media - p.media)[0];
  if (!S.mediaKing.media) S.mediaKing = null;
  S.deleter = [...people].sort((p, q) => q.del - p.del)[0];
  if (!S.deleter.del) S.deleter = null;
  S.emo = top(emo);
  S.words = top(mergePlurals(words)).slice(0, 8);
  const ph = top(phr);
  S.phrase = ph[0] && ph[0][1] >= 3 ? ph[0] : null;
  const bd = top(days)[0];
  S.bigDay = { k: +bd[0], c: bd[1] };

  const ks = Object.keys(days).map(Number).sort((a, b) => a - b);
  let best = 1, run = 1;
  for (let i = 1; i < ks.length; i++) {
    const gap = Math.round((keyDate(ks[i]) - keyDate(ks[i - 1])) / 864e5);
    run = gap === 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  S.streak = best;

  // Roles: each person gets one. Awards first, then character types, then the rest.
  const give = (p, r) => { if (p && !p.role) p.role = r; };
  give(S.talker, 'talker'); give(S.ghost, 'ghost'); give(S.owl, 'owl'); give(S.fast, 'fast');
  give(S.starter, 'starter'); give(S.mediaKing, 'media'); give(S.deleter, 'deleter');
  const rate = (p, k) => p.tc >= 10 ? p[k] / p.tc : -1;
  for (const [r, k] of [['hype', 'lol'], ['essay', 'len'], ['planner', 'plan'], ['detective', 'q'], ['artist', 'emoN']]) {
    const best = people.filter(p => !p.role && rate(p, k) > 0).sort((a, b) => (k === 'len' ? b.len - a.len : rate(b, k) - rate(a, k)))[0];
    give(best, r);
  }
  people.forEach(p => give(p, p.c / msgs.length < .03 ? 'lurker' : 'regular'));

  // Player ratings, 1 to 99 within the group.
  const scale = (v, mx) => mx > 0 ? Math.round(35 + 64 * Math.pow(Math.max(0, v) / mx, .55)) : 35;
  const mxOf = f => Math.max(...people.map(f), 0);
  const fastest = Math.min(...people.filter(p => p.avg != null).map(p => p.avg), Infinity);
  const M = { c: mxOf(p => p.c), night: mxOf(p => p.night / Math.max(1, p.c)), lol: mxOf(p => p.lol / Math.max(1, p.tc)),
    emo: mxOf(p => p.emoN / Math.max(1, p.tc)), media: mxOf(p => p.media / Math.max(1, p.c)), start: mxOf(p => p.start) };
  people.forEach(p => {
    const k = Math.min(1, p.tc / 40); // few messages, less confidence
    p.stats = [
      ['TALK', scale(p.c, M.c)],
      ['SPEED', p.avg != null && isFinite(fastest) ? scale(fastest / Math.max(p.avg, 1), 1) : 35],
      ['NIGHT', scale(k * p.night / Math.max(1, p.c), M.night)],
      ['LAUGHS', scale(k * p.lol / Math.max(1, p.tc), M.lol)],
      ['EMOJI', scale(k * p.emoN / Math.max(1, p.tc), M.emo)],
      ['MEDIA', scale(k * p.media / Math.max(1, p.c), M.media)],
    ];
    const v = p.stats.slice(1).map(x => x[1]).sort((a, b) => b - a);
    p.ovr = Math.max(40, Math.min(99, Math.round(.4 * p.stats[0][1] + .6 * (v[0] + v[1] + v[2]) / 3)));
  });

  // Group personality
  const nightShare = people.reduce((a, p) => a + p.night, 0) / msgs.length; // on each member's own clock
  const mediaShare = people.reduce((a, p) => a + p.media, 0) / msgs.length;
  const morningShare = hours.slice(5, 10).reduce((a, b) => a + b, 0) / msgs.length;
  const allRep = mean(people.flatMap(p => p.rep));
  const big = people.length > 2;
  const adj = S.perDay > 40 ? 'Chaotic' : S.perDay > 15 ? 'Loud' : S.perDay > 5 ? 'Steady' : 'Sleepy';
  const noun = nightShare > .1 ? 'night owls' : morningShare > .3 ? 'early birds' : mediaShare > .12 ? 'meme dealers' : allRep != null && allRep < 60 ? 'speed typists' : big ? 'group chatters' : 'chat buddies';
  const extra = S.talkerShare > .3 && big ? 'a resident podcast host'
    : S.ghost && S.ghost.c / msgs.length < .02 && big ? 'a few quiet legends'
    : mediaShare > .2 ? 'a forwarding habit'
    : allRep != null && allRep < 90 ? 'zero chill'
    : S.deleter && S.deleter.del > 15 ? 'a careful editor'
    : 'suspiciously good vibes';
  S.persona = `${adj} ${noun} with ${extra}.`;
  S.traits = [
    nightShare > .1 && `${Math.round(nightShare * 100)}% of messages after midnight`,
    morningShare > .3 && `${Math.round(morningShare * 100)}% of messages before 10 AM`,
    allRep != null && `Average reply: ${replyTime(S, allRep)}`,
    `${fmt(S.perDay)} messages a day`,
    mediaShare > .05 && `${Math.round(mediaShare * 100)}% photos and forwards`,
  ].filter(Boolean);
  return S;
}
