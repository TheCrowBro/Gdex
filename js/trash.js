// Recently deleted (docs/developers.md, The next thirty, 30): what was deleted on this device in the last 30 days, each with
// Restore, from Settings → Backups. js/store.js keeps it and puts it back; this is only its list.
import { h, sheet, toast, announce, empty, fmtShort } from './util.js';
import { deletedList, restore, emptyBin, canChange, subscribe, KEPT_DAYS } from './store.js';
import { bookingTitle, kindLabel } from './model.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Recently deleted', SHORT = 8;
const KIND = { acts: 'Act', people: 'Person', gear: 'Gear', kits: 'Pack', venues: 'Venue', songs: 'Song', setlists: 'Setlist', logs: 'Take log', shifts: 'Clock shift', insurance: 'Insurance',
  merch: 'Merch', merchlog: 'Merch sale', tours: 'Tour', pitches: 'Pitch', trips: 'Trip', away: 'Time away', releases: 'Release', care: 'Care note', recalls: 'Session settings', mixnotes: 'Mix note',
  files: 'File', docs: 'Document', cases: 'Case', loans: 'Loan', tickets: 'Ticket', seen: 'Time seen', takes: 'Take' };
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const text = v => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const day = v => { try { return /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtShort(v) : ''; } catch { return ''; } };
// What it was: its name, else its words or its day, else only its kind.
function about(e) {
  const r = e.item || e.recs[0][1], when = day(r.date) || day(r.from);
  const kind = e.list === 'bookings' ? kindLabel(r.kind) : KIND[e.list] || 'Record';
  let name = '';
  if (e.list === 'bookings') { try { name = bookingTitle(r); } catch { /* a damaged record */ } }
  name = text(name) || text(r.name) || text(r.title) || text(r.type && e.list === 'insurance' ? r.type : '') || text(r.source) || text(r.what) || text(r.where) || text(r.text) || text(r.notes);
  if (e.list === 'takes' && text(r.n)) name = `Take ${text(r.n)}`;
  if (name.length > 80) name = name.slice(0, 79).trimEnd() + '…';
  return { name: name || when || kind, sub: [kind !== name && kind, name && when].filter(Boolean).join(' · ') };
}
function ago(at) {
  const from = new Date(at), now = new Date(), n = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(from.getFullYear(), from.getMonth(), from.getDate())) / 864e5);
  return n <= 0 ? 'deleted today' : n === 1 ? 'deleted yesterday' : `deleted ${n} days ago`;
}

export function openTrash() {
  let every = false, queued = false;
  const body = h('div', { class: 'stack un' });
  const s = sheet(TITLE, body, { onClose: () => off() });
  function back(e, name) {
    if (!canChange({ form: false })) return; // read-only: the licence’s sheet says why
    const at = deletedList().findIndex(x => x.id === e.id), got = restore(e.id);
    if (got === 'owner') return say('It was part of something else that’s gone. If that is listed here too, restore it first.');
    if (got !== 'ok') return got && say('That can’t be put back now.');
    say(`${name} is back`); draw();
    const next = body.querySelectorAll('.un-back'); (next[Math.min(at, next.length - 1)] || body.closest('.sheet')).focus({ preventScroll: true });
  }
  const say = msg => { toast(msg); announce(msg); };
  function clear(n) {
    if (!confirm(`Delete ${n === 1 ? 'this' : `all ${n}`} for good? This can’t be undone.`)) return;
    emptyBin(); draw(); say('Nothing is kept now'); body.closest('.sheet').focus({ preventScroll: true });
  }
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk : '';
    const all = deletedList();
    if (!all.length) return body.replaceChildren(empty(`What you delete on this device waits here for ${KEPT_DAYS} days, so you can put it back.`));
    body.replaceChildren(...[
      h('p', { class: 'muted small', style: 'margin:0' }, `Kept on this device only, for up to ${KEPT_DAYS} days.`),
      h('div', { class: 'un-list' }, (every ? all : all.slice(0, SHORT)).map(e => {
        const { name, sub } = about(e);
        return h('div', { class: 'un-row' }, h('div', null, h('strong', null, name), h('span', { class: 'muted small' }, cap([sub, ago(e.at)].filter(Boolean).join(' · ')))),
          h('button', { type: 'button', class: 'btn ghost small un-back', 'data-fk': 'un-' + e.id, 'aria-label': `Restore ${name}`, onclick: () => back(e, name) }, 'Restore'));
      })),
      h('div', { class: 'actions' },
        !every && all.length > SHORT && h('button', { type: 'button', class: 'btn ghost small', id: 'un-all', onclick: () => { every = true; draw(); body.querySelectorAll('.un-back')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${all.length})`),
        h('button', { type: 'button', class: 'btn ghost small', id: 'un-empty', 'data-fk': 'un-empty', onclick: () => clear(all.length) }, 'Empty now')),
    ].filter(Boolean));
    if (key) body.querySelector(`[data-fk="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  draw();
  const off = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
  return s;
}
// Its one row in Settings → Backups.
export const trashRow = () => {
  const n = deletedList().length;
  return h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'se-trash', 'data-fk': 'se-trash', onclick: openTrash }, `Recently deleted${n ? ` (${n})` : ''}…`));
};

sheetTutorial(TITLE, [
  { title: 'Recently deleted', text: 'What you deleted on this device, newest first. It never goes into a backup file or Google Drive.', target: ['.un-list', '.un'] },
  { title: 'Restore', text: 'It comes back with what went with it, and its links to your other records.', target: ['.un-back'] },
  { title: 'Empty now', text: 'Clears the list for good. It asks first.', target: ['#un-empty'] },
]);
