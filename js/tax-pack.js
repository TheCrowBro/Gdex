// Tax pack (Money → More; docs/layout.md): a tax year's records in one .zip for the accountant. What is in it first, then
// what is missing, then one button. Inside: the spreadsheets Money, Costs & receipts and Mileage already make, one of the
// merch sold, the commission when js/commission.js has one, the receipts' own files, and a one-page summary (a web page).
// Everything goes by its day, from the first to the last of the tax year (db.billing.taxYear, 'MM-DD'). Totals are kept
// one per currency, never added together. The zip is written here (zip(), stored, not compressed): no library, no network.
import { h, sheet, toast, announce, empty, todayISO, ymd, pad } from './util.js';
import * as store from './store.js';
import { bookingIncome, bookingTitle, settle, lastDate, isLive } from './model.js';
import { mine, docCur, curKey, curLabel, sums } from './money-currency.js';
import { docOf, docTotals } from './money.js';
import { dateText, fmtDoc } from './money-doc.js';
import { invoiceSheet, showSheet, paidInYear, invDate, incomeCur, isDone, isAhead } from './pages/money.js';
import { costsIn, costSheet, noReceipt } from './costs.js';
import { tripSheet, tripDistance, tripValue, tripCurrency } from './mileage.js';
import { label as merchLabel } from './merch.js';
import { receiptsOf, redrawIn } from './blocks/budget.js';
import { readTicket, goodId } from './tickets.js';
import { kv } from './kv.js';
import { csv, saveFile, fileName, docPage } from './print.js';
import { docFoot } from './show-common.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Tax pack', FEW = 3;
const STARTS = [['01-01', '1 January'], ['04-01', '1 April'], ['04-06', '6 April'], ['07-01', '1 July']];
const NOT_ADVICE = 'Your own records, not tax advice.';
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const objs = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isDay = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const dayAt = ms => { const d = new Date(num(ms)); return num(ms) > 0 && !Number.isNaN(d.getTime()) ? ymd(d) : ''; };
const tx = v => { const s = v == null ? '' : String(v); return /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula; an amount below nothing stays one

/* ------------------------------- the zip ------------------------------- */
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
// A .zip of [{ name, data: a string or Uint8Array }], each stored as it is: a header and the bytes for each, then the list of them.
export function zip(files, when = new Date()) {
  const text = new TextEncoder(), body = [], list = [];
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), day = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const record = (sign, parts) => { // parts: [bytes wide, value], little-endian
    const out = new Uint8Array(4 + parts.reduce((t, [w]) => t + w, 0)), v = new DataView(out.buffer); v.setUint32(0, sign, true); let at = 4;
    for (const [w, n] of parts) { if (w === 2) v.setUint16(at, n, true); else v.setUint32(at, n, true); at += w; }
    return out;
  };
  let at = 0, size = 0;
  for (const f of files) {
    const name = text.encode(f.name), data = typeof f.data === 'string' ? text.encode(f.data) : f.data;
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]]; // 0x0800: names in UTF-8
    const head = record(0x04034B50, common), entry = record(0x02014B50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    body.push(head, name, data); list.push(entry, name);
    at += head.length + name.length + data.length; size += entry.length + name.length;
  }
  return new Blob([...body, ...list, record(0x06054B50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])], { type: 'application/zip' });
}

/* ------------------------------- the tax year ------------------------------- */
const startDay = () => { const t = obj(store.db.billing).taxYear; return STARTS.some(([v]) => v === t) ? t : '01-01'; };
// Kept with the billing settings. Bank details on another device must win a merge over a tax year picked on a new one, so
// billing that was never filled in here keeps a time next to nothing (js/store.js mergeDb takes the newer whole).
const setStart = v => store.update(d => { const b = obj(d.billing), at = num(b.updatedAt); d.billing = { ...b, taxYear: v, updatedAt: at > 1e9 ? Date.now() : at + 1 }; });
const yearOn = (iso, start) => Number(iso.slice(0, 4)) - (iso.slice(5) < start ? 1 : 0);
export function taxYear(year, start = startDay()) {
  const [m, d] = start.split('-').map(Number), from = `${year}-${start}`, to = ymd(new Date(year + 1, m - 1, d - 1)), two = pad((year + 1) % 100);
  return { year, start, from, to, name: start === '01-01' ? String(year) : `${year}/${two}`, file: start === '01-01' ? String(year) : `${year}-${two}`, has: iso => isDay(iso) && iso >= from && iso <= to };
}

