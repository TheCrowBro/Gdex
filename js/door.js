// Door mode (docs/layout.md; docs/developers.md, The thirty): a show's guest list for whoever stands at the door. The search
// first, how many are in and still to come, then big rows: a tap ticks a guest in, a tap again undoes it. Their plus-ones
// are counted in with them; − and + put right how many really came (guest.inPlus). It shows names, plus-ones and each
// guest's own note, never the booking's notes or money. The screen stays on while it is open.
//
// Who is in sinks under "In": when the next guest is tapped, when the search changes, or after a few seconds. The row just
// tapped stays under the finger until then, so its − and + are at hand and a second tap undoes the first.
import { h, sheet } from './util.js';
import { byId, update, subscribe } from './store.js';
import { gateWork } from './licence-state.js';
import { sheetTutorial } from './tour.js';
import { keepAwake, letSleep } from './tools-ui.js';
import { listOf, plusOf, cameOf, nameOf, sorted, tickGuest, guestCounts } from './blocks/guests.js';

const TITLE = 'Door', SINK = 4000, SETTLE = 300;
const plain = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const noteOf = g => (typeof g.note === 'string' ? g.note.trim() : '');

// Changes one guest. False when the licence refused it (it has said so) or the show is gone.
function change(id, gid, fn) {
  if (!byId('bookings', id)) return false;
  return update(d => {
    const b = d.bookings.find(r => r.id === id);
    b.guestList = listOf(b).map(g => (g.id === gid ? fn(g) : g)); b.updatedAt = Date.now();
  });
}

export function openDoor(id) { gateWork(() => openDoorNow(id)); }

