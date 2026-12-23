// Drive time between shows (docs/layout.md; docs/developers.md, The thirty). An estimate, worked out from the two venues'
// saved map positions with no network: the straight line × 1.25 for the roads, at 80 km/h on average. Always "about".
//   leg(a, b)             a's place to b's: { km, distance (in unit), unit, hours, tight, rest }, or null without both positions
//   legLine(a, b, asked)  the quiet line in a tour between two shows (js/tours.js), or null
//   legWarning(b)         the one line on a show's header, only when the drive before or after it is too tight
import { h } from './util.js';
import { db, nightMin, byDayPlay, lastDay } from './store.js';
import { venueOf, isLive, showEnd, showOver } from './model.js';
import { isoOk, daysBetween } from './bookings-kit.js';
import { mine } from './money-currency.js';
import { roleId } from './roles.js';
import { hasGeo } from './map.js';
import { travelOf } from './blocks/travel.js';

const ROAD = 1.25, SPEED = 80, MILE = 1.609344, REST = 8 * 60; // km/h; minutes between arriving and setting off
const NEAR = 5;     // km: closer than this is the same town, and no drive worth a line
const ASK_DAYS = 7; // a missing map position is only asked for between shows this close together
const AGREED = ['confirmed', 'advanced', 'done', 'settled'];
const MILES = ['US', 'GB', 'IM', 'JE', 'GG', 'LR', 'PR', 'VI', 'GU', 'AS', 'MP'];

const place = b => { const g = (b.geo ? b : venueOf(b)).geo; // a place of its own: where you set off from (js/compare.js)
  return hasGeo(g) && g.lat !== null && g.lon !== null ? { lat: Number(g.lat), lon: Number(g.lon) } : null; };
function straight(a, b) { // km
  const r = v => v * Math.PI / 180, x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(x)));
}
// Miles or km: what Mileage was set to, else by the person's country, else by their currency.
export function unit() {
  const u = ((db.billing || {}).mileage || {}).unit; if (u === 'mi' || u === 'km') return u;
  const c = mine(); return (c.country ? MILES.includes(c.country) : ['USD', 'GBP'].includes(c.code)) ? 'mi' : 'km';
}
// Off stage, or the curfew when there is no set time (js/model.js showEnd); null when neither is known: nothing is guessed.
const doneAt = b => (nightMin(b.setTime) ?? nightMin(b.curfew) ?? nightMin(venueOf(b).curfew)) == null ? null : showEnd(b);
function dueAt(b) { // load-in, or the first time there is
  const m = [b.loadIn, b.soundcheck, b.doors, b.setTime].map(nightMin).find(x => x != null); if (m == null) return null;
  const [y, mo, d] = b.date.split('-').map(Number);
  return new Date(y, mo - 1, d, 0, nightMin(b.loadIn) == null ? m : m % 1440); // a load-in at 05:30 is that morning's
}
// A flight or a train booked from one show to the next: they are not driving it.
const carried = (a, b) => { const from = lastDay(a); return [...travelOf(a).filter(t => t.date > from), ...travelOf(b)].some(t => ['flight', 'train'].includes(t.kind) && (!t.date || (t.date >= from && t.date <= b.date))); };

// rest is the minutes left between a's end and b's load-in once the drive is taken off, or null when a time is missing.
// tight: under 8 hours of it on back-to-back days, or not enough time for the drive on one day.
export function leg(a, b) {
  const p = a && place(a), q = b && place(b); if (!p || !q) return null;
  const km = straight(p, q) * ROAD, hours = km / SPEED, u = unit(), out = { km, distance: u === 'mi' ? km / MILE : km, unit: u, hours, rest: null, tight: false };
  if (a.kind !== 'show' || b.kind !== 'show' || !isoOk(a.date) || !isoOk(b.date)) return out;
  const end = doneAt(a), due = dueAt(b), days = daysBetween(lastDay(a), b.date);
  if (end && due) out.rest = Math.round((due - end) / 6e4 - hours * 60);
  out.tight = out.rest != null && km >= NEAR && !carried(a, b) && ((days === 1 && out.rest < REST) || (days === 0 && out.rest < 0));
  return out;
}

const farText = l => { const n = l.distance, step = n >= 100 ? 10 : n >= 20 ? 5 : 1; return `${(Math.round(n / step) * step).toLocaleString()} ${l.unit}`; };
function timeText(hours) {
  if (hours < 0.9) return `${Math.max(5, Math.round(hours * 12) * 5)} min`;
  const half = hours < 5 ? Math.round(hours * 2) / 2 : Math.round(hours);
  return `${Math.floor(half)}${half % 1 ? '½' : ''} h`;
}
const why = l => (l.rest < 0 ? 'not enough time' : 'under 8 h rest');

// asked: the venues this drawing has already asked a map position for (each is asked for once).
export function legLine(a, b, asked = new Set()) {
  const l = leg(a, b);
  if (l) {
    if (l.km < NEAR || carried(a, b)) return null;
    return h('span', { class: 'lg-line' }, `≈ ${farText(l)} · ${l.hours > 24 ? 'too far to drive in a day' : `about ${timeText(l.hours)}`}`, l.tight && [' ', h('strong', { class: 'lg-tight' }, `⚠ ${why(l)}`)]);
  }
  if (showOver(b) || carried(a, b) || daysBetween(lastDay(a), b.date) > ASK_DAYS) return null;
  const v = [a, b].filter(x => !place(x)).map(venueOf).find(x => x.id && !asked.has(x.id)); if (!v) return null;
  asked.add(v.id);
  return h('button', { type: 'button', class: 'lg-ask', 'data-fk': 'lg-' + v.id, onclick: () => import('./pages/venues.js').then(m => m.openVenue(v.id)) }, `No map position for ${v.name || 'this venue'}`);
}

// Against the act's agreed shows on either side: a hold or an offer next door may never happen. One line, the worse of the two.
export function legWarning(b) {
  if (!b || b.kind !== 'show' || !b.actId || !isoOk(b.date) || !isLive(b) || showOver(b) || ['scout', 'audiophile'].includes(roleId())) return null;
  const list = db.bookings.filter(x => x && x.kind === 'show' && x.actId === b.actId && isoOk(x.date) && (x.id === b.id || AGREED.includes(x.status))).sort(byDayPlay), i = list.findIndex(x => x.id === b.id);
  const near = [[list[i - 1], 'from'], [list[i + 1], 'to']].filter(([x]) => x).map(([x, way]) => ({ x, way, l: way === 'from' ? leg(x, b) : leg(b, x) })).filter(o => o.l && o.l.tight).sort((m, n) => m.l.rest - n.l.rest)[0];
  if (!near) return null;
  const { x, way, l } = near;
  return h('div', { class: 'lg-tight small', id: 'bk-leg' }, `⚠ About ${timeText(l.hours)} ${way} ${venueOf(x).name || 'the show ' + (way === 'from' ? 'before' : 'after')}, ${why(l)}`);
}
