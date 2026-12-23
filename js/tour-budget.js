// Tour budget (docs/developers.md, The next thirty, 17; docs/layout.md): what a tour was meant to cost and bring in, against
// what its shows have come to so far. Under a tour's own ⋯ More; once there is a budget, one line in the tour's totals.
// tour.budget = { income (the fees expected), currency, code, country, lines: [{ id, cat, amount }] } holds the plan only.
// The actual side is never stored: costs and mileage are Profit by show's (js/profit.js figures: the Costs box, the night's
// own and mileage, with fuel counted once), cancelled shows' costs included, since they were still paid; fees are the
// tour's "fees agreed" (js/tours.js tourTotals). Only the budget's currency is compared; any other is listed apart.
import { h, sheet, toast, empty, uid } from './util.js';
import { byId, patch, upsert, subscribe } from './store.js';
import { fmtMoney } from './model.js';
import { mine, mineFields, docCur, sameCur, symShared, sums, sumText, sumsText } from './money-currency.js';
import { BUDGET_CATS, costLines, redrawIn } from './blocks/budget.js';
import { figures } from './profit.js';
import { tourShows, tourTotals } from './tours.js';
import { openForm } from './form.js';
import { moneyShown } from './roles.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Tour budget', FORM = 'Budget', NIGHT = 'On the night', CATS = [...BUDGET_CATS, NIGHT], FEW = 5;
const FIRST = ['Fuel', 'Accommodation', 'Per diems', 'Crew']; // the costs asked for first: with the fees, five boxes in view
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const plan = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Math.max(0, r2(v)));
const catOf = c => (CATS.includes(c) ? c : 'Other');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const some = n => Math.abs(n) > 0.005;

/* ------------------------------- the sums ------------------------------- */
// The plan as stored, made safe: { income, cur, lines: Map(cat → amount), cost }, or null when there is none.
function planOf(t) {
  const b = t && t.budget; if (!b || typeof b !== 'object') return null;
  const lines = new Map();
  for (const l of Array.isArray(b.lines) ? b.lines : []) if (l && plan(l.amount)) lines.set(catOf(l.cat), r2((lines.get(catOf(l.cat)) || 0) + plan(l.amount)));
  const income = plan(b.income);
  return income || lines.size ? { income, cur: docCur(b), lines, cost: r2([...lines.values()].reduce((x, n) => x + n, 0)) } : null;
}
// The plan against the tour's shows, or null without a budget:
//   { cur, same (it is in your currency, which costs are always in), planned, spent, income, agreed, openShows, unrated,
//     rows: [{ cat, planned, spent }], others: { fees, miles } (sums in any other currency) }
export function tourBudget(t) {
  const p = planOf(t); if (!p) return null;
  const T = tourTotals(t), by = new Map(), fees = sums(), miles = sums(), add = (cat, n) => by.set(cat, r2((by.get(cat) || 0) + n));
  let unrated = 0;
  for (const b of tourShows(t.id)) {
    const f = figures(b);
    for (const c of costLines(b)) if (Number.isFinite(Number(c.amount))) add(catOf(c.cat), Number(c.amount));
    add(NIGHT, f.settled.nightCosts); add('Fuel', f.miles.mine); // the mileage the fuel in the costs does not already cover
    f.miles.others().forEach(e => miles.add(e, e.amount));
    unrated += f.unrated;
  }
  let agreed = 0;
  for (const e of T.agreed) if (sameCur(e, p.cur)) agreed = e.amount; else fees.add(e, e.amount);
  const rows = CATS.map(cat => ({ cat, planned: p.lines.get(cat) || 0, spent: by.get(cat) || 0 })).filter(r => some(r.planned) || some(r.spent));
  return { cur: p.cur, same: sameCur(p.cur, mine()), planned: p.cost, spent: r2(rows.reduce((x, r) => x + r.spent, 0)), income: p.income, agreed, openShows: T.openShows, unrated, rows, others: { fees: fees.list().filter(e => some(e.amount)), miles: miles.list().filter(e => some(e.amount)) } };
}

/* ------------------------------- words ------------------------------- */
const say = (n, cur) => fmtMoney(n, cur.sym) + (!sameCur(cur, mine()) && symShared(cur) && cur.code ? ' ' + cur.code : '');
const costWord = (planned, spent, cur) => { const d = r2(planned - spent); return !some(d) ? 'on budget' : `${say(Math.abs(d), cur)} ${d < 0 ? 'over' : 'under'}`; };
const feeWord = x => { const d = r2(x.agreed - x.income); return !some(d) ? 'as planned' : `${say(Math.abs(d), x.cur)} ${d < 0 ? 'short' : 'more'}`; };
const isOver = x => x.same && x.planned > 0 && x.spent - x.planned > 0.005;

