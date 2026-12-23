// Rooming list (docs/developers.md, The next thirty, 10): who sleeps in which room of a hotel in the Travel & hotels box
// (js/blocks/travel.js). booking.rooms [{ id, stayId, name, type, people: [personId], note }], stayId the hotel's id in
// booking.stay. Everything asked of it goes by the night: a room counts for each night of its hotel, so a person in another
// hotel that night has a bed, and one in two rooms the same night is warned. What goes to the hotel is names and room types.
import { h, sheet, empty, toast, uid, fmtShort } from './util.js';
import { db, byId, canChange, subscribe } from './store.js';
import { actName } from './model.js';
import { openForm } from './form.js';
import { gateWork } from './licence-state.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { addDays } from './bookings-kit.js';
import { saveBooking, copyText, printDoc, docFoot, plural } from './show-common.js';
import { docCss } from './doc-css.js';
import { staysOf, foldFields } from './blocks/travel.js';

const TITLE = 'Rooms', FEW = 8, LONGEST = 60; // rooms before "Show all"; the most nights one hotel is counted for
const TYPES = [['single', 'Single'], ['twin', 'Twin'], ['double', 'Double'], ['other', 'Other']];
const str = v => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const nameOf = id => str(byId('people', id).name) || 'Unnamed';
const namesOf = ids => ids.map(nameOf).join(', ');
const people = v => (Array.isArray(v) ? [...new Set(v)].filter(id => typeof id === 'string' && byId('people', id)) : []);

/* ------------------------------- what is stored, read safely ------------------------------- */
// Like the hotels', a room with no id (a backup edited by hand) goes by its place in the list.
const rows = v => (Array.isArray(v) ? v.map((x, i) => (x && typeof x === 'object' && !Array.isArray(x) ? { ...x, id: str(x.id) || 'room-' + i } : null)).filter(Boolean) : []);
const roomsOf = b => rows(b && b.rooms).map(x => ({ id: x.id, stayId: str(x.stayId), name: str(x.name), type: TYPES.some(t => t[0] === x.type) ? x.type : 'other', people: people(x.people), note: str(x.note) }));
const typeName = r => TYPES.find(t => t[0] === r.type)[1];
const roomName = r => (r.type !== 'other' ? [typeName(r), r.name].filter(Boolean).join(' ') : r.name || 'Other room');
const hotelType = r => (r.type !== 'other' ? typeName(r) : r.name || 'Room'); // "Other" is named by what was typed: Family suite
const hotelName = s => s.name || 'Hotel';

// The nights of a hotel, as days. One with no check-in shares its nights with no other hotel.
function nightsOf(s) {
  if (!s.checkIn) return ['stay ' + s.id];
  const out = [s.checkIn];
  while (s.checkOut && out.length < LONGEST && addDays(out[out.length - 1], 1) < s.checkOut) out.push(addDays(out[out.length - 1], 1));
  return out;
}
// One hotel's rooms, who on the booking has no bed on one of its nights, and who has two on one of them.
function rooming(b, stayId) {
  const stays = staysOf(b), stay = stays.find(s => s.id === stayId); if (!stay) return null;
  const mine = new Set(nightsOf(stay)), all = roomsOf(b), rooms = all.filter(r => r.stayId === stayId);
  // Every room that shares a night with this hotel, with those nights.
  const near = stays.flatMap(s => { const on = nightsOf(s).filter(n => mine.has(n)); return on.length ? all.filter(r => r.stayId === s.id).map(r => ({ r, on, at: s })) : []; });
  const inNight = (id, n) => near.filter(x => x.on.includes(n) && x.r.people.includes(id));
  const without = people(b.people).filter(id => [...mine].some(n => !inNight(id, n).length));
  const twice = [...new Set(rooms.flatMap(r => r.people))].map(id => ({ id, in: [...mine].map(n => inNight(id, n)).find(l => l.length > 1) })).filter(x => x.in);
  return { stay, rooms, without, twice, near };
}

// The words of Rooms on the hotel's row: "4 rooms · 1 person without".
export function roomsLine(b, stayId) {
  const x = rooming(b, stayId); if (!x || !x.rooms.length) return 'Rooms';
  return [plural(x.rooms.length, 'room'), x.without.length && `${plural(x.without.length, 'person', 'people')} without`, x.twice.length && `⚠ ${x.twice.length} in two rooms`].filter(Boolean).join(' · ');
}

