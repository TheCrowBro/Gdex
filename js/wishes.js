// Wish list (docs/layout.md; docs/developers.md, The thirty): the bands you want to see. Opened from Acts → ⋯ More; a
// band goes on or off it from its own page's More too (setWish). It is kept on the act: act.wish = { at, note }, absent
// when not wished for, and read only through model.wishOf, which also says whether they were seen since.
import { h, sheet, closeSheets, empty, toast, fmtShort, parseISO } from './util.js';
import { db, byId, update, subscribe } from './store.js';
import { wishOf, actUpcoming, actNames, formerName, venueOf, seenWhere, ratingOf } from './model.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';
import { moreButton } from './more-menu.js';
import { actWord } from './roles.js';
import { capital, plural, sortByName } from './bookings-kit.js';
import { openAct, addActNamed } from './pages/acts.js';
import { openBooking, newBooking } from './pages/bookings.js';

const LIST = 'Wish list', ONE = 'Wish', ADD = 'Add to wish list', NOTE = 'Edit note';
const SHORT = 6; // rows before "Show all"
const nameOf = a => String(a.name || '').trim() || 'Unnamed act';
// A day, with its year when that is not this one.
const day = iso => (iso.slice(0, 4) === String(new Date().getFullYear()) ? fmtShort(iso) : parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
const nextShow = a => actUpcoming(a).find(b => b.kind === 'show') || null;
const showLine = b => [day(b.date), venueOf(b).name].filter(Boolean).join(' · ');
const seenLine = s => [day(s.date), seenWhere(s)].filter(Boolean).join(' · ');
const scoreOf = s => (ratingOf(s) != null ? `${ratingOf(s)}/100` : 'No score');
const wished = () => db.acts.filter(a => a && wishOf(a)).sort((a, b) => wishOf(b).at - wishOf(a).at || nameOf(a).localeCompare(nameOf(b)));

// On the list (from now, with a note when one is given) or off it. True, or false when nothing was saved.
export function setWish(id, on, note) {
  if (!byId('acts', id)) return false;
  const done = update(d => {
    const a = d.acts.find(x => x.id === id), had = wishOf(a);
    if (on) a.wish = { at: Date.now(), note: String(note ?? (had ? had.note : '')).trim() }; else delete a.wish;
    a.updatedAt = Date.now();
  });
  if (done) toast(on ? 'On your wish list' : 'Taken off your wish list');
  return done;
}

/* ------------------------------- + Band ------------------------------- */
const items = () => sortByName(db.acts).map(a => { const w = wishOf(a);
  return { id: a.id, name: nameOf(a), names: actNames(a), group: 0, sub: w && !w.seen ? 'On your list' : formerName(a) ? `formerly ${formerName(a)}` : '' }; });
function addWish() {
  const word = actWord();
  openForm({
    title: ADD, saveLabel: 'Add',
    fields: [
      { key: 'actId', textKey: 'name', label: capital(word), type: 'combo', items, words: { many: word + 's', fresh: `New. They’ll be added to your ${word}s too.` }, placeholder: 'Type a name' },
      { key: 'note', label: 'Note (optional)', placeholder: 'e.g. Sam says they’re great live' },
    ],
    onReady: form => {
      const box = form.querySelector('[data-key=actId]'); box.required = true;
      // Two of that name: a pick is asked for (the line under the box says so), never a third made.
      form.parentNode.addEventListener('submit', e => { if (e.target !== form || (box.value.trim() && !box.dataset.tied)) return; e.preventDefault(); e.stopPropagation(); box.focus(); }, true);
    },
    onSave: v => {
      const a = byId('acts', v.actId) || (v.name && addActNamed(v.name)); if (!a) return; // refused by the licence, which says so
      const w = wishOf(a);
      if (w && !w.seen) { if (!v.note || saveNote(a.id, v.note)) toast(`${nameOf(a)} is already on your wish list`); return; }
      setWish(a.id, true, v.note);
    },
  });
}
const saveNote = (id, note) => update(d => { const a = d.acts.find(x => x.id === id); if (a && wishOf(a)) { a.wish = { ...a.wish, note: String(note || '').trim() }; a.updatedAt = Date.now(); } });
function editNote(a) {
  openForm({ title: NOTE, values: { note: wishOf(a).note }, fields: [{ key: 'note', label: nameOf(a), type: 'textarea', rows: 3, placeholder: 'Who told you, a song to hear live…' }],
    onSave: v => { if (saveNote(a.id, v.note)) toast('Saved'); } });
}

/* ------------------------------- a sheet drawn again when the data changes ------------------------------- */
// draw() gives the content, or null when there is nothing left to show (it closes). The focus stays on the control with
// the same id, else goes to the sheet, unless another sheet is over it.
function live(title, draw) {
  const box = h('div', { class: 'ws' }, draw());
  let el = null, close = () => {};
  const again = () => {
    const next = draw(); if (!next) return close();
    const at = document.activeElement, had = box.contains(at) ? at.id || at.dataset.fk || '' : null;
    box.replaceChildren(...next.filter(Boolean));
    if (had != null) ((had && box.querySelector(`#${CSS.escape(had)}, [data-fk="${CSS.escape(had)}"]`)) || el).focus({ preventScroll: true });
  };
  const off = subscribe(again);
  ({ el, close } = sheet(title, box, { onClose: () => { off(); if (document.activeElement === document.body) [...document.querySelectorAll('.sheet')].pop()?.focus({ preventScroll: true }); } }));
  return { again, close };
}

/* ------------------------------- one band ------------------------------- */
function openWish(id) {
  live(ONE, () => {
    const a = byId('acts', id), w = wishOf(a); if (!w) return null;
    const b = !w.seen && nextShow(a);
    const main = (label, fn) => h('button', { type: 'button', class: 'btn primary', id: 'ws-main', onclick: fn }, label);
    return [
      h('div', { class: 'ws-sum' }, h('h2', null, nameOf(a)),
        h('p', null, w.seen ? `Seen ${seenLine(w.seen)} · ${scoreOf(w.seen)}` : b ? `🎟 ${showLine(b)}` : 'No gig on your calendar yet'),
        w.note && h('p', { class: 'muted' }, w.note)),
      w.seen ? main('Want to see them again', () => setWish(id, true)) : b ? main('Open the gig', () => { closeSheets(); openBooking(b.id); }) : main('+ Add a gig', () => { closeSheets(); newBooking({ kind: 'show', actId: id }); }),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', id: 'ws-act', onclick: () => { closeSheets(); openAct(id); } }, `Open the ${actWord()}`),
        moreButton([
          { ico: '✎', label: w.note ? 'Edit the note' : 'Add a note', sub: 'Who told you, a song to hear live', id: 'ws-note', onclick: () => editNote(byId('acts', id)) },
          { ico: '✕', label: 'Take off the wish list', sub: 'Their page and scores stay', id: 'ws-off', onclick: () => setWish(id, false) },
        ], { name: 'More for this wish', fk: 'ws-more' })),
    ];
  });
}

