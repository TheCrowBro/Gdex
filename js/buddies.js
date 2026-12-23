// Gig buddies (docs/developers.md, The next thirty, 29; docs/layout.md): who you went to a gig with, and what each still owes
// you for the tickets. booking.buddies: [{ id, personId, name, owes, paid, currency, code, country }]: a buddy is picked from
// People or typed; owes is in the currency it was split in (none stored: yours) and stays after Paid is ticked. Opened from
// Acts → ⋯ More for all of them, and from a gig's Tickets box (js/blocks/tickets.js) for that gig. Different currencies are
// never added together (js/money-currency.js).
import { h, sheet, closeSheets, empty, toast, todayISO, parseISO, ymd, fmtShort, daysUntil, uid } from './util.js';
import { db, byId, update, subscribe } from './store.js';
import { bookingTitle, venueOf, actShowsOn, fmtMoney } from './model.js';
import { docCur, docFields, mineFields, mine, sameCur, sums, sumText, sumsText, currencySelect, picked } from './money-currency.js';
import { comboBox, boxKey } from './combo.js';
import { openForm } from './form.js';
import { redrawIn } from './blocks/budget.js';
import { moneyShown } from './roles.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Gig buddies', ONE = 'Who’s with you', PICK = 'Pick a gig', SPLIT = 'Split the tickets';
const SHORT = 5; // rows before "Show all"
const text = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const r2 = n => Math.round(n * 100) / 100;
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const day = iso => (iso.slice(0, 4) === todayISO().slice(0, 4) ? fmtShort(iso) : parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
const names = list => (list.length > 3 ? `${list.slice(0, 2).join(', ')} and ${list.length - 2} more` : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] || '');
const gigs = () => db.bookings.filter(b => b && b.kind === 'show' && isDay(b.date));
const whenWhere = b => [isDay(b.date) && day(b.date), venueOf(b).name].filter(Boolean).join(' · ');

/* ------------------------------- what is stored ------------------------------- */
// A gig's buddies, whatever a backup holds: a name, an id of their own, what they owe (0: nothing) and whether it is paid.
export function buddiesOf(b) {
  const used = new Set();
  return (b && Array.isArray(b.buddies) ? b.buddies : []).map((x, i) => {
    if (!x || typeof x !== 'object') return null;
    const p = byId('people', x.personId), name = text(p ? p.name : '') || text(x.name); if (!name) return null;
    const id = typeof x.id === 'string' && x.id && !used.has(x.id) ? x.id : 'b' + i, owes = Number(x.owes); used.add(id);
    return { ...x, id, personId: p ? p.id : '', name, owes: owes > 0 && Number.isFinite(owes) ? r2(owes) : 0, paid: x.paid === true };
  }).filter(Boolean);
}
const owing = x => x.owes > 0 && !x.paid;
const total = list => list.reduce((t, x) => t.add(docCur(x), x.owes), sums());
const sumOf = list => sumsText(total(list).list(), ' and ');
const amount = x => sumOf([x]);
const linesOf = e => { const l = total(e.on.map(([, x]) => x)).list(); return l.length > 1 ? l.map(sumText) : [sumsText(l)]; }; // one line for each currency
// The same buddy from gig to gig: the person, or a typed name (a name only one of People has is that person).
function whoIs(x) {
  if (x.personId) return x.personId;
  const same = db.people.filter(p => p && boxKey(p.name) === boxKey(x.name));
  return same.length === 1 ? same[0].id : 'name:' + boxKey(x.name);
}
// fn gets the gig's buddies and gives them back changed. False when nothing was saved.
const change = (id, fn) => update(d => { const b = d.bookings.find(x => x.id === id); if (!b) return; b.buddies = fn(buddiesOf(b)); b.updatedAt = Date.now(); });

