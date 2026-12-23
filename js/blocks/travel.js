// The Travel & hotels box on every booking (docs/layout.md; docs/developers.md, The thirty, 03): how everyone gets there
// and where they sleep. booking.travel [{ id, kind, from, to, date, depart, arrive, ref, notes }] and booking.stay
// [{ id, name, address, checkIn, checkOut, ref, phone, rooms, notes }]. The day sheet reads them through travelOf and
// staysOf (js/daysheet.js). No prices here: what it costs goes in the Costs box.
import { h, toast, uid, todayISO, fmtShort } from '../util.js';
import { byId, canChange } from '../store.js';
import { openForm } from '../form.js';
import { sheetTutorial } from '../tour.js';
import { venueOf } from '../model.js';
import { googleUrl } from '../map.js';
import { addDays } from '../bookings-kit.js';
import { saveBooking, copyText, plural } from '../show-common.js';
import { TRAVEL_WORDS, timeSpan, routeOf } from '../daysheet-doc.js';
import { roomsLine, openRooms } from '../rooming.js';

const ICONS = { van: '🚐', flight: '✈️', train: '🚆', ferry: '⛴️', other: '🧭' };
const str = v => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const day = v => { const s = str(v), d = new Date(s + 'T00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(d) && d.toISOString().slice(0, 10) === s ? s : ''; };
const time = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(str(v)) ? str(v) : '');
// The stored entries, each with an id (one from a backup edited by hand may have none: its place in the list stands in).
const rows = v => (Array.isArray(v) ? v.map((x, i) => (x && typeof x === 'object' && !Array.isArray(x) ? { ...x, id: str(x.id) || 'row-' + i } : null)).filter(Boolean) : []);
const cleaned = (x, texts) => ({ id: x.id, ...Object.fromEntries(texts.map(k => [k, str(x[k])])) });
const inOrder = (list, key) => list.sort((a, z) => (key(a) < key(z) ? -1 : key(a) > key(z) ? 1 : 0));

// The booking's journeys and its hotels as text, whatever is stored, in the order they happen (undated ones last).
export const travelOf = b => inOrder(rows(b && b.travel).map(x => ({ ...cleaned(x, ['from', 'to', 'ref', 'notes']), kind: Object.prototype.hasOwnProperty.call(TRAVEL_WORDS, x.kind) ? x.kind : 'other', date: day(x.date), depart: time(x.depart), arrive: time(x.arrive) })), x => `${x.date || '9999'} ${x.depart || x.arrive || '99'}`);
export const staysOf = b => inOrder(rows(b && b.stay).map(x => ({ ...cleaned(x, ['name', 'address', 'ref', 'phone', 'rooms', 'notes']), checkIn: day(x.checkIn), checkOut: day(x.checkOut) })), x => x.checkIn || '9999');

const put = (b, list, rec) => saveBooking(b.id, x => { const l = rows(x[list]); x[list] = l.some(r => r.id === rec.id) ? l.map(r => (r.id === rec.id ? { ...r, ...rec } : r)) : [...l, rec]; });
const drop = (b, list, id) => canChange() && saveBooking(b.id, x => { x[list] = rows(x[list]).filter(r => r.id !== id); if (list === 'stay' && Array.isArray(x.rooms)) x.rooms = x.rooms.filter(r => !r || r.stayId !== id); });
const nextDay = d => (day(d) ? addDays(d, 1) : '');

// The fields asked for later: moved into a closed fold whose line says what is filled in. An answer the browser refuses
// (half a time) opens it, so the message has a box to point at.
export function foldFields(form, keys, blank, said) {
  const body = h('div', { class: 'twirl-body' }, keys.map(k => form.querySelector(`[data-key="${k}"]`).closest('.field')));
  const fold = h('details', { class: 'twirl tv-fold' }, h('summary', null, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '＋'),
    h('span', null, h('span', { class: 'twirl-name' }, 'More details'), h('span', { class: 'twirl-sub' }, said.filter(Boolean).join(' · ') || blank))), body);
  body.addEventListener('invalid', () => { fold.open = true; }, true);
  form.querySelector('.form-actions').before(fold);
}
const PRIVATE = 'Only you see this: it never goes on the day sheet.';

