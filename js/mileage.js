// Mileage (docs/layout.md; docs/developers.md, The thirty): the trips driven for music, for tax or to claim back. Money →
// ⋯ More → Mileage: the year's distance and what it is worth, the trips by month, then the dates with no trip yet, folded. The
// rate and the spreadsheet are under the sheet's own More.
// A trip is { id, date, from, to, distance (one way), unit: 'mi' | 'km', back (there and back), purpose, bookingId, actId,
// tourId, rate, currency, code, country, about }. Its rate and currency are its own, copied from the settings when it is
// added, so a rate or a currency changed later never rewrites it. about: true while its distance is still the suggestion.
// The settings are db.billing.mileage { rate, unit, start, geo }: start and geo are where the person sets off from.
import { h, sheet, empty, toast, todayISO, parseISO, fmtShort, symText, ymd } from './util.js';
import * as store from './store.js';
import { actName, bookingTitle, venueOf } from './model.js';
import { mine, mineFields, docCur, curKey, sums, sumText, sumsText } from './money-currency.js';
import { openForm } from './form.js';
import { moreButton } from './more-menu.js';
import { hasGeo } from './map.js';
import { unit } from './legs.js'; // miles or kilometres: the one picked here, else the person's country's
import { csv, saveFile } from './print.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Mileage', KM = 1.609344, ROAD = 1.25; // ROAD: roads against the straight line, a starting figure only
const PURPOSES = ['Show', 'Rehearsal', 'Studio session', 'Gear pick-up', 'Meeting'];
const GONE = ['confirmed', 'advanced', 'done', 'settled'];
const num = v => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) || n < 0 ? 0 : n; };
const text = v => (typeof v === 'string' ? v : Number.isFinite(v) ? String(v) : '').trim();
const oneLine = v => text(v).split(/\s*\n\s*/).filter(Boolean).join(', ');
const same = (a, b) => !!text(a) && text(a).toLowerCase() === text(b).toLowerCase();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const unitOf = x => (x && x.unit === 'km' ? 'km' : 'mi');
const convert = (n, from, to) => (from === to ? n : to === 'km' ? n * KM : n / KM);
const dist = n => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
// A rate keeps its fractions of a penny ($0.725), which an amount of money does not.
const rateText = (rate, unit, sym) => `${symText(sym)}${num(rate).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} a ${unit === 'km' ? 'km' : 'mile'}`;

/* ------------------------------- the sums (also for Profit by show) ------------------------------- */
const trips = () => store.db.trips;
const dayOf = t => (isDay(t.date) ? t.date : '');
const yearOf = t => (dayOf(t) || todayISO()).slice(0, 4); // a trip with no real date is kept in sight, in this year
const byDate = (a, b) => dayOf(b).localeCompare(dayOf(a)) || num(b.createdAt) - num(a.createdAt);
// The whole distance of a trip, there and back when it is, in its own unit.
export const tripDistance = t => num(t && t.distance) * (t && t.back === true ? 2 : 1);
// What a trip is worth at its own rate (0 while it has none), in tripCurrency(t).
export const tripValue = t => Math.round(tripDistance(t) * num(t && t.rate) * 100) / 100;
export const tripCurrency = t => docCur(t);
export const tripsOf = bookingId => (bookingId ? trips().filter(t => t.bookingId === bookingId).sort(byDate) : []);

function settings() {
  const b = store.db.billing, m = b && typeof b === 'object' && b.mileage && typeof b.mileage === 'object' ? b.mileage : {}, p = store.db.profile || {};
  return { rate: num(m.rate), unit: unit(), start: text(m.start) || oneLine(p.address) || text(p.location), geo: hasGeo(m.geo) ? m.geo : null };
}
const total = list => ({
  far: list.reduce((n, t) => n + convert(tripDistance(t), unitOf(t), settings().unit), 0),
  worth: list.reduce((s, t) => s.add(docCur(t), tripValue(t)), sums()).list(),
  unpriced: list.filter(t => !num(t.rate)).length,
});
const farText = n => `${dist(n)} ${settings().unit}`;

