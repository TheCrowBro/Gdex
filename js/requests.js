// Song requests, for weddings and functions: booking.requests on a show, [{ id, title, songId, kind: 'must'|'dont'|'moment',
// moment, note }]. One sheet, from the Setlist box's ⋯ More (js/blocks/setlist.js): what they asked for, how much of it is
// in the set, and three short lists. The box adds "· 3 requests" to its closed line, and one line when a song they asked
// not to hear is in the set (docs/developers.md, The next thirty). Never on a day sheet.
import { h, sheet, toast, uid } from './util.js';
import { db, byId, patch, subscribe } from './store.js';
import { fold, itemTitle, actName, bookingTitle } from './model.js';
import { plural, tickShows } from './setlist.js';
import { copyText, textDate } from './show-common.js';
import { openForm } from './form.js';
import { comboBox } from './combo.js';
import { gateWork } from './licence-state.js';
import { sheetTutorial } from './tour.js';

const KINDS = [['moment', 'Moments', 'Moment'], ['must', 'Must play', 'Must play'], ['dont', 'Do not play', 'Do not play']];
const MOMENTS = ['Entrance', 'First dance', 'Father–daughter dance', 'Mother–son dance', 'Cake cutting', 'Bouquet toss', 'Last song'];
const TITLE = 'Requests', SHORT = 5; // rows of a list before "Show all"

