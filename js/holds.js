// Hold order (docs/layout.md; docs/developers.md, The thirty). A show on hold can say whether it is the 1st, 2nd or 3rd
// hold on its date and when to decide by: booking.hold { rank: 1|2|3, by: 'YYYY-MM-DD' }, both optional. It is set under
// Hold in the Booking status sheet and read on the booking's header; one line on the calendar page says when a decide-by
// date is close or past, and opens those holds. A change of status clears it (js/pages/bookings.js withStatus).
import { h, sheet, parseISO, ymd, fmtShort, todayISO, daysUntil } from './util.js';
import { haptic } from './a11y.js';
import { db, byId, lastDay, subscribe, upsert } from './store.js';
import { bookingTitle } from './model.js';
import { isoOk, dateRange } from './bookings-kit.js';
import { moneyShown } from './roles.js';
import { dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const RANKS = [[1, '1st'], [2, '2nd'], [3, '3rd']];
const SOON = 7; // days: a decide-by date this close is due
const DUE_TITLE = 'Holds to decide';
const realDay = s => typeof s === 'string' && isoOk(s) && s >= '2000' && ymd(parseISO(s)) === s;

// What a show's hold says, read safely: { rank: 0–3, by: '' or a real date }. Only a show whose status is Hold has one.
export function holdOf(b) {
  const o = b && b.kind === 'show' && b.status === 'hold' && b.hold && typeof b.hold === 'object' ? b.hold : {};
  return { rank: RANKS.some(r => r[0] === o.rank) ? o.rank : 0, by: realDay(o.by) ? o.by : '' };
}
// "2nd hold", or '' when the order is not said.
export const holdLabel = b => { const r = RANKS.find(x => x[0] === holdOf(b).rank); return r ? `${r[1]} hold` : ''; };
// Shows a person can say it for: a role without money does not book shows, so its status sheet stays as it was.
export const holdsOrder = b => !!b && b.kind === 'show' && moneyShown();
const ahead = b => !isoOk(b.date) || lastDay(b) >= todayISO(); // a hold on a day gone by has nothing left to decide
const overdue = b => ahead(b) && daysUntil(holdOf(b).by) < 0;
const byText = b => `Decide by ${fmtShort(holdOf(b).by)}${overdue(b) ? ' · overdue' : ''}`;
// The header's line, or null.
export const holdLine = b => (holdOf(b).by ? h('div', { class: 'muted small', id: 'bk-decide' }, byText(b)) : null);

function saveHold(id, change) {
  const b = byId('bookings', id);
  if (!b || b.status !== 'hold') return;
  const { rank, by } = { ...holdOf(b), ...change }, { hold: was, ...rest } = b;
  const hold = { ...(rank && { rank }), ...(by && { by }) };
  if (JSON.stringify(hold) === JSON.stringify(was || {})) return;
  if (upsert('bookings', rank || by ? { ...rest, hold } : rest)) haptic();
}

// Under the Hold choice in the Booking status sheet: which hold it is (tap the chosen one again to clear it) and the
// date to decide by. Each is saved as it is picked. sync() brings it up to what is stored (after a refusal too).
export function holdFields(id) {
  const btns = RANKS.map(([n, label]) => h('button', { type: 'button', 'data-rank': n,
    onclick: () => { saveHold(id, { rank: holdOf(byId('bookings', id)).rank === n ? 0 : n }); sync(); } }, `${label} hold`));
  const by = h('input', { type: 'date', id: 'hd-by', onchange: () => { if (!by.value ? !by.validity.badInput : realDay(by.value)) saveHold(id, { by: by.value }); }, onblur: () => sync() });
  const node = h('div', { class: 'hd-fields' },
    h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Which hold' }, btns),
    h('div', { class: 'field' }, h('label', { for: 'hd-by' }, 'Decide by (optional)'), by));
  function sync() {
    const o = holdOf(byId('bookings', id));
    btns.forEach((x, i) => { const on = RANKS[i][0] === o.rank; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    if (document.activeElement !== by && by.value !== o.by) by.value = o.by; // never under someone typing a date
  }
  sync();
  return { node, sync };
}

/* ------------------------------- due holds ------------------------------- */
// The shows on hold whose decide-by date is within 7 days or past, the most pressing first.
export const dueHolds = () => (moneyShown() ? db.bookings.filter(b => holdOf(b).by && ahead(b) && daysUntil(holdOf(b).by) <= SOON)
  .sort((a, b) => holdOf(a).by.localeCompare(holdOf(b).by) || String(a.date).localeCompare(String(b.date))) : []);

function dueText(list) {
  const n = list.length, late = list.filter(overdue).length, what = `${n} hold${n === 1 ? '' : 's'} to decide`;
  if (late) return `${what}, ${late === n ? 'overdue' : `${late} overdue`}`;
  const first = holdOf(list[0]).by, d = daysUntil(first);
  // A week from today has today's weekday, so it is named with its date.
  const when = d === 0 ? 'today' : d === 1 ? 'by tomorrow' : `by ${d === SOON ? fmtShort(first) : parseISO(first).toLocaleDateString(undefined, { weekday: 'long' })}`;
  return holdOf(list[n - 1]).by === first ? `${what} ${when}` : `${what}, the first ${when}`;
}
// The calendar page's line, or null when nothing is due. act: { setStatus(b, status), showBooking(b) }, from the page.
export function holdsDue(act) {
  const list = dueHolds();
  if (!list.length) return null;
  const line = dueLine(dueText(list), () => openHolds(act), 'bk-holds-due');
  line.dataset.fk = 'bk-holds-due'; // the sheet gives the focus back to the line drawn again in its place
  return line;
}

function openHolds(act) {
  const body = h('div', { class: 'hd-list' });
  const row = b => {
    const title = bookingTitle(b), now = () => byId('bookings', b.id);
    return h('div', { class: 'card', 'data-id': b.id },
      h('button', { type: 'button', class: 'hd-open', onclick: () => { close(); act.showBooking(now() || b); } },
        h('strong', null, title), h('span', { class: 'muted small' }, [dateRange(b, fmtShort), holdLabel(b)].filter(Boolean).join(' · ')), h('span', { class: 'small' }, byText(b))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn ghost small hd-yes', 'aria-label': `Confirm ${title}`, onclick: () => { if (now()) act.setStatus(now(), 'confirmed'); } }, 'Confirm'),
        h('button', { type: 'button', class: 'btn ghost small hd-no', 'aria-label': `Release ${title}`, onclick: () => {
          if (now() && confirm(`Release this hold? ${title} becomes Cancelled and stays in your records.`)) act.setStatus(now(), 'cancelled');
        } }, 'Release…')));
  };
  // Drawn again on every change; decided ones leave, and the sheet closes with the last. The focus stays where it was in
  // the list, never on a button that has just been answered with.
  const draw = () => {
    const list = dueHolds(), cards = [...body.children], at = cards.findIndex(c => c.contains(document.activeElement));
    if (!list.length) return close();
    body.replaceChildren(...list.map(row));
    if (at >= 0) body.children[Math.min(at, list.length - 1)].querySelector('.hd-open').focus({ preventScroll: true });
  };
  let off = () => {};
  const { close } = sheet(DUE_TITLE, body, { onClose: () => off() });
  draw();
  off = subscribe(draw);
}

sheetTutorial(DUE_TITLE, () => [
  { title: 'Holds to decide', text: 'Shows on hold with a decide-by date in the next 7 days, or already past. Tap a name to open the show.', target: ['.hd-open'] },
  { title: 'Confirm or release', text: 'Confirm books the date. Release asks first, then cancels it; it stays in your records.', target: ['.hd-list .actions'] },
]);
