// Commission (Money → More; docs/developers.md, The next thirty, 19): what a manager or agent is owed. A rate on every show
// (db.billing.commission) or on one act’s (act.commission), and a show may have its own or none (booking.commission):
//   { name, rate (%), on: 'gross' (the fee) | 'net' (the fee less the show’s costs), from (a day: only shows on or after it) }
// The fee is bookingIncome (the invoice, else the deal), never merch. Paid keeps the rate it was paid at on the show, with
// paidAt and paid { amount, currency, code, country }, so a rate changed later leaves it alone and a fee that grew says what
// is left; usual: true marks a rate copied from the usual one, which Undo takes off again.
import { h, sheet, toast, empty, todayISO, parseISO, byName } from './util.js';
import { db, byId, patch, update, subscribe } from './store.js';
import { bookingIncome, incomeInvoice, settle, bookingTitle, actName, isLive } from './model.js';
import { mine, mineFields, docCur, docFields, sameCur, sums, sumsText, sumText } from './money-currency.js';
import { csv, saveFile } from './print.js';
import { moreButton } from './more-menu.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';
import { redrawIn } from './blocks/budget.js';
import { roleId } from './roles.js';

const TITLE = 'Commission', FEW = 5;
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const word = v => (typeof v === 'string' ? v.trim() : '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const tx = v => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+parseISO(s));
const dayText = iso => parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === todayISO().slice(0, 4) ? {} : { year: 'numeric' }) });

/* ------------------------------- the sums ------------------------------- */
// A stored rate made safe, or null when it asks for nothing (0 is how one act has none).
function rule(o) {
  const rate = Math.min(100, Math.max(0, num(obj(o) && o.rate)));
  return rate ? { name: word(o.name), rate, on: o.on === 'net' ? 'net' : 'gross' } : null;
}
const everyShow = () => obj((obj(db.billing) || {}).commission);
// The rate a show has when it has none of its own: its act’s, else every show’s.
function usualFor(b) {
  const o = obj((byId('acts', b.actId) || {}).commission) || everyShow();
  return o && !(isDay(o.from) && String(b.date || '') < o.from) ? rule(o) : null;
}
const ownOf = b => obj(b.commission) || {};
const hasOwn = b => !!ownOf(b).none || (num(ownOf(b).rate) > 0 && !ownOf(b).usual);
const ruleFor = b => (ownOf(b).none ? null : rule(ownOf(b)) || usualFor(b));
// A show’s commission, or null when none applies: { rule, amount, cur, fee, costs (what was taken off), left out (costs in
// another currency than the fee), paidAt, paid, paidCur, due }. The one sum the sheet, Settlement and Profit by show use.
export function commissionOf(b) {
  if (!b || b.kind !== 'show') return null;
  const own = ownOf(b), r = ruleFor(b), paidAt = isDay(own.paidAt) ? own.paidAt : '';
  if (!r && !paidAt) return null;
  const inv = incomeInvoice(b), cur = inv ? docCur(inv) : mine(), fee = r2(bookingIncome(b));
  const spent = r && r.on === 'net' ? r2(settle(b).costs) : 0, abroad = spent > 0 && !sameCur(cur, mine()), costs = abroad ? 0 : spent;
  const amount = r ? r2(Math.max(0, fee - costs) * r.rate / 100) : 0;
  const p = paidAt ? obj(own.paid) : null, paidCur = p ? docCur(p) : cur, paid = !paidAt ? 0 : p ? r2(num(p.amount)) : amount;
  const due = !isLive(b) ? 0 : paidAt && !sameCur(paidCur, cur) ? 0 : r2(Math.max(0, amount - paid));
  return { rule: r, amount, cur, fee, costs, abroad, paidAt, paid, paidCur, due };
}
const isDone = b => b.status === 'done' || b.status === 'settled';
const counted = () => db.bookings.filter(b => b && b.kind === 'show' && isDay(b.date)).map(b => ({ b, c: commissionOf(b) })).filter(x => x.c && (x.c.paidAt || (isDone(x.b) && x.c.amount > 0)))
  .sort((x, y) => x.b.date.localeCompare(y.b.date));

