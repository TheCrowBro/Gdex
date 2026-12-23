// Profit by show and tour (Money → More; docs/layout.md): what the year's shows left after their costs, the total first, then
// each show or tour from best to worst, folded, with how it adds up. It counts what Money counts as earned (shows done or
// settled), with the same sums: bookingIncome (the invoice, else the deal) + merch − the settlement's costs, which are the
// Costs box and the night's own together. Mileage (js/mileage.js) comes off too, which Money and the settlement leave out;
// a mileage rate covers fuel, so fuel already in a show's costs is not taken off again. Shares paid out are how the profit
// is split, never a cost. A manager’s or agent’s commission (js/commission.js) comes off a show that has one. Sums are kept one per currency (js/money-currency.js), never added together.
import { h, sheet, toast, empty, todayISO, fmtShort } from './util.js';
import { db, byId, subscribe } from './store.js';
import { bookingIncome, incomeInvoice, settle, bookingTitle, actName, isLive, lastDate } from './model.js';
import { mine, docCur, curKey, sameCur, sums, sumsText, sumText } from './money-currency.js';
import { tripsOf, tripValue, tripCurrency } from './mileage.js';
import { commissionOf } from './commission.js';
import { tourTotals, openTour } from './tours.js';
import { isSettled } from './blocks/settlement.js';
import { costLines, editCost, redrawIn } from './blocks/budget.js';
import { csv, saveFile } from './print.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { pageOpt } from './roles.js';

const TITLE = 'Profit by show', FEW = 5;
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const tx = v => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const rows = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
const yearOf = b => { const m = /^(\d{4})-\d{2}-\d{2}$/.exec(String((b && b.date) || '')); return m ? Number(m[1]) : 0; };
const shows = year => db.bookings.filter(b => b && b.kind === 'show' && yearOf(b) === year);
const isDone = b => b.status === 'done' || b.status === 'settled';
// A booking edited by hand in a backup, made safe for the shared sums.
const clean = b => ({ ...b, budget: costLines(b), settlement: { ...obj(b.settlement), costs: rows(obj(b.settlement).costs), merch: rows(obj(b.settlement).merch) } });
const text = s => sumsText(s.list());
const node = s => { const l = s.list(); return l.length === 1 ? sumsText(l) : l.map(e => h('span', { class: 'mn-cur-line' }, sumText(e))); };
const some = s => s.list().some(e => Math.abs(e.amount) > 0.005);

/* ------------------------------- the sums ------------------------------- */
const blank = () => ({ shows: 0, bare: 0, unrated: 0, fuel: 0, invoiced: false, earned: sums(), merch: sums(), costs: sums(), miles: sums(), cut: sums() });
const addAll = (to, from, sign = 1) => from.list().reduce((t, e) => t.add(e, sign * e.amount), to);
// What came in, and what was kept, from the four sums.
const came = f => addAll(addAll(sums(), f.earned), f.merch);
const kept = f => addAll(addAll(addAll(came(f), f.costs, -1), f.miles, -1), f.cut, -1);
// One show. bare: 1 with no cost and no mileage entered; fuel: the part of the mileage already in its costs as Fuel.
export function figures(b) {
  const f = blank(), x = clean(b), s = settle(x), inv = incomeInvoice(x), trips = tripsOf(b.id), miles = sums();
  trips.forEach(t => miles.add(tripCurrency(t), tripValue(t)));
  f.fuel = r2(Math.min(miles.mine, x.budget.filter(c => c.cat === 'Fuel').reduce((t, c) => t + Math.max(0, num(c.amount)), 0)));
  f.earned.add(inv ? docCur(inv) : mine(), bookingIncome(x)); f.merch.add(mine(), s.merch); f.costs.add(mine(), s.costs);
  addAll(f.miles, miles).add(mine(), -f.fuel);
  const cut = commissionOf(x); if (cut) f.cut.add(cut.cur, cut.amount);
  return Object.assign(f, { shows: 1, invoiced: !!inv, bare: !s.costs && !some(miles) ? 1 : 0, unrated: trips.filter(t => !tripValue(t)).length, b, settled: s });
}
const together = list => list.reduce((t, f) => {
  for (const k of ['shows', 'bare', 'unrated', 'fuel']) t[k] = r2(t[k] + f[k]);
  for (const k of ['earned', 'merch', 'costs', 'miles', 'cut']) addAll(t[k], f[k]);
  return t;
}, blank());
// The part kept of what came in, in %: only of one currency, and only when something was kept.
function percent(f) {
  const k = kept(f).list(), c = came(f).list();
  return k.length === 1 && c.length === 1 && sameCur(k[0], c[0]) && c[0].amount > 0 && k[0].amount >= 0 ? Math.round(k[0].amount / c[0].amount * 100) : null;
}
// Best to worst. Two currencies cannot be ranked against each other, so the ones with money in another come after.
const byKept = (a, b) => { const [x, y] = [a, b].map(r => ({ k: kept(r.f) })).map(({ k }) => ({ else: k.others()[0], mine: k.mine })); return !!x.else - !!y.else || (x.else ? y.else.amount - x.else.amount : y.mine - x.mine); };

