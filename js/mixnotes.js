// Mix notes (docs/layout.md; docs/developers.md, The thirty): what to change in a mix, each note at its time, version by
// version. Opened from Notes on a deliverable's row (js/blocks/deliverables.js). A record (db.mixnotes): { id, bookingId,
// itemId (the deliverable's id), version (1, 2…), sec (null: about the whole mix), text, done }. A note answers to its
// booking and its deliverable together: a booking's copy keeps its deliverables' ids, and starts with no notes.
import { h, sheet, toast, announce } from './util.js';
import { db, byId, upsert, patch, remove, subscribe } from './store.js';
import { fmtDur, parseDur, bookingTitle } from './model.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';
import { gateWork } from './licence-state.js';
import { moreButton } from './more-menu.js';
import { copyText } from './show-common.js';

const TITLE = 'Mix notes', EDIT = 'Edit mix note', SHORT = 8; // notes in view before "Show all"
const str = x => (typeof x === 'string' ? x.trim() : Number.isFinite(x) ? String(x) : '');
const verOf = n => Math.min(999, Math.max(1, Math.floor(Number(n.version)) || 1));
const secOf = n => (n.sec === '' || n.sec == null || !(Number(n.sec) >= 0) || !Number.isFinite(Number(n.sec)) ? null : Math.floor(Number(n.sec)));
const timeText = sec => (sec == null ? '' : sec === 0 ? '0:00' : fmtDur(sec));
// The whole mix first, then by time, then as they were written.
const byTime = (a, b) => (secOf(a) ?? -1) - (secOf(b) ?? -1) || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);

export const mixNotesOf = (bookingId, itemId) => db.mixnotes.filter(n => n.bookingId === bookingId && n.itemId === itemId).sort(byTime);
// How many are still to fix: on one deliverable, or on a list of them.
export const toFix = (bookingId, itemIds) => { const ids = [].concat(itemIds); return db.mixnotes.filter(n => n.bookingId === bookingId && ids.includes(n.itemId) && !n.done).length; };
// A deliverable that goes takes its notes with it, each with a tombstone.
export function dropMixNotes(bookingId, itemId) { for (const n of mixNotesOf(bookingId, itemId)) if (remove('mixnotes', n.id, { keep: false }) === false) return; }

// A typed time in seconds: "1:23", and "123" the same (a phone's number pad has no colon); "45" is 0:45. Blank: null, the
// whole mix. undefined: not a time.
export function readTime(t) {
  const s = str(t); if (!s) return null;
  if (/^\d{1,6}$/.test(s)) { const n = Number(s); return Math.floor(n / 10000) * 3600 + (Math.floor(n / 100) % 100) * 60 + (n % 100); }
  if (/^0+[:.]0+$/.test(s)) return 0;
  const n = parseDur(s); return n > 0 && n < 360000 ? n : undefined;
}

// Plain text to paste into a message: what is still to fix in one version.
export function mixNotesText(b, item, version) {
  const list = mixNotesOf(b.id, item.id).filter(n => verOf(n) === version && !n.done);
  return [`${str(item.t) || 'Mix'}, v${version}`, bookingTitle(b), '', ...list.map(n => `${timeText(secOf(n)) || 'All'}  ${str(n.text)}`)].join('\n');
}

const badTime = box => { toast('Type the time as 1:23'); box.focus(); box.select(); };
function editNote(note, latest, gone) {
  openForm({
    title: EDIT, values: { at: timeText(secOf(note)), text: str(note.text), version: String(verOf(note)) }, confirmDelete: 'Delete this note?',
    fields: [
      { key: 'at', label: 'Time', placeholder: '1:23', hint: 'Blank: about the whole mix.' },
      { key: 'text', label: 'Note', type: 'textarea', rows: 3 },
      { key: 'version', label: 'Version', type: 'select', options: Array.from({ length: latest }, (_, i) => [String(i + 1), `v${i + 1}`]) },
    ],
    onReady: form => {
      const at = form.querySelector('[data-key=at]'), text = form.querySelector('[data-key=text]'); text.required = true;
      const check = () => at.setCustomValidity(readTime(at.value) === undefined ? 'Type the time as 1:23' : '');
      at.addEventListener('input', check); check();
    },
    onSave: v => { if (patch('mixnotes', note.id, { sec: readTime(v.at) ?? null, text: v.text || note.text, version: Number(v.version) || 1 })) toast('Saved'); },
    onDelete: () => { if (remove('mixnotes', note.id) !== false) { toast('Note deleted'); gone(); } },
  });
}