/* ------------------------------- words ------------------------------- */
// For a manager, a rate with no name (or their own) is theirs: “due to you”.
const isYou = name => { const p = db.profile || {}, k = name.toLowerCase(); return roleId() === 'manager' && (!k || [p.name, p.business].some(n => word(n).toLowerCase() === k)); };
const whose = r => (!r ? TITLE : isYou(r.name) ? 'You' : r.name || TITLE);
const rateText = r => (r ? `${whose(r)} ${r.rate}%${r.on === 'net' ? ' after costs' : ''}` : 'No commission');
// The Settlement box’s line, only on a show with a commission: { label, text }, or null.
export function commissionLine(b) {
  const c = commissionOf(b); if (!c || !(c.amount > 0)) return null;
  const who = isYou(c.rule.name) ? `Due to you, ${c.rule.rate}%${c.rule.on === 'net' ? ' after costs' : ''}` : rateText(c.rule);
  return { label: who + (c.paidAt && !c.due ? ' · paid' : ''), text: sumsText(sums().add(c.cur, c.amount).list()) };
}
const cash = (cur, n) => sumsText(sums().add(cur, n).list());

/* ------------------------------- changes ------------------------------- */
const keepRule = r => ({ name: r.name, rate: r.rate, on: r.on });
function pay(b, c) {
  const inv = incomeInvoice(b);
  if (patch('bookings', b.id, { commission: { ...keepRule(c.rule), ...(hasOwn(b) ? {} : { usual: true }), paidAt: todayISO(), paid: { amount: c.amount, ...(inv ? docFields(docCur(inv)) : mineFields()) } } })) toast('Marked as paid');
}
function undo(b) {
  const { paidAt: _, paid: __, usual, ...own } = ownOf(b);
  if (patch('bookings', b.id, { commission: usual ? undefined : own })) toast('Marked as not paid');
}
const saveUsual = (actId, c) => (actId ? patch('acts', actId, { commission: c }) : update(d => { d.billing = { ...(obj(d.billing) || {}), commission: c, updatedAt: Date.now() }; }));
const ruleFields = need => [
  { key: 'name', label: 'Who', placeholder: roleId() === 'manager' ? 'Leave empty if it’s you' : 'Manager or agent' },
  { key: 'rate', label: 'Rate, %', type: 'number', min: 0, max: 100, step: 'any', required: need },
  { key: 'on', label: 'Of', type: 'select', options: [['gross', 'The fee'], ['net', 'The fee after costs']] },
];
const typed = o => ({ name: word(o.name), rate: num(o.rate), on: o.on === 'net' ? 'net' : 'gross' });
// The rates set: [{ id: an act’s, or '' for every show, name, c }].
const rates = () => [...(everyShow() ? [{ id: '', name: 'Every show', c: everyShow() }] : []), ...byName(db.acts.filter(a => a && obj(a.commission)), a => a.name).map(a => ({ id: a.id, name: a.name || 'No name', c: a.commission }))];
const unset = () => { const has = new Set(rates().map(r => r.id)); return [['', 'Every show'], ...byName(db.acts.filter(a => a && a.id), a => a.name).map(a => [a.id, a.name || 'No name'])].filter(([id]) => !has.has(id)); };
function editRate(cur) {
  const left = cur ? [] : unset(); if (!cur && !left.length) return;
  openForm({
    title: cur ? cur.name : 'Add a rate',
    values: cur ? { ...cur.c, name: word(cur.c.name), rate: num(cur.c.rate) } : { id: left[0][0], on: 'gross', from: todayISO().slice(0, 4) + '-01-01' },
    fields: [!cur && { key: 'id', label: 'For', type: 'select', options: left }, ...ruleFields(true), { key: 'from', label: 'Shows from', type: 'date', hint: 'Shows before this day are left out.' }].filter(Boolean),
    onSave: o => { if (saveUsual(cur ? cur.id : o.id, { ...typed(o), from: isDay(o.from) ? o.from : '' })) toast('Rate saved'); },
    onDelete: cur && (() => { if (saveUsual(cur.id, undefined)) toast('Rate deleted'); }), confirmDelete: 'Delete this rate? Shows already paid keep theirs.',
  });
}
// One show’s own rate, or none. b: the show, or nothing to pick one.
function editShow(b) {
  const list = b ? [] : db.bookings.filter(x => x && x.kind === 'show' && isDay(x.date) && isLive(x) && !ownOf(x).paidAt).sort((x, y) => y.date.localeCompare(x.date));
  if (!b && !list.length) return toast('There’s no show to change yet.');
  const start = b || list.find(x => x.date <= todayISO()) || list[list.length - 1];
  const how = x => (ownOf(x).none ? 'none' : hasOwn(x) ? 'own' : 'usual');
  const fill = x => { const r = rule(ownOf(x)) || usualFor(x); return r ? keepRule(r) : { name: '', rate: '', on: 'gross' }; };
  openForm({
    title: b ? bookingTitle(b) : 'A show’s own rate', values: { id: start.id, how: how(start), ...fill(start) },
    fields: [!b && { key: 'id', label: 'Show', type: 'select', options: list.map(x => [x.id, `${dayText(x.date)} · ${bookingTitle(x)}`]) },
      { key: 'how', label: 'Commission', type: 'select', options: [['usual', 'The usual'], ['own', 'Its own rate'], ['none', 'None']] }, ...ruleFields(false)].filter(Boolean),
    onReady: form => {
      const el = k => form.querySelector(`[data-key=${k}]`), sel = el('how');
      const show = () => { for (const k of ['name', 'rate', 'on']) el(k).closest('.field').hidden = sel.value !== 'own'; el('rate').required = sel.value === 'own'; const u = usualFor(byId('bookings', b ? b.id : el('id').value) || start); sel.options[0].textContent = `The usual (${u ? rateText(u) : 'none'})`; };
      sel.addEventListener('change', show); show();
      if (!b) el('id').addEventListener('change', () => { const x = byId('bookings', el('id').value); if (!x) return; sel.value = how(x); for (const [k, v] of Object.entries(fill(x))) el(k).value = v; show(); });
    },
    onSave: o => { const t = typed(o); if (patch('bookings', b ? b.id : o.id, { commission: o.how === 'none' || (o.how === 'own' && !t.rate) ? { none: true } : o.how === 'own' ? t : undefined })) toast('Saved'); },
  });
}

