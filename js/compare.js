// Compare offers (Bookings → More; docs/layout.md; docs/developers.md, The next thirty): two or three shows ahead side by
// side, holds and offers first, and what each leaves you at a number of tickets sold. The answer comes first, then where one
// overtakes the other. The sums are the settlement's own: dealPays at that door, less settle(b).costs. Nothing is stored.
import { h, sheet, empty, todayISO, fmtShort } from './util.js';
import { db, byId, subscribe, byDayPlay, lastDay } from './store.js';
import { dealPays, dealSummary, settle, incomeInvoice, venueOf, bookingTitle, actName, isLive, statusLabel, fmtMin } from './model.js';
import { mine, docCur, sameCur, curKey, sums, sumsText } from './money-currency.js';
import { isoOk, dateRange, daysBetween } from './bookings-kit.js';
import { costLines, redrawIn } from './blocks/budget.js';
import { editDeal } from './blocks/deal.js';
import { leg, legLine } from './legs.js';
import { hasGeo } from './map.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Compare offers', MOST = 100000; // tickets: past any room, so a wrong capacity never holds the page up
const num = v => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) ? 0 : n; };
const r2 = n => Math.round(n * 100) / 100;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const rows = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object');
const open = b => b.status === 'hold' || b.status === 'offer';
const AGREED = ['confirmed', 'advanced', 'done', 'settled'];

// The shows still to come: holds and offers first, each lot by date, the undated last.
const ahead = () => db.bookings.filter(b => b && b.kind === 'show' && isLive(b) && b.status !== 'done' && b.status !== 'settled' && (!isoOk(b.date) || lastDay(b) >= todayISO()))
  .sort((a, b) => open(b) - open(a) || isoOk(b.date) - isoOk(a.date) || (isoOk(a.date) ? byDayPlay(a, b) : 0));

/* ------------------------------- the sums ------------------------------- */
// One show: what it pays at n tickets (in cur), its costs (in yours), and what is missing before it can be compared.
function offer(b) {
  const deal = obj(b.deal), pct = ['door', 'versus', 'plus'].includes(deal.type) && num(deal.pct) > 0, price = num(deal.ticketPrice) > 0;
  const quote = b.quote && b.quote.status !== 'declined' && rows(b.quote.lines).length ? b.quote : null, inv = incomeInvoice(b), doc = inv || quote;
  const billed = doc && (!deal.type || !sameCur(docCur(doc), mine())) ? r2(rows(doc.lines).reduce((t, l) => t + num(l.qty) * num(l.price), 0)) : null;
  const cap = Math.min(MOST, Math.max(0, Math.floor(num(deal.capacity) || num(b.capacity) || num(venueOf(b).capacity))));
  const costs = r2(settle({ ...b, people: [], budget: costLines(b), settlement: { costs: rows(obj(b.settlement).costs) } }).costs);
  const cur = billed == null ? mine() : docCur(doc), at = n => (cap ? Math.min(n, cap) : n);
  const fee = n => (billed == null ? r2(dealPays(deal, at(n) * num(deal.ticketPrice))) : billed);
  return { b, cap, costs, cur, at, fee, crowd: billed == null && pct && price, missing: billed != null ? '' : !deal.type ? 'deal' : deal.type === 'door' && !price ? 'ticket price' : '',
    priceless: billed == null && pct && !price, left: n => sums().add(cur, fee(n)).add(mine(), -costs),
    words: billed == null ? dealSummary(deal) : `${sumsText(sums().add(cur, billed).list())} ${inv ? 'invoiced' : 'quoted'}` };
}
// The one currency they all count in, or null.
function oneCur(list) {
  const all = new Map(list.flatMap(o => [...(o.fee(0) || o.crowd ? [o.cur] : []), ...(o.costs ? [mine()] : [])]).map(c => [curKey(c), c]));
  return { cur: all.size > 1 ? null : [...all.values()][0] || mine(), names: [...all.values()].map(c => c.code || c.sym).sort() };
}
const net = (o, n) => r2(o.fee(n) - o.costs); // only once oneCur has said it is one currency
const best = (list, n) => { const s = list.map(o => ({ o, v: net(o, n) })).sort((a, b) => b.v - a.v); return s[0].v - s[1].v > 0.005 ? s[0].o : null; };
// Who is ahead from none sold to a full house: [{ who (null: level), from, to }].
function stretches(list, max) {
  const out = [];
  for (let n = 0; n <= max; n++) { const who = best(list, n), last = out[out.length - 1]; if (last && last.who === who) last.to = n; else out.push({ who, from: n, to: n }); }
  return out;
}

