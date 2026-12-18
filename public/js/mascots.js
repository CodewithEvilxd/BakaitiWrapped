// Little SVG characters, one per role. e: icon, t: canonical title, s: subtitle, m: movie character trope.
const INK = '#16130d';

export const ROLES = {
  talker: { e: '❤️', t: 'The Heartbeat', s: 'powers the entire chat', m: 'The Lead Hero', bg: '#2340ff', fg: '#ffffff', body: '#ffd84d' },
  ghost: { e: '👑', t: 'The Legend', s: 'rare drops, instant classic', m: 'The Cameo Icon', bg: '#5b21b6', fg: '#ffffff', body: '#f6f0dc' },
  owl: { e: '🦉', t: 'The Night Owl', s: 'owns the after-midnight shift', m: 'The Midnight Maverick', bg: '#10163a', fg: '#f4f2ff', body: '#b9a3ff' },
  fast: { e: '🚀', t: 'The Rocket', s: 'quicker than your notifications', m: 'The Lightning Flash', bg: '#00c2d1', fg: '#062a2e', body: '#ffd84d' },
  starter: { e: '⚡', t: 'The Spark', s: 'fires up every quiet thread', m: 'The Plot Starter', bg: '#ff9f1c', fg: '#2a1600', body: '#fff4e0' },
  media: { e: '🎉', t: 'The Entertainer', s: 'nonstop memes, clips & chaos', m: 'The Meme Director', bg: '#d7263d', fg: '#ffffff', body: '#ffd84d' },
  deleter: { e: '✏️', t: 'The Perfectionist', s: 'every text gets a polish', m: 'The Master Editor', bg: '#ff6fb5', fg: '#2a0718', body: '#ffffff' },
  hype: { e: '📣', t: 'The Cheerleader', s: 'hypes every single joke', m: 'The Hype Squad', bg: '#c6f432', fg: '#142000', body: '#ff6fb5' },
  essay: { e: '📖', t: 'The Storyteller', s: 'turns updates into full chapters', m: 'The Voiceover', bg: '#fffaf0', fg: '#16130d', body: '#ffd84d' },
  planner: { e: '📅', t: 'The Planner', s: 'turns talk into real meetups', m: 'The Mastermind', bg: '#7bd389', fg: '#0d2412', body: '#ffffff' },
  detective: { e: '🔍', t: 'The Detective', s: 'wants every single detail', m: 'The Investigator', bg: '#ffd84d', fg: '#1d1805', body: '#ff9f1c' },
  artist: { e: '🎨', t: 'The Emoji Artist', s: 'speaks pure visual vibes', m: 'The Mime Legend', bg: '#ff4a1c', fg: '#1a0b05', body: '#ffd84d' },
  lurker: { e: '🔭', t: 'The Observer', s: 'sees all, keeps the receipts', m: 'The Silent Watcher', bg: '#0e7c7b', fg: '#ffffff', body: '#ffd84d' },
  regular: { e: '⚓', t: 'The Anchor', s: 'keeps the whole crew steady', m: 'The Co-Star', bg: '#ffd84d', fg: '#16130d', body: '#ff9f1c' },
};