export const openMixNotes = (b, itemId) => gateWork(() => openNow(b.id, itemId), b.kind);
function openNow(bookingId, itemId) {
  const itemNow = () => { const b = byId('bookings', bookingId); return b && Array.isArray(b.deliverables) ? b.deliverables.find(x => x && x.id === itemId) : null; };
  if (!itemNow()) return;
  const latestNoted = () => Math.max(1, ...mixNotesOf(bookingId, itemId).map(verOf));
  let version = latestNoted(), latest = version, full = false, fixedOpen = false;

  const time = h('input', { type: 'text', id: 'mx-time', inputMode: 'numeric', placeholder: '1:23', 'aria-label': 'Time in the mix', autocomplete: 'off', maxLength: 8, enterkeyhint: 'next' });
  const text = h('input', { type: 'text', id: 'mx-text', placeholder: 'What to change', 'aria-label': 'Note', autocomplete: 'off', enterkeyhint: 'done' });
  time.addEventListener('blur', () => { const s = readTime(time.value); if (s != null) time.value = timeText(s); });
  time.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); text.focus(); } });
  const add = e => {
    e.preventDefault();
    const sec = readTime(time.value), words = text.value.trim();
    if (sec === undefined) return badTime(time);
    if (!words) return text.focus();
    const made = upsert('mixnotes', { bookingId, itemId, version, sec, text: words, done: false });
    if (!made) return; // refused by the licence, which says so: what was typed stays
    time.value = ''; text.value = '';
    if (openOnes().findIndex(n => n.id === made.id) >= SHORT) { full = true; draw(); } // never add a note out of sight
    announce('Note added'); time.focus();
  };
  const form = h('form', { class: 'mx-add', onsubmit: add }, time, text, h('button', { type: 'submit', class: 'btn primary', id: 'mx-add' }, '+ Note'));

  const inVersion = () => mixNotesOf(bookingId, itemId).filter(n => verOf(n) === version);
  const openOnes = () => inVersion().filter(n => !n.done);
  const row = n => {
    const t = timeText(secOf(n)), words = str(n.text) || 'Empty note';
    return h('div', { class: 'check-item mx-note' + (n.done ? ' done' : ''), 'data-id': n.id },
      h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'mx-' + n.id, checked: !!n.done, onchange: e => { if (!patch('mixnotes', n.id, { done: e.target.checked })) draw(); } }),
        h('span', { class: 'mx-at' }, t || 'All'), h('span', { class: 'mx-words' }, words)),
      h('button', { type: 'button', class: 'icon-btn', id: 'mx-edit-' + n.id, 'data-fk': 'mx-edit-' + n.id, 'aria-label': `Edit ${t ? t + ' ' : ''}${words}`, onclick: () => editNote(byId('mixnotes', n.id) || n, latest, () => setTimeout(() => { if (document.activeElement === document.body) el.focus({ preventScroll: true }); }, 0)) }, '✎'));
  };
  const go = v => { version = v; full = false; draw(); announce(`Version ${v}`); };
  const head = h('div', { class: 'card-row' }), picker = h('div', { class: 'chips mx-versions', role: 'group', 'aria-label': 'Version' }), list = h('div', { class: 'mx-list' });
  function draw() {
    const b = byId('bookings', bookingId), item = itemNow();
    if (!item) return close();
    latest = Math.max(latest, latestNoted());
    const all = mixNotesOf(bookingId, itemId), mine = inVersion(), todo = openOnes(), fixed = mine.filter(n => n.done);
    const had = document.activeElement, id = had && box.contains(had) ? had.id : '', was = id && list.contains(had) ? [...list.querySelectorAll('.mx-note')].indexOf(had.closest('.mx-note')) : -1;
    head.replaceChildren(h('div', null, h('h2', { class: 'mx-name' }, str(item.t) || 'Untitled'),
      mine.length > 0 && h('p', { class: 'muted small mx-sum' }, todo.length ? `${todo.length} to fix in v${version}` : `All fixed in v${version}`)),
    ...[moreButton([{ ico: '📋', label: 'Copy for the engineer', sub: 'What’s left to fix, as plain text', id: 'mx-copy', show: todo.length > 0, onclick: () => copyText(mixNotesText(byId('bookings', bookingId) || b, itemNow() || item, version), 'Copied. Paste it into a message.') }], { name: 'More for these notes', fk: 'mx-more' })].filter(Boolean));
    const vs = Array.from({ length: latest }, (_, i) => i + 1).filter(v => v === version || v === latest || all.some(n => verOf(n) === v));
    const chip = v => { const n = all.filter(x => verOf(x) === v && !x.done).length; return h('button', { type: 'button', class: 'chip' + (v === version ? ' on' : ''), id: 'mx-v' + v, 'aria-pressed': String(v === version), 'aria-label': `v${v}` + (n ? `, ${n} to fix` : ''), onclick: () => go(v) }, `v${v}`, n > 0 && v !== version && h('span', { class: 'mx-n' }, ` · ${n}`)); };
    const at = picker.scrollLeft;
    picker.replaceChildren(...vs.map(chip), h('button', { type: 'button', class: 'chip', id: 'mx-new', onclick: () => { latest += 1; go(latest); picker.scrollLeft = picker.scrollWidth; picker.querySelector('.on')?.focus({ preventScroll: true }); } }, '+ New version'));
    picker.scrollLeft = at;
    const fold = fixed.length > 0 && h('details', { class: 'twirl mx-fixed', open: fixedOpen, ontoggle: e => { fixedOpen = e.target.open; } }, h('summary', { id: 'mx-fold' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '✓'), h('span', { class: 'twirl-name' }, `Fixed (${fixed.length})`)), h('div', { class: 'twirl-body' }, fixed.map(row)));
    list.replaceChildren(...[
      !mine.length && h('p', { class: 'muted small' }, 'Write down what to change, with the time it happens in the mix.'),
      todo.length > 0 && h('div', { class: 'checklist' }, (full ? todo : todo.slice(0, SHORT)).map(row)),
      !full && todo.length > SHORT && h('button', { type: 'button', class: 'btn ghost small', id: 'mx-all', onclick: () => { full = true; draw(); } }, `Show all (${todo.length})`),
      fold].filter(Boolean));
    if (!id || (box.contains(document.activeElement) && document.activeElement.id === id)) return;
    // The control used is drawn again: the focus goes back to it, or, when it moved into the closed fold, to the note now in its place.
    const again = document.getElementById(id), seen = x => x && !x.closest('.mx-fixed:not([open]) .twirl-body') && x;
    const notes = [...list.querySelectorAll('.checklist .mx-note input')];
    (seen(again) || (was >= 0 && notes[Math.min(was, notes.length - 1)]) || seen(document.getElementById('mx-fold')) || el).focus({ preventScroll: true });
  }
  const box = h('div', { class: 'stack mx' }, head, picker, form, list);
  let el = null, close = () => {};
  const off = subscribe(() => draw());
  draw();
  ({ el, close } = sheet(TITLE, box, { onClose: off }));
  picker.scrollLeft = picker.scrollWidth; // many versions: the newest are in sight
}

sheetTutorial(TITLE, [
  { title: 'Mix notes', text: 'Type the time and what to change, then Enter. 123 is read as 1:23. Leave the time out for a note about the whole mix.', target: ['.mx-add'] },
  { title: 'Versions', text: 'Each version of the mix has its own notes. Tap + New version when the next one arrives.', target: ['.mx-versions'] },
  { title: 'Tick what is fixed', text: 'Ticked notes fold away under Fixed. More copies what is left as text for the engineer.', target: ['.mx-list'] },
]);
sheetTutorial(EDIT, [{ title: 'Edit it', text: 'Change the time, the words or the version it belongs to. Delete removes it.', target: ['.sheet .form'] }]);