/* ------------------------------- words ------------------------------- */
const lost = f => { const l = kept(f).list(); return l.length === 1 && l[0].amount < 0; };
const howKept = f => (f.bare === f.shows ? 'no costs entered' : f.bare ? `${f.bare} with no costs` : lost(f) ? 'lost' : percent(f) == null ? 'kept' : `kept ${percent(f)}%`);
// What the settlement does with this show's money, and why its profit is not the figure here: one line, or none.
function settledLine({ b, settled: s, miles, earned, cut }) {
  const st = obj(b.settlement); if (!isSettled(b) && !(num(st.tickets) > 0) && num(st.received) === 0) return '';
  const own = sums().add(mine(), s.profit), paidTo = s.payouts.filter(p => p.amount > 0), paid = obj(st.paid);
  const why = [Math.abs(s.fee - earned.mine) > 0.005 && 'goes by the deal, not the invoice', some(miles) && 'leaves out mileage', some(cut) && 'leaves out commission'].filter(Boolean);
  if (!paidTo.length && !why.length) return '';
  const out = paidTo.reduce((t, p) => { const x = Object.hasOwn(paid, p.personId) && paid[p.personId]; return x && typeof x === 'object' ? t + (x.amount === '' || x.amount == null ? p.amount : num(x.amount)) : t; }, 0);
  return `Its settlement ${paidTo.length ? `shares ${text(own)} between ${paidTo.length === 1 ? '1 person' : `${paidTo.length} people`}` : `says ${text(own)} profit`}${why.length ? ` (it ${why.join(' and ')})` : ''}.${out > 0 ? ` ${text(sums().add(mine(), out))} paid out so far.` : ''}`;
}
const line = (k, v, cls = '') => h('div', { class: 'sh-line ' + cls }, h('span', null, k), h('b', null, v));
const minus = s => node(addAll(sums(), s, -1));
const addsUp = f => h('div', { class: 'sh-lines' },
  line(f.invoiced ? 'Invoiced' : f.b ? 'Fee' : 'Fees', node(f.earned)), some(f.merch) && line('Merch', node(f.merch)),
  line('Costs', some(f.costs) ? minus(f.costs) : 'none entered'), (some(f.miles) || f.fuel > 0) && line('Mileage', minus(f.miles)), some(f.cut) && line('Commission', minus(f.cut)),
  line(lost(f) ? 'Lost' : 'Kept', node(kept(f)), 'strong'));
const note = t => t && h('p', { class: 'small muted' }, t);
const notes = f => [
  note(f.fuel > 0 && `A mileage rate covers fuel, so ${text(sums().add(mine(), f.fuel))} of it, already in the costs, isn’t taken off twice.`),
  note(f.unrated > 0 && `${plural(f.unrated, 'trip')} with no rate or distance yet, so not counted.`),
];