function editTravel(b, t) {
  const all = travelOf(b), last = all[all.length - 1];
  openForm({
    title: t ? 'Edit travel' : 'Add travel', saveLabel: t ? 'Save' : 'Add',
    values: t || { kind: 'van', from: last ? last.to : '', to: last ? '' : str(venueOf(b).name), date: day(b.date), depart: '', arrive: '', ref: '', notes: '' },
    fields: [
      { key: 'kind', label: 'How', type: 'select', options: Object.keys(TRAVEL_WORDS).map(k => [k, `${ICONS[k]} ${k === 'other' ? 'Other' : TRAVEL_WORDS[k]}`]) },
      { key: 'from', label: 'From', placeholder: 'e.g. Home, King’s Cross' },
      { key: 'to', label: 'To', placeholder: 'e.g. The venue, LAX' },
      { key: 'date', label: 'Day', type: 'date' },
      { key: 'depart', label: 'Leaves', type: 'time' },
      { key: 'arrive', label: 'Arrives', type: 'time' },
      { key: 'ref', label: 'Reference', placeholder: 'The booking’s number or code' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'Seats, bags, who drives', hint: PRIVATE },
    ],
    onReady: form => foldFields(form, ['arrive', 'ref', 'notes'], 'Arrival time, reference, notes', t ? [t.arrive && `arrives ${t.arrive}`, t.ref, t.notes && 'notes'] : []),
    onSave: v => { if (put(b, 'travel', { id: t ? t.id : uid(), kind: v.kind, from: v.from, to: v.to, date: v.date, depart: v.depart, arrive: v.arrive, ref: v.ref, notes: v.notes })) toast(t ? 'Travel saved' : 'Travel added'); },
    confirmDelete: 'Delete this journey?',
    onDelete: t ? () => { if (drop(b, 'travel', t.id)) toast('Journey deleted'); } : null,
  });
}

function editStay(b, s) {
  const all = staysOf(b), last = all[all.length - 1], from = (last && last.checkOut) || day(b.date);
  openForm({
    title: s ? 'Edit hotel' : 'Add a hotel', saveLabel: s ? 'Save' : 'Add',
    values: s || { name: '', address: '', checkIn: from, checkOut: nextDay(from), ref: '', phone: '', rooms: '', notes: '' },
    fields: [
      { key: 'name', label: 'Name', required: true, placeholder: 'A hotel, or whose house' },
      { key: 'address', label: 'Address' },
      { key: 'checkIn', label: 'Check in', type: 'date' },
      { key: 'checkOut', label: 'Check out', type: 'date' },
      { key: 'ref', label: 'Reference', placeholder: 'The booking’s number or code' },
      { key: 'phone', label: 'Phone', type: 'tel' },
      { key: 'rooms', label: 'Rooms', placeholder: 'e.g. 2 twins and a double' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'Parking, breakfast, late check-in', hint: PRIVATE },
    ],
    onReady: form => {
      const inn = form.querySelector('[data-key=checkIn]'), out = form.querySelector('[data-key=checkOut]');
      const bound = () => { out.min = inn.value; };
      inn.addEventListener('change', () => { if (inn.value && out.value && out.value <= inn.value) out.value = nextDay(inn.value); bound(); });
      bound();
      foldFields(form, ['phone', 'rooms', 'notes'], 'Phone, rooms, notes', s ? [s.phone, s.rooms, s.notes && 'notes'] : []);
    },
    onSave: v => { if (put(b, 'stay', { id: s ? s.id : uid(), name: v.name, address: v.address, checkIn: v.checkIn, checkOut: v.checkOut, ref: v.ref, phone: v.phone, rooms: v.rooms, notes: v.notes })) toast(s ? 'Hotel saved' : 'Hotel added'); },
    confirmDelete: 'Delete this hotel?',
    onDelete: s ? () => { if (drop(b, 'stay', s.id)) toast('Hotel deleted'); } : null,
  });
}

// One tight row: a tap on its words opens its form; the reference beside them copies.
function row(ico, id, name, sub, ref, edit, links) {
  return h('div', { class: 'tv-row' },
    h('span', { class: 'tv-ico', 'aria-hidden': 'true' }, ico),
    h('div', { class: 'tv-text' },
      h('button', { type: 'button', class: 'tv-main', 'data-fk': 'tv-' + id, onclick: edit }, h('strong', null, name), sub && h('span', { class: 'small muted' }, sub)),
      links),
    ref && h('button', { type: 'button', class: 'btn ghost small tv-copy', 'data-fk': 'tv-ref-' + id, 'aria-label': `Copy the reference ${ref}`, title: 'Copy the reference', onclick: () => copyText(ref, 'Reference copied') }, h('span', { 'aria-hidden': 'true' }, '⧉ '), ref));
}
const nights = s => [s.checkIn && fmtShort(s.checkIn), s.checkOut && fmtShort(s.checkOut)].filter(Boolean).join(' – ');