/* ------------------------------- the spreadsheet ------------------------------- */
// A year’s shows with a commission, by date, for a spreadsheet and the Tax pack: the header first.
export function commissionRows(year) {
  const n = v => r2(v).toFixed(2);
  return [['Date', 'Show', 'Act', 'Who', 'Rate %', 'Of', 'Fee', 'Costs taken off', 'Commission', 'Currency', 'Paid', 'Paid in', 'Paid on'],
    ...counted().filter(x => x.b.date.slice(0, 4) === String(year)).map(({ b, c }) => [b.date, tx(bookingTitle(b)), tx(actName(b.actId)), tx(c.rule ? (isYou(c.rule.name) && !c.rule.name ? 'You' : c.rule.name) : ''), c.rule ? String(c.rule.rate) : '', c.rule ? (c.rule.on === 'net' ? 'fee after costs' : 'fee') : '',
      n(c.fee), n(c.costs), n(c.amount), tx(c.cur.code || c.cur.sym), n(c.paid), c.paidAt ? tx(c.paidCur.code || c.paidCur.sym) : '', c.paidAt])];
}
async function saveCsv(year) {
  const out = commissionRows(year);
  if (await saveFile('\ufeff' + csv(out), `tourbook-commission-${year}.csv`, 'text/csv')) toast(`${plural(out.length - 1, 'show')} exported`);
}

