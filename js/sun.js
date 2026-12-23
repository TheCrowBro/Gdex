// Sunset time (docs/developers.md, The next thirty, 14): when the sun sets on a booking outdoors, worked out here from the
// day and the venue's place on the map (NOAA's solar equations), so it works offline and nothing is asked of any server.
// A venue is outdoors when its form says so (venue.outdoor); a booking can say otherwise (booking.outdoor true or false).
import { h, ymd, pad, todayISO } from './util.js';
import { venueOf } from './model.js';
import { lastDay } from './store.js';
import { isoOk } from './bookings-kit.js';
import { countries, countryName } from './money-currency.js';
import { foldFields } from './blocks/travel.js';
import { sunWords } from './daysheet-doc.js';

/* ------------------------------- the sun ------------------------------- */
const RAD = Math.PI / 180, MIN = 60000, DAY = 86400000;
const sin = d => Math.sin(d * RAD), cos = d => Math.cos(d * RAD);
const EDGE = -0.833;  // the sun's top edge on the horizon, with the air's bending of the light
const GOLDEN = 6;     // the golden hour: the sun lower than 6 degrees

// The sun at a moment (ms): its declination in degrees, and how far a sundial is ahead of the clock, in minutes.
function sunAt(ms) {
  const T = (ms / DAY + 2440587.5 - 2451545) / 36525;
  const L = 280.46646 + T * (36000.76983 + T * 0.0003032), M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const om = 125.04 - 1934.136 * T, lam = L + C - 0.00569 - 0.00478 * sin(om);
  const eps = 23.439291 - 0.013004 * T + 0.00256 * cos(om), y = Math.tan(eps / 2 * RAD) ** 2;
  const eq = 4 / RAD * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));
  return { dec: Math.asin(sin(eps) * sin(lam)) / RAD, eq };
}
// When the sun passes an angle on the morning (side -1) or evening (side 1) of a day, as ms to the nearest minute; 'above'
// or 'below' when it stays over or under that angle. The evening is the day's own, even where the sun sets after midnight.
function passing(date, lat, lon, angle, side) {
  const [y, m, d] = String(date).split('-').map(Number), base = Date.UTC(y, m - 1, d, 12) - lon * 4 * MIN;
  let t = base;
  for (let i = 0; i < 6; i++) { // each go puts the sun where it is at the time found by the last
    const { dec, eq } = sunAt(t), c = (sin(angle) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
    if (!(Math.abs(c) <= 1)) return c < 0 ? 'above' : 'below';
    t = base + (side * Math.acos(c) / RAD * 4 - eq) * MIN;
  }
  return Math.round(t / MIN) * MIN;
}
const asDate = t => (typeof t === 'number' ? new Date(t) : null);
// A Date each, or null when there is none that day (the sun stays up, stays down, or never climbs over the golden hour).
export const sunrise = (date, lat, lon) => asDate(passing(date, lat, lon, EDGE, -1));
export const sunset = (date, lat, lon) => asDate(passing(date, lat, lon, EDGE, 1));
export const goldenHour = (date, lat, lon) => asDate(passing(date, lat, lon, GOLDEN, 1));

/* ------------------------------- whose clock ------------------------------- */
// The times are shown on this device's clock, so it matters whether the venue's clock reads the same. The clocks where
// bands tour, as boxes on the map, the first that fits: [time zone, south, north, west, east]. A border town can fall in
// the box next door. Anywhere else: the country named in the address, then how far round the world it is.
const CLOCKS = [
  ['Europe/London', 49.8, 61, -11, 1.8], ['Atlantic/Reykjavik', 63, 67, -25, -13], ['Europe/Lisbon', 36.9, 42.2, -9.6, -7], ['Europe/Helsinki', 59.7, 70, 21.5, 31.6],
  ['Europe/Riga', 53.9, 59.7, 21, 28.2], ['Europe/Athens', 34.8, 41.7, 20.7, 26.6], ['Europe/Bucharest', 41.7, 48, 22.9, 29.7], ['Europe/Kyiv', 46, 52, 24.1, 38], ['Europe/Paris', 36, 71, -9.5, 24.1],
  ['Pacific/Honolulu', 18, 23, -161, -154], ['America/Anchorage', 54.5, 72, -170, -130.5], ['America/Mexico_City', 14, 25.8, -106, -98], ['America/Phoenix', 31.3, 37, -114.7, -109.05],
  ['America/St_Johns', 46.5, 52, -59.5, -52.5], ['America/Halifax', 43.3, 48, -66.9, -59.5], ['America/Regina', 49, 60, -110, -101.5], ['America/Winnipeg', 49, 60, -101.5, -90], ['America/Edmonton', 49, 60, -118.2, -110], ['America/Vancouver', 49, 60, -139, -118.2],
  ['America/New_York', 24.4, 35, -85.1, -66.9], ['America/New_York', 35, 37.2, -85.6, -66.9], ['America/New_York', 37.2, 45.5, -86.9, -66.9], ['America/New_York', 45.5, 52, -90, -66.9],
  ['America/Chicago', 25.8, 32.1, -104.9, -85.1], ['America/Chicago', 32.1, 37, -103.04, -85.1], ['America/Chicago', 37, 41, -102.05, -86.9], ['America/Chicago', 41, 49, -101.5, -86.9],
  ['America/Denver', 31, 42, -114.05, -102], ['America/Denver', 42, 45.5, -117, -101.5], ['America/Denver', 45.5, 49, -116.05, -101.5], ['America/Los_Angeles', 32.3, 49, -125, -114],
  ['Australia/Perth', -36, -13, 112, 129], ['Australia/Darwin', -26, -10.5, 129, 138], ['Australia/Adelaide', -39, -26, 129, 141], ['Australia/Brisbane', -28.2, -10, 138, 154], ['Australia/Sydney', -44, -28.2, 141, 154.1],
];
// Minutes ahead of UTC in a time zone at a moment, or null where the browser does not know it.
function aheadIn(tz, at) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map(x => [x.type, Number(x.value)]));
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at) / MIN);
  } catch { return null; }
}
const SHORT = { uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', usa: 'US', 'u.s.a': 'US', us: 'US' };
// The country an address ends with, or ''. Georgia is left alone: it is a state as well.
function countryIn(address) {
  const last = String(address || '').split(/[,\n]/).map(s => s.trim().toLowerCase().replace(/\.$/, '')).filter(Boolean).pop() || '';
  return SHORT[last] || (countries().find(c => c.cc !== 'GE' && countryName(c.cc).toLowerCase() === last) || {}).cc || '';
}
export function sameClock({ lat, lon }, address, at) {
  const here = -at.getTimezoneOffset(), box = CLOCKS.find(([, s, n, w, e]) => lat >= s && lat < n && lon >= w && lon < e);
  const there = box && aheadIn(box[0], at);
  if (Number.isFinite(there)) return there === here;
  const cc = countryIn(address);
  if (cc) {
    try { const l = new Intl.Locale('und-' + cc), zones = (l.getTimeZones ? l.getTimeZones() : l.timeZones) || []; if (zones.length) return zones.some(z => aheadIn(z, at) === here); } catch { /* the browser cannot say */ }
  }
  const off = Math.abs(((lon * 4 - here) % 1440 + 2160) % 1440 - 720);
  return off <= 120;
}

/* ------------------------------- a booking's ------------------------------- */
export const isOutdoor = b => { if (!b) return false; if (typeof b.outdoor === 'boolean') return b.outdoor; return venueOf(b).outdoor === true; };
const spot = v => {
  const g = v && v.geo, ok = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(Number(x));
  return g && typeof g === 'object' && ok(g.lat) && ok(g.lon) && Math.abs(g.lat) <= 90 && Math.abs(g.lon) <= 180 ? { lat: Number(g.lat), lon: Number(g.lon) } : null;
};
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
// The sunset of a booking's (first) day: { set, golden, n } (n = 1: after midnight), or { stays: 'light' | 'dark' } where it does
// not set or rise; yours: true when the times are on this device's clock and the venue's is another. Null indoors, with no
// day, or with no place on the map.
export function sunOf(b) {
  const v = isOutdoor(b) ? venueOf(b) : null, at = spot(v);
  if (!at || !isoOk(b.date)) return null;
  const s = passing(b.date, at.lat, at.lon, EDGE, 1);
  if (typeof s !== 'number') return { stays: s === 'above' ? 'light' : 'dark' };
  const d = new Date(s), g = goldenHour(b.date, at.lat, at.lon), same = sameClock(at, v.address, d);
  return { set: clock(d), ...(g && { golden: clock(g) }), ...(same ? ymd(d) > b.date && { n: 1 } : { yours: true }) };
}
// What the day sheet says: nothing when the times would be on the sender's clock, not the venue's.
export const sheetSun = b => { const s = sunOf(b); return s && !s.yours ? s : null; };
// The one line under the times on a booking's page, until its day is over.
export function sunLine(b) {
  if (!b || b.status === 'cancelled' || lastDay(b) < todayISO()) return null;
  const s = sunOf(b);
  return s && h('div', { class: 'muted small bk-sun' }, h('span', { 'aria-hidden': 'true' }, '🌅 '), sunWords(s) + (s.yours ? ' (your time)' : ''));
}

/* ------------------------------- the two forms ------------------------------- */
// The venue form's tick, under More details. Returns what Save stores: true, or undefined for not outdoors.
export function outdoorTick(form, v) {
  const box = h('input', { type: 'checkbox', 'data-key': 'outdoor', checked: v.outdoor === true });
  form.append(h('div', { class: 'field wide' }, h('label', { class: 'check' }, box, h('span', null, 'Outdoors')), h('small', { class: 'muted' }, 'Ticked, bookings here say when the sun sets. It needs the map location.')));
  foldFields(form, ['outdoor'], 'Indoors or outdoors', [v.outdoor === true && 'Outdoors']);
  return () => (box.checked ? true : undefined);
}
// The booking form's own answer, for a show or a diary entry: the venue's, unless it is picked here.
export const outdoorField = { key: 'outdoor', label: 'Indoors or outdoors', type: 'select', options: [['', 'Same as the venue'], ['yes', 'Outdoors'], ['no', 'Indoors']], hint: 'Outdoors, the booking says when the sun sets.' };
export const outdoorValue = b => (b.outdoor === true ? 'yes' : b.outdoor === false ? 'no' : '');
export const foldOutdoor = (form, b) => { if (form.querySelector('[data-key=outdoor]')) foldFields(form, ['outdoor'], 'Indoors or outdoors', [b.outdoor === true ? 'Outdoors' : b.outdoor === false && 'Indoors']); };
export const outdoorStored = x => (x === 'yes' || x === true ? true : x === 'no' || x === false ? false : undefined);
