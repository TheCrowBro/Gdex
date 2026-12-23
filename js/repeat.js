// Repeat a booking (docs/layout.md; docs/developers.md, The thirty: 06): the same booking every week, every two weeks or
// every month, from a booking's ⋯ More. The sheet shows the days it will make as chips to untick; a day already booked for
// the same act or people starts unticked. The copies are Duplicate's (copyOf), made in one store.update, and share a
// repeatId with the one they came from. On a booking that has others, the sheet lists them instead ("3 of 5"), adds more
// dates or deletes the later ones.
import * as store from './store.js';
import * as model from './model.js';
import { h, sheet, toast, announce, uid, ymd, parseISO, todayISO, fmtShort } from './util.js';
import { haptic } from './a11y.js';
import { sheetTutorial } from './tour.js';
import { gateWork, workMark } from './licence-state.js';
import { moneyShown } from './roles.js';
import { isoOk, addDays, daysBetween, plural, pill } from './bookings-kit.js';
import { copyOf, openBooking, showWord } from './pages/bookings.js';

export const MAX_DATES = 52;
const FEW_CHIPS = 12, FEW_ROWS = 5;
const nounOf = kind => (kind === 'show' ? showWord() : kind === 'session' || kind === 'rehearsal' ? kind : 'booking');
// A day as a chip shows it, with its year once it is far enough off to be read as this year's.
const dayName = iso => fmtShort(iso) + (Math.abs(daysBetween(todayISO(), iso)) > 300 ? ` ${iso.slice(0, 4)}` : '');

/* ------------------------------- the dates ------------------------------- */
const ORDINAL = ['first', 'second', 'third', 'fourth'];
const monthDays = (y, m) => new Date(y, m + 1, 0).getDate();
const nth = iso => Math.ceil(Number(iso.slice(8)) / 7); // 5: the last one, as not every month has a fifth
const dayth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// [rule, label], in words for this date: "Every month, on the third Saturday".
export const rulesFor = iso => [
  ['week', 'Every week'], ['two', 'Every 2 weeks'],
  ['weekday', `Every month, on the ${ORDINAL[nth(iso) - 1] || 'last'} ${parseISO(iso).toLocaleDateString(undefined, { weekday: 'long' })}`],
  ['date', `Every month, on the ${dayth(Number(iso.slice(8)))}`],
];
// The i-th date after `start` (i from 1), always worked out from the start itself, so a short month moves no later one.
function step(start, rule, i) {
  if (rule === 'week' || rule === 'two') return addDays(start, i * (rule === 'two' ? 14 : 7));
  const d = parseISO(start), first = new Date(d.getFullYear(), d.getMonth() + i, 1), y = first.getFullYear(), m = first.getMonth(), days = monthDays(y, m);
  if (rule === 'date') return ymd(new Date(y, m, Math.min(d.getDate(), days))); // the 31st: a shorter month's last day
  const day = 1 + ((d.getDay() - first.getDay() + 7) % 7) + (nth(start) - 1) * 7;
  return ymd(new Date(y, m, day > days ? day - 7 : day));
}
// The dates a rule gives after `after` (the start itself unless said): `count` of them, or all up to `until`; 52 at most.
export function datesFor(start, rule, { count = 0, until = '', after = start } = {}) {
  const out = [], most = until ? MAX_DATES : Math.min(MAX_DATES, Math.max(0, Math.floor(Number(count)) || 0));
  for (let i = 1; out.length < most && i < 3000; i++) {
    const iso = step(start, rule, i);
    if (until && iso > until) break;
    if (iso > after) out.push(iso);
  }
  return out;
}
// The bookings already on the days a copy would take, for the same act (picked, or typed the same) or any of its people.
const list = x => (Array.isArray(x) ? x : []);
const typed = b => String(b.client || '').trim().toLowerCase();
export function bookedOn(b, date) {
  const c = { date, endDate: isoOk(b.endDate) && b.endDate > b.date ? addDays(date, daysBetween(b.date, b.endDate)) : '' };
  const people = new Set(list(b.people));
  return store.activeBookings().filter(x => store.overlaps(x, c) && ((b.actId && x.actId === b.actId) || (typed(b) && typed(b) === typed(x)) || list(x.people).some(p => people.has(p))));
}