/* ------------------------------- what is in it ------------------------------- */
// A merch sale's day: its show's, so that each sale is in the same year as the show's own row; else the day it was made.
const saleDay = e => { const b = store.byId('bookings', e.bookingId); return b && isDay(b.date) ? b.date : dayAt(e.at); };
const sales = () => objs(store.db.merchlog).filter(e => e.kind === 'sale' && num(e.qty) > 0);
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };

// Every record of a tax year, and the files it makes: { files: [{ name, what, n, rows }], receipts: [{ id, name }], missing, … }.
function gather(t, commission) {
  const all = store.db.bookings.filter(b => b && typeof b === 'object'), inYear = b => t.has(b.date), byDay = (a, b) => a.date.localeCompare(b.date);
  const invoices = all.map(b => ({ b, inv: docOf(b, 'invoice') })).filter(x => x.inv).map(({ b, inv }) => ({ b, inv: { ...inv, lines: objs(inv.lines), payments: objs(inv.payments) } }));
  const dated = invoices.filter(x => t.has(invDate(x.b, x.inv)));
  const live = all.filter(b => isLive(b) && inYear(b)).sort(byDay), shows = live.filter(b => b.kind === 'show');
  const costs = costsIn(0, inYear).reverse(), trips = objs(store.db.trips).filter(x => t.has(x.date)).sort(byDay);
  const sold = sales().map(e => ({ e, day: saleDay(e) })).filter(x => t.has(x.day)).sort((a, b) => a.day.localeCompare(b.day) || num(a.e.at) - num(b.e.at));

  // Each receipt's file is named by its booking's day and what the cost was; the costs spreadsheet names it beside the cost.
  const used = new Set(), receipts = [], costRows = costSheet(costs);
  costRows[0].push('Receipt file');
  costs.forEach((x, i) => costRows[i + 1].push((x.night ? [] : receiptsOf(x.c)).filter(f => goodId(f.id)).map(f => {
    const what = `${x.b.date} ${String(x.c.desc || '').trim() || String(x.c.cat || 'Cost')}`.slice(0, 70), ext = EXT[f.type] || 'jpg';
    let name = fileName(what, ext); for (let n = 2; used.has(name.toLowerCase()); n++) name = fileName(`${what} ${n}`, ext);
    used.add(name.toLowerCase()); receipts.push({ id: f.id, name: `receipts/${name}` });
    return `receipts/${name}`;
  }).join('; ')));

  const cur = mine(), code = tx(cur.code || cur.sym);
  const saleRows = [['Date', 'Item', 'Quantity', 'Price', 'Total', 'Show', 'Currency'], ...sold.map(({ e, day }) => {
    const item = store.byId('merch', e.itemId), b = store.byId('bookings', e.bookingId), n = Math.round(num(e.qty));
    return [day, tx(item ? merchLabel(item, e.size) : 'Deleted item'), n, num(e.price).toFixed(2), r2(n * num(e.price)).toFixed(2), tx(b ? bookingTitle(b) : ''), code];
  })];
  const files = [
    { name: 'invoices.csv', what: 'Invoices', n: dated.length, rows: () => invoiceSheet(dated) },
    { name: 'shows.csv', what: 'Shows and settlements', n: shows.length, rows: () => showSheet(shows) },
    { name: 'costs.csv', what: 'Costs', n: costs.length, rows: () => costRows },
    { name: 'mileage.csv', what: 'Trips', n: trips.length, rows: () => tripSheet(trips) },
    { name: 'merch-sales.csv', what: 'Merch sales', n: sold.length, rows: () => saleRows },
    commissionFile(t, commission),
  ].filter(f => f && f.n > 0);

  /* What an accountant would ask about, each with where to put it right. */
  const today = todayISO(), missing = [], miss = (n, one, many, go) => { if (n) missing.push({ text: n === 1 ? `1 ${one}` : `${n} ${many}`, go }); };
  const open = (b, box) => close => { close(); import('./pages/bookings.js').then(m => m.openBooking(b.id, box ? { box } : undefined)); };
  const bare = costs.filter(noReceipt), late = live.filter(b => isAhead(b) && lastDate(b) < today), drafts = dated.filter(x => x.inv.status === 'draft');
  const unbilled = live.filter(b => b.kind !== 'show' && isDone(b) && bookingIncome(b) > 0 && !docOf(b, 'invoice'));
  const trip = () => import('./mileage.js').then(m => m.openMileage());
  const undated = objs(store.db.trips).filter(x => !isDay(x.date)).length;
  miss(bare.length, 'cost has no receipt', 'costs have no receipt', () => import('./costs.js').then(m => m.openCosts({ year: Number(bare[0].b.date.slice(0, 4)) })));
  miss(late.length, 'past booking isn’t marked done, so it isn’t counted as earned', 'past bookings aren’t marked done, so they aren’t counted as earned', late.length && open(late[0]));
  miss(unbilled.length, 'finished booking has no invoice, so it’s only in the summary', 'finished bookings have no invoice, so they’re only in the summary', unbilled.length && open(unbilled[0], 'money'));
  miss(drafts.length, 'invoice is still a draft', 'invoices are still drafts', drafts.length && open(drafts[0].b, 'money'));
  miss(trips.filter(x => !tripValue(x)).length, 'trip has no rate or distance', 'trips have no rate or distance', trip);
  miss(undated, 'trip has no date, so it’s left out', 'trips have no date, so they’re left out', trip);
  return { t, files, receipts, missing, invoices, dated, live, shows, costs, trips, sold };
}
// The commission's rows, by calendar year in js/commission.js: for another tax year, both years' rows that fall in it.
function commissionFile(t, commission) {
  if (!commission) return null;
  try {
    const [head, ...rows] = commission(t.year) || [], at = Array.isArray(head) ? head.findIndex(c => /^(show )?date$/i.test(String(c))) : -1;
    if (!Array.isArray(head) || (at < 0 && t.start !== '01-01')) return null;
    const list = t.start === '01-01' ? rows : [...rows, ...(commission(t.year + 1) || []).slice(1)].filter(r => t.has(r[at]));
    return { name: 'commission.csv', what: 'Commission', n: list.length, rows: () => [head, ...list].map(r => r.map(tx)) };
  } catch (e) { console.warn('The commission could not be added', e); return null; }
}
// The receipts whose file has not reached this device (js/sync.js brings them from Google Drive).
const absent = async list => { const out = []; for (const r of list) if (!await kv('readonly', s => s.count('ticket:' + r.id)).catch(() => 0)) out.push(r.id); return out; };