/* ------------------------------- the one line ------------------------------- */
// "With Sam and Jo", or '' (a gig in a list; a time seen on an act's card).
export const withWho = b => { const l = buddiesOf(b); return l.length ? `With ${names(l.map(x => x.name))}` : ''; };
// "Jo owes £25", "You’re owed £50", or ''.
const owedLine = list => { const l = list.filter(owing); return !l.length ? '' : l.length === 1 ? `${l[0].name} owes ${amount(l[0])}` : `You’re owed ${sumOf(l)}`; };
// The line in a gig's Tickets box: it opens the gig's own sheet.
export const buddyLine = b => h('button', { type: 'button', class: 'tr-line bd-line', id: 'bd-line', 'data-fk': 'bd-line', onclick: () => openBuddies(b) },
  [withWho(b), owedLine(buddiesOf(b))].filter(Boolean).join(' · ') || (b.date && b.date < todayISO() ? 'Who went with you?' : 'Who’s coming?'));
// Who a time seen was with: its own gig's, else the act's only show that day.
export function seenWith(a, s) {
  const on = actShowsOn(a.id, s.date), b = byId('bookings', s.bookingId) || (on.length === 1 ? on[0] : null);
  return withWho(b);
}

const setPaid = (id, x, on) => { const done = change(id, l => l.map(y => (y.id === x.id ? { ...y, paid: on } : y))); if (done !== false && on) toast(`${x.name} has paid ${amount(x)}`); return done; };
const paidBox = (b, x, label, redraw) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: x.paid, 'data-fk': `bd-p-${b.id}-${x.id}`, 'aria-label': `${x.name} has paid ${amount(x)}`, onchange: e => { if (setPaid(b.id, x, e.target.checked) === false) redraw(); } }), h('span', null, label));

/* ------------------------------- one gig ------------------------------- */
// People, and the names typed before that are nobody's in People.
function known() {
  const list = db.people.filter(p => p && text(p.name)).map(p => ({ id: p.id, name: text(p.name) })), had = new Set(list.map(x => boxKey(x.name)));
  for (const x of gigs().flatMap(buddiesOf)) if (!x.personId && !had.has(boxKey(x.name))) { had.add(boxKey(x.name)); list.push({ id: whoIs(x), name: x.name, sub: 'From another gig' }); }
  return list.sort((a, b) => a.name.localeCompare(b.name));
}
function openGig(id, { link = false } = {}) {
  if (!byId('bookings', id)) return;
  const head = h('div', { class: 'ws' }), list = h('div', { class: 'ws' }), tools = h('div', { class: 'actions' });
  let off = () => {}, close = () => {}, box = null;
  const slot = h('div', { class: 'bd-box' }), fresh = () => { box = comboBox({ id: 'bd-name', key: 'buddy', items: known, words: { many: 'people', fresh: 'A new name. It’s kept with this gig.' }, placeholder: 'Type a name' }); slot.replaceChildren(box.node); };
  const add = e => {
    e.preventDefault();
    const name = box.text(), p = byId('people', box.id()), again = () => box.input.focus({ preventScroll: true });
    if (!name || box.input.dataset.tied) return again();
    const x = { id: uid(), personId: p ? p.id : '', name: p ? text(p.name) : name, owes: 0, paid: false };
    if (buddiesOf(byId('bookings', id)).some(y => whoIs(y) === whoIs(x))) { toast(`${x.name} is already on this gig`); return again(); }
    if (change(id, l => [...l, x]) === false) return;
    fresh(); again();
  };
  const form = h('form', { class: 'field', id: 'bd-add', onsubmit: add }, h('label', { for: 'bd-name' }, 'Name'), h('div', { class: 'bd-add' }, slot, h('button', { type: 'submit', class: 'btn primary' }, 'Add')));
  const drop = x => { if (owing(x) && !confirm(`Take ${x.name} off this gig? What they owe (${amount(x)}) goes too.`)) return; change(id, l => l.filter(y => y.id !== x.id)); };
  const draw = () => {
    const b = byId('bookings', id); if (!b) return close();
    const all = buddiesOf(b), split = all.some(x => x.owes > 0), left = all.filter(owing);
    head.replaceChildren(...[h('div', { class: 'ws-sum' }, h('strong', null, bookingTitle(b)), h('span', { class: 'muted small' }, isDay(b.date) ? day(b.date) : 'No date yet')),
      split && h('p', { class: 'aw-answer', role: 'status' }, left.length ? `${left.length === 1 ? `${left[0].name} owes you` : 'You’re owed'} ${sumOf(left)}` : 'Everyone has paid you back'),
      !all.length && h('p', { class: 'muted' }, 'Add who you’re going with, or who came. Then split what the tickets cost.')].filter(Boolean));
    list.replaceChildren(...(all.length ? [h('ul', { class: 'bd-list', 'aria-label': 'Who’s with you' }, all.map(x => h('li', null, h('span', { class: 'bd-who' }, h('strong', null, x.name), x.owes > 0 && h('span', { class: 'muted small' }, x.paid ? amount(x) : `Owes ${amount(x)}`)),
      x.owes > 0 && paidBox(b, x, 'Paid', again), h('button', { type: 'button', class: 'icon-btn', 'data-fk': 'bd-x-' + x.id, 'aria-label': `Take ${x.name} off this gig`, onclick: () => drop(x) }, '✕'))))] : []));
    tools.replaceChildren(...[all.length > 0 && h('button', { type: 'button', class: 'btn ghost small', id: 'bd-split', 'data-fk': 'bd-split', onclick: () => splitForm(id) }, split ? 'Change the split' : SPLIT),
      link && h('button', { type: 'button', class: 'btn ghost small', id: 'bd-open', onclick: async () => { const m = await import('./pages/bookings.js'); closeSheets(); m.openBooking(id); } }, 'Open the gig')].filter(Boolean));
    tools.hidden = !tools.children.length;
  };
  const body = h('div', { class: 'ws bd' }, head, list, form, tools), again = () => redrawIn(body, draw);
  fresh(); draw();
  ({ close } = sheet(ONE, body, { onClose: () => off() }));
  off = subscribe(again);
}