/* ------------------------------- the bookings made together ------------------------------- */
export const seriesOf = b => (b && b.repeatId ? store.db.bookings.filter(x => x.repeatId === b.repeatId).sort(store.byDayPlay) : []);
// The rule the others were most likely made with, from the gap between two of them.
function ruleOf(all) {
  const i = all.findIndex((x, n) => n && isoOk(x.date) && isoOk(all[n - 1].date) && x.date > all[n - 1].date);
  if (i < 0) return 'week';
  const gap = daysBetween(all[i - 1].date, all[i].date);
  return gap < 14 ? 'week' : gap < 28 ? 'two' : gap % 7 === 0 ? 'weekday' : 'date';
}
// Each goes the way one deleted on its own page does (store.remove clears up after it); the page redraws once.
function removeAll(ids, how) {
  let n = 0;
  for (const id of ids) { if (!store.byId('bookings', id)) continue; if (store.remove('bookings', id, how) === false) break; n++; }
  return n;
}
// The copies, in one change, and the first booking marked as one of them. Resolves what was made, or null when refused.
function make(b, dates, status) {
  const repeatId = b.repeatId || uid(), now = Date.now(), mark = !b.repeatId;
  const made = dates.map(date => ({ ...copyOf(b, date), id: uid(), status, repeatId, createdAt: now, updatedAt: now }));
  const done = store.update(d => {
    d.bookings.push(...made);
    const x = mark && d.bookings.find(r => r.id === b.id); if (x) { x.repeatId = repeatId; x.updatedAt = now; }
  });
  return done ? { ids: made.map(x => x.id), from: mark ? b.id : '' } : null;
}
function undo({ ids, from }) {
  const n = removeAll(ids, { keep: false });
  if (n && from && seriesOf(store.byId('bookings', from)).length === 1) store.update(d => { const x = d.bookings.find(r => r.id === from); if (x) { delete x.repeatId; x.updatedAt = Date.now(); } });
  if (n) toast('Undone');
}
// A message with Undo: it stays for ten seconds, longer while it is pointed at or focused.
function undoToast(text, fn) {
  document.querySelector('.rp-toast')?.remove();
  let timer = 0;
  const go = () => { clearTimeout(timer); el.remove(); }, wait = () => { clearTimeout(timer); timer = setTimeout(go, 10000); }, stay = () => clearTimeout(timer);
  const el = h('div', { class: 'toast rp-toast', onpointerenter: stay, onpointerleave: wait, onfocusin: stay, onfocusout: wait },
    h('span', null, text), h('button', { type: 'button', id: 'rp-undo', onclick: () => { go(); fn(); document.querySelector('.bk-page .more-btn')?.focus({ preventScroll: true }); } }, 'Undo'));
  document.body.append(el); announce(`${text}. Undo is at the end of the page.`); wait();
}

/* ------------------------------- the sheets ------------------------------- */
// Runs fn once a change is drawn, while the sheet is up; many changes in a row count as one.
function follow(fn) {
  let due = false;
  return store.subscribe(() => { if (due) return; due = true; setTimeout(() => { due = false; fn(); }, 0); });
}
export function openRepeat(booking) {
  const b = store.byId('bookings', booking && booking.id);
  if (!b) return;
  if (!isoOk(b.date)) { toast('Give this booking a date first, then repeat it.'); return; }
  // A free Audiophile without the working roles adds only shows, as Duplicate has it.
  if (workMark() && b.kind !== 'show') { gateWork(() => openRepeat(b), b.kind); return; }
  if (seriesOf(b).length > 1) seriesSheet(b.id); else formSheet(b);
}