/* ------------------------------- words ------------------------------- */
// A short name for each: the venue, with its date, then its title too, when that is what tells them apart.
function named(list) {
  const day = b => (isoOk(b.date) ? ', ' + fmtShort(b.date) : ''), ways = [b => venueOf(b).name || bookingTitle(b), b => (venueOf(b).name || bookingTitle(b)) + day(b), b => bookingTitle(b) + day(b)];
  const way = ways.find(f => new Set(list.map(o => f(o.b))).size === list.length) || ways[2];
  return new Map(list.map(o => [o, way(o.b)]));
}
const both = l => (l.length > 2 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l.join(' and '));
function answerText(list, name, n) {
  const gap = list.find(o => o.missing);
  if (gap) return `Add a ${gap.missing} for ${name.get(gap)} to compare them`;
  const { cur, names } = oneCur(list);
  if (!cur) return `They’re in different currencies (${both(names)}), so there’s no single answer`;
  const crowd = list.some(o => o.crowd), spent = list.some(o => o.costs > 0), s = list.map(o => ({ o, v: net(o, n) })).sort((a, b) => b.v - a.v), lead = r2(s[0].v - s[1].v);
  const at = crowd ? (n ? `At ${n.toLocaleString()} sold, ` : 'With none sold, ') : '', end = crowd ? '' : ', however many come';
  if (!lead) return `${at}${both(s.filter(x => x.v === s[0].v).map(x => name.get(x.o)))} ${spent ? 'leave you' : 'pay'} the same${end}`;
  return `${at}${name.get(s[0].o)} ${spent ? 'leaves you' : 'pays'} ${sumsText(sums().add(cur, lead).list())} more${list.length > 2 ? ` than ${name.get(s[1].o)}, the next best` : ''}${end}`;
}
function evenText(list, name, max) {
  if (list.some(o => o.missing) || !list.some(o => o.crowd) || !oneCur(list).cur) return '';
  const all = stretches(list, max), f = n => n.toLocaleString();
  if (all.length === 1) return all[0].who ? `${name.get(all[0].who)} is ahead at any number sold.` : '';
  const when = ({ from, to }, i) => (!from ? (to ? `up to ${f(to)}` : 'with none') + (i ? '' : ' sold') : to === max ? `from ${f(from)}` : from === to ? `at ${f(from)}` : `from ${f(from)} to ${f(to)}`);
  return all.map((s, i) => `${s.who ? name.get(s.who) + (i ? '' : ' is ahead') : i ? 'level' : 'They’re level'} ${when(s, i)}`).join(', ') + '.';
}
// About how far: from the act's agreed show just before it, else from where you set off for Mileage (js/mileage.js).
function howFar(b) {
  if (!isoOk(b.date)) return null;
  const g = obj(obj(db.billing).mileage).geo, home = hasGeo(g) ? { geo: g } : null;
  const near = db.bookings.filter(x => x && x !== b && x.kind === 'show' && x.actId && x.actId === b.actId && AGREED.includes(x.status) && isoOk(x.date) && lastDay(x) < b.date && daysBetween(lastDay(x), b.date) <= (home ? 2 : 7)).sort(byDayPlay).pop();
  for (const [from, where] of [near && [near, venueOf(near).name || 'the show before'], home && [home, 'home']].filter(Boolean)) {
    const line = leg(from, b) && legLine(from, b); if (line) return [line, h('small', null, ` from ${where}`)];
  }
  return null;
}

