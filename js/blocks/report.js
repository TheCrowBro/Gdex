// Show report (docs/layout.md; docs/developers.md, The thirty, 15): how the night went, written once the show is over. How many
// came, stars, what went well and what to fix next time, saved as each field is left (booking.report). What to fix comes
// back when it is useful: lastTimeHere(venueId) on the venue's sheet, and lastTimeLine(b), the first line in the advance
// checklist of the next show there.
import { h, parseISO, fmtShort, todayISO } from '../util.js';
import { db, byId, patch, canChangeQuietly } from '../store.js';
import { showOver, isLive, actName, bookingTitle, byDayPlayDesc } from '../model.js';
import { blockShown } from '../roles.js';

const text = v => (typeof v === 'string' ? v.trim() : '');
const count = v => (v !== '' && v != null && typeof v !== 'object' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : null);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
// A booking's report read safely (a backup edited by hand): { rating 0–5, came (typed, or null), good, fix }.
function read(b) {
  const r = obj(b && b.report), n = Number(r.rating);
  return { rating: Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0, came: count(r.attendance), good: text(r.good), fix: text(r.fix) };
}
const written = b => { const r = read(b); return !!(r.rating || r.came != null || r.good || r.fix); };
// How many came: what was typed here, else the tickets counted in the settlement (never copied, so it follows a recount).
const ticketsOf = b => count(obj(b && b.settlement).tickets);
const cameTo = b => read(b).came ?? ticketsOf(b);

// A show that happened: over, and neither cancelled nor still a hold or an offer.
const happened = b => isLive(b) && !['hold', 'offer'].includes(b.status) && showOver(b);
// The reports from shows at a venue, newest show first; none for a role without the box (a scout, an Audiophile).
export const reportsAt = venueId => (venueId && blockShown('report') ? db.bookings.filter(b => b && b.venueId === venueId && happened(b) && written(b)).sort(byDayPlayDesc) : []);

/* ------------------------------- saving ------------------------------- */
const DRAFT = new Map(); // 'booking id|field' → typed and not saved yet: kept through a redraw, and when a change is refused
const keyOf = (id, k) => id + '|' + k;
function store(id, k, v) {
  const b = byId('bookings', id);
  if (!b) return true; // deleted meanwhile: nothing to keep the words for
  const was = obj(b.report), r = { ...was };
  if (v === '' || v == null) delete r[k]; else r[k] = v;
  if ((r[k] ?? '') === (was[k] ?? '')) return true;
  if (!r.at) r.at = Date.now();
  return !!patch('bookings', id, { report: written({ report: r }) ? r : undefined });
}
function save(id, k) {
  const key = keyOf(id, k);
  if (!DRAFT.has(key)) return;
  const v = DRAFT.get(key);
  if (store(id, k, k === 'attendance' ? count(v) : text(v))) DRAFT.delete(key);
}
const flush = () => { if (DRAFT.size && canChangeQuietly()) for (const key of [...DRAFT.keys()]) save(...key.split('|')); };
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