// Splitting: the total shared evenly between you and them, or an amount typed for each under Different amounts.
function splitForm(id) {
  const all = buddiesOf(byId('bookings', id)), had = all.find(x => x.owes > 0), cur = had ? docCur(had) : mine(), inputs = new Map();
  let sel = null, typed = false;
  const now = () => picked(sel) || cur;
  // What each owes of a total: whole numbers in a currency that has no smaller coin.
  const share = v => { let whole = false; try { whole = new Intl.NumberFormat('en', { style: 'currency', currency: now().code }).resolvedOptions().maximumFractionDigits === 0; } catch { /* a symbol of its own */ } const n = v / (all.length + 1); return whole ? Math.round(n) : r2(n); };
  openForm({
    title: SPLIT, values: {},
    fields: [{ key: 'total', label: 'All the tickets cost', type: 'number', min: 0, step: 'any', placeholder: 'What you paid' }, { key: 'currency', label: 'Currency', type: 'select', options: [['keep', '']] }],
    onReady: form => {
      sel = currencySelect(cur, { sel: form.querySelector('[data-key=currency]'), prefer: [mine().country], suggest: [mine().country] });
      const all$ = form.querySelector('[data-key=total]'), say = h('p', { class: 'aw-answer', id: 'bd-each', role: 'status' });
      const sync = () => {
        const v = Number(all$.value), each = share(v), vals = [...inputs.values()].map(i => Number(i.value) || 0);
        say.textContent = typed ? `They pay ${fmtMoney(vals.reduce((t, n) => t + n, 0), now().sym)} in all` : v > 0 ? `${fmtMoney(each, now().sym)} each for ${names(['you', ...all.map(x => x.name)])}` : 'Type the total to share it evenly.';
      };
      const even = () => { const v = Number(all$.value); if (!(v > 0)) return sync(); typed = false; for (const i of inputs.values()) i.value = share(v); sync(); };
      const rows = all.map(x => { const i = h('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', id: 'bd-a-' + x.id, value: x.owes || '', oninput: () => { typed = true; sync(); } }); inputs.set(x.id, i); return h('div', { class: 'field' }, h('label', { for: i.id }, `${x.name} owes`), i); });
      typed = !!had;
      all$.addEventListener('input', even); sel.addEventListener('change', () => (typed ? sync() : even()));
      form.querySelector('.form-actions').before(say, h('details', { class: 'twirl bd-amounts', open: !!had }, h('summary', null, h('span', { class: 'twirl-name' }, 'Different amounts')), h('div', { class: 'twirl-body' }, rows)));
      sync();
    },
    onSave: () => {
      const c = picked(sel), money = c ? docFields(c) : had ? { currency: had.currency, code: had.code, country: had.country } : mineFields();
      change(id, l => l.map(x => {
        const i = inputs.get(x.id); if (!i) return x; // added on another device meanwhile
        const v = Number(i.value), owes = v > 0 && Number.isFinite(v) ? r2(v) : 0;
        return { ...x, ...money, owes, paid: x.paid && owes === x.owes && sameCur(docCur({ ...x, ...money }), docCur(x)) }; // another amount is not the one they paid
      }));
    },
  });
}

