// Who’s been paid (docs/layout.md; docs/developers.md, The thirty): the tick on each person's share in the Settlement box
// (js/blocks/settlement.js), kept in booking.settlement.paid { personId: { at, how, amount } } with the amount paid, so a
// share that changes afterwards says what is left to pay, or was paid too much. Every share is model.settle(b).payouts.
import { h, sheet, toast, todayISO, parseISO, daysUntil } from './util.js';
import { db, byId, update, canChange, subscribe } from './store.js';
import { settle, currency, lastDate } from './model.js';
import { money, refocus } from './show-common.js';
import { sheetTutorial } from './tour.js';
import { isSettled, hasFigures } from './blocks/settlement.js';

const HOW = [['cash', 'Cash'], ['bank', 'Bank'], ['app', 'App']];
const TITLE = 'Mark as paid', ALL_TITLE = 'Everyone’s been paid', OLD_DAYS = 60;
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const paidMap = b => obj((obj(b && b.settlement) || {}).paid) || {};
// What was paid to someone, as stored, made safe; amount null: not known, so taken as the whole share.
function paidOf(b, id) {
  const p = Object.hasOwn(paidMap(b), id) ? obj(paidMap(b)[id]) : null; if (!p) return null;
  const amount = p.amount === '' || p.amount == null ? NaN : Number(p.amount);
  return { at: /^\d{4}-\d{2}-\d{2}$/.test(p.at) && !isNaN(parseISO(p.at)) ? p.at : '', how: HOW.some(([k]) => k === p.how) ? p.how : '', amount: Number.isFinite(amount) ? r2(amount) : null };
}
// One share as it stands: due is what is left to pay (less than 0: paid too much).
function stateOf(b, payout) {
  const paid = paidOf(b, payout.personId), share = Math.max(0, r2(payout.amount));
  return { id: payout.personId, share, paid, due: !paid ? share : paid.amount == null ? 0 : r2(share - paid.amount) };
}
const statesOf = b => settle(b).payouts.map(p => stateOf(b, p));
// The one rule for whether a show says who is still owed: settled, not cancelled, and either someone on it is ticked or it is
// at most 60 days past. An older one with no tick at all is not known, not unpaid (most were settled before Tourbook kept
// this), so it says nothing; its rows still offer the tick, and the first one ticked brings the others back.
const tracked = b => isSettled(b) && b.status !== 'cancelled' && (Object.keys(paidMap(b)).some(id => paidOf(b, id)) || !b.date || daysUntil(lastDate(b)) >= -OLD_DAYS);
const dayText = iso => parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === todayISO().slice(0, 4) ? {} : { year: 'numeric' }) });
const paidText = p => ['Paid' + (p.at ? ' ' + dayText(p.at) : ''), p.how].filter(Boolean).join(' · ');
const dueText = (due, sym) => (due > 0 ? `${money(due, sym)} more to pay` : `${money(-due, sym)} paid too much`);

// What someone is still to be paid from settled shows (in one year, with { year }), in your currency.
export function owedTo(personId, { year } = {}) {
  let sum = 0;
  for (const b of db.bookings) {
    if (!b || b.kind !== 'show' || !tracked(b) || !(Array.isArray(b.people) && b.people.includes(personId))) continue;
    if (year && !String(b.date || '').startsWith(String(year))) continue;
    const x = statesOf(b).find(s => s.id === personId);
    if (x && x.due > 0) sum += x.due;
  }
  return r2(sum);
}
// The closed Settlement box: '2 of 4 paid' once settled, only while someone is still owed; else ''.
export function paidLine(b) {
  if (!tracked(b)) return '';
  const list = statesOf(b).filter(s => s.share > 0), done = list.filter(s => s.due <= 0).length;
  return done === list.length ? '' : list.length === 1 ? 'still to pay' : `${done} of ${list.length} paid`;
}
// The tick on a person's share. Nothing before the night, nor where nothing is due to them.
export function paidTick(b, payout, sym = currency()) {
  const s = stateOf(b, payout), name = (byId('people', s.id) || {}).name || 'No name';
  if (!s.paid && !(s.share > 0 && (isSettled(b) || hasFigures(b) || (b.date && b.date <= todayISO())))) return null;
  const off = s.due !== 0 && !!s.paid;
  return h('div', { class: 'po' },
    h('button', { type: 'button', class: 'po-tick' + (s.paid ? ' on' : ''), id: 'po-' + s.id, 'aria-haspopup': 'dialog',
      'aria-label': s.paid ? `${name}: ${paidText(s.paid)}${off ? ', ' + dueText(s.due, sym) : ''}. Change` : `${name}: not paid yet. Mark as paid`,
      onclick: () => openOne(b.id, s.id, sym) },
    h('span', { class: 'po-box', 'aria-hidden': 'true' }, s.paid ? '✓' : ''), h('span', null, s.paid ? paidText(s.paid) : 'Paid')),
    off && h('span', { class: 'small po-off' }, dueText(s.due, sym)));
}

// The settlement's More: everyone still owed ticked at once, once settled and only while two or more are.
export function paidAllItem(b, sym = currency()) {
  const n = isSettled(b) && b.status !== 'cancelled' ? owing(b).length : 0;
  return n > 1 && { ico: '✓', label: ALL_TITLE, sub: `Ticks the ${n} still owed, on one day`, id: 'sh-st-allpaid', onclick: () => openAll(b.id, sym) };
}
const owing = b => statesOf(b).filter(s => s.due > 0);
const nameOf = id => (byId('people', id) || {}).name || 'No name';