/* ------------------------------- a suggested distance ------------------------------- */
function line(a, b) { // the straight line between two points, in km
  const r = v => Number(v) * Math.PI / 180, la = r(a.lat), lb = r(b.lat);
  const x = Math.sin((lb - la) / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(x)));
}
function placeAt(name) {
  const s = settings(); if (same(name, s.start) && s.geo) return s.geo;
  const v = store.db.venues.find(x => hasGeo(x.geo) && (same(x.name, name) || same(oneLine(x.address), name)));
  return v ? v.geo : null;
}
// { distance, about, note } for a trip from one place to another, or null: what it was the last time (either way round),
// else the straight line × 1.25 between two places with a map location, marked "about".
function suggest(from, to, unit, { id = '', geo = null } = {}) {
  if (!text(from) || !text(to) || same(from, to)) return null;
  const last = trips().filter(t => t.id !== id && num(t.distance) && ((same(t.from, from) && same(t.to, to)) || (same(t.from, to) && same(t.to, from)))).sort((a, b) => (a.about === true) - (b.about === true) || byDate(a, b))[0];
  if (last && last.about !== true) return { distance: Math.round(convert(num(last.distance), unitOf(last), unit) * 10) / 10, about: false, note: 'The same as last time.' };
  const a = placeAt(from), b = geo || placeAt(to), far = a && b ? Math.round(convert(line(a, b) * ROAD, 'km', unit)) : 0;
  return far ? { distance: far, about: true, note: 'About, worked out from the map. Change it if you know better.' } : null;
}

/* ------------------------------- the forms ------------------------------- */
// The fields named, moved into a closed fold at the end of a form (docs/layout.md: at most five in view).
function foldFields(form, keys, name, sub) {
  const wraps = keys.map(k => form.querySelector(`[data-key="${k}"]`)?.closest('.field') || (k === 'geo' ? form.querySelector('.place')?.closest('.field') : null)).filter(Boolean);
  const box = h('details', { class: 'twirl ml-fold' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, name), h('span', { class: 'twirl-sub' }, sub))), h('div', { class: 'twirl-body' }, wraps));
  box.addEventListener('invalid', () => { box.open = true; }, true); // a box that needs attention is never hidden
  form.insertBefore(box, form.querySelector('.form-actions'));
}
const bookable = b => b && b.status !== 'cancelled' && isDay(b.date);
const bookingLine = b => `${fmtShort(b.date)} · ${bookingTitle(b)}`;

function openTrip(trip, { bookingId = '', saved } = {}) {
  const s = settings(), cur = trip || {}, unit = trip ? unitOf(trip) : s.unit, money = trip ? docCur(trip) : mine();
  const first = bookingId ? store.byId('bookings', bookingId) : null;
  const values = trip ? { ...trip, back: trip.back === true ? 'yes' : 'no', from: text(trip.from), to: text(trip.to), purpose: text(trip.purpose), distance: num(trip.distance) || '', rate: num(trip.rate) || '' }
    : { date: first ? first.date : todayISO(), from: s.start, to: first ? venueOf(first).name : '', back: 'yes', bookingId, rate: s.rate || '' };
  const soon = new Date(); soon.setDate(soon.getDate() + 31);
  const edge = ymd(soon), list = store.db.bookings.filter(b => bookable(b) && b.date <= edge).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 80);
  const own = store.byId('bookings', values.bookingId); if (own && !list.includes(own)) list.unshift(own);
  const places = [...new Set([s.start, ...store.db.venues.map(v => text(v.name)), ...trips().flatMap(t => [text(t.from), text(t.to)])].filter(Boolean))];
  let about = !!trip && trip.about === true; // the distance in the box is still the suggestion
  openForm({
    title: trip ? 'Trip' : 'New trip', values, saveLabel: trip ? 'Save' : 'Add trip',
    fields: [
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'back', label: 'Trip', type: 'select', options: [['yes', 'There and back'], ['no', 'One way']] },
      { key: 'from', label: 'From', required: true, list: places },
      { key: 'to', label: 'To', required: true, list: places },
      { key: 'distance', label: `Distance one way (${unit === 'km' ? 'km' : 'miles'})`, type: 'number', min: 0.1, step: 'any', required: true },
      { key: 'bookingId', label: 'For', type: 'select', options: [['', 'No booking'], ...list.map(b => [b.id, bookingLine(b)])] },
      { key: 'purpose', label: 'Purpose', list: PURPOSES, placeholder: 'Gear pick-up, meeting…' },
      { key: 'rate', label: `Rate per ${unit === 'km' ? 'km' : 'mile'} (${money.sym})`, type: 'number', min: 0, step: 'any' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), far = at('distance');
      const booked = store.byId('bookings', values.bookingId);
      foldFields(form, ['bookingId', 'purpose', 'rate'], 'Booking, purpose and rate', [booked ? bookingTitle(booked) : 'No booking', num(values.rate) ? rateText(values.rate, unit, money.sym) : 'no rate yet'].join(' · '));
      const note = h('small', { class: 'muted ml-note', 'aria-live': 'polite' }); far.closest('.field').append(note);
      let hint = about ? 'About, worked out from the map.' : '', auto = false; // auto: Tourbook filled the box in
      const say = () => {
        const t = { distance: far.value, back: at('back').value === 'yes', rate: at('rate').value }, all = tripDistance(t);
        note.textContent = [hint, all > 0 && `${dist(all)} ${unit}${t.back ? ' there and back' : ''}${tripValue(t) ? `, ${sumText({ sym: money.sym, code: '', amount: tripValue(t) })}` : ''}.`].filter(Boolean).join(' ');
      };
      const guess = () => {
        if (far.value && !auto) return say(); // typed: never written over
        const b = store.byId('bookings', at('bookingId').value), v = b ? venueOf(b) : null;
        const got = suggest(at('from').value, at('to').value, unit, { id: cur.id, geo: v && same(v.name, at('to').value) && hasGeo(v.geo) ? v.geo : null });
        far.value = got ? got.distance : ''; auto = !!got; about = !!got && got.about; hint = got ? got.note : ''; say();
      };
      far.addEventListener('input', () => { auto = false; about = false; hint = ''; say(); });
      for (const k of ['from', 'to']) at(k).addEventListener('change', guess);
      for (const k of ['back', 'rate']) at(k).addEventListener('input', say);
      let day = at('date').value, to = at('to').value; // what a booking filled in, which another booking may change
      at('bookingId').addEventListener('change', () => {
        const b = store.byId('bookings', at('bookingId').value); if (!b) return;
        if (!trip && at('date').value === day) at('date').value = day = b.date;
        if (venueOf(b).name && (!at('to').value || (!trip && at('to').value === to))) at('to').value = to = venueOf(b).name;
        guess();
      });
      if (trip) say(); else guess();
    },
    onSave: v => {
      const b = store.byId('bookings', v.bookingId), moved = v.bookingId !== text(cur.bookingId), rec = { ...v, back: v.back === 'yes', unit, distance: num(v.distance), rate: num(v.rate) || '' };
      if (about) rec.about = true; else delete rec.about;
      if (b) { rec.actId = b.actId || ''; rec.tourId = b.tourId || ''; } else if (moved) { rec.actId = ''; rec.tourId = ''; }
      if (!trip) Object.assign(rec, mineFields());
      if (store.upsert('trips', rec)) { toast(trip ? 'Trip saved' : 'Trip added'); saved?.(rec); }
    },
    confirmDelete: 'Delete this trip? This can’t be undone.',
    onDelete: trip ? () => { if (store.remove('trips', trip.id) !== false) toast('Trip deleted'); } : null,
  });
}