/* ------------------------------- picking a gig ------------------------------- */
// The gigs with nobody on them yet, the nearest to today first. A role with money leaves out holds and offers.
function pickGig() {
  const free = gigs().filter(b => b.status !== 'cancelled' && b.went !== 'no' && !(moneyShown() && ['hold', 'offer'].includes(b.status)) && !buddiesOf(b).length)
    .sort((a, b) => Math.abs(daysUntil(a.date)) - Math.abs(daysUntil(b.date)) || b.date.localeCompare(a.date));
  const box = h('div', { class: 'ws' }); let close = () => {};
  const newGig = main => h('button', { type: 'button', class: main ? 'btn primary' : 'btn ghost small', id: 'bd-new', onclick: async () => { const m = await import('./pages/bookings.js'); closeSheets(); m.newBooking({ kind: 'show' }); } }, '+ Add a gig');
  const draw = every => box.replaceChildren(...(!free.length ? [empty(gigs().length ? 'Every gig on your calendar has someone with you.' : 'Put a gig on your calendar first, then add who you’re going with.', newGig(true))] : [
    h('div', { class: 'list' }, (every ? free : free.slice(0, SHORT)).map(b => h('button', { type: 'button', class: 'card tap ws-row', 'data-id': b.id, onclick: () => { close(); openGig(b.id, { link: true }); } }, h('strong', null, bookingTitle(b)), h('span', { class: 'muted small' }, whenWhere(b))))),
    !every && free.length > SHORT && h('button', { type: 'button', class: 'btn ghost small', id: 'bd-pick-all', onclick: () => { draw(true); box.querySelectorAll('.ws-row')[SHORT].focus({ preventScroll: true }); } }, `Show all (${free.length})`), newGig(false)].filter(Boolean)));
  draw(false);
  ({ close } = sheet(PICK, box));
}

/* ------------------------------- all of them ------------------------------- */
// The one seen the most gigs with: "Seen 6 gigs with Sam". A gig is a day at a place; one to come or not gone to is not counted.
function mostOf(list) {
  const by = new Map(), today = todayISO();
  for (const b of list) if (b.date <= today && b.status !== 'cancelled' && b.went !== 'no') for (const x of buddiesOf(b)) { const k = whoIs(x), e = by.get(k) || { name: x.name, on: new Set() }; e.on.add(`${b.date}|${boxKey(venueOf(b).name)}`); by.set(k, e); }
  const top = [...by.values()].sort((a, b) => b.on.size - a.on.size)[0];
  return top && top.on.size > 1 ? `Seen ${top.on.size} gigs with ${top.name}` : '';
}

