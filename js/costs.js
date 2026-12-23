// Costs & receipts (Money → More): what a year's bookings cost, the total first, then by category, then each booking folded
// with its costs; the ones without a receipt; a cost added to any booking; and, for the accountant, a spreadsheet and a
// page of every receipt. The rows are the Costs box's own (js/blocks/budget.js: b.budget), and the settlement's costs on
// the night are counted beside them, so a booking's total is the one its settlement takes off. All costs are in your
// currency (js/money-currency.js mine), so there is one total. Cancelled bookings count: the money was still spent.
import { h, sheet, toast, empty, todayISO, fmtShort } from './util.js';
import { db, subscribe } from './store.js';
import { fmtMoney, bookingTitle, kindIcon } from './model.js';
import { mine } from './money-currency.js';
import { dateText } from './money-doc.js';
import { csv, saveFile, printElement } from './print.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { fileUrl } from './files.js';
import { costLines, costRow, editCost, receiptsOf, redrawIn } from './blocks/budget.js';

const NIGHT = 'On the night', FEW = 4;
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const total = list => r2(list.reduce((t, x) => t + num(x.c.amount), 0));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const tx = v => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula
const yearOf = b => { const m = /^(\d{4})-\d{2}-\d{2}$/.exec(String((b && b.date) || '')); return m ? Number(m[1]) : 0; };
const nightLines = b => (b.kind === 'show' && b.settlement && Array.isArray(b.settlement.costs) ? b.settlement.costs : []).filter(c => c && typeof c === 'object' && num(c.amount));
// Every cost of a year: [{ b, c, night }], by booking, the newest first. night: from the settlement, which keeps no receipts.
// inYear(booking): another stretch than the calendar year (js/tax-pack.js).
export function costsIn(year, inYear = b => yearOf(b) === year) {
  return db.bookings.filter(b => b && inYear(b)).sort((a, b) => b.date.localeCompare(a.date))
    .flatMap(b => [...costLines(b).map(c => ({ b, c, night: false })), ...nightLines(b).map(c => ({ b, c, night: true }))]);
}
export const noReceipt = x => !x.night && num(x.c.amount) > 0 && !receiptsOf(x.c).length;
const catOf = x => (x.night ? NIGHT : String(x.c.cat || 'Other'));
const group = (list, key) => { const m = new Map(); list.forEach(x => { const k = key(x); m.set(k, [...(m.get(k) || []), x]); }); return [...m]; };

// The spreadsheet's rows, one a cost in the list's order, the headings first (also for the tax pack).
export function costSheet(list) {
  const cur = mine(), rows = [['Date', 'Booking', 'Category', 'What it is', 'Amount', 'Currency', 'Receipt']];
  for (const x of list) rows.push([x.b.date, tx(bookingTitle(x.b)), tx(catOf(x)), tx(x.c.desc), r2(num(x.c.amount)).toFixed(2), tx(cur.code || cur.sym), receiptsOf(x.night ? null : x.c).length ? 'yes' : 'no']);
  return rows;
}
async function saveCsv(year) {
  const list = costsIn(year).reverse();
  if (await saveFile('\ufeff' + csv(costSheet(list)), `tourbook-costs-${year}.csv`, 'text/csv')) toast(`${plural(list.length, 'cost')} exported`);
}
// Every receipt of the year on one document: the pictures with their date, booking and amount. A PDF cannot be drawn on
// a page, so it is named; so is one whose picture has not reached this device.
async function printReceipts(year) {
  const parts = [];
  for (const x of costsIn(year).reverse()) for (const f of x.night ? [] : receiptsOf(x.c)) {
    let what = null;
    if (f.type === 'application/pdf') what = h('p', null, `PDF, to print on its own: ${f.name}`);
    else {
      const url = await fileUrl(f.id).catch(() => null), img = url && h('img', { class: 'cr-pic', src: url, alt: `Receipt: ${f.name}` });
      if (img) { try { await img.decode(); what = img; } catch { /* named below */ } }
      if (!what) what = h('p', null, `Not on this device yet: ${f.name}`);
    }
    parts.push(h('section', { class: 'cs-sec' }, h('h4', null, `${dateText(x.b.date)} · ${bookingTitle(x.b)}`), h('p', { class: 'cs-pre' }, h('b', null, fmtMoney(num(x.c.amount))), ` ${[catOf(x), x.c.desc].filter(Boolean).join(': ')}`), what));
  }
  printElement(h('div', { class: 'cs-doc' }, h('div', { class: 'cs-head' }, h('div', { class: 'cs-brand' }, `Receipts ${year}`), h('div', { class: 'cs-when' }, plural(parts.length, 'receipt'))), parts),
    '#print-root .cr-pic{display:block;max-width:100%;max-height:150mm;margin-top:6px}');
}
async function addCost(year) {
  const today = todayISO(), dated = db.bookings.filter(yearOf), inYear = dated.filter(b => yearOf(b) === year);
  const list = (inYear.length ? inYear : dated).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) { const m = await import('./pages/bookings.js'); return m.newBooking({ kind: 'show' }); }
  const start = list.find(b => b.date <= today) || list[list.length - 1]; // the latest that has been, else the next one
  editCost(start.id, null, { bookings: list.map(b => [b.id, `${inYear.length ? fmtShort(b.date) : dateText(b.date)} · ${bookingTitle(b)}`]) });
}