const BODY = 'M60 26C84 26 98 44 98 66C98 90 82 104 60 104C38 104 22 90 22 66C22 44 36 26 60 26Z';
const st = (w = 3.5) => `stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

const eyes = (look = 0, y = 60) => [49, 71].map(x => `<circle cx="${x}" cy="${y}" r="9.5" fill="#fff" ${st(3)}/><circle cx="${x + look * 3}" cy="${y + 1}" r="4.6" fill="${INK}"/>`).join('');
const happy = (y = 62) => `<path d="M42 ${y}q7-8 14 0M64 ${y}q7-8 14 0" fill="none" ${st(4)}/>`;
const sleepy = (y = 60) => `<path d="M41 ${y}q8 6 16 0M63 ${y}q8 6 16 0" fill="none" ${st(4)}/>`;
const cheeks = (y = 72) => `<ellipse cx="36" cy="${y}" rx="6" ry="3.5" fill="#ff8fab"/><ellipse cx="84" cy="${y}" rx="6" ry="3.5" fill="#ff8fab"/>`;
const MOUTH = {
  smile: y => `<path d="M51 ${y}q9 9 18 0" fill="none" ${st(4)}/>`,
  open: y => `<path d="M47 ${y - 3}q13 20 26 0Z" fill="${INK}" ${st(3)}/><path d="M53 ${y + 5}q7-5 14 0q-7 4-14 0Z" fill="#ff6f91"/>`,
  o: y => `<circle cx="60" cy="${y}" r="4.5" fill="${INK}"/>`,
  flat: y => `<path d="M53 ${y}h14" ${st(4)}/>`,
  smirk: y => `<path d="M52 ${y}q9 5 17-3" fill="none" ${st(4)}/>`,
  wobble: y => `<path d="M48 ${y}l4-3l4 3l4-3l4 3l4-3l4 3" fill="none" ${st(3)}/>`,
};
const shadow = '<ellipse cx="60" cy="110" rx="32" ry="5" fill="#000000" fill-opacity=".18"/>';

function parts(role, b) {
  const body = `<path d="${BODY}" fill="${b}" ${st(4)}/>`;
  switch (role) {
    case 'talker': return [shadow, body, eyes(-.4), cheeks(), MOUTH.open(80),
      `<g transform="rotate(-18 100 70)"><path d="M94 62L116 50V90L94 78Z" fill="#ff4a1c" ${st(3)}/><rect x="86" y="62" width="10" height="16" rx="2" fill="#ffffff" ${st(3)}/></g>`,
      `<path d="M104 26l6-8M112 34l9-4M98 20l1-9" ${st(3.5)}/>`];
    case 'ghost': return [shadow, body, eyes(), cheeks(), MOUTH.smile(78),
      `<path d="M36 10L48 24L60 4L72 24L84 10L80 30H40Z" fill="#ffd23f" ${st(3)}/>`,
      `<circle cx="36" cy="8" r="4" fill="#ff4a1c"/><circle cx="84" cy="8" r="4" fill="#ff4a1c"/><circle cx="60" cy="2" r="4" fill="#ff4a1c"/>`,
      `<path d="M106 62l3 8l8 3l-8 3l-3 8l-3-8l-8-3l8-3Z" fill="#ffd23f" ${st(2)}/>`];
    case 'owl': return [`<path d="M14 12a12 12 0 1 0 14 16a9 9 0 1 1-14-16Z" fill="#ffd23f" ${st(2.5)}/>`, shadow, body, sleepy(), cheeks(), MOUTH.smile(80),
      `<path d="M30 42Q48 10 100 12Q86 22 90 40Q60 30 30 42Z" fill="#2340ff" ${st(3)}/><circle cx="102" cy="12" r="7" fill="#ffffff" ${st(3)}/>`,
      `<path d="M28 42Q60 30 92 40" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>`,
      `<path d="M104 52h9l-9 10h9M96 72h6l-6 7h6" fill="none" ${st(2.5)}/>`];
    case 'fast': return [`<path d="M2 58h14M6 70h12M2 82h14" ${st(3.5)}/>`, shadow, body, eyes(1), cheeks(), MOUTH.smirk(80),
      `<path d="M24 48Q60 36 96 48" fill="none" stroke="#ff4a1c" stroke-width="7" stroke-linecap="round"/><path d="M24 48l-10 8M24 48l-12-2" stroke="#ff4a1c" stroke-width="5" stroke-linecap="round"/>`,
      `<path d="M106 26L94 48H103L95 68L116 42H106L113 26Z" fill="#ffd23f" ${st(3)}/>`];
    case 'starter': return [shadow, body, eyes(), cheeks(), MOUTH.smile(76),
      `<path d="M100 22c-3-7-14-5-10 4l10 10l10-10c4-9-7-11-10-4Z" fill="#ff4a1c" ${st(2.5)}/>`,
      `<path d="M30 90h12l4-8l6 16l5-12l3 4h20" fill="none" stroke="#ff4a1c" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`];
    case 'media': return [shadow, body, eyes(0, 54), cheeks(66), MOUTH.smile(70),
      `<path d="M32 58L44 80M88 58L76 80" ${st(3)}/><rect x="38" y="78" width="44" height="26" rx="6" fill="${INK}"/><rect x="44" y="74" width="12" height="6" rx="2" fill="${INK}"/>`,
      `<circle cx="60" cy="91" r="9" fill="#ffffff" ${st(3)}/><circle cx="60" cy="91" r="4" fill="${INK}"/><circle cx="75" cy="84" r="2" fill="#ffd23f"/>`];
    case 'deleter': return [shadow, body, eyes(-1), cheeks(), MOUTH.wobble(82),
      `<path d="M30 36q-6 10 0 14q6-4 0-14Z" fill="#4cc9f0" ${st(2)}/>`,
      `<g transform="rotate(-30 104 76)"><rect x="94" y="64" width="20" height="26" rx="3" fill="#ff8fab" ${st(3)}/><rect x="94" y="80" width="20" height="10" rx="2" fill="#ffffff" ${st(3)}/></g>`];
    case 'hype': return [shadow, body, happy(), cheeks(), MOUTH.open(80),
      `<path d="M46 32L60 4L74 32Z" fill="#ffd23f" ${st(3)}/><path d="M52 20h16M49 26h22" stroke="#ff4a1c" stroke-width="3"/><circle cx="60" cy="5" r="5" fill="#2340ff" ${st(2.5)}/>`,
      `<rect x="12" y="30" width="7" height="7" fill="#2340ff" transform="rotate(20 15 33)"/><rect x="100" y="24" width="7" height="7" fill="#ff4a1c" transform="rotate(-25 103 27)"/><circle cx="108" cy="58" r="4" fill="#00c2d1"/><circle cx="10" cy="62" r="4" fill="#ffd23f"/><rect x="104" y="90" width="6" height="6" fill="#c6f432"/>`];
    case 'essay': return [shadow, body, eyes(1), cheeks(), MOUTH.flat(80),
      `<circle cx="49" cy="60" r="13" fill="none" ${st(3.5)}/><circle cx="71" cy="60" r="13" fill="none" ${st(3.5)}/><path d="M62 58h-4M36 58l-12-4M84 58l12-4" ${st(3)}/>`,
      `<rect x="96" y="60" width="20" height="38" rx="2" fill="#ffffff" ${st(3)}/><path d="M100 68h12M100 75h12M100 82h12M100 89h8" stroke="${INK}" stroke-width="2"/>`];
    case 'planner': return [shadow, body, eyes(-1), cheeks(), MOUTH.smile(80),
      `<rect x="2" y="56" width="26" height="36" rx="3" fill="#c69c6d" ${st(3)}/><rect x="6" y="62" width="18" height="26" fill="#ffffff"/><rect x="10" y="52" width="10" height="7" rx="2" fill="${INK}"/>`,
      `<path d="M8 68l3 3l5-6M8 78l3 3l5-6" fill="none" stroke="#1b9e3e" stroke-width="2.5" stroke-linecap="round"/><path d="M18 70h4M18 80h4" stroke="${INK}" stroke-width="2"/>`];
    case 'detective': return [shadow, body, eyes(1), cheeks(), MOUTH.o(82),
      `<circle cx="73" cy="60" r="16" fill="#ffffff" fill-opacity=".35" ${st(4)}/><path d="M85 72L104 94" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
      `<path d="M8 20q0-10 9-10q9 0 9 8q0 6-9 9v5" fill="none" ${st(3.5)}/><circle cx="17" cy="40" r="2.6" fill="${INK}"/>`];
    case 'artist': return [shadow, body, eyes(), cheeks(), MOUTH.smile(80),
      `<ellipse cx="66" cy="28" rx="26" ry="9" fill="#d7263d" ${st(3)} transform="rotate(-10 66 28)"/><path d="M66 18v-6" ${st(3)}/>`,
      `<path d="M4 76c0-12 18-16 26-8c4 4-2 8 2 12c6 6-4 14-14 12C8 90 4 84 4 76Z" fill="#fbe3b8" ${st(3)}/><circle cx="12" cy="74" r="3" fill="#2340ff"/><circle cx="20" cy="70" r="3" fill="#ff4a1c"/><circle cx="14" cy="84" r="3" fill="#1b9e3e"/>`];
    case 'lurker': return [body, eyes(0, 58), cheeks(70), MOUTH.smile(76),
      `<rect x="0" y="84" width="120" height="36" fill="#c9b79c" ${st(3)}/><path d="M0 102h120M30 84v18M70 84v18M50 102v18M96 102v18" stroke="${INK}" stroke-width="2"/>`,
      `<circle cx="38" cy="86" r="7" fill="${b}" ${st(3)}/><circle cx="82" cy="86" r="7" fill="${b}" ${st(3)}/>`];
    default: return [shadow, body, eyes(), cheeks(), MOUTH.smile(80),
      `<rect x="92" y="70" width="20" height="22" rx="4" fill="#ffffff" ${st(3)}/><path d="M112 76q8 0 8 6t-8 6" fill="none" ${st(3)}/><path d="M98 64q-3-5 0-9M106 64q-3-5 0-9" fill="none" ${st(2.5)}/>`];
  }
}

// Each role maps to a custom Trazo-style crayon-gouache SVG sticker (public/img/stickers/*.svg).
export const ROLE_STK = {
  talker: 'heart-fire',
  ghost: 'meme-crown',
  owl: 'night-owl',
  fast: 'rocket-send',
  starter: 'lightning-bolt',
  media: 'confetti-cone',
  deleter: 'broom-sweep',
  hype: 'megaphone-banter',
  essay: 'mic-podcast',
  planner: 'alarm-clock',
  detective: 'brain-idea',
  artist: 'rainbow-arc',
  lurker: 'seen-ghost',
  regular: 'chai-kulhad',
};

export const roleSticker = (role, size = 24, cls = '') => {
  const slug = ROLE_STK[role] || 'golden-star';
  return `<img class="c-stk ${cls}" src="img/stickers/${slug}.svg" width="${size}" height="${size}" alt="" decoding="sync">`;
};

export function mascot(role, size = 120) {
  const slug = ROLE_STK[role] || 'chai-kulhad';
  return `<img class="c-stk-art" src="img/stickers/${slug}.svg" width="${size}" height="${size}" alt="" decoding="sync">`;
}
