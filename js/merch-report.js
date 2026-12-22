// Merch report (Merch → More; docs/layout.md): what the merch in view took in a period, first; what sells best; the average
// per show and per head; the sizes, folded; then what to reorder, with a number for each and one button to copy the list.
// Read-only. The sums are the Merch page's own (model.js merchSales and merchStock), so All says what the page says.
// To reorder goes by the last 30 days whatever the period: see again() below, and docs/developers.md.
import { h, sheet, toast, empty, todayISO, ymd } from './util.js';
import { db, byId, subscribe } from './store.js';
import { settle, MERCH_SIZES } from './model.js';
import { itemsOf, inventories, currentAct, openAddSheet, merchStock, merchSales, merchSizes, label, nameOf, money, plural, LOW } from './merch.js';
import { merchByAct } from './roles.js';
import { redrawIn } from './blocks/budget.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Merch report', FEW = 5, DAYS = 30;
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const ago = days => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days + 1); return d.getTime(); }; // the last n days, today with them
const PERIODS = [
  { id: '30', name: '30 days', since: () => ago(DAYS), words: () => 'in the last 30 days' },
  { id: 'year', name: 'This year', since: () => new Date(new Date().getFullYear(), 0, 1).getTime(), words: () => `in ${new Date().getFullYear()}` },
  { id: 'all', name: 'All', since: () => 0, words: () => 'in all' },
];

/* ------------------------------- the sums ------------------------------- */
const sizeIn = (item, l) => (item.sizes && MERCH_SIZES.includes(l.size) ? l.size : '');
// How many people were at a show: the show's report, else the settlement's tickets and comps. 0 when nobody counted.
const heads = b => { const s = obj(b.settlement), n = num(obj(b.report).attendance); return n > 0 ? n : Math.max(0, num(s.tickets)) + Math.max(0, num(s.comps)); };
// The averages, over the shows that sold something (a show since deleted is only in the takings).
function averages(sales) {
  const at = sales.shows.filter(s => s.qty > 0).map(s => ({ ...s, b: byId('bookings', s.bookingId) })).filter(s => s.b);
  const counted = at.filter(s => heads(s.b) > 0), sum = l => l.reduce((t, s) => t + s.total, 0);
  return { shows: at.length, show: at.length ? sum(at) / at.length : 0, counted: counted.length, head: counted.length ? sum(counted) / counted.reduce((t, s) => t + heads(s.b), 0) : 0 };
}
// Merch counted by hand on the settlements of these shows: it has no item and takes nothing off the stock, so it is not in the report.
const byHand = (act, since) => db.bookings.filter(b => b && b.kind === 'show' && b.settlement && (act == null || (byId('acts', b.actId) ? b.actId : '') === act) && (!since || (String(b.date || '') >= ymd(new Date(since)) && String(b.date) <= todayISO())))
  .reduce((t, b) => { const s = obj(b.settlement); return t + settle({ settlement: { merch: (Array.isArray(s.merch) ? s.merch : []).filter(x => x && typeof x === 'object'), merchTotal: s.merchTotal } }).merchHand; }, 0);
