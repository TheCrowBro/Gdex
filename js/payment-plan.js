// Payment plans (an invoice's More → Split into payments; docs/developers.md, The next thirty, 21): an invoice in 2, 3 or 4
// dated parts, or a deposit and the rest. Kept as invoice.plan [{ id, due, amount }]; the parts add up to the total exactly
// (the last one takes the pennies). How a plan is read (what is paid, what is due now) is in js/money-doc.js, which the
// client's page uses too.
import { h, sheet, toast, uid, todayISO, parseISO, ymd } from './util.js';
import { byId, canChange, subscribe } from './store.js';
import { fmtMoney } from './model.js';
import { docCur } from './money-currency.js';
import { calc, dateText, planOf, planNow } from './money-doc.js';
import { docOf, saveDoc } from './money.js';
import { dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Split into payments', DEPOSIT = 'deposit';
const MODES = [['2', '2 parts'], ['3', '3 parts'], ['4', '4 parts'], [DEPOSIT, 'A deposit, then the rest']];
const isDay = v => !!dateText(v);
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const addMonths = (day, n) => { const [y, m, d] = day.split('-').map(Number); return ymd(new Date(y, m - 1 + n, Math.min(d, new Date(y, m + n, 0).getDate()))); };
const invoiceOf = id => docOf(byId('bookings', id), 'invoice');
const owes = doc => !!doc && doc.status !== 'void' && calc(doc).due > 0;

// "Part 2 of 3 due 4 Feb" (with the year when it is another one), and with money(n) what that part still asks for.
export function partText(doc, money) {
  const now = planNow(doc); if (!now) return '';
  const day = parseISO(now.due).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(now.due.slice(0, 4) !== todayISO().slice(0, 4) ? { year: 'numeric' } : {}) });
  return `Part ${now.n} of ${now.of} due ${day}${money ? ` · ${money(now.amount)} ${now.many ? 'overdue' : 'to pay'}` : ''}`;
}

// A total in parts: equal, or a deposit of pct % first. Whole amounts in a currency with no pennies.
export function splitTotal(total, mode, pct = 50, whole = false) {
  const n = mode === DEPOSIT ? 2 : Number(mode), round = v => (whole ? Math.round(v) : r2(v));
  const first = round(mode === DEPOSIT ? total * pct / 100 : total / n);
  return [...Array(n - 1).fill(first), r2(total - first * (n - 1))];
}
const wholeOnly = (doc, total) => docCur(doc).code === 'JPY' && Number.isInteger(total);

// How a plan already there was split: { mode, pct }.
function modeOf(doc, plan) {
  if (!plan) return { mode: '2', pct: 50 };
  const list = doc.plan.filter(p => p && isDay(p.due) && Number(p.amount) > 0).sort((a, b) => a.due.localeCompare(b.due)).map(p => r2(p.amount)), n = String(Math.min(4, list.length));
  if (list.length !== 2 || splitTotal(plan.planned, '2', 50, wholeOnly(doc, plan.planned)).every((a, i) => a === list[i])) return { mode: n, pct: 50 };
  const exact = list[0] / plan.planned * 100;
  return { mode: DEPOSIT, pct: [0, 1, 2].map(d => Number(exact.toFixed(d))).find(p => splitTotal(plan.planned, DEPOSIT, p, wholeOnly(doc, plan.planned))[0] === list[0]) ?? r2(exact) };
}

// One line on the invoice when its total has changed since it was split; a tap redoes the plan.
export function planChanged(bookingId) {
  const doc = invoiceOf(bookingId), plan = doc && planOf(doc); if (!plan || plan.fits) return null;
  const money = n => fmtMoney(n, docCur(doc).sym);
  return dueLine(`The total is now ${money(calc(doc).total)}, but the parts were for ${money(plan.planned)}. Redo the plan`, () => openPlan(bookingId), 'mn-plan-redo');
}