export default {
  id: 'travel', title: 'Travel & hotels', icon: '🧳', order: 18,
  kinds: ['show', 'session', 'rehearsal', 'other'],
  // The next journey (the first one, once they are all over) and how many hotels.
  summary(b) {
    const t = travelOf(b), s = staysOf(b), today = todayISO(), next = t.find(x => x.date >= today) || t[0];
    const line = [next && `${TRAVEL_WORDS[next.kind]}${next.depart ? ' ' + next.depart : ''}${t.length > 1 ? ` + ${t.length - 1} more` : ''}`,
      s.length ? plural(s.length, 'hotel') : str(b.accommodation) && 'accommodation noted'].filter(Boolean).join(' · ');
    return line ? line[0].toUpperCase() + line.slice(1) : 'Nothing booked yet';
  },
  render(b) {
    b = byId('bookings', b.id) || b;
    const t = travelOf(b), s = staysOf(b), noted = str(b.accommodation);
    return h('div', { class: 'stack tv-box' },
      (t.length > 0 || s.length > 0) && h('div', null,
        t.map(x => row(ICONS[x.kind], x.id, routeOf(x) || TRAVEL_WORDS[x.kind], [routeOf(x) && TRAVEL_WORDS[x.kind], x.date && fmtShort(x.date), timeSpan(x)].filter(Boolean).join(' · '), x.ref, () => editTravel(b, x))),
        s.map(x => row('🏨', x.id, x.name || 'Hotel', nights(x), x.ref, () => editStay(b, x), h('div', { class: 'tv-links small' },
          x.address && h('a', { href: googleUrl({ address: x.address }), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${x.address}. Opens the map` }, '📍 ' + x.address.replace(/\s*\n+\s*/g, ', ')),
          h('button', { type: 'button', class: 'btn ghost small tv-rooms', 'data-fk': 'tv-rooms-' + x.id, onclick: () => openRooms(b.id, x.id) }, roomsLine(b, x.id)))))),
      noted && h('p', { class: 'small prewrap' }, `Accommodation: ${noted}`),
      !t.length && !s.length && !noted && h('p', { class: 'muted small' }, 'How everyone gets there and where they sleep. It goes on the day sheet too.'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'tv-add-travel', 'data-fk': 'tv-add-travel', onclick: () => editTravel(byId('bookings', b.id) || b, null) }, '+ Travel'),
        h('button', { type: 'button', class: 'btn ghost small', id: 'tv-add-stay', 'data-fk': 'tv-add-stay', onclick: () => editStay(byId('bookings', b.id) || b, null) }, '+ Hotel')));
  },
  tutorial: [
    { title: 'Travel & hotels', text: 'Each journey and hotel, in order. Tap one to change it, its reference to copy it, an address for the map.', target: ['#blk-travel'] },
    { title: 'Rooms', text: 'Put everyone in a room, and copy or print the list for the hotel.', target: ['.tv-rooms'] },
    { title: 'On the day sheet', text: 'They go on the band’s day sheet. References stay off it unless you tick them there; your notes never go on.', target: ['#tv-add-travel'] },
  ],
};

const FOLD = { title: 'More details', text: 'Fill these in when you have them. Notes are only for you.', target: ['.tv-fold > summary'] };
const TRAVEL_STEPS = [{ title: 'A journey', text: 'How, from, to, and when it leaves. Add one for each way.', target: ['[data-key=kind]'] }, FOLD];
const STAY_STEPS = [{ title: 'Where you sleep', text: 'The name, the address for the map, the nights and the reference.', target: ['[data-key=name]'] }, FOLD];
sheetTutorial('Add travel', TRAVEL_STEPS); sheetTutorial('Edit travel', TRAVEL_STEPS);
sheetTutorial('Add a hotel', STAY_STEPS); sheetTutorial('Edit hotel', STAY_STEPS);
