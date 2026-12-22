// Load-out (docs/layout.md; docs/developers.md, The thirty: 13): the booking's gear as big ticks, loaded in and loaded
// out again, from a booking's ⋯ More. booking.loadout { out: { gearId: true }, back: { gearId: true } }: out is ticked at
// load in (the gear that went out to the show), back at load out. Load out lists what was ticked in, or everything when
// nothing was. The day after, one line above the booking's card says what was not ticked back in.
import { h, sheet, todayISO, parseISO, ymd } from './util.js';
import { haptic } from './a11y.js';
import { byId, patch, usedQty, lastDay, subscribe } from './store.js';
import { GEAR_CATS, bookingTitle, isLive, showOver } from './model.js';
import { isoOk } from './bookings-kit.js';
import { plusItems, runPlus, dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Load-out';
const nameOf = g => String(g.name || '').trim() || 'Unnamed item';
const items = n => `${n} item${n === 1 ? '' : 's'}`;
const catOf = g => String(g.category || '').trim() || 'Other';
const catRank = c => { const i = GEAR_CATS.indexOf(c); return i < 0 ? GEAR_CATS.length - 1.5 : i; }; // one of your own sits just before Other
const gearOf = b => [...new Set(Array.isArray(b.gear) ? b.gear : [])].map(id => byId('gear', id)).filter(Boolean)
  .sort((x, y) => catRank(catOf(x)) - catRank(catOf(y)) || catOf(x).localeCompare(catOf(y)) || nameOf(x).localeCompare(nameOf(y)));
// The ticks of one side, read safely: { gearId: true }.
const ticks = (b, side) => { const t = b.loadout && typeof b.loadout === 'object' ? b.loadout[side] : null; return t && typeof t === 'object' ? Object.fromEntries(Object.entries(t).filter(e => e[1] === true)) : {}; };

// What a side lists: { list, left (not ticked yet), done, skipped (load out: on the booking, but not ticked in) }.
export function loadSide(b, side) {
  const all = gearOf(b), out = ticks(b, 'out'), went = side === 'back' ? all.filter(g => out[g.id]) : [], list = went.length ? went : all, on = ticks(b, side);
  return { list, left: list.filter(g => !on[g.id]), done: list.filter(g => on[g.id]), skipped: went.length ? all.filter(g => !out[g.id]) : [] };
}
// The side to open on: load out once the show is over or its day has gone, everything is loaded in, or it has begun.
const sideNow = b => (showOver(b) || (isoOk(b.date) && lastDay(b) < todayISO()) || loadSide(b, 'back').done.length || !loadSide(b, 'out').left.length ? 'back' : 'out');

// "2 items not ticked back in" above the booking's card (js/pages/bookings.js), the day after its last day only, and
// only when somebody ticked something. Else null. A role without the tool has no line.
export function loadoutLine(b) {
  if (!isLive(b) || !isoOk(b.date) || !b.loadout || !plusItems('booking', b).some(x => x.id === 'px-loadout')) return null;
  const d = parseISO(lastDay(b)); d.setDate(d.getDate() + 1);
  if (ymd(d) !== todayISO()) return null;
  const { left, done } = loadSide(b, 'back');
  if (!left.length || !(done.length || loadSide(b, 'out').done.length)) return null;
  const line = dueLine(`${items(left.length)} not ticked back in`, () => runPlus('px-loadout', byId('bookings', b.id) || b), 'bk-loadout-due');
  line.dataset.fk = 'bk-loadout-due';
  return line;
}

function save(id, side, change) {
  const b = byId('bookings', id); if (!b) return false;
  const t = { out: ticks(b, 'out'), back: ticks(b, 'back') };
  t[side] = Object.fromEntries(Object.entries({ ...t[side], ...change }).filter(e => e[1]));
  return !!patch('bookings', id, { loadout: Object.keys(t.out).length || Object.keys(t.back).length ? t : undefined });
}

export function openLoadout(booking) {
  const id = booking && booking.id, now = () => byId('bookings', id);
  if (!now()) return;
  let side = sideNow(now()), off = () => {};
  const seg = [['out', 'Load in'], ['back', 'Load out']].map(([v, label]) => h('button', { type: 'button', 'data-side': v, onclick: () => { side = v; draw(); } }, label));
  const count = h('p', { class: 'lo-count', role: 'status' }), rows = h('div', { class: 'lo-rows' }), foot = h('div', { class: 'lo-foot' });
  const all = h('button', { type: 'button', class: 'btn primary', id: 'lo-all', onclick: () => {
    const { left } = loadSide(now(), side); if (!left.length) return;
    if (!confirm(`Tick ${left.length === 1 ? nameOf(left[0]) : `the other ${left.length}`} as loaded?`)) return;
    if (!save(id, side, Object.fromEntries(left.map(g => [g.id, true])))) return;
    haptic();
    seg.find(x => x.dataset.side === side).focus({ preventScroll: true });
  } }, 'All loaded');
  const row = (g, on) => { const n = usedQty(now(), g.id);
    return h('label', { class: 'check lo-item' + (on ? ' on' : '') },
      h('input', { type: 'checkbox', checked: on, 'data-gear': g.id, onchange: e => { if (save(id, side, { [g.id]: e.target.checked })) haptic(); else draw(); } }), // refused: the tick goes back
      h('span', null, nameOf(g), n > 1 && h('b', null, ` ×${n}`))); };
  // Drawn again on every change, with the focus on the same tick; nothing moves under the thumb.
  function draw() {
    const b = now(); if (!b) return close();
    const { list, left, skipped } = loadSide(b, side), at = document.activeElement && rows.contains(document.activeElement) ? document.activeElement.dataset.gear : '';
    seg.forEach(x => { const on = x.dataset.side === side; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    const said = !list.length ? 'No gear on this booking. Add it in Line-up & gear.' : left.length ? `${left.length} still to load` : side === 'out' ? '✓ Everything is loaded in' : '✓ Everything is back in the van';
    if (count.textContent !== said) count.textContent = said;
    const cats = [...new Set(list.map(catOf))];
    rows.replaceChildren(...cats.map(c => h('section', null, h('h3', null, c), list.filter(g => catOf(g) === c).map(g => row(g, !left.includes(g))))),
      ...(side === 'back' && skipped.length ? [h('p', { class: 'muted small', id: 'lo-skipped' }, `Not ticked at load in: ${skipped.length > 3 ? `${skipped.slice(0, 2).map(nameOf).join(', ')} and ${skipped.length - 2} more` : skipped.map(nameOf).join(', ')}`)] : []));
    foot.hidden = !left.length;
    if (at) rows.querySelector(`[data-gear="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
  }
  foot.append(all);
  const { close } = sheet(TITLE, h('div', { class: 'lo' }, h('p', { class: 'muted small lo-of' }, bookingTitle(now())), count, h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Which way' }, seg), rows, foot), { onClose: () => off() });
  draw();
  off = subscribe(draw);
}

sheetTutorial(TITLE, [
  { title: 'Load in, load out', text: 'Tick the gear as it goes in, then again as it goes back in the van. Load out lists what you ticked in.', target: ['.lo .seg'] },
  { title: 'Ticks', text: 'Tap anywhere on a row. The number still to load is at the top.', target: ['.lo-item'] },
  { title: 'All loaded', text: 'Ticks the rest in one go, after asking.', target: ['#lo-all'] },
]);