// What to reorder: an item (or a size of it) whose last 30 days' sales would use up what is left within 30 days, or with LOW
// or fewer left that sold in the past year. Enough for 60 days, and never fewer than 2 × LOW in all. idle: low, not selling.
function again(items) {
  const ids = items.map(m => m.id), of = new Map(items.map(m => [m.id, m])), tally = days => {
    const t = new Map();
    for (const l of merchSales({ itemIds: ids, since: ago(days) }).lines) { const k = l.itemId + '|' + sizeIn(of.get(l.itemId), l); t.set(k, (t.get(k) || 0) + l.qty); }
    return t;
  };
  const month = tally(DAYS), year = tally(365), need = [], idle = [];
  for (const item of items) {
    const per = merchStock(item).per;
    for (const z of merchSizes(item)) {
      const left = Math.max(0, per[z] || 0), k = item.id + '|' + z, m = month.get(k) || 0, y = year.get(k) || 0, days = m ? left / (m / DAYS) : Infinity;
      if (days > DAYS && left > LOW) continue;
      if (!y) { if (left) idle.push(label(item, z)); continue; }
      need.push({ name: label(item, z), left, days, order: Math.max(2 * m, Math.ceil(y / 6), 2 * LOW) - left });
    }
  }
  return { need: need.filter(r => r.order > 0).sort((a, b) => (a.left ? a.days : 0) - (b.left ? b.days : 0) || b.order - a.order), idle };
}
const why = r => { if (!r.left) return 'none left'; const d = Math.max(1, Math.round(r.days)); return `${r.left} left${Number.isFinite(d) ? `, about ${d === 1 ? '1 day’s' : `${d} days’`} worth` : ''}`; };

async function copyList(need, who) {
  const text = [`Merch to reorder${who ? ` (${who})` : ''}`, ...need.map(r => `${r.order} × ${r.name}`)].join('\n');
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message or an email.'); }
  catch { const area = h('textarea', { class: 'share-link', readOnly: true, rows: 8, 'aria-label': 'The list to reorder' }, text); sheet('The list to reorder', h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'Select the text and copy it.'), area)); setTimeout(() => area.select(), 60); }
}