/* ------------------------------- a room ------------------------------- */
const saveRooms = (bookingId, fn) => saveBooking(bookingId, x => {
  x.rooms = fn(rows(x.rooms));
  if (Array.isArray(x.stay)) x.stay = x.stay.map((s, i) => (s && typeof s === 'object' && !Array.isArray(s) && !str(s.id) ? { ...s, id: 'row-' + i } : s)); // the id its rooms go by, kept
});
function editRoom(bookingId, stayId, room) {
  const b = byId('bookings', bookingId), x = b && rooming(b, stayId); if (!x) return;
  const elsewhere = id => x.near.filter(n => n.r.id !== (room && room.id) && n.r.people.includes(id));
  const IN = 'In this room', NOT = 'Not in a room yet', HAS = 'In a room already', order = [IN, NOT, HAS];
  const options = [...new Set([...(room ? room.people : []), ...people(b.people)])].map(id => {
    const there = elsewhere(id);
    return { value: id, label: nameOf(id), group: room && room.people.includes(id) ? IN : there.length && !x.without.includes(id) ? HAS : NOT, hint: there.map(n => roomName(n.r) + (n.at.id === stayId ? '' : ' at ' + hotelName(n.at))).join(' · ') };
  }).sort((p, q) => order.indexOf(p.group) - order.indexOf(q.group));
  openForm({
    title: room ? 'Edit room' : 'Add a room', saveLabel: room ? 'Save' : 'Add',
    values: room || { type: 'twin', people: [], name: '', note: '' },
    fields: [
      { key: 'type', label: 'Type', type: 'select', options: TYPES },
      { key: 'people', label: 'Who’s in it', type: 'checks', options, empty: 'No one is on this booking yet. Add them under Line-up & gear.' },
      { key: 'name', label: 'Room', placeholder: 'e.g. 204, or Family suite' },
      { key: 'note', label: 'Note', placeholder: 'Quiet side, ground floor', hint: 'Only you see this: it isn’t on the list for the hotel.' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`);
      foldFields(form, ['name', 'note'], 'Room name, note', room ? [room.name, room.note && 'note'] : []);
      at('type').addEventListener('change', () => { if (at('type').value === 'other') form.querySelector('.tv-fold').open = true; });
    },
    onSave: v => {
      const rec = { id: room ? room.id : uid(), stayId, name: v.name, type: v.type, people: v.people || [], note: v.note };
      if (saveRooms(bookingId, l => (l.some(r => r.id === rec.id) ? l.map(r => (r.id === rec.id ? { ...r, ...rec } : r)) : [...l, rec]))) toast(room ? 'Room saved' : 'Room added');
    },
    confirmDelete: 'Delete this room?',
    onDelete: room ? () => { if (canChange() && saveRooms(bookingId, l => l.filter(r => r.id !== room.id))) toast('Room deleted'); } : null,
  });
}

/* ------------------------------- for the hotel: names and room types only ------------------------------- */
const LATER = 'name to follow';
const nightsText = s => [s.checkIn && fmtShort(s.checkIn), s.checkOut && fmtShort(s.checkOut)].filter(Boolean).join(' – ');
const fromWho = b => str((db.profile || {}).business) || actName(b.actId) || str((db.profile || {}).name);
const hotelText = (b, x) => ['Rooming list', [hotelName(x.stay), nightsText(x.stay)].filter(Boolean).join(', '), fromWho(b), '', ...x.rooms.map(r => `${hotelType(r)}: ${namesOf(r.people) || LATER}`)].filter((l, i) => l || i === 3).join('\n');
const hotelPaper = (b, x) => h('div', { class: 'cs-doc' },
  h('div', { class: 'cs-head' }, h('div', null, h('div', { class: 'cs-brand' }, fromWho(b) || 'Tourbook'), h('div', { class: 'cs-kicker' }, 'ROOMING LIST')), h('div', { class: 'cs-when' }, h('b', null, nightsText(x.stay)), plural(x.rooms.length, 'room'))),
  h('h2', null, hotelName(x.stay)),
  h('table', null, h('thead', null, h('tr', null, h('th', null, 'Room'), h('th', null, 'Names'))),
    h('tbody', null, x.rooms.map(r => h('tr', null, h('td', null, hotelType(r)), h('td', null, namesOf(r.people) || LATER))))),
  docFoot());

/* ------------------------------- the sheet ------------------------------- */
export const openRooms = (bookingId, stayId) => gateWork(() => roomsSheet(bookingId, stayId));
function roomsSheet(bookingId, stayId) {
  let every = false, unsub = null, queued = false;
  const body = h('div', { class: 'rm aw' });
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const now = () => { const b = byId('bookings', bookingId); return { b, x: b && rooming(b, stayId) }; };
  const row = (b, r) => {
    const gone = r.people.filter(id => !people(b.people).includes(id));
    return h('div', { class: 'card card-row pt-row rm-row' }, h('button', { type: 'button', class: 'pt-open', 'data-fk': 'rm-r-' + r.id, onclick: () => editRoom(bookingId, stayId, r) },
      h('strong', null, namesOf(r.people) || 'No one yet'),
      h('span', { class: 'muted small' }, [r.type === 'other' && r.name ? '' : typeName(r), r.name, r.note, gone.length && `${namesOf(gone)} not on this booking`].filter(Boolean).join(' · '))));
  };
  function draw() {
    queued = false;
    const { b, x } = now(); if (!x) return s.close(); // the booking or the hotel was deleted meanwhile
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '';
    const add = h('button', { type: 'button', class: 'btn primary', id: 'rm-add', 'data-fk': 'rm-add', onclick: () => editRoom(bookingId, stayId) }, '+ Room');
    const of = h('p', { class: 'muted small rm-of' }, [hotelName(x.stay), nightsText(x.stay)].filter(Boolean).join(' · '));
    if (!x.rooms.length) body.replaceChildren(of, empty('Put everyone in a room, then send the hotel the list.', add));
    else body.replaceChildren(...[
      of,
      h('div', { class: 'aw-head' },
        h('p', { class: 'aw-answer', role: 'status' }, x.without.length ? `Not in a room yet: ${namesOf(x.without)}` : people(b.people).length ? 'Everyone has a room.' : plural(x.rooms.length, 'room')),
        h('div', { class: 'rl-end' }, moreButton([
          { ico: '📋', label: 'Copy as text', sub: 'Names and room types, for the hotel', id: 'rm-copy', onclick: () => { const n = now(); if (n.x) copyText(hotelText(n.b, n.x), 'Rooming list copied'); } },
          { ico: '🖨', label: 'Print', sub: 'The same list on paper or as a PDF', id: 'rm-print', onclick: () => { const n = now(); if (n.x) printDoc(hotelPaper(n.b, n.x), docCss('#print-root ')); } },
        ], { name: 'More room tools', fk: 'rm-more' }), add)),
      x.twice.length > 0 && h('div', { class: 'warn' }, x.twice.map(t => h('div', null, `${nameOf(t.id)} is in two rooms the same night: ${t.in.map(n => roomName(n.r) + (n.at.id === stayId ? '' : ' at ' + hotelName(n.at))).join(' and ')}.`))),
      h('div', { class: 'aw-group rm-list' }, (every ? x.rooms : x.rooms.slice(0, FEW)).map(r => row(b, r))),
      !every && x.rooms.length > FEW && h('button', { type: 'button', class: 'btn ghost small', id: 'rm-all', onclick: () => { every = true; draw(); body.querySelectorAll('.rm-row .pt-open')[FEW]?.focus({ preventScroll: true }); } }, `Show all (${x.rooms.length})`),
    ].filter(Boolean));
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#rm-add'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Who has no room', text: 'Everyone on the booking still without a bed.', target: ['.rm .aw-answer', '.rm .empty'] },
  { title: 'Add a room', text: 'Pick its type and tick who’s in it.', target: ['#rm-add'] },
  { title: 'The rooms', text: 'Tap one to change or delete it.', target: ['.rm-row'] },
  { title: 'For the hotel', text: 'Under More: copy or print the list, with names and room types only.', target: ['.rm .more-btn'] },
]);
const STEPS = [{ title: 'Who’s in it', text: 'Tick them. Anyone who has a room already is at the end.', target: ['.checks'] }];
sheetTutorial('Add a room', STEPS); sheetTutorial('Edit room', STEPS);