const words = v => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
// A title as two people would type it: capitals, accents, punctuation and "&" do not count.
const titleKey = s => { const k = fold(s); return k.replace(/&/g, ' and ').replace(/'/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || k.trim(); };
// The song a title stands for: the only one of that title, or the only one of this show's act. None when it is not clear.
function songFor(title, b) {
  const k = titleKey(title); if (!k) return null;
  const hits = db.songs.filter(s => s && titleKey(s.title) === k), ours = hits.filter(s => s.actId && s.actId === b.actId);
  return hits.length === 1 ? hits[0] : ours.length === 1 ? ours[0] : null;
}
// Every request that can be read, in the order they were added, with the song it stands for now.
function requestsOf(b) {
  return (b && Array.isArray(b.requests) ? b.requests : []).filter(x => x && typeof x === 'object').map((x, i) => {
    const typed = words(x.title), song = byId('songs', x.songId) || songFor(typed, b);
    return { id: words(x.id) || 'n' + i, kind: KINDS.some(k => k[0] === x.kind) ? x.kind : 'must', moment: words(x.moment), note: words(x.note), song, songId: song ? song.id : '', title: song ? words(song.title) || typed : typed };
  }).filter(x => x.title || (x.kind === 'moment' && x.moment));
}
const store = (b, list) => patch('bookings', b.id, { requests: list.map(({ song, ...x }) => x) });
const setOf = b => byId('setlists', b && b.setlistId);
// Whether a request is in the show's setlist: the song itself, or anything there of the same title.
function inSet(x, b) {
  const list = setOf(b), k = titleKey(x.title);
  return !!list && !!x.title && (Array.isArray(list.items) ? list.items : []).some(it => it && !it.isBreak && ((x.songId && it.songId === x.songId) || titleKey(itemTitle(it)) === k));
}

/* ------------------------- what the Setlist box says ------------------------- */
// "3 requests" for the closed box, or ''.
export const requestsCount = b => { const n = b && b.kind === 'show' ? requestsOf(b).length : 0; return n ? plural(n, 'request') : ''; };
// The line about songs in the set they asked not to hear, or null.
export function requestsWarning(b) {
  const bad = b && b.kind === 'show' ? [...new Set(requestsOf(b).filter(x => x.kind === 'dont' && inSet(x, b)).map(x => `“${x.title}”`))] : [];
  if (!bad.length) return null;
  const names = bad.length === 1 ? bad[0] : bad.length === 2 ? bad.join(' and ') : `${bad[0]}, ${bad[1]} and ${bad.length - 2} more`;
  return h('p', { class: 'warn rq-warn' }, `⚠ ${names} ${bad.length === 1 ? 'is' : 'are'} on the do-not-play list and in the set.`);
}
export const requestsItem = b => b.kind === 'show' && { ico: '💌', label: TITLE, sub: 'Songs they want, and songs they don’t', id: 'rq-open', onclick: () => gateWork(() => openRequestsNow(b.id)) };

/* --------------------------------- changes --------------------------------- */
const songItems = b => [...db.songs].filter(s => s && words(s.title)).sort((x, y) => Number(y.actId === b.actId) - Number(x.actId === b.actId) || words(x.title).localeCompare(words(y.title)))
  .map(s => ({ id: s.id, name: words(s.title), sub: actName(s.actId) }));
const SONG_WORDS = { many: 'songs', fresh: 'Not in Songs. It can still go on the list.' };
// What is typed as a request's song: the one picked, else the one its title stands for, else the title alone.
const typedSong = (id, text, b) => { const s = byId('songs', id) || songFor(text, b); return { songId: s ? s.id : '', title: s ? words(s.title) || text : text }; };

// Adds it; false when it is there already, or the licence refused it.
function addRequest(b, x) {
  const list = requestsOf(b), k = titleKey(x.title);
  const twin = k && list.find(o => titleKey(o.title) === k && (x.kind === 'moment' && o.kind === 'moment' ? titleKey(o.moment) === titleKey(x.moment) : o.kind === x.kind || o.kind === 'dont' || x.kind === 'dont'));
  if (twin) { toast(`“${twin.title}” is already under ${KINDS.find(q => q[0] === twin.kind)[1]}`); return false; }
  return !!store(b, [...list, { id: uid(), note: '', moment: '', ...x }]);
}
function addToSet(b, x) {
  const list = setOf(b); if (!list || !x.songId || inSet(x, b)) return;
  if (!patch('setlists', list.id, { items: [...(Array.isArray(list.items) ? list.items : []), { id: uid(), songId: x.songId }] })) return;
  tickShows(list.id);
  const others = db.bookings.filter(o => o.id !== b.id && o.setlistId === list.id && o.status !== 'cancelled').length;
  toast(`Added at the end of ${list.name || 'the setlist'}${others ? `, which ${plural(others, 'other booking')} ${others === 1 ? 'uses' : 'use'} too` : ''}`);
}
function editRequest(id, x) {
  const b = byId('bookings', id); if (!b) return;
  openForm({
    title: 'Edit request', values: { ...x, songTitle: x.songId ? '' : x.title },
    fields: [
      { key: 'kind', label: 'List', type: 'select', options: KINDS.map(k => [k[0], k[1]]) },
      { key: 'moment', label: 'Moment', list: MOMENTS },
      { key: 'songId', label: 'Song', type: 'combo', items: () => songItems(b), textKey: 'songTitle', words: SONG_WORDS },
      { key: 'note', label: 'Note', placeholder: 'The live version, only the chorus…' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), kind = at('kind'), moment = at('moment');
      const sync = () => { const m = kind.value === 'moment'; moment.closest('.field').hidden = !m; moment.required = m; at('songId').required = !m; };
      kind.addEventListener('change', sync); sync();
    },
    onSave: v => {
      const now = byId('bookings', id); if (!now) return;
      const next = { id: x.id, kind: v.kind, moment: v.kind === 'moment' ? v.moment : '', note: v.note, ...typedSong(v.songId, v.songTitle, now) };
      if (store(now, requestsOf(now).map(o => (o.id === x.id ? next : o)))) toast('Saved');
    },
    confirmDelete: 'Delete this request?',
    onDelete: () => { const now = byId('bookings', id); if (now && store(now, requestsOf(now).filter(o => o.id !== x.id))) toast('Deleted'); },
  });
}
function requestsText(b) {
  const all = requestsOf(b), line = x => (x.kind === 'moment' ? [x.moment, x.title || 'song to choose'].filter(Boolean).join(': ') : x.title) + (x.note ? ` (${x.note})` : '');
  return [[`Song requests: ${bookingTitle(b)}`, textDate(b.date)].filter(Boolean).join(' · '),
    ...KINDS.map(([k, name]) => { const l = all.filter(x => x.kind === k); return l.length ? `${name.toUpperCase()}\n${l.map(x => '- ' + line(x)).join('\n')}` : ''; })].filter(Boolean).join('\n\n') + '\n';
}

/* --------------------------------- the sheet --------------------------------- */
function answer(b, all) {
  if (!all.length) return 'Note the songs they want to hear, and the ones they don’t.';
  if (!setOf(b)) return 'No setlist on this show yet.';
  const want = all.filter(x => x.kind !== 'dont' && x.title), n = want.filter(x => inSet(x, b)).length;
  if (!want.length) return all.some(x => x.kind === 'dont' && inSet(x, b)) ? '' : 'Nothing they asked you not to play is in the set.';
  return n === want.length ? 'Every song they asked for is in the set.' : !n ? 'Nothing they asked for is in the set yet.' : `${n} of ${plural(want.length, 'song')} they asked for ${n === 1 ? 'is' : 'are'} in the set.`;
}
function row(b, x) {
  const there = inSet(x, b), name = x.kind === 'moment' ? x.moment || 'Moment' : x.title, dont = x.kind === 'dont';
  const small = [x.kind === 'moment' && (x.title || 'Song to choose'), x.note, x.title && !x.songId && !dont && !there && 'Not in Songs'].filter(Boolean);
  return h('li', { class: 'rq-row' },
    h('button', { type: 'button', class: 'rq-open', 'data-fk': 'rq-' + x.id, onclick: () => editRequest(b.id, x) }, h('strong', null, name), small.length > 0 && h('span', { class: 'muted small' }, small.join(' · '))),
    there ? h('span', { class: 'small ' + (dont ? 'rq-bad' : 'muted') }, dont ? '⚠ In the set' : '✓ In the set')
      : !dont && x.songId && setOf(b) && h('button', { type: 'button', class: 'btn ghost small rq-toset', 'aria-label': `Add ${x.title} to the set`, onclick: () => addToSet(byId('bookings', b.id) || b, x) }, 'Add to set'));
}

export function openRequestsNow(id) {
  if (!byId('bookings', id)) return;
  let kind = 'must', unsub = null, queued = false, box = null;
  const every = new Set(), top = h('div', { class: 'rq-top', role: 'status' }), lists = h('div', { class: 'rq-lists' });
  // The quick add stays as it is while the lists under it are drawn again.
  const momentBox = h('input', { id: 'rq-moment', autocomplete: 'off', maxLength: 80, list: 'rq-moments' });
  const momentField = h('div', { class: 'field' }, h('label', { for: 'rq-moment' }, 'Moment'), momentBox, h('datalist', { id: 'rq-moments' }, MOMENTS.map(m => h('option', { value: m }))));
  const songField = h('div', { class: 'field' });
  const freshBox = () => { box = comboBox({ id: 'rq-song', key: 'rq-song', items: () => songItems(byId('bookings', id) || {}), words: SONG_WORDS }); songField.replaceChildren(h('label', { for: 'rq-song' }, 'Song'), box.node); };
  const seg = h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Which list' }, KINDS.map(([k, , one]) => h('button', { type: 'button', 'data-kind': k, onclick: () => { kind = k; pick(); } }, one)));
  const pick = () => {
    seg.querySelectorAll('button').forEach(x => { const on = x.dataset.kind === kind; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    const m = kind === 'moment'; momentField.hidden = !m; momentBox.required = m; box.input.required = !m;
  };
  const form = h('form', { class: 'rq-form', onsubmit: e => {
    e.preventDefault();
    const b = byId('bookings', id), moment = kind === 'moment' ? momentBox.value.trim() : ''; if (!b) return;
    if (kind === 'moment' ? !moment : !box.text()) return;
    if (!addRequest(b, { kind, moment, ...typedSong(box.id(), box.text(), b) })) return;
    momentBox.value = ''; freshBox(); pick();
    (kind === 'moment' ? momentBox : box.input).focus({ preventScroll: true });
  } }, seg, momentField, songField, h('button', { type: 'submit', class: 'btn primary', id: 'rq-add' }, 'Add'));
  freshBox(); pick();
  const body = h('div', { class: 'rq' }, top, form, lists);
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  function draw() {
    queued = false;
    const b = byId('bookings', id); if (!b) return s.close();
    const a = document.activeElement, key = a && lists.contains(a) ? a.dataset.fk || a.closest('.rq-row')?.querySelector('.rq-open').dataset.fk || '' : '', all = requestsOf(b), says = answer(b, all);
    top.replaceChildren(...[requestsWarning(b), says && h('p', { class: 'rq-answer' }, says)].filter(Boolean));
    lists.replaceChildren(...KINDS.flatMap(([k, name]) => {
      const l = all.filter(x => x.kind === k), few = every.has(k) ? l : l.slice(0, SHORT);
      return l.length ? [h('section', null, h('h3', null, name), h('ul', { class: 'rq-list' }, few.map(x => row(b, x))),
        few.length < l.length && h('button', { type: 'button', class: 'btn ghost small rq-all', onclick: e => { const sec = [...lists.children].indexOf(e.currentTarget.closest('section')); every.add(k); draw(); lists.children[sec]?.querySelectorAll('.rq-open')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${l.length})`))] : [];
    }), ...(all.length ? [h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', id: 'rq-copy', 'data-fk': 'rq-copy', onclick: () => copyText(requestsText(byId('bookings', id) || b), 'Requests copied') }, '📋 Copy as text'))] : []));
    if (key) (lists.querySelector(`[data-fk="${CSS.escape(key)}"]`) || box.input).focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Requests', text: 'How many of the songs they asked for are in this show’s setlist.', target: ['.rq-top'] },
  { title: 'Add one', text: 'Choose the list, then type the song. A title that is in Songs is matched to it. A moment, such as the first dance, can wait for its song.', target: ['.rq-form'] },
  { title: 'The lists', text: 'Tap one to change it or delete it. Add to set puts the song at the end of the setlist.', target: ['.rq-lists section'] },
]);
sheetTutorial('Edit request', [{ title: 'The request', text: 'Move it to another list, choose its song, or add a note.', target: ['[data-key=kind]'] }]);
