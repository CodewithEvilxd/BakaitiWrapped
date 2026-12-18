// Picks the visitor's part of the world from the device's time zone, so the example cards and the
// sample chat use names people there know. Nothing is sent anywhere and no permission is asked:
// the time zone is a setting the browser already has. Add ?region=us (or eu, latam, me, af, asia, in) to test.
import { REGIONS, groupsFor } from './sample.js';

const IN = /^Asia\/(Kolkata|Calcutta|Karachi|Dhaka|Dacca|Colombo|Kathmandu|Katmandu|Thimphu|Thimbu)$|^Indian\/Maldives$/;
const ME = /^Asia\/(Dubai|Riyadh|Qatar|Kuwait|Bahrain|Muscat|Baghdad|Tehran|Amman|Beirut|Damascus|Aden|Gaza|Hebron|Kabul)$|^Africa\/(Cairo|Casablanca|Algiers|Tunis|Tripoli|El_Aaiun|Khartoum)$/;
const LATAM = /^America\/(Mexico_City|Cancun|Monterrey|Merida|Chihuahua|Ciudad_Juarez|Tijuana|Hermosillo|Mazatlan|Bahia_Banderas|Matamoros|Ojinaga|Bogota|Lima|Caracas|Santiago|Punta_Arenas|Buenos_Aires|Argentina\/.*|Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Manaus|Cuiaba|Campo_Grande|Araguaina|Porto_Velho|Boa_Vista|Rio_Branco|Noronha|Santarem|Montevideo|Asuncion|La_Paz|Guayaquil|Guatemala|El_Salvador|Tegucigalpa|Managua|Costa_Rica|Panama|Havana|Santo_Domingo|Puerto_Rico|Belize)$/;
const EU = /^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe)$|Asia\/(Jerusalem|Tel_Aviv|Nicosia|Famagusta|Tbilisi|Yerevan|Baku)$)/;
const US = /^(America\/|US\/|Canada\/|Australia\/|Pacific\/(Auckland|Chatham|Honolulu)$|NZ$)/;

export function regionOf(tz = '') {
  if (IN.test(tz)) return 'in';
  if (ME.test(tz)) return 'me';
  if (LATAM.test(tz)) return 'latam';
  if (EU.test(tz)) return 'eu';
  if (US.test(tz)) return 'us';
  if (/^Africa\//.test(tz)) return 'af';
  if (/^(Asia|Pacific|Indian)\//.test(tz)) return 'asia';
  return 'us'; // unknown: the mixed, English-speaking set
}

// Country code → region, for the link-preview image (the server knows the country, not the time zone).
// Kept in line with the time-zone rules above; tests check that both agree for each country's main city.
const COUNTRIES = {
  in: 'IN PK BD LK NP BT MV',
  me: 'AE SA QA KW BH OM IQ IR JO LB SY YE PS AF EG MA DZ TN LY SD EH',
  latam: 'MX GT BZ SV HN NI CR PA CU DO PR CO VE EC PE BO BR PY UY AR CL',
  eu: 'GB IE FR DE ES PT IT NL BE LU CH AT DK NO SE FI IS PL CZ SK HU RO BG GR HR SI RS BA ME MK AL XK EE LV LT UA BY MD RU TR CY IL GE AM AZ MT MC LI AD SM VA FO GI GG JE IM AX',
  us: 'US CA AU NZ',
  af: 'AO BJ BW BF BI CV CM CF TD KM CD CG CI DJ GQ ER SZ ET GA GM GH GN GW KE LS LR MG MW ML MR MU MZ NA NE NG RW ST SN SC SL SO ZA SS TZ TG UG ZM ZW RE YT SH',
  asia: 'CN JP KR KP TW HK MO MN SG MY ID TH VN PH KH LA MM BN TL KZ UZ TM KG TJ FJ PG SB VU WS TO KI FM MH PW NR TV',
};
const BY_CC = Object.fromEntries(Object.entries(COUNTRIES).flatMap(([r, list]) => list.split(' ').map(cc => [cc, r])));
export const regionOfCountry = (cc = '') => BY_CC[String(cc).toUpperCase()] || 'us';

function detect() {
  try {
    const q = new URLSearchParams(location.search).get('region');
    if (q === 'in' || REGIONS[q]) return q;
  } catch { /* no URL */ }
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old browser */ }
  return regionOf(tz);
}

export const region = typeof document === 'undefined' ? 'in' : detect();

// Example images and their captions: <img data-show="hostel-talker"> and <figcaption data-g="hostel">.
if (typeof document !== 'undefined') {
  document.documentElement.dataset.region = region;
  const G = groupsFor(region);
  const plain = g => g.replace(/\s*\p{Extended_Pictographic}️?/gu, '').trim();
  const name = key => plain(G[key] ? G[key].group : key);
  document.querySelectorAll('img[data-show]').forEach(img => {
    const id = img.dataset.show, key = id.split('-')[0];
    if (img.dataset.alt) img.alt = img.dataset.alt.replace('{g}', name(key));
    img.src = `img/showcase/${region}/${id}.webp`;
  });
  document.querySelectorAll('[data-g]').forEach(el => {
    el.textContent = name(el.dataset.g) + (el.dataset.suffix || '');
  });
}
