// WhatsApp chat export parser.
// Handles iPhone ("[12/03/26, 21:15:03] Name: text") and Android ("12/03/26, 21:15 - Name: text"),
// 12h and 24h clocks (including the narrow no-break space before AM/PM), any date order,
// multi-line messages, media placeholders, deleted and edited messages, and system lines.

import { NOTES } from './lang.js';

const HEAD = /^\[?(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4})[,،]?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?|ص|م)?\]?\s*(?:[-–]\s)?(.*)$/i;
// Phones set to Arabic, Persian or an Indian language can write the date and time in their own
// digits. Each block of ten starts at one of these zeros.
const ZEROS = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xBE6, 0xC66, 0xCE6, 0xD66];
const ascii = s => s.replace(/\p{Nd}/gu, c => { const n = c.codePointAt(0), z = ZEROS.find(z => n >= z && n <= z + 9); return z ? String(n - z) : c; });
const MEDIA = /^(<Media omitted>|(image|video|audio|sticker|GIF|document|Contact card|video note) omitted|<attached: .*>|.*\(file attached\))$/i;
const DELETED = /^(This message was deleted\.?|You deleted this message\.?)$/i;
// WhatsApp writes these notes in the phone's language. Known wordings are listed in lang.js, and
// the parser also spots them by shape, so a language we haven't listed still mostly works:
//   Android puts media and edit notes in angle brackets ("<Media omitted>", "<…edited>"), and a note
//   that turns up more than once in a chat is WhatsApp's, not something a person typed.
//   iPhone starts every note with an invisible left-to-right mark; one from a person is media.
const BRACKET = /^<[^<>\n]{2,60}>$/, TAIL = /\s*‎?(<[^<>\n]{2,60}>)$/;
const MARKS = /[‎‏‪-‮]/g;

export function parse(text, { deleted = NOTES.deleted, media = NOTES.media, edited = NOTES.edited } = {}) {
  const isDel = t => DELETED.test(t) || deleted.some(d => t === d || t === d + '.' || t.replace(/\.$/, '') === d);
  const raw = [];
  for (let ln of String(text).split(/\r?\n/)) {
    ln = ln.replace(/[  ]/g, ' ').replace(/^[‎‏﻿]+/, '');
    // Date and time only: own digits to 0-9, and drop direction marks between them (not the mark that
    // starts an iPhone media line, which is followed by a letter).
    ln = ascii(ln.slice(0, 40)).replace(/[\u200e\u200f\u061c](?=[\d\s,\u060c:\/.\-\]])/g, '') + ln.slice(40);
    const m = HEAD.exec(ln);
    if (m) raw.push({ a: +m[1], b: +m[2], c: +m[3], al: m[1].length, h: +m[4], mi: +m[5], s: +(m[6] || 0), ap: m[7] || '', rest: m[8] });
    else if (raw.length) raw[raw.length - 1].rest += '\n' + ln;
  }

  // Work out the date order from the values themselves.
  let order = 'dmy';
  if (raw.some(x => x.al === 4)) order = 'ymd';
  else if (raw.some(x => x.a > 12)) order = 'dmy';
  else if (raw.some(x => x.b > 12)) order = 'mdy';

  // Angle-bracket notes that recur are WhatsApp's own (media, edits), in whatever language.
  const seen = {};
  for (const x of raw) { const k = (TAIL.exec(x.rest) || [])[1]; if (k) seen[k] = (seen[k] || 0) + 1; }
  const note = k => seen[k] >= 2 || media.includes(k) || edited.includes(k);
  const media0 = t => (BRACKET.test(t) && note(t)) || media.includes(t);

  const msgs = [], marks = {};
  for (const x of raw) {
    const i = x.rest.indexOf(': ');
    if (i < 1) continue; // system line ("Rahul added Priya", encryption notice)
    const who = x.rest.slice(0, i).replace(MARKS, '').trim();
    let tx = x.rest.slice(i + 2).replace(/\s+$/, '');
    const marked = /^[‎‏]/.test(tx);
    tx = tx.replace(/^[‎‏]+/, '').replace(/\s*‎?<This message was edited>$/, '');
    const del = isDel(tx.trim());
    let media = !del && (MEDIA.test(tx.trim()) || media0(tx.trim()));
    if (!media && !del) { // an edit note in another language: "text <…edited>"
      const k = (TAIL.exec(tx) || [])[1];
      if (k && note(k) && tx.length > k.length + 1) tx = tx.slice(0, tx.length - (TAIL.exec(tx)[0].length));
    }
    // On iPhone, WhatsApp's own lines (encryption notice, "added", "left") come from the group's name
    // and are marked; a marked line from a person is a photo, sticker, file or poll.
    if (marked && !del) media = true;
    let y, mo, d;
    if (order === 'ymd') { y = x.a; mo = x.b; d = x.c; }
    else if (order === 'mdy') { mo = x.a; d = x.b; y = x.c; }
    else { d = x.a; mo = x.b; y = x.c; }
    if (y < 100) y += 2000;
    let h = x.h;
    if (x.ap) { h %= 12; if (/p|م/i.test(x.ap)) h += 12; }
    const t = new Date(y, mo - 1, d, h, x.mi, x.s).getTime();
    if (!who || isNaN(t)) continue;
    msgs.push({ t, who, tx, media, del, marked });
    marks[who] = (marks[who] || 0) + (marked ? 0 : 1);
  }
  // A "member" whose every line is marked is the group itself (iPhone system lines).
  const out = msgs.filter(m => marks[m.who] > 0 || (m.media && MEDIA.test(m.tx.trim())));
  out.forEach(m => delete m.marked);
  out.sort((p, q) => p.t - q.t);
  return out;
}

// "WhatsApp Chat - Goa Gang.zip", "WhatsApp Chat with Goa Gang.txt", "WhatsApp Chat - Goa Gang (1).zip"
export function groupNameFromFile(name) {
  const clean = String(name || '').replace(/\s*\(\d+\)(?=\.\w+$)/, '');
  let m = /WhatsApp Chat (?:with|-) (.+?)(?:\.txt|\.zip)?$/i.exec(clean);
  // The same name in other languages: "Chat de WhatsApp con Goa Gang.txt", "Goa Gang ile WhatsApp Sohbeti.txt"
  for (const f of NOTES.files) {
    if (m) break;
    const re = f.replace(/\.txt$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('<group>', '(.+?)');
    m = new RegExp(`^${re}(?:\\.txt|\\.zip)?$`, 'i').exec(clean);
  }
  return m ? m[1].trim().slice(0, 40) : '';
}