/* ------------------------------- last time ------------------------------- */
const stars = n => h('span', { class: 'rp-stars', role: 'img', 'aria-label': `${n} ${n === 1 ? 'star' : 'stars'} out of 5` }, '★'.repeat(n));
const dayText = iso => (iso.slice(0, 4) === todayISO().slice(0, 4) ? fmtShort(iso) : parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
// "Last time here" on a venue's sheet: the newest report's stars, how many came and what to fix, the older ones folded.
// go(id) opens a show; open: the older ones were open before this redraw. null when there is nothing to say.
export function lastTimeHere(venueId, { go, open = false }) {
  const [last, ...older] = reportsAt(venueId);
  if (!last) return null;
  const row = b => {
    const r = read(b), came = cameTo(b);
    return h('button', { type: 'button', class: 'vn-row', id: 'rp-bk-' + b.id, onclick: () => go(b.id) },
      h('span', { class: 'vn-row-date' }, dayText(b.date)), r.rating > 0 && stars(r.rating),
      h('span', { class: 'vn-row-main' }, [text(b.title) || actName(b.actId) || bookingTitle(b), came != null && `${came} came`].filter(Boolean).join(' · ')),
      r.fix && h('span', { class: 'vn-row-main rp-fix' }, h('b', null, 'To fix: '), r.fix));
  };
  return h('section', { class: 'rp-last' }, h('h3', null, 'Last time here'), h('div', { class: 'vn-rows' }, row(last),
    older.length > 0 && h('details', { class: 'twirl rp-older', open },
      h('summary', { id: 'rp-older' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '⭐'), h('span', { class: 'twirl-name' }, `Before that (${older.length})`)),
      h('div', { class: 'twirl-body vn-rows' }, older.map(row)))));
}
// "Last time: load-in was slow", for a show still to come where the last one there left something to fix; else null.
export function lastTimeLine(b) {
  if (!b || b.kind !== 'show' || showOver(b)) return null;
  const last = reportsAt(b.venueId)[0], fix = last ? read(last).fix.split('\n')[0].trim() : '';
  return fix ? h('p', { class: 'small rp-lasttime' }, h('b', null, 'Last time: '), fix.length > 140 ? fix.slice(0, 139).trimEnd() + '…' : fix) : null;
}

/* ------------------------------- the box ------------------------------- */
export default {
  id: 'report', title: 'Show report', icon: '⭐', order: 92, kinds: ['show'],
  // Once the show is over. Left off altogether, not folded, for a role that does not use it.
  when: b => blockShown('report') && (happened(b) || written(b) && showOver(b)),
  summary(b) {
    if (!written(b)) return 'Not written yet';
    const came = cameTo(b);
    return ['★'.repeat(read(b).rating), came != null && `${came} came`].filter(Boolean).join(' · ') || 'Written';
  },
  render(b) {
    const r = read(b), tickets = ticketsOf(b);
    const draft = (k, v) => (DRAFT.has(keyOf(b.id, k)) ? DRAFT.get(keyOf(b.id, k)) : v);
    const wire = k => ({ oninput: e => DRAFT.set(keyOf(b.id, k), e.target.value), onblur: () => save(b.id, k) });
    const area = (id, k, label, placeholder) => h('div', { class: 'field' }, h('label', { for: id }, label), h('textarea', { id, rows: 2, placeholder, value: draft(k, r[k]), ...wire(k) }));
    return h('div', { class: 'rp' },
      h('div', { class: 'field rp-came' }, h('label', { for: 'rp-came' }, 'How many came'),
        h('input', { id: 'rp-came', type: 'number', min: 0, step: 1, inputMode: 'numeric', placeholder: '—', value: draft('attendance', cameTo(b) ?? ''), ...wire('attendance'), onkeydown: e => { if (e.key === 'Enter') save(b.id, 'attendance'); } }),
        r.came == null && tickets != null && h('small', { class: 'muted' }, 'The tickets in the settlement. Type over it if more came.')),
      h('div', { class: 'field' }, h('span', { class: 'rp-label', id: 'rp-stars-l' }, 'How it went'),
        h('div', { class: 'rp-pick', role: 'group', 'aria-labelledby': 'rp-stars-l' }, [1, 2, 3, 4, 5].map(n => h('button', { type: 'button', id: 'rp-star-' + n, class: n <= r.rating ? 'on' : '', 'aria-pressed': String(n === r.rating), 'aria-label': `${n} ${n === 1 ? 'star' : 'stars'}`,
          onclick: () => store(b.id, 'rating', read(byId('bookings', b.id)).rating === n ? '' : n) }, n <= r.rating ? '★' : '☆')))),
      area('rp-good', 'good', 'What went well', 'The crowd, the sound, a new song…'),
      area('rp-fix', 'fix', 'What to fix next time', 'Load-in was slow, bring a longer lead…'),
      h('p', { class: 'muted small' }, b.venueId ? 'Saved as you go. What to fix comes back on your next show here.' : 'Saved as you go.'));
  },
  tutorial: () => [{ title: 'Show report', text: 'A minute after the show: how many came, your stars, what went well and what to fix. It saves as you go, and what to fix comes back in the checklist of your next show there.', target: ['#blk-report .rp'] }],
};