/* ------------------------------- the summary ------------------------------- */
function summary(g, missing) {
  const { t } = g, own = mine(), p = obj(store.db.profile), who = String(p.business || p.name || '').trim(), done = g.live.filter(isDone), sent = g.dated.filter(x => x.inv.status === 'sent' || x.inv.status === 'paid');
  const by = (list, cur, f) => list.reduce((s, x) => s.add(cur(x), f(x)), sums()), inv = x => docCur(x.inv), paid = x => paidInYear(x.inv, '', t.has);
  const merch = r2(g.sold.reduce((s, { e }) => s + Math.round(num(e.qty)) * num(e.price), 0) + g.shows.reduce((s, b) => s + settle(b).merchHand, 0));
  const far = ['mi', 'km'].map(u => [u, g.trips.filter(x => (x.unit === 'km' ? 'km' : 'mi') === u).reduce((s, x) => s + tripDistance(x), 0)]).filter(([, n]) => n > 0).map(([u, n]) => `${Math.round(n * 10) / 10} ${u}`).join(' and ');
  const lines = [
    [`Earned: ${plural(done.length, 'booking')} done, before tax`, by(done, incomeCur, bookingIncome)],
    ['Merch sold', sums().add(own, merch)],
    ['Costs', sums().add(own, g.costs.reduce((s, x) => s + num(x.c.amount), 0))],
    [`Mileage${far ? `: ${far}` : ''}`, by(g.trips, tripCurrency, tripValue)],
    ['Invoiced, with tax', by(sent, inv, x => docTotals(x.inv).total)],
    ['Tax on those invoices', by(sent, inv, x => docTotals(x.inv).tax)],
    ['Paid to you on invoices', by(g.invoices, inv, paid)],
  ].map(([name, s]) => [name, s.list().filter(e => Math.abs(e.amount) > 0.005)]).filter(([, l]) => l.length);
  const curs = [...new Map(lines.flatMap(([, l]) => l).map(e => [curKey(e), e])).values()].sort((a, b) => (curKey(b) === curKey(own)) - (curKey(a) === curKey(own)));
  const early = g.invoices.filter(x => !t.has(invDate(x.b, x.inv)) && paid(x) > 0); // paid this year on another year's invoice: in no spreadsheet
  const sec = (name, ...kids) => h('section', { class: 'cs-sec' }, h('h4', null, name), ...kids), th = (c, n) => h('th', { class: n ? 'num' : null }, c), td = (c, n) => h('td', { class: n ? 'num' : null }, c), list = a => h('ul', null, a.map(x => h('li', null, x)));
  const fuel = g.trips.length > 0 && g.costs.some(x => x.c.cat === 'Fuel');
  return docPage(`Tax summary ${t.name}`, h('div', { class: 'cs-doc' },
    h('div', { class: 'cs-head' }, h('div', { class: 'cs-brand' }, who || 'Tax summary'), h('div', { class: 'cs-when' }, h('b', null, t.name), `${dateText(t.from)} to ${dateText(t.to)}`)),
    who && h('h2', null, 'Tax summary'),
    sec('Totals', curs.length ? h('table', null, h('thead', null, h('tr', null, th(''), curs.map(c => th(c.code || c.sym, true)))),
      h('tbody', null, lines.map(([name, l]) => h('tr', null, td(name), curs.map(c => { const e = l.find(x => curKey(x) === curKey(c)); return td(e ? fmtDoc(e.amount, e.sym) : '–', true); }))))) : h('p', null, 'No money in this year yet.')),
    sec('How to read it', list([
      'A show’s row has its fee, merch and costs. They are also in the invoices, merch sales and costs files, so count each once.',
      g.costs.some(x => x.b.status === 'cancelled') && 'Costs include those of cancelled bookings.',
      fuel && 'There are fuel costs as well as mileage. A mileage rate usually covers fuel.',
      curs.length > 1 && 'Each currency has its own column. Nothing is converted.',
    ].filter(Boolean))),
    early.length > 0 && sec('Paid this year on invoices from other years', h('table', null, h('thead', null, h('tr', null, th('Invoice'), th('Dated'), th('For'), th('Paid', true))),
      h('tbody', null, early.map(x => { const c = inv(x); return h('tr', null, td(String(x.inv.number || '')), td(dateText(invDate(x.b, x.inv))), td(bookingTitle(x.b)), td(`${fmtDoc(paid(x), c.sym)}${c.code ? ` ${c.code}` : ''}`, true)); })))),
    sec('In this pack', list([...g.files.map(f => `${f.name}: ${f.n}`), g.receipts.length > 0 && `receipts: ${plural(g.receipts.length, 'file')}, named in costs.csv`].filter(Boolean))),
    missing.length > 0 && sec('Missing', list(missing)),
    h('p', { class: 'cs-pre' }, NOT_ADVICE), docFoot()), 'ul{margin:4px 0;padding-left:18px}');
}

