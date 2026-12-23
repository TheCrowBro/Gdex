// Ticket sales (docs/developers.md, The next thirty, 22): Deal & fee → ⋯ More → Ticket sales, for shows. How a show is selling:
// sold so far, how full that is, the days to go, about what it will sell at this pace, and what a % deal pays at that count.
// booking.sales holds one running total a day, [{ id, date, sold }]: adding again on the same day replaces that day's. The
// room is the deal's capacity, else the venue's. What the deal pays is model.js's dealPays, like everywhere else.
import { h, sheet, toast, empty, uid, todayISO, parseISO, ymd, daysUntil, fmtShort } from './util.js';
import { byId, patch, subscribe } from './store.js';
import { bookingTitle, dealPays, isLive, venueOf } from './model.js';
import { num, money, plural, copyText } from './show-common.js';
import { redrawIn } from './blocks/budget.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Ticket sales', WEEK = 7;
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const days = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const n0 = n => n.toLocaleString();
const rowsOf = b => (b && Array.isArray(b.sales) ? b.sales : []).filter(r => r && typeof r === 'object');

/* ------------------------------- the sums ------------------------------- */
// The counts that can be read, one a day (the last one kept for it), oldest first.
export function salesOf(b) {
  const by = new Map();
  for (const r of rowsOf(b)) if (isDay(r.date) && r.sold !== '' && r.sold != null && Number(r.sold) >= 0 && Number.isFinite(Number(r.sold))) by.set(r.date, Math.round(Number(r.sold)));
  return [...by].map(([date, sold]) => ({ date, sold })).sort((x, y) => x.date.localeCompare(y.date));
}
const roomOf = b => { const own = num(b && b.deal && b.deal.capacity); return Math.max(0, own > 0 ? own : num(venueOf(b).capacity)); };
const ofRoom = (sold, room) => (room ? `${n0(sold)} of ${n0(room)}` : n0(sold));
// "142 of 300 sold" for the closed box; '' with no counts, or once the night itself was counted (the settlement's tickets).
export function salesLine(b) {
  const last = salesOf(b).pop(), night = b && b.settlement && b.settlement.tickets;
  return last && (night == null || night === '') ? `${ofRoom(last.sold, roomOf(b))} sold` : '';
}
// In More for a live show, and for any show that has counts.
export const salesApply = b => !!b && b.kind === 'show' && (isLive(b) || salesOf(b).length > 0);

// About what it will sell: the last count, plus the tickets a day of its last week (from the latest count at least a week
// before the last one, else the first) for the days left. null with one count, no days left, or a count that went down.
export function forecast(list, date, room) {
  const last = list[list.length - 1];
  if (list.length < 2 || !isDay(date) || date <= last.date || date < todayISO()) return null;
  const from = list.filter(r => days(r.date, last.date) >= WEEK).pop() || list[0], rate = (last.sold - from.sold) / days(from.date, last.date);
  if (rate < 0) return null;
  const all = last.sold + rate * days(last.date, date);
  if (room && last.sold < room && all >= room) return { full: true };
  if (room && last.sold >= room) return null; // sold out already: nothing left to guess
  const step = all < 50 ? 1 : all < 500 ? 5 : 10;
  return { sold: Math.max(last.sold, Math.min(room || Infinity, Math.round(all / step) * step)) };
}

/* ------------------------------- the chart ------------------------------- */
// One line, from the first count to the last, from 0 up. The words are HTML round it, so they grow with the text size.
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...kids) => { const el = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const top = max => { const p = 10 ** Math.floor(Math.log10(Math.max(1, max))); return [1, 2, 3, 4, 5, 6, 8, 10].map(x => x * p).find(x => x >= max); };
function chart(list) {
  const first = list[0], last = list[list.length - 1], max = top(Math.max(10, ...list.map(r => r.sold))), span = days(first.date, last.date);
  const x = r => (days(first.date, r.date) / span * 100).toFixed(2), y = r => (100 - r.sold / max * 100).toFixed(2);
  const dots = list.length <= 20 ? list : [last];
  return h('div', { class: 'ts-chart', role: 'img', 'aria-label': `Line chart of tickets sold: ${n0(first.sold)} on ${fmtShort(first.date)}, ${n0(last.sold)} on ${fmtShort(last.date)}, from ${list.length} counts.` },
    h('span', { class: 'ts-name' }, 'Tickets sold'),
    h('div', { class: 'ts-y' }, h('span', null, n0(max)), h('span', null, '0')),
    svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' },
      svg('path', { class: 'ts-grid', d: 'M0 0H100M0 50H100M0 100H100' }),
      svg('path', { class: 'ts-line', d: 'M' + list.map(r => `${x(r)} ${y(r)}`).join('L') }),
      // A line of no length with round ends: a dot that stays round however wide the chart is drawn.
      ...dots.map(r => { const t = svg('title', {}); t.textContent = `${fmtShort(r.date)}: ${n0(r.sold)} sold`; return svg('path', { class: 'ts-dot', d: `M${x(r)} ${y(r)}h0` }, t); })),
    h('div', { class: 'ts-x' }, h('span', null, fmtShort(first.date)), h('span', null, fmtShort(last.date))));
}