async function saveCsv(year, list) {
  const cut = list.some(f => some(f.cut)); // the column is there only when a show has a commission
  const out = [['Date', 'Show', 'Act', 'Tour', 'Earned', 'Merch', 'Costs', 'Mileage', ...(cut ? ['Commission'] : []), 'Kept', 'Costs entered', 'Currency']];
  for (const f of list.slice().sort((a, b) => a.b.date.localeCompare(b.b.date))) {
    const parts = [f.earned, f.merch, f.costs, f.miles, ...(cut ? [f.cut] : []), kept(f)], curs = new Map(parts.flatMap(s => s.list()).filter(e => Math.abs(e.amount) > 0.005).map(e => [curKey(e), e]));
    if (!curs.size) curs.set('', mine());
    for (const c of curs.values()) out.push([f.b.date, tx(bookingTitle(f.b)), tx(actName(f.b.actId)), tx((byId('tours', f.b.tourId) || {}).name), ...parts.map(s => r2((s.list().find(e => sameCur(e, c)) || {}).amount).toFixed(2)), f.bare ? 'no' : 'yes', tx(c.code || c.sym)]);
  }
  if (await saveFile('\ufeff' + csv(out), `tourbook-profit-${year}.csv`, 'text/csv')) toast(`${plural(list.length, 'show')} exported`);
}