/* ------------------------------- the sheet ------------------------------- */
export function openMerchReport() {
  const act = merchByAct() ? currentAct() : null, box = h('div', { class: 'stack cr-all mr' }), shown = new Set(), opened = new Set();
  const salesIn = p => merchSales({ itemIds: itemsOf(act).map(m => m.id), since: p.since() });
  let period = PERIODS.find(p => salesIn(p).qty > 0) || PERIODS[0], off = () => {}, close = () => {};
  const few = (id, list, row) => [(shown.has(id) ? list : list.slice(0, FEW)).map(row),
    list.length > FEW && h('button', { type: 'button', class: 'btn ghost small', id: `mr-${id}-all`, onclick: () => { if (!shown.delete(id)) shown.add(id); redo(); } }, shown.has(id) ? 'Show fewer' : `Show all (${list.length})`)];
  const top = (name, value) => h('div', { class: 'sh-line mr-top' }, h('span', null, name), h('b', null, value));
  // Name and figure, with a bar in proportion to the most sold (none beside a single row: it would compare nothing).
  const bars = list => { const most = Math.max(...list.map(x => x.qty)); return x => h('div', { class: 'mr-row' }, top(x.name, x.value), list.length > 1 && h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.round(x.qty / most * 100)}%` }))); };

  const draw = () => {
    const items = itemsOf(act), who = act ? (inventories().find(a => a.id === act) || {}).name || '' : '', forWho = who ? ` for ${who}` : '';
    if (!items.length || !merchSales({ itemIds: items.map(m => m.id) }).qty) {
      const go = items.length ? () => { close(); document.getElementById('mc-v-sell')?.click(); } : () => { close(); openAddSheet(act || ''); };
      return box.replaceChildren(empty(`See what sells best${forWho}, and what to reorder. It starts with the first sale you record.`, h('button', { type: 'button', class: 'btn primary', onclick: go }, items.length ? 'Go to Sell' : '+ Add merch')));
    }
    const sales = salesIn(period), avg = averages(sales), hand = byHand(act, period.since()), { need, idle } = again(items);
    const best = items.map(m => { const l = sales.lines.filter(x => x.itemId === m.id), qty = l.reduce((t, x) => t + x.qty, 0), total = l.reduce((t, x) => t + x.total, 0); return { name: nameOf(m), qty, total, value: `${qty} sold · ${money(total)}` }; })
      .filter(x => x.qty > 0).sort((a, b) => b.qty - a.qty || b.total - a.total);
    const of = new Map(items.map(m => [m.id, m])), sizes = MERCH_SIZES.map(z => { const qty = sales.lines.filter(l => sizeIn(of.get(l.itemId), l) === z).reduce((t, l) => t + l.qty, 0); return { name: z, qty, value: String(qty) }; }).filter(x => x.qty > 0);
    const most = sizes.filter(x => x.qty === Math.max(...sizes.map(y => y.qty))).map(x => x.name);
    box.replaceChildren(...[
      h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Period' }, PERIODS.map(p => h('button', { type: 'button', id: 'mr-' + p.id, class: p === period ? 'on' : '', 'aria-pressed': String(p === period), onclick: () => { period = p; redo(); } }, p.name))),
      h('div', { class: 'mr-head' },
        sales.qty ? h('p', { class: 'cr-total' }, h('b', null, money(sales.total)), ` taken${forWho} ${period.words()}`) : h('p', null, `Nothing sold${forWho} ${period.words()}.`),
        sales.qty > 0 && h('p', { class: 'small muted' }, `${plural(sales.qty, 'piece')}.`, avg.shows > 0 && ` ${money(avg.show)} a show over ${plural(avg.shows, 'show')}${avg.counted ? `, ${money(avg.head)} a head${avg.counted < avg.shows ? ' where the door was counted' : ''}` : ''}.`),
        hand > 0 && h('p', { class: 'small muted' }, `Not counted: ${money(hand)} counted by hand on settlements.`)),
      best.length > 0 && h('section', { class: 'mr-best' }, h('h3', null, 'Best sellers'), few('best', best, bars(best))),
      sizes.length > 0 && h('details', { class: 'twirl mr-sizes', open: opened.has('sizes'), ontoggle: e => { if (e.target.open) opened.add('sizes'); else opened.delete('sizes'); } },
        h('summary', { 'data-fk': 'mr-sizes' }, h('span', null, h('span', { class: 'twirl-name' }, 'Sizes'), h('span', { class: 'twirl-sub' }, sizes.length === 1 ? `Only ${most[0]} sold` : most.length === 1 ? `${most[0]} sells most` : `${most.slice(0, -1).join(', ')} and ${most[most.length - 1]} sell the same`))),
        h('div', { class: 'twirl-body' }, sizes.map(bars(sizes)))),
      h('section', { class: 'mr-again' }, h('h3', null, 'To reorder'),
        need.length ? h('p', { class: 'small muted' }, `Enough for two months at the last 30 days’ rate, and at least ${2 * LOW} of each.`) : h('p', { class: 'small muted' }, 'Nothing to reorder: at this rate, what sells will last the month.'),
        few('again', need, r => h('div', { class: 'mr-need' }, top(r.name, `Order ${r.order}`), h('div', { class: 'small muted' }, why(r)))),
        idle.length > 0 && h('p', { class: 'small muted' }, `Low but not selling, so left out: ${idle.slice(0, 3).join(', ')}${idle.length > 3 ? ` and ${idle.length - 3} more` : ''}.`),
        need.length > 0 && h('button', { type: 'button', class: 'btn primary', id: 'mr-copy', onclick: () => copyList(need, who) }, 'Copy the list')),
    ].filter(Boolean));
  };
  const redo = () => redrawIn(box, draw);
  draw();
  ({ close } = sheet(TITLE, box, { onClose: () => off() }));
  off = subscribe(redo);
}
sheetTutorial(TITLE, [
  { title: 'What it took', text: 'The takings of the last 30 days, this year or all of it, with the average per show and per head.', target: ['.mr-head', '.mr'] },
  { title: 'Best sellers', text: 'What sold most, in pieces and takings. Sizes says which size goes fastest.', target: ['.mr-best'] },
  { title: 'To reorder', text: 'What will run out within 30 days, or is low, and how many to order. Copy the list and send it to your printer.', target: ['.mr-again'] },
]);