/* ------------------------------- the list ------------------------------- */
function row(a) {
  const w = wishOf(a), b = !w.seen && nextShow(a), attrs = { type: 'button', id: 'ws-' + a.id, 'data-id': a.id, onclick: () => openWish(a.id) };
  if (w.seen) return h('button', { ...attrs, class: 'card tap ws-row ws-seen' }, h('span', null, h('strong', null, nameOf(a)), h('span', { class: 'muted small' }, seenLine(w.seen))), h('b', null, scoreOf(w.seen)));
  return h('button', { ...attrs, class: 'card tap ws-row' }, h('strong', null, nameOf(a)), b && h('span', { class: 'ws-gig' }, `🎟 ${showLine(b)}`), w.note && h('span', { class: 'muted small' }, w.note));
}

export function openWishes() {
  const full = new Set(); let open = false, view = null; // the lists shown whole and the fold open, for this visit
  const rows = (id, list) => [h('div', { class: 'list' }, (full.has(id) ? list : list.slice(0, SHORT)).map(row)),
    list.length > SHORT && !full.has(id) && h('button', { type: 'button', class: 'btn ghost small', id: 'ws-all-' + id, onclick: () => { full.add(id); view.again(); } }, `Show all (${list.length})`)];
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'ws-add', 'data-fk': 'ws-add', onclick: addWish }, `+ ${capital(actWord())}`);
  view = live(LIST, () => {
    const all = wished(), to = all.filter(a => !wishOf(a).seen), seen = all.filter(a => wishOf(a).seen).sort((a, b) => wishOf(b).seen.date.localeCompare(wishOf(a).seen.date));
    if (!all.length) return [empty(`Keep the ${actWord()}s you want to see here. Tourbook shows when one has a gig on your calendar.`, add())];
    const next = to.map(a => [a, nextShow(a)]).filter(x => x[1]).sort((x, y) => x[1].date.localeCompare(y[1].date))[0];
    const fold = seen.length > 0 && h('details', { class: 'twirl', open }, h('summary', { id: 'ws-seen' }, h('span', { class: 'twirl-name' }, `Seen since (${seen.length})`)), h('div', { class: 'twirl-body' }, rows('seen', seen)));
    if (fold) fold.addEventListener('toggle', () => { open = fold.open; });
    return [
      h('div', { class: 'card-row' }, h('div', { class: 'ws-sum' }, h('strong', null, to.length ? `${plural(to.length, actWord())} to see` : 'You’ve seen them all'), next && h('span', { class: 'muted small' }, `Next: ${nameOf(next[0])}, ${day(next[1].date)}`)), add()),
      to.length > 0 && h('div', { class: 'ws' }, rows('to', to)), fold,
    ];
  });
}

sheetTutorial(LIST, () => [
  { title: LIST, text: `The ${actWord()}s you want to see, newest first. One with a show on your calendar says when and where.`, target: ['.ws'] },
  { title: `+ ${capital(actWord())}`, text: 'Pick one you have, or type a new name.', target: ['#ws-add'] },
  { title: 'Seen since', text: 'Log a time you saw them and they move here, with your score.', target: ['#ws-seen'] },
]);
sheetTutorial(ONE, [{ title: 'The next step', text: 'Open the gig, or add one to your calendar. Once seen, put them back to see them again.', target: ['#ws-main'] }]);
sheetTutorial(ADD, () => [{ title: capital(actWord()), text: `Pick from your ${actWord()}s, or type a new name to add it to them too.`, target: ['.sheet [data-key=actId]'] }]);
