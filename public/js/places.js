// The pins on the globe: made-up groups tied to a place, five per region. Each one reuses that region's
// sample group (names, phrases and age style from sample.js), so a pin in Delhi talks like a Delhi
// group and Hinglish stays in South Asia. These are examples, never real groups or real usage.
import { groupsFor, REGIONS } from './sample.js';
import { buildCards, buildPlayers, buildPoster, buildReceipt, buildReport, buildLabel, buildNews, buildMixtape, buildBoarding } from './cards.js';

export const REGION_IDS = ['in', ...Object.keys(REGIONS)];

// Where each region's globe view starts: the visitor's own part of the world faces them first.
export const VIEW = {
  in: [20, 78], us: [36, -98], eu: [48, 8], latam: [-6, -72], me: [27, 38], af: [2, 22], asia: [16, 112],
};

// [region, sample group, place, latitude, longitude, card shown on the pin (any of PIN_CARDS)]
const P = [
  ['in', 'goa', 'Goa', 15.5, 73.8, 'poster'],
  ['in', 'hostel', 'Delhi', 28.6, 77.2, 'night'],
  ['in', 'family', 'Ahmedabad', 23.03, 72.58, 'label'],
  ['in', 'office', 'Chennai', 13.08, 80.27, 'speed'],
  ['in', 'football', 'Kolkata', 22.57, 88.36, 'player-1'],
  ['us', 'goa', 'Cabo San Lucas', 22.89, -109.91, 'ghost'],
  ['us', 'hostel', 'Boston', 42.36, -71.06, 'receipt'],
  ['us', 'family', 'Columbus', 39.96, -83, 'emoji'],
  ['us', 'office', 'San Francisco', 37.77, -122.42, 'report'],
  ['us', 'football', 'Austin', 30.27, -97.74, 'talker'],
  ['eu', 'goa', 'Ibiza', 38.91, 1.43, 'bigday'],
  ['eu', 'hostel', 'Paris', 48.86, 2.35, 'night'],
  ['eu', 'family', 'Dublin', 53.35, -6.26, 'ghost'],
  ['eu', 'office', 'Berlin', 52.52, 13.4, 'label'],
  ['eu', 'football', 'Milan', 45.46, 9.19, 'player-1'],
  ['latam', 'goa', 'Cancún', 21.16, -86.85, 'poster'],
  ['latam', 'hostel', 'Buenos Aires', -34.6, -58.38, 'receipt'],
  ['latam', 'family', 'Mexico City', 19.43, -99.13, 'ghost'],
  ['latam', 'office', 'Bogotá', 4.71, -74.07, 'speed'],
  ['latam', 'football', 'Santiago', -33.45, -70.67, 'talker'],
  ['me', 'goa', 'Dubai', 25.2, 55.27, 'bigday'],
  ['me', 'hostel', 'Tunis', 36.81, 10.18, 'report'],
  ['me', 'family', 'Amman', 31.95, 35.93, 'emoji'],
  ['me', 'office', 'Riyadh', 24.71, 46.68, 'label'],
  ['me', 'football', 'Casablanca', 33.57, -7.59, 'player-1'],
  ['af', 'goa', 'Zanzibar', -6.16, 39.2, 'poster'],
  ['af', 'hostel', 'Dakar', 14.72, -17.47, 'night'],
  ['af', 'family', 'Lagos', 6.52, 3.38, 'ghost'],
  ['af', 'office', 'Addis Ababa', 9.03, 38.74, 'receipt'],
  ['af', 'football', 'Johannesburg', -26.2, 28.05, 'persona'],
  ['asia', 'goa', 'Bali', -8.65, 115.2, 'bigday'],
  ['asia', 'hostel', 'Tokyo', 35.68, 139.69, 'report'],
  ['asia', 'family', 'Taipei', 25.03, 121.57, 'ghost'],
  ['asia', 'office', 'Singapore', 1.35, 103.82, 'label'],
  ['asia', 'football', 'Manila', 14.6, 120.98, 'player-1'],
];

// What Watch their awards plays: the best story cards, then a taste of every other format (a player card, the
// movie poster, the receipt, the report card, the nutrition label), ending on the awards. About as long as the story set.
export const PIN_CARDS = ['intro', 'talker', 'ghost', 'night', 'speed', 'emoji', 'bigday', 'likely', 'persona', 'player-1', 'poster', 'receipt', 'report', 'label', 'news', 'mixtape', 'boarding', 'awards'];
export function pinCards(S, o) {
  const all = [...buildCards(S, o), buildPlayers(S, o)[0], buildPoster(S, o), buildReceipt(S, o), buildReport(S, o), buildLabel(S, o), buildNews(S, o), buildMixtape(S, o), buildBoarding(S, o)].filter(Boolean);
  return PIN_CARDS.map(k => all.find(c => c.key === k)).filter(Boolean);
}

export const PLACES = P.map(([region, kind, place, lat, lon, card]) => ({ id: `${region}-${kind}`, region, kind, place, lat, lon, card }));

// The group behind a pin. The visitor's own region keeps the hero sample's chat exactly; other regions
// get their own seed, so two trip groups on the globe never show the same numbers.
export function placeGroup(p, home = 'in') {
  const g = groupsFor(p.region)[p.kind];
  const shift = p.region === home ? 0 : REGION_IDS.indexOf(p.region) + 1;
  return { ...g, seed: g.seed + shift * 7919 };
}

// The pin's sticker for each kind of group, drawn here so it looks the same on every phone (emoji don't).
const I = (body, fill = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#16130d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${fill}${body}</svg>`;
export const ICONS = {
  goa: I('<path d="M12 12v8M6 20h12"/>', '<path d="M3 12a9 9 0 0 1 18 0z" fill="#ffe14d"/>'),
  hostel: I('<path d="M3 7v12M3 15h18v4M21 19v-6a2 2 0 0 0-2-2h-8v4"/>', '<rect x="5" y="10" width="4" height="3" rx="1.5" fill="#ffe14d"/>'),
  family: I('<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>', '<path d="M4 11 12 4l8 7v9H4z" fill="#ffe14d" stroke="none"/>'),
  office: I('<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5v2.5M12.5 3.5v2.5"/>', '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill="#ffe14d" stroke="none"/>'),
  football: I('<circle cx="12" cy="12" r="9"/><path d="m12 8 3.5 2.5-1.3 4h-4.4l-1.3-4z" fill="#16130d"/>', '<circle cx="12" cy="12" r="9" fill="#fff"/>'),
};