// The one line in a tour's totals (js/tours.js openTour), or nothing without a budget.
export function budgetLine(t) {
  const x = moneyShown() ? tourBudget(t) : null; if (!x) return null;
  const text = !x.planned ? `fees ${feeWord(x)}` : !x.same ? `${say(x.planned, x.cur)} planned` : costWord(x.planned, x.spent, x.cur);
  return h('p', { class: 'small tr-open ' + (isOver(x) ? 'mn-late' : 'muted'), id: 'tr-budget' }, `Budget: ${text}`);
}

/* ------------------------------- the form ------------------------------- */
function editBudget(id) {
  const t = byId('tours', id); if (!t) return;
  const p = planOf(t), has = c => !!(p && p.lines.has(c)), cur = mine();
  // Five boxes in view: the fees, then what is planned already, then the usual ones. The rest are folded.
  const front = [...CATS.filter(has), ...FIRST.filter(c => !has(c))].slice(0, 4), rest = CATS.filter(c => !front.includes(c)), key = c => 'c' + CATS.indexOf(c);
  const box = c => ({ key: key(c), label: c, type: 'number', min: 0, step: '0.01' });
  openForm({
    title: FORM, saveLabel: 'Save',
    values: { income: p && p.income ? p.income : '', ...Object.fromEntries(CATS.map(c => [key(c), has(c) ? p.lines.get(c) : ''])) },
    fields: [{ key: 'income', label: 'Fees expected', type: 'number', min: 0, step: '0.01', hint: `All in ${cur.code || cur.sym}, for the whole tour. Merch isn’t counted.` }, ...CATS.filter(c => front.includes(c)).map(box), ...rest.map(box)],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), boxes = ['income', ...CATS.map(key)].map(at);
      const n = rest.filter(has).length;
      const fold = h('details', { class: 'twirl tbg-fold' }, h('summary', null, h('span', null, h('span', { class: 'twirl-name' }, 'More costs'), h('span', { class: 'twirl-sub' }, n ? `${n} more planned` : 'Travel, van hire, marketing and others'))), h('div', { class: 'twirl-body' }, rest.map(c => at(key(c)).closest('.field'))));
      fold.addEventListener('invalid', () => { fold.open = true; }, true); // a box that needs attention is never hidden
      form.querySelector('.form-actions').before(fold);
      const check = () => boxes[0].setCustomValidity(boxes.some(b => Number(b.value) > 0) ? '' : 'Type at least one amount.');
      form.addEventListener('input', check); check();
    },
    onSave: v => {
      const now = byId('tours', id); if (!now) return toast('That tour is not here any more.');
      const old = now.budget && Array.isArray(now.budget.lines) ? now.budget.lines : [];
      const lines = CATS.filter(c => plan(v[key(c)])).map(c => ({ id: (old.find(l => l && l.cat === c) || {}).id || uid(), cat: c, amount: plan(v[key(c)]) }));
      if (patch('tours', id, { budget: { income: plan(v.income), ...mineFields(), lines } })) toast('Budget saved');
    },
    confirmDelete: 'Delete this budget? The tour and its costs stay.',
    onDelete: p ? () => { const { budget, ...rec } = byId('tours', id) || {}; if (rec.id && upsert('tours', rec)) toast('Budget deleted'); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
export function openTourBudget(id) {
  if (!byId('tours', id)) { toast('That tour is not here any more.'); return; }
  const box = h('div', { class: 'stack cr-all tbg' });
  let all = false, feesOpen = false, off = () => {}, close = () => {};
  const note = t => t && h('p', { class: 'small muted' }, t);
  const line = (k, v) => h('div', { class: 'sh-line' }, h('span', null, k), h('b', null, v));
  const row = (r, cur) => h('div', { class: 'card-row mn-payout tbg-row' },
    h('div', null, h('span', { class: 'twirl-name' }, r.cat), h('span', { class: 'twirl-sub' }, r.planned ? `${say(r.spent, cur)} of ${say(r.planned, cur)} planned` : `${say(r.spent, cur)}, not planned`)),
    h('b', { class: r.spent - r.planned > 0.005 ? 'mn-late' : '' }, costWord(r.planned, r.spent, cur)));
  const button = name => h('button', { type: 'button', class: 'btn primary', id: 'tbg-edit', 'data-fk': 'tbg-edit', onclick: () => editBudget(id) }, name);
  const draw = () => {
    const t = byId('tours', id); if (!t) return close(); // deleted elsewhere
    const x = tourBudget(t), name = String(t.name || '').trim() || 'Tour';
    if (!x) return box.replaceChildren(empty('Plan what this tour should cost, then see how each show’s costs compare.', button('+ Set a budget')));
    const { cur } = x, money = n => say(n, cur);
    const head = (big, rest, bad) => h('p', { class: 'cr-total' }, h('b', { class: bad ? 'mn-late' : '' }, big), rest);
    const d = Math.abs(r2(x.planned - x.spent)), fee = feeWord(x);
    // The lines over budget first, then in the order of the Costs box.
    const rows = [...x.rows].sort((a, b) => (b.spent - b.planned > 0.005) - (a.spent - a.planned > 0.005));
    const apart = [...x.others.fees.length ? [`${sumsText(x.others.fees)} in fees`] : [], ...x.others.miles.length ? [`${x.others.miles.map(sumText).join(' + ')} of mileage`] : []];
    const feeLines = () => [line('Fees planned', money(x.income)), line('Fees agreed', money(x.agreed)), x.same && x.planned > 0 && line('Left after costs, planned', money(r2(x.income - x.planned))), x.same && line('Left after costs, so far', money(r2(x.agreed - x.spent)))];
    box.replaceChildren(...[
      h('div', { class: 'tbg-head' }, h('p', { class: 'small muted' }, name),
        !x.same && x.planned > 0 ? head(money(x.planned), ' planned') : !x.planned ? head(fee, ' in fees') : some(d) ? head(money(d), isOver(x) ? ' over budget' : ' under budget', isOver(x)) : head('On budget', ''),
        !x.same ? note(`This budget is in ${cur.code || cur.sym} and your costs are in ${mine().code || mine().sym}, so they can’t be compared. Edit it to plan in ${mine().code || mine().sym}.`)
          : (x.planned > 0 || x.spent !== 0) && note(x.spent ? `${money(x.spent)} in costs so far${x.planned ? `, ${money(x.planned)} planned` : ''}.` : `${money(x.planned)} planned. Costs you add to its shows count here.`)),
      h('div', { class: 'cr-end' }, button('✎ Edit budget')),
      x.same && x.planned > 0 && h('section', { class: 'tbg-list', 'aria-label': 'Costs, planned and so far' }, (all ? rows : rows.slice(0, FEW)).map(r => row(r, cur)),
        rows.length > FEW && h('button', { type: 'button', class: 'btn ghost small cr-more', id: 'tbg-all', onclick: () => { all = !all; again(); } }, all ? 'Show fewer' : `Show all (${rows.length})`)),
      x.income > 0 && h('details', { class: 'twirl tbg-fold tbg-fees', open: feesOpen, ontoggle: e => { feesOpen = e.target.open; } },
        h('summary', { 'data-fk': 'tbg-fees' }, h('span', null, h('span', { class: 'twirl-name' }, x.same && x.planned ? 'Fees and what’s left' : 'Fees'), h('span', { class: 'twirl-sub' }, fee === 'as planned' ? 'Fees as planned' : `${fee} in fees`))),
        h('div', { class: 'twirl-body' }, h('div', { class: 'sh-lines' }, feeLines().filter(Boolean)), x.openShows > 0 && note(`${plural(x.openShows, 'show')} not agreed yet, so not counted.`))),
      apart.length > 0 && note(`In another currency, so not counted: ${apart.join(' and ')}.`),
      x.same && x.unrated > 0 && note(`${plural(x.unrated, 'trip')} with no rate or distance yet, so not counted.`),
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  ({ close } = sheet(TITLE, box, { onClose: () => off() }));
  off = subscribe(again);
}
sheetTutorial(TITLE, [
  { title: 'Over or under', text: 'What the tour’s shows have cost so far, against what you planned.', target: ['.tbg-head', '.tbg'] },
  { title: 'Cost by cost', text: 'The ones over budget come first. They come from each show’s Costs box and settlement, and its mileage counts under Fuel, never twice.', target: ['.tbg-list'] },
  { title: 'Fees and what’s left', text: 'The fees agreed against the fees you expected, and what is left after costs.', target: ['.tbg-fees'] },
]);
sheetTutorial(FORM, [{ title: 'The plan', text: 'Fill in only what you know, for the whole tour. More costs has the other kinds.', target: ['[data-key=income]', '.tbg-fold'] }]);