// The sheet both ways of ticking share: the amount, how and the day. draw(top, go) fills them, and says false when there is
// nothing left to tick. recs({ at, how }) is what to keep: { personId: record, or null for not paid }, all in one write.
function paidSheet({ title, bookingId, how, day, draw, recs, said, undo, focus }) {
  let off = () => {}, close = () => {};
  const top = h('div', { class: 'po-top' });
  const seg = h('div', { class: 'seg wide', role: 'group', 'aria-label': 'How' }, HOW.map(([id, label]) => h('button', { type: 'button', 'data-how': id, onclick: () => { how = id; pick(); } }, label)));
  const pick = () => { for (const x of seg.children) { const on = x.dataset.how === how; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); } };
  const at = h('input', { type: 'date', id: 'po-at', value: day || todayISO() });
  const go = h('button', { type: 'submit', class: 'btn primary' });
  const redraw = () => { if (draw(top, go) === false) close(); };
  // A refused change (the licence) leaves the sheet open.
  const save = (made, words) => {
    if (!canChange()) return;
    off(); close();
    const ok = update(d => {
      const x = d.bookings.find(r => r.id === bookingId); if (!x) return;
      const paid = { ...paidMap(x) };
      for (const [id, rec] of Object.entries(made)) { delete paid[id]; if (rec) paid[id] = rec; } // last in the list: the next tick starts from how this one was paid
      x.settlement = { ...(obj(x.settlement) || {}), paid }; x.updatedAt = Date.now();
    });
    if (ok) toast(words);
    if (focus) refocus(focus);
  };
  pick(); redraw();
  const form = h('form', { class: 'form po-form', novalidate: true, onsubmit: e => {
    e.preventDefault();
    const made = recs({ at: at.value || todayISO(), how }); if (!made) return close();
    save(made, said());
  } }, top, seg, h('div', { class: 'field' }, h('label', { for: 'po-at' }, 'When'), at),
  h('div', { class: 'form-actions' }, undo && h('button', { type: 'button', class: 'btn ghost', id: 'po-undo', onclick: () => save(undo, 'Marked as not paid') }, 'Not paid'), h('span', { class: 'spacer' }), go));
  ({ close } = sheet(title, form, { onClose: () => off() }));
  off = subscribe(redraw);
}
// How the last one on the show was paid: the band is mostly paid one way.
const lastHow = b => Object.keys(paidMap(b)).map(id => paidOf(b, id)).filter(p => p && p.how).at(-1)?.how || 'cash';

function openOne(bookingId, personId, sym) {
  const now = () => { const b = byId('bookings', bookingId); return (b && statesOf(b).find(s => s.id === personId)) || null; };
  const first = now(); if (!first) return;
  paidSheet({
    title: TITLE, bookingId, focus: 'po-' + personId, how: (first.paid && first.paid.how) || lastHow(byId('bookings', bookingId)), day: first.due === 0 && first.paid && first.paid.at,
    draw(top, go) {
      const s = now(); if (!s) return false; // the show, or the person on it, is gone
      const changed = !!s.paid && s.due !== 0;
      top.replaceChildren(h('strong', null, nameOf(personId)), h('b', { class: 'po-sum' }, changed ? dueText(s.due, sym) : money(s.share, sym)),
        ...(changed ? [h('span', { class: 'small muted' }, `${money(s.paid.amount, sym)} was paid${s.paid.at ? ' on ' + dayText(s.paid.at) : ''}. The share is now ${money(s.share, sym)}.`)] : []));
      go.textContent = changed ? (s.due > 0 ? '✓ Paid the rest' : '✓ Paid back') : s.paid ? 'Save' : '✓ Paid';
      return true;
    },
    recs: ({ at, how }) => { const s = now(); return s && { [personId]: s.share > 0 ? { at, how, amount: s.share } : null }; },
    said: () => (first.paid ? 'Saved' : 'Marked as paid'), undo: first.paid && { [personId]: null },
  });
}
function openAll(bookingId, sym) {
  const now = () => { const b = byId('bookings', bookingId); return b ? owing(b) : []; };
  if (!now().length) return;
  paidSheet({
    title: ALL_TITLE, bookingId, focus: 'sh-st-reopen', how: lastHow(byId('bookings', bookingId)),
    draw(top, go) {
      const list = now(); if (!list.length) return false;
      top.replaceChildren(h('b', { class: 'po-sum' }, money(list.reduce((t, s) => t + s.due, 0), sym)),
        h('span', { class: 'small muted' }, list.map(s => `${nameOf(s.id)} ${money(s.due, sym)}`).join(' · ')));
      go.textContent = '✓ All paid';
      return true;
    },
    recs: ({ at, how }) => { const list = now(); return list.length ? Object.fromEntries(list.map(s => [s.id, { at, how, amount: s.share }])) : null; },
    said: () => 'Everyone marked as paid',
  });
}
sheetTutorial(TITLE, [{ title: 'Paid', text: 'Pick how and when they were paid. If the share changes later, the settlement says what is left to pay.', target: ['.po-form'] }]);
sheetTutorial(ALL_TITLE, [{ title: 'All at once', text: 'Pick how and when, and everyone still owed is ticked with what they are due. You can change any one of them after.', target: ['.po-form'] }]);