export function openBuddies(ctx) {
  if (ctx && ctx.kind === 'show' && ctx.id) return openGig(ctx.id);
  const box = h('div', { class: 'ws bd' }), open = new Set(), full = new Set();
  const more = (id, n) => n > SHORT && !full.has(id) && h('button', { type: 'button', class: 'btn ghost small', id: 'bd-all-' + id, onclick: () => { full.add(id); again(); } }, `Show all (${n})`);
  const few = (id, list) => (full.has(id) ? list : list.slice(0, SHORT));
  const start = () => h('button', { type: 'button', class: 'btn primary', id: 'bd-pick', 'data-fk': 'bd-pick', onclick: pickGig }, PICK);
  const draw = () => {
    const list = gigs().filter(b => buddiesOf(b).length).sort((a, b) => b.date.localeCompare(a.date)), by = new Map();
    if (!list.length) return box.replaceChildren(empty('Keep who you go to gigs with, and who owes you for a ticket.', start()));
    let split = false;
    for (const b of list) for (const x of buddiesOf(b)) { if (x.owes > 0) split = true; if (!owing(x)) continue; const k = whoIs(x), e = by.get(k) || { k, name: x.name, on: [] }; e.on.push([b, x]); by.set(k, e); }
    const owed = [...by.values()].sort((a, b) => b.on.length - a.on.length || a.name.localeCompare(b.name)), together = list.filter(b => b.status !== 'cancelled'), most = mostOf(list), sum = l => sumOf(l.flatMap(e => e.on.map(([, x]) => x)));
    const answer = owed.length ? `${owed.length === 1 ? `${owed[0].name} owes you` : 'You’re owed'} ${sum(owed)}` : split ? 'Everyone has paid you back' : most;
    const owes = e => h('details', { class: 'twirl', open: open.has(e.k), ontoggle: ev => { if (ev.target.open) open.add(e.k); else open.delete(e.k); } },
      h('summary', { 'data-fk': 'bd-o-' + e.k }, h('span', null, h('span', { class: 'twirl-name' }, e.name), h('span', { class: 'twirl-sub' }, e.on.length === 1 ? `${bookingTitle(e.on[0][0])}, ${day(e.on[0][0].date)}` : `${e.on.length} gigs`)), h('b', null, linesOf(e).map(v => h('span', { class: 'mn-cur-line' }, v)))),
      h('div', { class: 'twirl-body' }, e.on.map(([b, x]) => paidBox(b, x, e.on.length === 1 ? `Paid ${amount(x)}` : `Paid ${amount(x)} for ${bookingTitle(b)}, ${day(b.date)}`, again))));
    box.replaceChildren(...[
      h('div', { class: 'aw-head' }, h('div', { class: 'ws-sum' }, answer && h('p', { class: 'aw-answer', role: 'status' }, answer), most && most !== answer && h('p', { class: 'muted small', id: 'bd-most' }, most)), start()),
      owed.length > 0 && h('section', { class: 'ws bd-owed', 'aria-label': 'Who owes you' }, few('owed', owed).map(owes), more('owed', owed.length)),
      together.length > 0 && h('section', { class: 'ws bd-gigs' }, h('h3', null, 'Gigs together'), h('div', { class: 'list' }, few('gigs', together).map(b => h('button', { type: 'button', class: 'card tap ws-row', 'data-id': b.id, 'data-fk': 'bd-g-' + b.id, onclick: () => openGig(b.id, { link: true }) },
        h('strong', null, bookingTitle(b)), h('span', { class: 'muted small' }, day(b.date)), h('span', null, withWho(b))))), more('gigs', together.length)),
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  let off = () => {};
  sheet(TITLE, box, { onClose: () => off() });
  off = subscribe(again);
}

sheetTutorial(TITLE, [
  { title: 'Who owes you', text: 'What’s still owed for tickets. Tap a name to tick what they’ve paid.', target: ['.bd-owed', '.bd .aw-head', '.bd .empty'] },
  { title: PICK, text: 'Choose a gig, add who you went with, and split the tickets if you paid.', target: ['#bd-pick'] },
  { title: 'Gigs together', text: 'The latest first. Tap one to change who came or what they owe.', target: ['.bd-gigs'] },
]);
sheetTutorial(ONE, [
  { title: 'Add a name', text: 'Pick someone from People, or type any name.', target: ['#bd-add'] },
  { title: SPLIT, text: 'Share the cost evenly, or type an amount for each. Tick Paid when it’s settled.', target: ['#bd-split', '#bd-add'] },
]);
sheetTutorial(PICK, [{ title: PICK, text: 'Your gigs with nobody on them yet, the nearest to today first.', target: ['.sheet .list', '.sheet .empty'] }]);
sheetTutorial(SPLIT, [
  { title: 'Evenly', text: 'Type what all the tickets cost. You count as one of the group.', target: ['.sheet [data-key=total]'] },
  { title: 'Different amounts', text: 'Open this to type what each person owes. If someone had paid and their amount changes, tick Paid again.', target: ['.bd-amounts'] },
]);