/* ------------------------------- the pack ------------------------------- */
async function savePack(g) {
  const files = g.files.map(f => ({ name: f.name, data: '\ufeff' + csv(f.rows()) })), got = [], lost = [];
  for (const r of g.receipts) { const f = await readTicket(r.id).catch(() => null); if (f) got.push({ name: r.name, data: new Uint8Array(f.bytes) }); else lost.push(r); }
  const page = { name: 'summary.html', data: summary({ ...g, receipts: got }, [...g.missing.map(m => m.text), ...(lost.length ? [notHere(lost.length), ...lost.map(r => r.name)] : [])]) };
  return saveFile(zip([page, ...files, ...got]), `tourbook-tax-${g.t.file}.zip`, 'application/zip');
}
const notHere = n => `${n === 1 ? '1 receipt isn’t' : `${n} receipts aren’t`} on this device yet, so ${n === 1 ? 'it’s' : 'they’re'} left out`;

export function openTaxPack(ctx) {
  const box = h('div', { class: 'stack cr-all tp' }), now = todayISO(), asked = Number(ctx && ctx.year);
  let year = asked && asked !== Number(now.slice(0, 4)) ? asked : yearOn(now, startDay()), all = false, inside = false, busy = false, commission = null, away = [], looked = '', off = () => {}, close = () => {};
  const go = y => { year = y; all = false; again(); };
  const pick = v => { const current = year === yearOn(now, startDay()); if (setStart(v) !== false && current) year = yearOn(now, startDay()); again(); };
  const make = async g => {
    busy = true; again();
    let done = false;
    try { done = await savePack(g); if (done) { toast('Tax pack saved'); announce('Tax pack saved'); } } catch (e) { console.warn(e); toast('The tax pack couldn’t be made. Try again.'); }
    busy = false; again();
  };
  // Which receipts are on this device: asked for once per list, then the sheet is drawn again if any is not.
  const look = list => { const key = list.map(r => r.id).join(); if (key === looked) return; looked = key; absent(list).then(ids => { if (key === looked && ids.join() !== away.join()) { away = ids; again(); } }); };
  const turn = (id, y, sym, name, stop) => h('button', { type: 'button', id, 'aria-label': `${name} (${taxYear(y).name})`, disabled: stop, onclick: () => go(y) }, sym);
  const draw = () => {
    const t = taxYear(year), g = gather(t, commission), here = g.receipts.filter(r => !away.includes(r.id)), gone = g.receipts.length - here.length, count = g.files.length;
    look(g.receipts);
    const days = [...store.db.bookings.flatMap(b => [b && b.date, obj(b && b.invoice).issued]), ...objs(store.db.trips).map(x => x.date), ...sales().map(saleDay)].filter(isDay).map(d => yearOn(d, t.start)).filter(y => y > 1900), cur = yearOn(now, t.start);
    const lo = Math.min(cur, year, ...days), hi = Math.max(cur, year, ...days);
    const missing = [...g.missing, ...(gone ? [{ text: notHere(gone) }] : [])], shown = all ? missing : missing.slice(0, FEW);
    const parts = [count > 0 && plural(count, 'spreadsheet'), here.length > 0 && plural(here.length, 'receipt'), 'a summary'].filter(Boolean);
    const row = (name, n) => h('div', { class: 'sh-line' }, h('span', null, name), h('b', null, String(n)));
    box.replaceChildren(...[
      (count > 0 || lo < hi) && h('div', { class: 'cr-top' },
        h('div', { class: 'seg mn-year', role: 'group', 'aria-label': 'Tax year' }, turn('tp-prev', year - 1, '‹', 'Previous year', year <= lo), h('span', { class: 'mn-year-now', 'aria-live': 'polite' }, t.name), turn('tp-next', year + 1, '›', 'Next year', year >= hi)),
        count > 0 && h('div', { class: 'cr-end' }, h('button', { type: 'button', class: 'btn primary', id: 'tp-make', 'aria-busy': String(busy), onclick: () => !busy && make(g) }, busy ? 'Making it…' : 'Download'))),
      !count && empty(`Your invoices, shows, costs, mileage and receipts for a tax year, in one download. There is nothing from ${dateText(t.from)} to ${dateText(t.to)}.`,
        !days.length && h('button', { type: 'button', class: 'btn primary', onclick: () => { close(); import('./pages/bookings.js').then(m => m.newBooking({ kind: 'show' })); } }, '+ Add a booking')),
      count > 0 && h('div', { class: 'tp-head' }, h('p', null, h('strong', null, parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0])), h('p', { class: 'small muted' }, `${dateText(t.from)} to ${dateText(t.to)}`)),
      count > 0 && missing.length > 0 && h('section', { class: 'tp-missing', 'aria-label': 'Missing' }, h('h3', null, 'Missing'),
        shown.map(m => (m.go ? h('button', { type: 'button', class: 'due-line', onclick: () => m.go(close) }, h('span', null, m.text), h('span', { 'aria-hidden': 'true' }, '›')) : h('p', { class: 'small' }, `${m.text}.`))),
        missing.length > FEW && h('button', { type: 'button', class: 'btn ghost small cr-more', id: 'tp-all', onclick: () => { all = !all; again(); } }, all ? 'Show fewer' : `Show all (${missing.length})`)),
      count > 0 && h('details', { class: 'twirl tp-in', open: inside, ontoggle: e => { inside = e.target.open; } },
        h('summary', { 'data-fk': 'tp-in' }, h('span', null, h('span', { class: 'twirl-name' }, 'What’s in it'), h('span', { class: 'twirl-sub' }, g.files.map((f, i) => (i ? f.what.toLowerCase() : f.what)).join(', ')))),
        h('div', { class: 'twirl-body' }, h('div', { class: 'sh-lines' }, g.files.map(f => row(f.what, f.n)), here.length > 0 && row('Receipts', here.length)))),
      h('div', { class: 'field' }, h('label', { for: 'tp-start' }, 'Tax year starts'), h('select', { id: 'tp-start', onchange: e => pick(e.target.value) }, STARTS.map(([v, name]) => h('option', { value: v, selected: v === t.start }, name)))),
      count > 0 && h('p', { class: 'small muted' }, NOT_ADVICE),
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  ({ close } = sheet(TITLE, box, { onClose: () => off() }));
  off = store.subscribe(() => { looked = ''; again(); }); // a receipt may have arrived
  import('./commission.js').then(m => { if (typeof m.commissionRows === 'function') { commission = m.commissionRows; again(); } }, () => {});
}
sheetTutorial(TITLE, [
  { title: 'One download', text: 'Your spreadsheets, receipts and a one-page summary for the tax year, in one .zip file to send to your accountant.', target: ['.tp-head', '.tp'] },
  { title: 'Missing', text: 'What an accountant would ask about. Tap a line to put it right.', target: ['.tp-missing'] },
  { title: 'Your tax year', text: 'Pick the day it starts where you live. Tourbook remembers it.', target: ['#tp-start'] },
]);