/* ------------------------------- the sheet ------------------------------- */
export function openProfit(ctx) {
  const now = Number(todayISO().slice(0, 4)), box = h('div', { class: 'stack cr-all pf' }), open = new Set();
  let year = Number(ctx && ctx.year) || now, view = 'shows', all = false, off = () => {}, close = () => {};
  const booking = async (b, at) => { const m = await import('./pages/bookings.js'); close(); if (b) m.openBooking(b.id, { box: at }); else m.newBooking({ kind: 'show' }); };
  const turn = (id, y, sym, name, stop) => h('button', { type: 'button', id, 'aria-label': `${name} (${y})`, disabled: stop, onclick: () => { year = y; all = false; view = 'shows'; open.clear(); again(); } }, sym);
  const pick = (id, name) => h('button', { type: 'button', id: 'pf-' + id, class: view === id ? 'on' : '', 'aria-pressed': String(view === id), onclick: () => { view = id; all = false; again(); } }, name);
  const btn = (name, onclick) => h('button', { type: 'button', class: 'btn ghost small', onclick }, name);
  const row = ({ id, name, sub, f, more }) => h('details', { class: 'twirl', open: open.has(id), ontoggle: e => { if (e.target.open) open.add(id); else open.delete(id); } },
    h('summary', { 'data-fk': 'pf-r-' + id }, h('span', null, h('span', { class: 'twirl-name' }, name), h('span', { class: 'twirl-sub' }, `${sub} · ${howKept(f)}`)), h('b', { class: lost(f) ? 'mn-late' : '' }, node(kept(f)))),
    h('div', { class: 'twirl-body' }, addsUp(f), ...notes(f), more));
  const showRow = f => ({ id: f.b.id, name: bookingTitle(f.b), sub: fmtShort(f.b.date), f, more: [note(settledLine(f)), h('div', { class: 'actions' }, f.bare > 0 && btn('+ Cost', () => editCost(f.b.id, null)), btn('Open the show', () => booking(f.b, 'settlement')))] });
  const tourRow = (t, list) => { const f = together(list), of = tourTotals(t).shows; return { id: t.id, name: String(t.name || '').trim() || 'Tour', sub: of > f.shows ? `${f.shows} of ${of} shows` : plural(f.shows, 'show'), f, more: h('div', { class: 'actions' }, btn('Open the tour', () => openTour(t.id))) }; };

  const draw = () => {
    const today = todayISO(), dated = db.bookings.filter(b => b && b.kind === 'show' && yearOf(b)), done = dated.filter(isDone).map(yearOf), lo = Math.min(now, year, ...done), hi = Math.max(now, year, ...done);
    const list = shows(year).filter(isDone).map(figures), sum = together(list), spent = shows(year).filter(b => b.status === 'cancelled').reduce((t, b) => r2(t + settle(clean(b)).costs), 0);
    const waiting = shows(year).filter(b => (b.status === 'confirmed' || b.status === 'advanced') && lastDate(b) < today).length;
    const tours = db.tours.filter(t => t && t.id).map(t => [t, list.filter(f => f.b.tourId === t.id)]).filter(([, l]) => l.length);
    if (!tours.length) view = 'shows';
    const items = (view === 'tours' ? tours.map(([t, l]) => tourRow(t, l)) : list.map(showRow)).sort(byKept);
    const last = dated.filter(b => isLive(b) && b.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0], total = kept(sum), loss = lost(sum);
    const who = pageOpt('money', 'earned', 'earned') === 'earned' ? '' : ' by your acts';
    const left = [waiting > 0 && `${plural(waiting, 'played show')} not marked done`, spent > 0 && `${text(sums().add(mine(), spent))} spent on cancelled shows`].filter(Boolean);
    box.replaceChildren(...[
      (list.length > 0 || lo < hi) && h('div', { class: 'cr-top' },
        h('div', { class: 'seg mn-year', role: 'group', 'aria-label': 'Year' }, turn('pf-prev', year - 1, '‹', 'Previous year', year <= lo), h('span', { class: 'mn-year-now', 'aria-live': 'polite' }, String(year)), turn('pf-next', year + 1, '›', 'Next year', year >= hi)),
        list.length > 0 && h('div', { class: 'cr-end' }, moreButton([{ ico: '⬇', label: `Profit ${year} (CSV)`, sub: 'Each show, as a spreadsheet', id: 'pf-csv', onclick: () => saveCsv(year, list) }], { name: 'More profit tools', fk: 'pf-more' }))),
      list.length > 0 && h('div', { class: 'pf-head' }, h('p', { class: 'cr-total' }, h('b', { class: loss ? 'mn-late' : '' }, loss ? text(addAll(sums(), total, -1)) : node(total)), ` ${loss ? 'lost' : 'kept'}${who} in ${year}`),
        h('p', { class: 'small muted', id: 'pf-sum' }, `${text(came(sum))} came in, ${text(sum.costs)} went on costs${some(sum.miles) ? ` and ${text(sum.miles)} on mileage (not on the Money page)` : ''}${some(sum.cut) ? ` and ${text(sum.cut)} on commission` : ''}. ${plural(sum.shows, 'show')}${sum.bare ? `, ${sum.bare} with no costs entered` : ''}.`),
        left.length > 0 && h('p', { class: 'small muted', id: 'pf-left' }, `Not counted: ${left.join(', and ')}.`)),
      !list.length && empty(`See what each show left you after its costs. ${dated.some(isDone) ? `No shows are done in ${year}.` : 'It starts with the first show you mark done.'}`, h('button', { type: 'button', class: 'btn primary', onclick: () => booking(last) }, last ? 'Open your last show' : '+ Add a show')),
      tours.length > 0 && h('div', { class: 'seg pf-seg', role: 'group', 'aria-label': 'Profit by' }, pick('shows', 'Shows'), pick('tours', 'Tours')),
      list.length > 0 && h('section', { class: 'pf-list', 'aria-label': view === 'tours' ? 'Tours, best first' : 'Shows, best first' }, (all ? items : items.slice(0, FEW)).map(row),
        items.length > FEW && h('button', { type: 'button', class: 'btn ghost small cr-more', id: 'pf-all', onclick: () => { all = !all; again(); } }, all ? 'Show fewer' : `Show all (${items.length})`)),
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  ({ close } = sheet(TITLE, box, { onClose: () => off() }));
  off = subscribe(again);
}
sheetTutorial(TITLE, [
  { title: 'What was kept', text: 'Fees and merch, less costs and mileage, for the shows done this year. Sessions are on the Money page.', target: ['.pf-head', '.pf'] },
  { title: 'Best to worst', text: 'Tap a show to see how it adds up. With no costs entered, the amount is only what came in.', target: ['.pf-list .twirl'] },
  { title: 'Tours', text: 'The same for each tour, from its shows already played.', target: ['.pf-seg'] },
  { title: 'Under More', text: 'Every show of the year in a spreadsheet.', target: ['.pf .more-btn'] },
]);