// What to repeat, how often and how many: the days it makes under it.
function formSheet(b) {
  const noun = nounOf(b.kind), all = seriesOf(b), last = all.reduce((d, x) => (isoOk(x.date) && x.date > d ? x.date : d), b.date), more = all.length > 1;
  const choices = model.statusesFor(b.kind).filter(([id]) => ['hold', 'offer', 'confirmed'].includes(id));
  const start = choices.some(([id]) => id === b.status) ? b.status : copyOf(b, b.date).status;
  const S = { by: 'count', showAll: false, ticks: new Map() }; // ticks: what the person tapped, day by day
  const rule = h('select', { id: 'rp-rule' }, rulesFor(b.date).map(([id, label]) => h('option', { value: id, selected: id === (more ? ruleOf(all) : 'week') }, label)));
  const status = h('select', { id: 'rp-status' }, choices.map(([id, label]) => h('option', { value: id, selected: id === start }, label)));
  const count = h('input', { type: 'number', id: 'rp-count', min: 1, max: MAX_DATES, step: 1, value: 4, inputMode: 'numeric', 'aria-label': 'How many more' });
  const until = h('input', { type: 'date', id: 'rp-until', 'aria-label': 'Until' });
  const by = h('div', { class: 'seg wide', role: 'group', 'aria-label': 'How many, or until when' }, [['count', 'How many'], ['until', 'Until a date']].map(([id, label]) =>
    h('button', { type: 'button', id: 'rp-by-' + id, onclick: () => { if (id === 'until' && !until.value) until.value = dates().at(-1) || addDays(last, 28); S.by = id; draw(); } }, label)));
  const sum = h('p', { id: 'rp-sum', 'aria-live': 'polite' }), note = h('p', { class: 'muted small', id: 'rp-note' });
  const chips = h('div', { class: 'rp-chips', role: 'group', 'aria-label': 'Dates to make' });
  const save = h('button', { type: 'submit', class: 'btn primary', id: 'rp-save' });
  const dates = () => datesFor(b.date, rule.value, S.by === 'until' ? { until: until.value || '0', after: last } : { count: count.value, after: last });
  let rows = [], close = () => {};
  const on = r => (S.ticks.has(r.iso) ? S.ticks.get(r.iso) : !r.booked.length);
  const picked = () => rows.filter(on).map(r => r.iso);
  const chip = r => h('button', { type: 'button', class: 'chip rp-chip' + (on(r) ? ' on' : ''), 'data-date': r.iso, 'aria-pressed': String(on(r)), title: r.booked.length ? `Already booked: ${model.bookingTitle(r.booked[0])}` : null,
    onclick: () => { S.ticks.set(r.iso, !on(r)); draw(r.iso); } }, dayName(r.iso), r.booked.length > 0 && h('span', { class: 'rp-booked' }, ' · booked'));
  function draw(focus = '') {
    rows = dates().map(iso => ({ iso, booked: bookedOn(b, iso) }));
    const days = picked(), taken = rows.filter(r => r.booked.length), shown = S.showAll ? rows : rows.slice(0, FEW_CHIPS);
    for (const el of by.children) { const is = el.id === 'rp-by-' + S.by; el.classList.toggle('on', is); el.setAttribute('aria-pressed', String(is)); }
    count.hidden = S.by !== 'count'; until.hidden = S.by !== 'until';
    sum.replaceChildren(...(days.length ? [h('strong', null, plural(days.length, `new ${noun}`)), days.length > 1 ? `, ${dayName(days[0])} to ${dayName(days.at(-1))}` : `, ${dayName(days[0])}`]
      : [rows.length ? 'Tap a date to tick it.' : S.by === 'until' ? `Pick a day after ${dayName(last)}.` : `Type how many, up to ${MAX_DATES}.`]));
    note.textContent = [taken.length === 1 ? `${dayName(taken[0].iso)} already has ${model.bookingTitle(taken[0].booked[0])}.` : taken.length ? `${taken.length} days are already booked for the same act or people.` : '',
      rows.length === MAX_DATES ? `${MAX_DATES} dates is the most at once.` : ''].filter(Boolean).join(' ');
    note.hidden = !note.textContent;
    chips.replaceChildren(...shown.map(chip), ...(rows.length > shown.length ? [h('button', { type: 'button', class: 'btn ghost small', id: 'rp-all', onclick: () => { S.showAll = true; draw(rows[FEW_CHIPS].iso); } }, `Show all (${rows.length})`)] : []));
    if (focus) chips.querySelector(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
    save.textContent = days.length ? `Add ${plural(days.length, noun)}` : 'Add';
  }
  for (const el of [rule, count, until]) el.addEventListener('input', () => { S.showAll = false; draw(); });
  const field = (label, id, ...kids) => h('div', { class: 'field wide' }, h('label', { for: id }, label), kids);
  const form = h('form', { class: 'form rp-form', novalidate: true, onsubmit: e => {
    e.preventDefault();
    const days = picked(), cur = store.byId('bookings', b.id);
    if (!days.length) return toast('Tick at least one date');
    if (!cur || !store.canChange()) return; // read-only: the sheet stays, and the licence's sheet says why
    close();
    const batch = make(cur, days, status.value);
    if (!batch) return;
    haptic();
    undoToast(`${plural(days.length, noun)} added${status.value === 'hold' ? ', on hold' : ''}`, () => undo(batch));
  } },
    h('p', { class: 'rp-of' }, h('strong', null, model.bookingTitle(b)), h('span', { class: 'muted small' }, more ? `${plural(all.length, 'date')} so far, the last on ${dayName(last)}` : dayName(b.date))),
    field('Repeat', 'rp-rule', rule), field('For how long', 'rp-count', by, count, until), field('Status', 'rp-status', status),
    h('div', { class: 'field wide' }, sum, chips, note),
    h('p', { class: 'muted small field wide' }, moneyShown() ? 'Copies of this one, without its invoice or settlement.' : 'Copies of this one, with its place, times and notes.'),
    h('div', { class: 'form-actions' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn ghost', onclick: () => close() }, 'Cancel'), save));
  draw();
  const off = follow(() => { if (!store.byId('bookings', b.id)) close(); else { const at = document.activeElement; draw((at && chips.contains(at) && at.dataset.date) || ''); } });
  ({ close } = sheet('Repeat', form, { onClose: off, dismissOnBackdrop: false }));
  setTimeout(() => { if (!form.contains(document.activeElement)) rule.focus(); }, 50);
}

// The others made with this one: where this one stands, the next few, more dates, and the later ones to delete.
function seriesSheet(id) {
  let showAll = false, close = () => {};
  const body = h('div', { class: 'stack rp-series' });
  const row = x => h('button', { type: 'button', class: 'rp-row', 'data-id': x.id, 'aria-label': `Open ${isoOk(x.date) ? dayName(x.date) : 'No date'}, ${model.statusLabel(x.status)}`, onclick: () => { close(); openBooking(x.id); } },
    h('span', null, isoOk(x.date) ? dayName(x.date) : 'No date'), pill(x.status), h('span', { 'aria-hidden': 'true' }, '›'));
  function draw() {
    const b = store.byId('bookings', id), all = seriesOf(b), at = all.findIndex(x => x.id === id);
    if (all.length < 2) return close(); // the last of the others has gone
    const later = all.slice(at + 1), near = later.length ? later.slice(0, FEW_ROWS) : all.slice(Math.max(0, at - FEW_ROWS), at), others = all.filter(x => x.id !== id), shown = showAll ? others : near;
    const was = body.contains(document.activeElement) ? document.activeElement.id : '';
    body.replaceChildren(
      h('p', { class: 'rp-of' }, h('strong', { id: 'rp-at' }, `${at + 1} of ${all.length}`), h('span', { class: 'muted small' }, `${model.bookingTitle(b)}, ${dayName(b.date)}`)),
      h('div', null, h('h3', { class: 'rp-head' }, showAll ? 'The others' : later.length ? 'Next' : 'Before this'), h('div', { class: 'rp-rows' }, shown.map(row)),
        others.length > near.length && !showAll ? h('button', { type: 'button', class: 'btn ghost small', id: 'rp-others', onclick: () => { showAll = true; draw(); body.querySelector('.rp-row')?.focus({ preventScroll: true }); } }, `Show all (${others.length})`) : ''),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'rp-more', onclick: () => { close(); formSheet(store.byId('bookings', id)); } }, 'Add more dates'),
        later.length ? h('button', { type: 'button', class: 'btn ghost', id: 'rp-later', onclick: () => deleteLater(id) }, 'Delete the later ones…') : ''));
    if (was) document.getElementById(was)?.focus({ preventScroll: true });
  }
  draw();
  const off = follow(() => { if (store.byId('bookings', id)) draw(); else close(); });
  ({ close } = sheet('Repeat', body, { onClose: off }));
}
const laterOf = id => { const all = seriesOf(store.byId('bookings', id)); return all.slice(all.findIndex(x => x.id === id) + 1); };
function deleteLater(id) {
  const b = store.byId('bookings', id), later = laterOf(id), n = later.length;
  if (!n) return;
  const paid = moneyShown() ? later.filter(x => x.status === 'settled' || x.invoice).length : 0, many = plural(n, nounOf(b.kind));
  const { close } = sheet('Delete the later ones?', h('div', { class: 'stack' },
    h('p', null, h('strong', null, many), n > 1 ? `, ${dayName(later[0].date)} to ${dayName(later.at(-1).date)}.` : `, ${dayName(later[0].date)}.`),
    paid > 0 && h('p', { class: 'warn' }, paid === 1 ? 'One of them has an invoice or is paid.' : `${paid} of them have an invoice or are paid.`),
    h('p', { class: 'muted small' }, 'Everything on their pages goes too. This one and any before it stay. ' + store.KEPT),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn danger', id: 'rp-del-yes', onclick: () => { close(); const gone = removeAll(later.map(x => x.id)); if (gone) { haptic(30); const t = `${plural(gone, nounOf(b.kind))} deleted`; toast(t); announce(t); } } }, `Delete ${many}`),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => close() }, 'Keep them'))));
}

sheetTutorial('Repeat', () => (document.getElementById('rp-rule') ? [
  { title: 'How often', text: 'Every week, every 2 weeks or every month; then how many, or a date to stop at.', target: ['#rp-rule'] },
  { title: 'The dates', text: 'The ticked days are made. Tap one to leave it out. A day already booked for the same act or people starts unticked.', target: ['.rp-chips'] },
] : [
  { title: 'Made together', text: 'The bookings made with this one. Tap one to open it.', target: ['.rp-rows'] },
  { title: 'Change them', text: 'Add more dates after the last one, or delete the ones after this.', target: ['.rp-series .actions'] },
]));
sheetTutorial('Delete the later ones?', [{ title: 'Delete', text: 'Deletes every booking made with this one that comes after it. This one stays.', target: ['.btn.danger'] }]);