/* ------------------------------- the sheet ------------------------------- */
const toGo = b => { const n = isDay(b.date) && isLive(b) ? daysUntil(b.date) : -1; return n < 0 ? '' : n === 0 ? 'today' : `${plural(n, 'day')} to go`; };
function paysText(b, sold) {
  const d = b.deal || {}, price = num(d.ticketPrice);
  if (!['door', 'versus', 'plus'].includes(d.type)) return '';
  if (price <= 0) return 'Add the ticket price to the deal to see what this pays.';
  const pays = dealPays(d, sold * price);
  return `The deal pays ${money(pays)} at this count${d.type === 'versus' && pays <= num(d.fee) ? ', the guarantee' : ''}.`;
}
const promoterText = (b, last, room) => {
  const full = room ? ` (${Math.floor(last.sold * 100 / room)}%)` : '';
  return `${bookingTitle(b)}${isDay(b.date) ? `, ${fmtShort(b.date)}` : ''}: ${ofRoom(last.sold, room)} tickets sold${full}, as of ${fmtShort(last.date)}.`;
};

export function openTicketSales({ id } = {}) {
  let open = false, off = () => {}, close = () => {};
  const find = () => byId('bookings', id);
  if (!find()) return;
  const box = h('div', { class: 'ts' });
  const input = h('input', { type: 'number', id: 'ts-sold', min: 0, step: 1, inputMode: 'numeric' });
  // Made once: a number half typed stays while the rest is drawn again (another tab, a sync).
  const form = h('form', { class: 'ts-add', noValidate: true, onsubmit: e => {
    e.preventDefault();
    const typed = input.value.trim(), sold = Number(typed), b = find(), date = todayISO();
    if (!b) return;
    if (!typed || !Number.isInteger(sold) || sold < 0) { toast('Enter the tickets sold so far as a whole number.'); return input.focus(); }
    const again = rowsOf(b).find(r => r.date === date);
    if (!patch('bookings', id, { sales: [...rowsOf(b).filter(r => r.date !== date), { id: (again && again.id) || uid(), date, sold }] })) return;
    input.value = ''; toast(again ? 'Today’s count changed' : 'Count added');
  } }, h('div', { class: 'field' }, h('label', { htmlFor: 'ts-sold' }, 'Sold so far'), input), h('button', { type: 'submit', class: 'btn primary', id: 'ts-save' }, 'Add'));
  const drop = r => {
    const b = find(); if (!b || !confirm(`Delete the count of ${n0(r.sold)} on ${fmtShort(r.date)}?`)) return;
    if (patch('bookings', id, { sales: rowsOf(b).filter(x => x.date !== r.date) })) toast('Count deleted');
  };
  const draw = () => {
    const b = find(); if (!b) return close(); // deleted elsewhere
    const list = salesOf(b), last = list[list.length - 1], room = roomOf(b);
    if (!last) return box.replaceChildren(empty('Add the count from the promoter or the ticket site, and see how the show is selling.'), form);
    const guess = forecast(list, b.date, room), pays = paysText(b, last.sold);
    box.replaceChildren(...[
      h('div', { class: 'ts-answer', role: 'status' },
        h('p', { class: 'cr-total' }, h('b', null, ofRoom(last.sold, room)), ' sold'),
        h('p', { class: 'muted' }, [room ? `${Math.floor(last.sold * 100 / room)}% full` : '', toGo(b)].filter(Boolean).join(' · ')),
        guess && h('p', { id: 'ts-pace' }, guess.full ? `At this pace: about ${n0(room)} by the show, a sell-out.` : `At this pace: about ${n0(guess.sold)} by the show.`),
        pays && h('p', { id: 'ts-pays' }, pays),
        room > 0 && last.sold > room && h('p', { class: 'warn' }, 'That is more than the room holds. Check the count, or the capacity in the deal.')),
      form,
      list.length > 1 && chart(list),
      h('details', { class: 'twirl ts-counts', open, ontoggle: e => { open = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'ts-counts' }, h('span', { class: 'twirl-name' }, 'Counts'), h('span', { class: 'tag' }, String(list.length))),
        h('div', { class: 'twirl-body' }, list.slice().reverse().map(r => h('div', { class: 'ts-row' }, h('span', null, fmtShort(r.date)), h('b', null, n0(r.sold)),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Delete the count on ${fmtShort(r.date)}`, title: 'Delete', onclick: () => drop(r) }, '🗑'))))),
      h('button', { type: 'button', class: 'btn ghost', id: 'ts-copy', onclick: () => copyText(promoterText(b, last, room)) }, 'Copy for the promoter'),
    ].filter(Boolean));
  };
  draw();
  ({ close } = sheet(TITLE, box, { onClose: () => off() }));
  off = subscribe(() => redrawIn(box, draw));
}
sheetTutorial(TITLE, [
  { title: 'Sold so far', text: 'Type the total sold up to today, not today’s sales alone, then Add. Adding again today replaces today’s count.', target: ['.ts-add'] },
  { title: 'How it is selling', text: 'How full the room is and, from the second day you add a count, about what the show will sell at this pace. A deal with a % shows what it pays at this count.', target: ['.ts-answer'] },
  { title: 'Counts', text: 'Every count, newest first, with a button to delete one.', target: ['.ts-counts'] },
  { title: 'Copy for the promoter', text: 'One line with the show, the count and its day. It says nothing about the deal.', target: ['#ts-copy'] },
]);