export function openCosts(ctx) {
  const now = Number(todayISO().slice(0, 4)), box = h('div', { class: 'stack cr-all' }), open = new Set();
  let year = Number(ctx && ctx.year) || now, missingOnly = false, allCats = false, allShows = false, off = () => {}, close = () => {};
  const go = y => { year = y; missingOnly = allCats = allShows = false; open.clear(); again(); };
  const showAll = (id, on, n, onclick) => h('button', { class: 'btn ghost small cr-more', type: 'button', id, onclick }, on ? 'Show fewer' : `Show all (${n})`);
  const nightRow = x => h('button', { class: 'mn-cost cr-row', type: 'button', 'aria-label': `${NIGHT}: ${x.c.desc || 'Cost'}, ${fmtMoney(num(x.c.amount))}. Open the settlement`,
    onclick: () => { close(); import('./pages/bookings.js').then(m => m.openBooking(x.b.id, { box: 'settlement' })); } },
  h('span', { class: 'mn-cost-text' }, h('span', { class: 'mn-cost-cat' }, NIGHT), x.c.desc && h('span', null, x.c.desc)), h('b', null, fmtMoney(num(x.c.amount))));
  const draw = () => {
    const years = db.bookings.filter(b => costLines(b).length || nightLines(b).length).map(yearOf).filter(Boolean), lo = Math.min(now, year, ...years), hi = Math.max(now, year, ...years);
    const list = costsIn(year), missing = list.filter(noReceipt), today = todayISO();
    if (!missing.length) missingOnly = false;
    const ahead = total(list.filter(x => x.b.date > today && x.b.status !== 'cancelled'));
    const cats = group(list, catOf).map(([name, xs]) => [name, total(xs)]).sort((a, b) => b[1] - a[1]);
    const shows = group(missingOnly ? missing : list, x => x.b.id), some = list.some(x => !x.night && receiptsOf(x.c).length);
    const main = h('button', { class: 'btn primary', type: 'button', id: 'cr-add', onclick: () => addCost(year) }, db.bookings.some(yearOf) ? '+ Cost' : '+ Add a booking');
    const turn = (id, y, text, name) => h('button', { type: 'button', id, 'aria-label': `${name} (${y})`, disabled: y < lo || y > hi, onclick: () => go(y) }, text);
    box.replaceChildren(...[
      h('div', { class: 'cr-top' },
        h('div', { class: 'seg mn-year', role: 'group', 'aria-label': 'Year' }, turn('cr-prev', year - 1, '‹', 'Previous year'), h('span', { class: 'mn-year-now', 'aria-live': 'polite' }, String(year)), turn('cr-next', year + 1, '›', 'Next year')),
        list.length > 0 && h('div', { class: 'cr-end' }, moreButton([
          { ico: '⬇', label: `Costs ${year} (CSV)`, sub: 'A spreadsheet for the accountant', id: 'cr-csv', onclick: () => saveCsv(year) },
          { ico: '🖨️', label: 'Save receipts', sub: 'Every picture, to print or save as a PDF', id: 'cr-print', show: some, onclick: () => printReceipts(year) },
        ], { name: 'More cost tools', fk: 'cr-more' }), main)),
      !list.length && empty(`No costs in ${year}. Add what a booking costs you, from fuel to a hotel, with a photo of the receipt.`, main),
      list.length > 0 && h('div', null, h('p', { class: 'cr-total' }, h('b', null, fmtMoney(total(list))), ` in ${year}`), ahead > 0 && h('p', { class: 'small muted' }, `${fmtMoney(ahead)} of it is for bookings still to come.`)),
      cats.length > 1 && h('section', { 'aria-label': 'By category' }, h('h3', null, 'By category'),
        (allCats ? cats : cats.slice(0, FEW)).map(([name, sum]) => h('div', { class: 'card-row mn-payout cr-cat' }, h('div', null, name), h('b', null, fmtMoney(sum)))),
        cats.length > FEW && showAll('cr-cats', allCats, cats.length, () => { allCats = !allCats; again(); })),
      list.length > 0 && h('section', { class: 'cr-list', 'aria-label': 'By booking' },
        h('div', { class: 'cr-top' }, h('h3', null, 'By booking'),
          missing.length > 0 && h('button', { type: 'button', class: 'chip' + (missingOnly ? ' on' : ''), id: 'cr-missing', 'aria-pressed': String(missingOnly), onclick: () => { missingOnly = !missingOnly; allShows = false; again(); } }, `Without a receipt (${missing.length})`)),
        (allShows ? shows : shows.slice(0, FEW)).map(([id, xs]) => {
          const b = xs[0].b, key = (missingOnly ? 'm-' : '') + id;
          // Folded, but for the ones without a receipt: those are what was asked for.
          return h('details', { class: 'twirl', open: missingOnly ? !open.has(key) : open.has(key), ontoggle: e => { if (e.target.open !== missingOnly) open.add(key); else open.delete(key); } },
            h('summary', { 'data-fk': 'cr-b-' + id }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, kindIcon(b.kind)),
              h('span', null, h('span', { class: 'twirl-name' }, bookingTitle(b)), h('span', { class: 'twirl-sub' }, [fmtShort(b.date), b.status === 'cancelled' && 'cancelled', plural(xs.length, 'cost')].filter(Boolean).join(' · '))),
              h('b', null, fmtMoney(total(xs)))),
            h('div', { class: 'twirl-body' }, h('div', { class: 'mn-cost-list' }, xs.map(x => (x.night ? nightRow(x) : costRow(b, x.c))))));
        }),
        shows.length > FEW && showAll('cr-shows', allShows, shows.length, () => { allShows = !allShows; again(); })),
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  ({ close } = sheet('Costs & receipts', box, { onClose: () => off() }));
  off = subscribe(again);
}
sheetTutorial('Costs & receipts', [
  { title: 'The year’s costs', text: 'Everything your bookings cost you this year, the costs on the night and cancelled bookings included.', target: ['.cr-total', '.cr-all .empty'] },
  { title: 'By booking', text: 'Open a booking to see its costs. Tap one to change it, or 📎 for its receipts.', target: ['.cr-list .twirl'] },
  { title: 'Without a receipt', text: 'Shows only the costs with no receipt, so you can add them.', target: ['#cr-missing'] },
  { title: 'For the accountant', text: 'Under More: a spreadsheet of the year’s costs, and every receipt to print or save.', target: ['.cr-all .more-btn'] },
]);