export function openPlan(bookingId) {
  const start = invoiceOf(bookingId); if (!owes(start)) return;
  const had = planOf(start), today = todayISO(), show = byId('bookings', bookingId).date;
  const w = { ...modeOf(start, had), days: had ? had.parts.map(p => p.due) : [] };
  let doc = start, amounts = [], unsub = null, seen = '';
  // The day a part starts with: the invoice's due date first, then a month apart; the rest after a deposit is due on the
  // booking's own day when that is later.
  const dayOf = i => {
    if (w.days[i]) return w.days[i];
    if (!i) return isDay(start.due) && start.due >= today ? start.due : today;
    const first = w.days[0] || dayOf(0);
    return w.mode === DEPOSIT && isDay(show) && show > first ? show : addMonths(isDay(w.days[i - 1]) ? w.days[i - 1] : first, isDay(w.days[i - 1]) ? 1 : i);
  };
  const money = n => fmtMoney(n, docCur(doc).sym);
  const answer = h('p', { class: 'aw-answer', id: 'pl-answer', role: 'status' }), changed = h('div');
  const mode = h('select', { id: 'pl-mode', onchange: () => { w.mode = mode.value; drawParts(); } }, MODES.map(([v, l]) => h('option', { value: v, selected: v === w.mode }, l)));
  const pct = h('input', { id: 'pl-pct', type: 'number', min: 1, max: 99, step: 'any', inputMode: 'decimal', value: w.pct, oninput: () => { w.pct = Number(pct.value); sums(); } });
  const pctField = h('div', { class: 'field' }, h('label', { for: 'pl-pct' }, 'Deposit (%)'), pct);
  const parts = h('div', { class: 'pl-parts' });
  const okPct = () => w.mode !== DEPOSIT || (w.pct > 0 && w.pct < 100);
  // The amounts, worked out again without touching the boxes being typed in.
  function sums() {
    const total = calc(doc).total; let got = calc(doc).paid;
    amounts = okPct() ? splitTotal(total, w.mode, w.pct, wholeOnly(doc, total)) : [];
    parts.querySelectorAll('.pl-sum').forEach((el, i) => {
      const a = amounts[i], paid = a == null ? 0 : r2(Math.min(a, got)); got = r2(got - paid);
      el.replaceChildren(h('b', null, a == null ? '—' : money(a)), paid > 0 ? h('span', { class: 'small muted' }, paid >= a ? 'paid' : `${money(paid)} paid`) : '');
    });
    answer.textContent = okPct() ? `${money(total)} in ${amounts.length} parts` : 'Enter a deposit from 1 to 99%.';
    const plan = planOf(doc);
    changed.replaceChildren(...(plan && !plan.fits ? [h('p', { class: 'small muted' }, `The total was ${money(plan.planned)} when you split it. Save to use these amounts.`)] : []));
  }
  function drawParts() {
    pctField.hidden = w.mode !== DEPOSIT;
    const n = w.mode === DEPOSIT ? 2 : Number(w.mode);
    parts.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const id = `pl-day-${i + 1}`;
      return h('div', { class: 'pl-part' },
        h('div', { class: 'field' }, h('label', { for: id }, `${w.mode === DEPOSIT ? (i ? 'The rest' : 'Deposit') : `Part ${i + 1}`} due`), h('input', { type: 'date', id, required: true, value: dayOf(i), onchange: e => { w.days[i] = e.target.value; parts.querySelectorAll('input').forEach((el, j) => { if (j > i && !w.days[j]) el.value = dayOf(j); }); } })),
        h('div', { class: 'pl-sum mn-amt' }));
    }));
    sums();
  }
  let close = () => {};
  const save = () => {
    const cur = invoiceOf(bookingId); if (!owes(cur)) { close(); return; }
    if (!okPct()) { pct.focus(); return toast('Enter a deposit from 1 to 99%.'); }
    if (amounts.some(a => !(a > 0))) return toast('The total is too small to split like this.');
    const boxes = [...parts.querySelectorAll('input')], bad = boxes.findIndex((el, i) => !isDay(el.value) || (i && el.value <= boxes[i - 1].value));
    if (bad >= 0) { boxes[bad].focus(); return toast(isDay(boxes[bad].value) ? 'Each part is due later than the one before.' : 'Give each part a date.'); }
    if (!canChange()) return; // read-only (the licence): the sheet stays, and the licence's own says why
    const old = Array.isArray(cur.plan) ? cur.plan : [];
    const plan = boxes.map((el, i) => ({ id: (old[i] && typeof old[i] === 'object' && old[i].id) || uid(), due: el.value, amount: amounts[i] }));
    if (!saveDoc(bookingId, 'invoice', { ...cur, plan })) return;
    close(); toast(`Invoice ${cur.number} is in ${plan.length} parts`);
  };
  const drop = () => {
    const cur = invoiceOf(bookingId); if (!cur || !canChange()) return;
    const { plan: _, ...rest } = cur;
    if (!saveDoc(bookingId, 'invoice', rest)) return;
    close(); toast('Back to one payment');
  };
  const body = h('form', { class: 'stack pl', novalidate: true, onsubmit: e => { e.preventDefault(); save(); } },
    answer, changed,
    h('div', { class: 'field' }, h('label', { for: 'pl-mode' }, 'Split it into'), mode), pctField, parts,
    h('div', { class: 'form-actions' },
      had && h('button', { type: 'button', class: 'btn danger', id: 'pl-remove', onclick: drop }, 'Remove'),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => close() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn primary', id: 'pl-save' }, 'Save')));
  drawParts();
  ({ close } = sheet(TITLE, body, { dismissOnBackdrop: false, onClose: () => { if (unsub) unsub(); unsub = null; } }));
  const key = d => JSON.stringify([d.lines, d.taxRate, d.payments, d.currency, d.status]);
  seen = key(doc);
  unsub = subscribe(() => {
    const cur = invoiceOf(bookingId);
    if (!owes(cur)) return close(); // paid, voided or deleted on another device
    if (key(cur) !== seen) { doc = cur; seen = key(cur); sums(); }
  });
}

sheetTutorial(TITLE, [
  { title: 'Split it', text: 'Two, three or four equal parts, or a deposit and then the rest. They always add up to the total.', target: ['#pl-mode'] },
  { title: 'The dates', text: 'When each part is due. Payments you record fill the parts in order, and Money goes by the next one unpaid.', target: ['.pl-parts'] },
  { title: 'Save', text: 'The invoice shows the plan. If its total changes later, Tourbook offers to redo it.', target: ['#pl-save'] },
]);