/* ------------------------------- the sheet ------------------------------- */
export function openCommission(ctx) {
  const year = Number(ctx && ctx.year) || Number(todayISO().slice(0, 4)), box = h('div', { class: 'stack cr-all cm' });
  const just = new Set(), open = new Set(), all = new Set(); // just: ticked while this is open, so they stay in place with Undo
  let off = () => {};
  const fold = (id, name, n, body) => h('details', { class: 'twirl', open: open.has(id), ontoggle: e => { if (e.target.open) open.add(id); else open.delete(id); } }, h('summary', { 'data-fk': 'cm-f-' + id }, h('span', { class: 'twirl-name' }, `${name} (${n})`)), h('div', { class: 'twirl-body' }, body));
  const few = (id, list, row) => [h('div', null, (all.has(id) ? list : list.slice(0, FEW)).map(row)), list.length > FEW && h('button', { type: 'button', class: 'btn ghost small cr-more', id: 'cm-all-' + id, onclick: () => { if (!all.delete(id)) all.add(id); again(); } }, all.has(id) ? 'Show fewer' : `Show all (${list.length})`)];
  const tick = (b, name, words, fn) => h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'cm-t-' + b.id, 'aria-label': `${name}: ${bookingTitle(b)}, ${words}`, onclick: fn }, name);
  const text = (b, sub, amount) => [h('span', { class: 'mn-cost-text' }, h('strong', null, bookingTitle(b)), h('span', { class: 'small muted' }, sub)), h('b', null, amount)];
  const undoBtn = (b, c) => tick(b, 'Undo', cash(c.paidCur, c.paid), () => { just.delete(b.id); undo(b); });
  const paidRow = ({ b, c }) => h('div', { class: 'cr-row' }, h('div', { class: 'mn-cost cm-still' }, text(b, [dayText(b.date), c.rule && whose(c.rule), `paid ${dayText(c.paidAt)}`].filter(Boolean).join(' · '), cash(c.paidCur, c.paid))), undoBtn(b, c));
  const oweRow = x => { const { b, c } = x; if (!c.due) return paidRow(x);
    const sub = [dayText(b.date), rateText(c.rule), c.paid > 0 && `${cash(c.cur, c.paid)} already paid`, c.abroad && 'costs in another currency not taken off'].filter(Boolean).join(' · ');
    return h('div', { class: 'cr-row' }, h('button', { type: 'button', class: 'mn-cost', 'data-fk': 'cm-s-' + b.id, 'aria-label': `${bookingTitle(b)}, ${sub}, ${cash(c.cur, c.due)}. Change its rate`, onclick: () => (c.paidAt ? toast('Tap Undo under Paid first to change its rate.') : editShow(b)) }, text(b, sub, cash(c.cur, c.due))),
      tick(b, 'Paid', cash(c.cur, c.due), () => { just.add(b.id); pay(b, c); })); };
  const draw = () => {
    const list = counted(), set = rates(), owed = list.filter(x => x.c.due > 0 || just.has(x.b.id)), paid = list.filter(x => x.c.paidAt && !just.has(x.b.id) && !x.c.due).reverse();
    const main = primary => h('button', { type: 'button', class: 'btn ' + (primary ? 'primary' : 'ghost small'), id: 'cm-add', onclick: () => editRate(null) }, '+ Rate');
    const who = new Map(); // one sum a person, each currency on its own
    for (const { c } of owed) { if (!c.due) continue; const you = isYou(c.rule.name), k = you ? '' : 'n:' + c.rule.name.toLowerCase(), e = who.get(k) || { said: you ? 'due to you' : c.rule.name ? `owed to ${c.rule.name}` : 'owed', sum: sums() }; e.sum.add(c.cur, c.due); who.set(k, e); }
    const bare = !set.length && !list.length;
    box.replaceChildren(...(bare ? [empty(roleId() === 'manager' ? 'Set your rate, and see what’s due to you from each show.' : 'Set a manager’s or agent’s rate, and see what they’re owed from each show.', main(true))] : [
      h('div', { class: 'cr-top cm-head' }, h('div', { class: 'cm-owed' }, who.size ? byName([...who.values()], e => e.said).map(e => { const l = e.sum.list(); return h('p', { class: 'cr-total' }, l.map((x, i) => [i > 0 && ' + ', h('b', null, l.length === 1 ? sumsText(l) : sumText(x))]), ` ${e.said}`); }) : h('p', { class: 'cr-total' }, h('strong', null, 'Nothing owed right now'))),
        h('div', { class: 'cr-end' }, moreButton([
          { ico: '⬇', label: `Commission ${year} (CSV)`, sub: 'Each show, as a spreadsheet', id: 'cm-csv', show: commissionRows(year).length > 1, onclick: () => saveCsv(year) },
          { ico: '✎', label: 'A show’s own rate', sub: 'Or no commission on one show', id: 'cm-show', onclick: () => editShow(null) },
        ], { name: 'More commission tools', fk: 'cm-more' }))),
      owed.length > 0 && h('section', { class: 'cm-list', 'aria-label': 'Shows' }, few('owed', owed, oweRow)),
      paid.length > 0 && fold('paid', 'Paid', paid.length, few('paid', paid, paidRow)),
      fold('rates', 'Rates', set.length, [h('div', null, set.map(r => h('button', { type: 'button', class: 'mn-cost', 'data-fk': 'cm-r-' + r.id, onclick: () => editRate(r) },
        h('span', { class: 'mn-cost-text' }, h('strong', null, r.name), h('span', { class: 'small muted' }, rateText(rule(r.c)) + (isDay(r.c.from) && rule(r.c) ? ` · from ${dayText(r.c.from)}` : ''))), h('span', { 'aria-hidden': 'true' }, '›')))), unset().length > 0 && main(false)]),
    ]).filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  sheet(TITLE, box, { onClose: () => off() });
  off = subscribe(again);
}
sheetTutorial(TITLE, [
  { title: 'What’s owed', text: 'The commission on shows done or settled, from their fees. Merch is never counted.', target: ['.cm-owed', '.cm'] },
  { title: 'Each show', text: 'Tap Paid when it’s handed over, or tap the show to give it its own rate.', target: ['.cm-list .cr-row'] },
  { title: 'Rates', text: 'One rate for every show, or a different one for an act. An act at 0% has no commission.', target: ['.cm > .twirl:last-child'] },
]);