function openRate() {
  const s = settings();
  openForm({
    title: 'Mileage rate', values: { rate: s.rate || '', unit: s.unit, address: s.start, geo: s.geo },
    fields: [
      { key: 'rate', label: `Rate (${mine().sym})`, type: 'number', min: 0, step: 'any', hint: 'Your tax office’s rate, or what you claim back. Trips already priced keep theirs.' },
      { key: 'unit', label: 'For each', type: 'select', options: [['mi', 'Mile'], ['km', 'Kilometre']] },
      { key: 'address', label: 'Where you set off from', placeholder: 'Home, or your street and town' },
      { key: 'geo', label: 'Map location', type: 'place', hint: 'Only used to suggest how far a venue is.' },
    ],
    onReady: form => foldFields(form, ['geo'], 'Suggest distances', s.geo ? 'On: from your start to each venue' : 'Off: needs your start on the map'),
    onSave: v => {
      const m = { rate: num(v.rate) || '', unit: unitOf(v), start: v.address, geo: v.geo };
      let filled = 0;
      const done = store.update(d => {
        d.billing = { ...(d.billing && typeof d.billing === 'object' ? d.billing : {}), mileage: { ...m, at: Date.now() } }; // its own time: the bank details' time stays theirs (mergeDb)
        // Trips added before there was a rate take the first one, in their own unit.
        if (m.rate) d.trips = d.trips.map(t => { if (num(t.rate) || curKey(docCur(t)) !== curKey(mine())) return t; filled++; return { ...t, rate: Math.round((unitOf(t) === m.unit ? m.rate : m.unit === 'mi' ? m.rate / KM : m.rate * KM) * 1e4) / 1e4, updatedAt: Date.now() }; });
      });
      if (done) toast(filled ? `Rate saved, and used for ${plural(filled, 'trip')}` : 'Saved');
    },
  });
}