/* ------------------------------- the sheet ------------------------------- */
export function openCompare() {
  let ids = [], touched = false, max = 0, off = () => {}, close = () => {};
  const book = async (id, preset) => { const m = await import('./pages/bookings.js'); close(); if (id) m.openBooking(id, { box: 'deal' }); else m.newBooking(preset); };
  const top = h('div', { class: 'cp-top' }), cards = h('div', { class: 'cp-cards' }), foot = h('div', { class: 'stack' });
  const box = h('input', { type: 'number', id: 'cp-sold', min: 0, step: 1, inputmode: 'numeric' }), slide = h('input', { type: 'range', id: 'cp-slide', min: 0, step: 1, 'aria-label': 'Tickets sold, slider' });
  const crowd = h('div', { class: 'field cp-sold' }, h('label', { for: 'cp-sold' }, 'Tickets sold'), slide, box);
  const body = h('div', { class: 'cp' });
  const sold = () => Math.min(MOST, Math.max(0, Math.floor(num(box.value))));
  box.addEventListener('input', () => { touched = true; slide.value = sold(); figures(); });
  slide.addEventListener('input', () => { touched = true; box.value = slide.value; figures(); });

  const choose = (list, i) => h('select', { 'data-fk': 'cp-pick-' + i, 'aria-label': `Show ${i + 1}`, onchange: e => { ids[i] = e.target.value; again(); } },
    [['Holds and offers', list.filter(open)], ['Agreed shows', list.filter(b => !open(b))]].filter(([, l]) => l.length).map(([label, l]) => h('optgroup', { label },
      l.map(b => h('option', { value: b.id, selected: ids[i] === b.id, disabled: ids[i] !== b.id && ids.includes(b.id) }, `${venueOf(b).name || bookingTitle(b)}${isoOk(b.date) ? `, ${fmtShort(b.date)}` : ''}`)))));

  // The answer and the cards, at the tickets in the box. Every card has the same rows, so they line up side by side.
  function figures() {
    const list = ahead(), offers = ids.map(id => offer(byId('bookings', id))), name = named(offers), n = sold(), even = evenText(offers, name, max);
    top.replaceChildren(h('p', { id: 'cp-answer', 'aria-live': 'polite' }, answerText(offers, name, n)), ...(even ? [h('p', { class: 'small muted', id: 'cp-even' }, even)] : []));
    const txt = s => sumsText(s.list()), acts = new Set(offers.map(o => o.b.actId || '')).size > 1, some = offers.some(o => o.crowd);
    const lines = [
      acts && ['Act', o => actName(o.b.actId)], ['Date', o => [dateRange(o.b, fmtShort), h('small', null, statusLabel(o.b.status))]],
      ['Deal', o => o.missing === 'deal' ? 'No deal yet' : [o.words, o.priceless && h('small', null, o.missing ? 'No ticket price yet' : 'No ticket price yet, so only the guarantee counts')]],
      some && ['Fee', o => !o.missing && [txt(sums().add(o.cur, o.fee(n))), o.crowd && o.cap > 0 && n > o.cap && h('small', null, `Full at ${o.cap.toLocaleString()}`)]],
      ['Costs', o => (o.costs ? txt(sums().add(mine(), -o.costs)) : 'none entered')], ['Left for you', o => !o.missing && txt(o.left(n)), 'strong'],
      ['How far', o => howFar(o.b)], ['Set', o => num(o.b.setLength) > 0 && fmtMin(o.b.setLength)],
    ].filter(Boolean).map(([k, f, cls]) => [k, offers.map(f), cls]).filter(([, v]) => v.some(Boolean));
    cards.replaceChildren(...offers.map((o, i) => h('section', { class: 'card cp-card', 'aria-label': name.get(o), style: `grid-row: span ${lines.length + 2}` }, choose(list, i),
      lines.map(([k, v, cls]) => h('div', { class: 'sh-line ' + (cls || '') }, h('span', null, k), h('b', null, v[i] || '—'))),
      o.missing ? h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'cp-deal-' + i, onclick: () => editDeal(byId('bookings', o.b.id)) }, o.missing === 'deal' ? '+ Add the deal' : 'Edit the deal')
        : h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'cp-open-' + i, onclick: () => book(o.b.id) }, 'Open the show'))));
  }
  const draw = () => {
    const list = ahead();
    ids = ids.filter(id => list.some(b => b.id === id));
    const first = list.find(b => b.id === ids[0]) || list[0];
    if (first && !ids.length) ids = [first.id];
    if (ids.length < 2) { const rest = list.filter(b => !ids.includes(b.id)), next = rest.find(b => open(b) && b.actId === first.actId) || rest[0]; if (next) ids.push(next.id); }
    if (ids.length < 2) return body.replaceChildren(empty('See what each of two offers would leave you, at the crowd you expect. It needs two shows still to come.', h('button', { type: 'button', class: 'btn primary', onclick: () => book('', { kind: 'show', status: 'offer' }) }, '+ Add a show')));
    const offers = ids.map(id => offer(byId('bookings', id))), split = offers.filter(o => o.crowd), rooms = offers.map(o => o.cap).filter(Boolean);
    max = split.some(o => !o.cap) || !rooms.length ? Math.max(500, ...rooms) : Math.max(...rooms);
    crowd.hidden = !split.length; slide.max = max;
    if (!touched) box.value = Math.round((rooms.length ? Math.min(...rooms) : 200) / 2);
    slide.value = sold();
    foot.replaceChildren(...[(ids.length > 2 || list.length > 2) && h('button', { type: 'button', class: 'btn ghost small', id: 'cp-third', onclick: () => { if (ids.length > 2) ids.pop(); else ids.push(list.find(b => !ids.includes(b.id)).id); again(); } }, ids.length > 2 ? 'Back to two' : '+ A third show'),
      h('p', { class: 'small muted' }, 'Fees less the costs entered so far. Merch isn’t counted.')].filter(Boolean));
    if (crowd.parentNode !== body) body.replaceChildren(top, crowd, cards, foot);
    figures();
  };
  const again = () => redrawIn(body, draw);
  draw();
  ({ close } = sheet(TITLE, body, { onClose: () => off() }));
  off = subscribe(again);
}
sheetTutorial(TITLE, [
  { title: 'Which leaves you more', text: 'The difference between them, and how many tickets it takes for one to overtake the other.', target: ['.cp-top'] },
  { title: 'Tickets sold', text: 'Set the crowd you expect. It shows when a deal pays a share of the door.', target: ['.cp-sold'] },
  { title: 'Side by side', text: 'Tap a show’s name to pick another. Holds and offers come first.', target: ['.cp-cards'] },
]);