function openDoorNow(id) {
  if (!byId('bookings', id)) return;
  const rows = new Map(); // guest id → its row, kept so a tick redraws one row and not 300
  const place = new Map(); // guest id → is it drawn under "In"
  let held = null, timer = 0, quiet = 0, order = '';
  const find = h('input', { id: 'dr-find', type: 'search', class: 'search', placeholder: 'Find a name', 'aria-label': 'Find a guest', autocomplete: 'off', enterKeyHint: 'search',
    oninput: () => { settle(); body().scrollTop = 0; quiet = 0; }, onfocus: e => e.target.select() }); // the next name types over the last
  const count = h('p', { class: 'dr-count', role: 'status' });
  const inHead = h('h3', { class: 'dr-in-head' }, 'In');
  const none = h('p', { class: 'muted dr-none' });
  const list = h('div', { class: 'dr-list' });
  const { el, close } = sheet(TITLE, h('div', { class: 'dr' }, h('div', { class: 'dr-top' }, find, count), list), {
    onClose: () => { clearTimeout(timer); off(); document.removeEventListener('visibilitychange', back); letSleep(); } });
  el.classList.add('dr-sheet');
  const body = () => el.querySelector('.sheet-body');

  const tap = (g0, e) => {
    if (e.detail && performance.now() < quiet) return; // the second tap of a double tap, or a tap as the rows move
    quiet = performance.now() + SETTLE;
    const g = listOf(byId('bookings', id)).find(r => r.id === g0.id); if (!g) return;
    held = g.id;
    if (change(id, g.id, r => tickGuest(r, !g.in))) sinkSoon(); else held = null;
  };
  const step = (g0, by) => {
    const g = listOf(byId('bookings', id)).find(r => r.id === g0.id); if (!g) return;
    const n = cameOf(g) + by; if (n < 0 || n > plusOf(g)) return;
    held = g.id;
    if (change(id, g.id, r => ({ ...r, inPlus: n }))) sinkSoon(); else held = null;
  };
  function drawRow(g) {
    const name = nameOf(g), plus = plusOf(g), came = cameOf(g), note = noteOf(g), key = JSON.stringify([name, plus, came, note, !!g.in]);
    let r = rows.get(g.id);
    if (r && r.key === key) return r;
    if (!r) {
      const mark = h('span', { class: 'dr-mark', 'aria-hidden': 'true' }), text = h('span', { class: 'dr-text' });
      const btn = h('button', { type: 'button', class: 'dr-tick', onclick: e => tap(g, e) }, mark, text);
      r = { btn, mark, text, el: h('div', { class: 'dr-row' }, btn), steps: null }; rows.set(g.id, r);
    }
    r.key = key; r.find = plain(`${name} ${note}`);
    r.el.classList.toggle('in', !!g.in);
    r.btn.setAttribute('aria-pressed', String(!!g.in));
    r.btn.setAttribute('aria-label', `${name}, ${plus ? `plus ${plus}, ` : ''}${note ? note + ', ' : ''}${g.in ? 'in' : 'to come'}`);
    r.mark.textContent = g.in ? '✓' : '';
    r.text.replaceChildren(...[h('strong', { class: 'dr-name' }, name), plus > 0 && !g.in && h('span', { class: 'pill' }, `+${plus}`), note && h('span', { class: 'small muted dr-note' }, note)].filter(Boolean));
    if (g.in && plus) {
      if (!r.steps) {
        const b = (t, by) => h('button', { type: 'button', class: 'icon-btn', onclick: () => step(g, by) }, t);
        r.less = b('−', -1); r.more = b('+', 1); r.n = h('span', { class: 'dr-n' });
        r.steps = h('div', { class: 'stepper dr-plus', role: 'group' }, r.less, r.n, r.more);
      }
      r.steps.setAttribute('aria-label', `Plus-ones here with ${name}`);
      r.less.setAttribute('aria-label', `One fewer with ${name}`); r.more.setAttribute('aria-label', `One more with ${name}`);
      r.less.setAttribute('aria-disabled', String(came <= 0)); r.more.setAttribute('aria-disabled', String(came >= plus));
      r.n.textContent = `+${came} of ${plus}`;
      if (!r.steps.isConnected) r.el.append(r.steps);
    } else if (r.steps) r.steps.remove();
    return r;
  }

  function draw() {
    const b = byId('bookings', id); if (!b) return close();
    const all = sorted(listOf(b)), c = guestCounts(b), q = plain(find.value).trim();
    const said = !c.names ? 'No guests yet' : c.in >= c.heads ? `Everyone’s in · ${c.heads}` : `${c.in} in · ${c.heads - c.in} to come`;
    if (count.textContent !== said) count.textContent = said;
    for (const g of all) { drawRow(g); if (g.id !== held || !place.has(g.id)) place.set(g.id, !!g.in); }
    const shown = q ? all.filter(g => rows.get(g.id).find.includes(q)) : all;
    const up = shown.filter(g => !place.get(g.id)), down = shown.filter(g => place.get(g.id));
    const now = [q && !shown.length ? 'none' + q : '', ...up.map(g => g.id), '|', ...down.map(g => g.id)].join();
    if (now === order) return;
    order = now;
    none.textContent = `No one called “${find.value.trim()}” on the list.`;
    // The row just tapped (or the first one in view) stays where it is on the screen while the others move.
    const box = body(), focus = list.contains(document.activeElement) ? document.activeElement : null;
    const top = box.getBoundingClientRect().top + list.previousElementSibling.offsetHeight;
    const still = held ? rows.get(held).el : up.map(g => rows.get(g.id).el).find(x => x.isConnected && x.getBoundingClientRect().top >= top);
    const y = still && still.isConnected ? still.getBoundingClientRect().top : null;
    list.replaceChildren(...up.map(g => rows.get(g.id).el), ...(down.length ? [inHead, ...down.map(g => rows.get(g.id).el)] : []), ...(q && !shown.length ? [none] : []));
    if (y != null && still.isConnected) {
      box.scrollTop += still.getBoundingClientRect().top - y;
      if (Math.abs(still.getBoundingClientRect().top - y) > 1) quiet = performance.now() + SETTLE;
    }
    if (focus && focus.isConnected) focus.focus({ preventScroll: true });
  }
  const settle = () => { clearTimeout(timer); held = null; draw(); };
  // Not from under a keyboard's focus: then it waits for the next tick.
  const sinkSoon = () => { clearTimeout(timer); timer = setTimeout(() => { if (!list.querySelector(':focus-visible')) settle(); }, SINK); };
  const back = () => { if (document.visibilityState === 'visible') keepAwake(); }; // the browser lets the lock go while out of sight
  const off = subscribe(draw);
  document.addEventListener('visibilitychange', back);
  keepAwake();
  draw();
}

sheetTutorial(TITLE, [
  { title: 'Tick them in', text: 'Tap a name as they arrive. Tap again to undo. Those who are in move to the bottom.', target: ['.dr-row', '.dr-count'] },
  { title: 'Find a name', text: 'Type part of a name, or a note such as press.', target: ['#dr-find'] },
  { title: 'Plus-ones', text: 'They count as in with their guest. If fewer came, tap −, then + when the others arrive.', target: ['.dr-plus', '.dr-count'] },
]);