/* ------------------------------- for the accountant ------------------------------- */
const tx = v => { const s = text(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula
// The spreadsheet's rows, one a trip in the list's order, the headings first (also for the tax pack).
export function tripSheet(list) {
  const rows = [['Date', 'From', 'To', 'There and back', 'Purpose', 'Booking', 'Act', 'Distance', 'Unit', 'Distance is', 'Rate', 'Value', 'Currency']];
  for (const t of list) {
    const b = store.byId('bookings', t.bookingId), c = docCur(t);
    rows.push([dayOf(t), tx(t.from), tx(t.to), t.back === true ? 'yes' : 'no', tx(t.purpose), tx(b ? bookingTitle(b) : ''), tx(actName(t.actId)), Math.round(tripDistance(t) * 10) / 10, unitOf(t), t.about === true ? 'estimated' : 'entered', num(t.rate) || '', num(t.rate) ? tripValue(t).toFixed(2) : '', tx(c.code || c.sym)]);
  }
  return rows;
}
async function exportTrips(year, list) {
  if (await saveFile('\ufeff' + csv(tripSheet(list.slice().reverse())), `tourbook-mileage-${year}.csv`, 'text/csv')) toast(`${plural(list.length, 'trip')} exported`);
}

/* ------------------------------- the sheet ------------------------------- */
export function openMileage() {
  let year = todayISO().slice(0, 4), allDates = false;
  const folds = new Map(), allOf = new Set(); // which folds are open, and the months showing every trip, kept over a redraw
  const box = h('div', { class: 'ml' });
  const saved = t => { year = yearOf(t); folds.set(dayOf(t).slice(0, 7), true); draw(); };
  const fold = (key, open, name, sub, ...kids) => h('details', { class: 'twirl ml-fold', 'data-fold': key, open: folds.has(key) ? folds.get(key) : open, ontoggle: e => folds.set(key, e.target.open) },
    h('summary', { 'data-fk': 'ml-f-' + key }, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, name), h('span', { class: 'twirl-sub' }, sub))), h('div', { class: 'twirl-body' }, kids));
  const short = (list, all, more, key, row) => [h('div', { class: 'list' }, (all ? list : list.slice(0, 5)).map(row)), !all && list.length > 5 && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ml-all-' + key, onclick: more }, `Show all (${list.length})`)];

  const tripRow = t => {
    const s = settings(), worth = tripValue(t), b = store.byId('bookings', t.bookingId);
    return h('button', { type: 'button', class: 'card tap ml-trip', 'data-fk': 'ml-t-' + t.id, 'data-id': t.id, onclick: () => openTrip(t, { saved }) }, h('div', { class: 'card-row' },
      h('div', null, h('strong', null, text(t.to) || 'No place'), h('div', { class: 'muted small' }, [dayOf(t) ? fmtShort(t.date) : 'no date', t.from && !same(t.from, s.start) && `from ${text(t.from)}`, text(t.purpose) || (b && (text(b.title) || actName(b.actId)))].filter(Boolean).join(' · '))),
      h('div', { class: 'mn-amt' }, h('b', null, `${t.about === true ? 'about ' : ''}${dist(tripDistance(t))} ${unitOf(t)}`), worth > 0 && h('span', { class: 'muted small' }, sumsText([{ ...docCur(t), amount: worth }])))));
  };

  function draw() {
    const fk = box.contains(document.activeElement) ? document.activeElement.dataset.fk : '';
    const s = settings(), now = todayISO(), all = trips().slice().sort(byDate), years = [...new Set([now.slice(0, 4), year, ...all.map(yearOf)])].sort();
    const list = all.filter(t => yearOf(t) === year), sum = total(list), at = years.indexOf(year);
    const turn = (n, sym, label) => h('button', { type: 'button', 'data-fk': 'ml-y' + n, 'aria-label': label, disabled: !years[at + n], onclick: () => { year = years[at + n]; draw(); } }, sym);
    const add = h('button', { type: 'button', class: 'btn primary', id: 'ml-add', 'data-fk': 'ml-add', onclick: () => openTrip(null, { saved }) }, '+ Trip');
    const months = new Map(); for (const t of list) { const m = dayOf(t).slice(0, 7); months.set(m, [...(months.get(m) || []), t]); }
    // Dates in the diary, somewhere with a name, that have been and have no trip: the quick way to add one.
    const has = new Set(all.map(t => t.bookingId).filter(Boolean));
    const open = store.db.bookings.filter(b => bookable(b) && GONE.includes(b.status) && b.date.startsWith(year) && b.date <= now && !has.has(b.id) && venueOf(b).name).sort((a, b) => b.date.localeCompare(a.date));
    box.replaceChildren(...[
      all.length > 0 && h('div', { class: 'ml-top' },
        years.length > 1 ? h('div', { class: 'seg mn-year', role: 'group', 'aria-label': 'Year' }, turn(-1, '‹', 'Earlier year'), h('span', { class: 'mn-year-now', 'aria-live': 'polite' }, year), turn(1, '›', 'Later year')) : h('strong', null, year),
        h('div', { class: 'ml-end' }, moreButton([
          { ico: '⚙️', label: 'Your rate', sub: s.rate ? `${rateText(s.rate, s.unit, mine().sym)}, and where you set off from` : 'What a mile is worth, and where you set off from', id: 'ml-rate', onclick: openRate },
          list.length > 0 && { ico: '⬇', label: `Trips ${year} (CSV)`, sub: 'A spreadsheet for the accountant', id: 'ml-csv', onclick: () => exportTrips(year, list) },
        ], { name: 'More mileage tools', fk: 'ml-more' }), add)),
      list.length > 0 && h('div', { class: 'mn-stats ml-stats' },
        h('div', { class: 'stat', id: 'ml-far' }, h('b', null, farText(sum.far)), h('span', null, 'driven')),
        (s.rate > 0 || sum.unpriced < list.length) && h('div', { class: 'stat', id: 'ml-worth' }, h('b', null, sum.worth.length === 1 ? sumsText(sum.worth) : sum.worth.map(e => h('span', { class: 'mn-cur-line' }, sumText(e)))), h('span', null, sum.unpriced ? `${plural(sum.unpriced, 'trip')} with no rate` : 'at your rate'))),
      all.length > 0 && !s.rate && h('button', { type: 'button', class: 'due-line', id: 'ml-set-rate', 'data-fk': 'ml-set-rate', onclick: openRate }, h('span', null, 'Set your rate to see what it’s worth'), h('span', { 'aria-hidden': 'true' }, '›')),
      !all.length ? empty('Keep the trips you drive for your music, to claim them back or for your tax.', add) : !list.length && h('p', { class: 'muted' }, `No trips in ${year}.`),
      ...[...months].map(([m, l], i) => { const t = total(l); return fold(m, i === 0, m ? parseISO(m + '-01').toLocaleDateString(undefined, { month: 'long' }) : 'No date', [plural(l.length, 'trip'), farText(t.far), t.worth.some(e => e.amount > 0) && sumsText(t.worth)].filter(Boolean).join(' · '),
        short(l, allOf.has(m), () => { allOf.add(m); draw(); }, m, tripRow)); }),
      open.length > 0 && fold('open', false, 'Dates with no trip yet', plural(open.length, 'date'), short(open, allDates, () => { allDates = true; draw(); }, 'open', b => h('button', { type: 'button', class: 'card tap ml-open', 'data-id': b.id, 'data-fk': 'ml-b-' + b.id, onclick: () => openTrip(null, { bookingId: b.id, saved }) },
        h('strong', null, venueOf(b).name), h('div', { class: 'muted small' }, bookingLine(b))))),
    ].filter(Boolean));
    if (fk) box.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  }
  draw();
  const stop = store.subscribe(draw);
  sheet(TITLE, box, { onClose: stop });
}

sheetTutorial(TITLE, [
  { title: 'Your year on the road', text: 'How far you have driven for your music, and what it is worth at your rate.', target: ['.ml-stats', '.ml'] },
  { title: 'Add a trip', text: 'Where from, where to and how far. Pick the booking it was for and Tourbook fills in the place, and the distance when it can.', target: ['#ml-add'] },
  { title: 'Dates with no trip yet', text: 'Shows and sessions you have been to. Tap one to add its trip.', target: ['[data-fold="open"]'] },
  { title: 'Under More', text: 'Your rate is copied onto each trip, so changing it never changes the past. The spreadsheet is for your accountant.', target: ['.ml .more-btn'] },
]);
sheetTutorial('New trip', [
  { title: 'The trip', text: 'The distance is one way: choose There and back and Tourbook doubles it.', target: ['[data-key=distance]'] },
  { title: 'Booking, purpose and rate', text: 'Link the trip to a show or a session, say what it was for, or give it a rate of its own.', target: ['.ml-fold'] },
]);
sheetTutorial('Mileage rate', [
  { title: 'Your rate', text: 'What each mile or kilometre is worth to you. New trips use it; trips already priced keep theirs.', target: ['[data-key=rate]'] },
  { title: 'Suggest distances', text: 'Put your start on the map and Tourbook suggests how far each venue is, marked “about”.', target: ['.ml-fold'] },
]);
