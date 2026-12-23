// Setlist filler (docs/developers.md, The next thirty, 02): from the setlist editor's ⋯ More, "Fill the time". It asks how
// long the set is, picks songs of the act that are not in the set yet and land within the time, and adds the ticked ones.
// What is in the set already is never removed or put in another order.
import { h, uid, sheet, toast, todayISO } from './util.js';
import { db, byId, patch, subscribe, lastDay } from './store.js';
import { setlistLength, fmtDur, actName, byDayPlay } from './model.js';
import { shortKey, plural, tickShows } from './setlist.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Fill the time', TRIES = 240, MAX = 600; // mixes looked at for one answer; minutes
const arr = x => (Array.isArray(x) ? x : []);
const itemsOf = list => arr(list && list.items).filter(Boolean);
const secs = song => { const n = Number(song && song.duration); return n > 0 && Number.isFinite(n) ? n : 0; };
const titleOf = song => String(song.title || '').trim() || 'Untitled';
const norm = t => String(t || 'Standard').trim().toLowerCase();

/* --------------------------------- the songs --------------------------------- */
// Who has to know them: the booking's line-up, else the act's members, else whoever is marked on the song.
function players(list, b) {
  const on = [arr(b && b.people), arr((byId('acts', list.actId) || {}).members)].find(l => l.some(id => byId('people', id)));
  return on ? new Set(on) : null;
}
const known = (song, who) => Object.entries(song.ready && typeof song.ready === 'object' ? song.ready : {}).filter(([id, v]) => [0, 1, 2].includes(v) && byId('people', id) && (!who || who.has(id)));
// Why a song is not picked for the person, or ''. They can still tick it.
function reason(song, who, b) {
  if (arr(b && b.requests).some(r => r && r.kind === 'dont' && r.songId === song.id)) return 'asked not to play it';
  const not = known(song, who).filter(([, v]) => v === 0).map(([id]) => String(byId('people', id).name || '').trim().split(/\s+/)[0] || 'Someone');
  if (not.length) return not.length === 1 ? `${not[0]} doesn’t know it yet` : `${not.length} people don’t know it yet`;
  if (song.status === 'idea' || song.status === 'writing' || song.stage === 'writing') return 'not finished yet';
  return secs(song) ? '' : 'no length';
}
// The act's repertoire not in the set yet: its own songs and those on its other setlists (with no act: every song).
export function repertoire(list) {
  const act = byId('acts', list.actId) ? list.actId : '', inSet = new Set(itemsOf(list).map(x => x.songId).filter(Boolean));
  const played = new Set(act ? arr(db.setlists).filter(s => s && s.actId === act).flatMap(s => itemsOf(s).map(x => x.songId)) : []);
  return arr(db.songs).filter(s => s && !inSet.has(s.id) && (!act || s.actId === act || played.has(s.id)));
}
// Where they go: the end, or before the encore when the set has one.
function placeIn(items) {
  let at = items.length;
  while (at > 0 && items[at - 1].encore) at--;
  const br = items.findIndex(x => x.isBreak && /encore/i.test(String(x.title || '')));
  return br >= 0 ? Math.min(at, br) : at;
}
const withSongs = (list, ids) => { const items = itemsOf(list), at = placeIn(items); return { ...list, items: [...items.slice(0, at), ...ids.map(songId => ({ id: uid(), songId })), ...items.slice(at)] }; };

/* ---------------------------------- the mix ---------------------------------- */
// How alike two songs in a row are: the same key, a tempo close to the last, a retune.
const alike = (a, b) => (!a || !b ? 0 : (a.key && a.key === b.key ? 2 : 0) + (Number(a.bpm) > 0 && Number(b.bpm) > 0 && Math.abs(a.bpm - b.bpm) < 8 ? 1.5 : 0) + (norm(a.tuning) !== norm(b.tuning) ? 1 : 0));
// The picked songs in an order that changes key and tempo as it goes, after the song before them.
function arrange(songs, prev) {
  const left = [...songs], out = []; let cost = 0;
  while (left.length) {
    let k = 0; for (let i = 1; i < left.length; i++) if (alike(prev, left[i]) < alike(prev, left[k])) k = i;
    cost += alike(prev, left[k]); [prev] = left.splice(k, 1); out.push(prev);
  }
  return { out, cost };
}
const shuffled = a => { const l = [...a]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
export const mixKey = ids => [...ids].sort().join();
// Song ids that fit in the time left without going over, in playing order; [] when none does. skip: songs the person
// unticked; seen: mixes already shown; prev: the one on screen (another is as unlike it as the time allows).
export function pickMix(list, minutes, { booking = null, skip = new Set(), seen = new Set(), prev = [] } = {}) {
  const who = players(list, booking), items = itemsOf(list), at = placeIn(items), base = setlistLength(list).sec;
  // The gaps, as model.setlistLength counts them: one song of a second says what the first join costs, two the next.
  const one = { title: '-', duration: 1 }, probe = n => setlistLength({ ...list, items: [...items.slice(0, at), ...Array(n).fill(one), ...items.slice(at)] }).sec;
  const first = probe(1) - base - 1, gap = probe(2) - probe(1) - 1, room = minutes * 60 - base - first + gap; // each song then costs its length and a gap
  const pool = repertoire(list).filter(s => !skip.has(s.id) && !reason(s, who, booking) && secs(s) + gap <= room);
  const before = items.slice(0, at).reverse().find(x => !x.isBreak && x.songId), last = before ? byId('songs', before.songId) : null, old = new Set(prev);
  let best = null;
  for (let t = 0; pool.length && t < TRIES; t++) {
    const inn = [], out = []; let left = room;
    for (const s of shuffled(pool)) { const c = secs(s) + gap; if (c <= left) { inn.push(s); left -= c; } else out.push(s); }
    // More than a minute short: one song changed for a longer one that still fits.
    if (left > 60) {
      let sw = null;
      inn.forEach((a, i) => out.forEach(b => { const more = secs(b) - secs(a); if (more > (sw ? sw.more : 0) && more <= left) sw = { i, b, more }; }));
      if (sw) { inn[sw.i] = sw.b; left -= sw.more; }
    }
    const o = arrange(inn, last), ids = o.out.map(s => s.id);
    // Thirty seconds left empty weigh as much as one point: the time first, then variety and who nearly knows it.
    const score = Math.max(0, left - 60) / 30 + o.cost / inn.length / 2 + inn.filter(s => known(s, who).some(([, v]) => v === 1)).length / 2
      + (seen.has(mixKey(ids)) ? 5 : 0) + 2 * ids.filter(id => old.has(id)).length / ids.length + Math.random() / 2;
    if (!best || score < best.score) best = { score, ids };
  }
  return best ? best.ids : [];
}

/* --------------------------------- the sheet --------------------------------- */
// The length of the set when a show says it: the one the editor was opened from, else the next show with this setlist.
function setMinutes(id, b) {
  const len = x => (x && x.kind === 'show' && Number(x.setLength) > 0 ? Math.round(Number(x.setLength)) : 0);
  return len(b) || len(arr(db.bookings).filter(x => x && x.setlistId === id && x.status !== 'cancelled' && x.date && lastDay(x) >= todayISO() && len(x)).sort(byDayPlay)[0]);
}
const clamp = v => { const n = Math.round(Number(v)); return n > 0 ? Math.min(MAX, n) : 0; };

// opts: { target (minutes in the editor's Slot), bookingId, onAdd({ ids: the new items', minutes }) }.
export function openSetFill(id, { target = 0, bookingId = '', onAdd = null } = {}) {
  if (!byId('setlists', id)) return;
  const booking = () => (bookingId ? byId('bookings', bookingId) : null);
  let minutes = clamp(target) || clamp(setMinutes(id, booking())), rows = [], open = false, queued = false, unsub = null, done = false, s = null;
  const on = new Set(), skip = new Set(), seen = new Set();
  const input = h('input', { id: 'sf-min', type: 'number', min: 1, max: MAX, step: 1, inputMode: 'numeric', value: minutes || '', placeholder: '45', 'aria-label': 'Length of the set, in minutes',
    oninput: e => { minutes = clamp(e.target.value); seen.clear(); mix(); draw(); } });
  const out = h('div', { class: 'sg-live sf-out' });
  const body = h('div', { class: 'sg-live sf', tabIndex: -1 },
    h('label', { class: 'sg-f sf-len' }, h('span', null, 'Length of the set'), h('span', { class: 'sg-unit' }, input, h('span', { 'aria-hidden': 'true' }, 'min'))), out);

  function mix(other = false) {
    const list = byId('setlists', id); if (!list) return;
    const ids = minutes ? pickMix(list, minutes, { booking: booking(), skip, seen, prev: other ? rows : [] }) : [];
    rows = ids; on.clear(); ids.forEach(x => on.add(x)); seen.add(mixKey(ids));
  }
  function another() {
    rows.forEach(x => { if (!on.has(x)) skip.add(x); }); // unticked: not wanted in the next one either
    const was = mixKey(rows);
    if (seen.size > 40) { seen.clear(); seen.add(was); }
    mix(true); draw();
    if (mixKey(rows) === was) toast('No other mix fits the time');
  }
  const tick = (song, yes) => { if (yes) { on.add(song.id); skip.delete(song.id); if (!rows.includes(song.id)) rows.push(song.id); } else on.delete(song.id); draw(); };
  const row = (song, why = '') => h('label', { class: 'check sg-pick-row', 'data-song': song.id },
    h('input', { type: 'checkbox', 'data-fk': 'sf-' + song.id, checked: on.has(song.id), onchange: e => tick(song, e.target.checked) }),
    h('span', { class: 'sg-pick-text' }, h('span', { class: 'sg-pick-t' }, titleOf(song)),
      h('span', { class: 'small muted' }, [shortKey(song.key), Number(song.bpm) > 0 && song.bpm + ' BPM', secs(song) > 0 && fmtDur(secs(song)), why].filter(Boolean).join(' · '))));
  const newSong = list => h('button', { type: 'button', class: 'btn primary', id: 'sf-new', onclick: () => import('./pages/songs.js').then(m => m.editSong({ actId: list.actId || '' })) }, '+ New song');

  function draw() {
    queued = false; if (done) return;
    const list = byId('setlists', id); if (!list) { s.close(); return; }
    const a = document.activeElement, key = a && out.contains(a) ? a.dataset.fk || a.id : '', b = booking(), who = players(list, b);
    const left = repertoire(list), there = new Map(left.map(x => [x.id, x]));
    rows = rows.filter(x => there.has(x)); [...on].forEach(x => { if (!there.has(x)) on.delete(x); });
    const base = setlistLength(list), next = withSongs(list, rows.filter(x => on.has(x))), len = setlistLength(next), n = on.size, spare = minutes * 60 - len.sec, over = spare < 0;
    const others = left.filter(x => !rows.includes(x.id)).sort((x, y) => titleOf(x).localeCompare(titleOf(y), undefined, { sensitivity: 'base', numeric: true }));
    const free = others.filter(x => !skip.has(x.id) && !reason(x, who, b));
    const act = byId('acts', list.actId) ? actName(list.actId) : '';
    const say = !left.length ? (arr(db.songs).some(x => x && (!act || x.actId === list.actId)) ? `Every song${act ? ` by ${act}` : ''} is in this set already.` : `Add ${act ? `${act}’s` : 'your'} songs first, with their lengths.`)
      : !minutes ? 'Say how long the set is, and songs that fit are picked for you.'
        : rows.length ? '' : base.sec >= minutes * 60 ? 'The set fills the time already.' : free.length ? `No other song fits the ${fmtDur(spare)} left.` : 'No other song is ready to pick. Look below to see why.';
    out.replaceChildren(...[
      minutes > 0 && left.length > 0 && h('div', { role: 'status' },
        h('p', { class: 'sf-answer' + (over ? ' warn' : '') }, over ? Math.ceil(len.sec / 60) : Math.round(len.sec / 60), ` of ${minutes} min`),
        h('p', { class: 'small muted' }, [over ? `${fmtDur(-spare)} over` : `${fmtDur(spare)} to spare`, base.songs > 0 && `${fmtDur(base.sec)} in the set now`, len.missing > 0 && `${plural(len.missing, 'song')} without a length, so it runs longer`].filter(Boolean).join(' · '))),
      say && h('p', { class: 'sf-say' }, say),
      !left.length && h('div', { class: 'actions' }, newSong(list)),
      rows.length > 0 && h('div', { class: 'sf-list', role: 'group', 'aria-label': 'Songs to add' }, rows.map(x => row(there.get(x), reason(there.get(x), who, b)))),
      minutes > 0 && others.length > 0 && h('details', { class: 'twirl sf-more', open, ontoggle: e => { if (open !== e.currentTarget.open) { open = e.currentTarget.open; draw(); } } },
        h('summary', { 'data-fk': 'sf-others' }, h('span', { class: 'twirl-name' }, `Other songs (${others.length})`)),
        open && h('div', { class: 'twirl-body' }, h('div', null, others.map(x => row(x, reason(x, who, b)))))),
      minutes > 0 && (rows.length > 0 || (others.length > 0 && open)) && h('div', { class: 'sg-pick-bar' },
        rows.length > 0 && free.length > 0 && h('button', { type: 'button', class: 'btn ghost', id: 'sf-again', onclick: another }, 'Try another mix'),
        h('button', { type: 'button', class: 'btn primary', id: 'sf-add', disabled: !n, onclick: add }, n ? `Add ${plural(n, 'song')}` : 'Add songs')),
    ].filter(Boolean));
    if (key) (out.querySelector(`[data-fk="${CSS.escape(key)}"]`) || out.querySelector('#' + CSS.escape(key)) || body).focus({ preventScroll: true });
  }
  function add() {
    const list = byId('setlists', id), ids = rows.filter(x => on.has(x)); if (!list || !ids.length) return;
    const had = new Set(itemsOf(list)), items = withSongs(list, ids).items;
    done = true;
    if (!patch('setlists', id, { items })) { done = false; return; } // refused by the licence: nothing is stored, and its sheet says so
    tickShows(id);
    if (onAdd) onAdd({ ids: items.filter(x => !had.has(x)).map(x => x.id), minutes });
    s.close();
    toast(`Added ${plural(ids.length, 'song')}`);
  }
  s = sheet(TITLE, body, { onClose: () => { done = true; if (unsub) unsub(); unsub = null; } });
  mix(); draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(() => { if (!done && minutes && !rows.length) mix(); draw(); }); } });
  if (minutes) body.focus({ preventScroll: true }); else input.focus({ preventScroll: true });
}

sheetTutorial(TITLE, [
  { title: 'Length of the set', text: 'From the show when it has a set length. Change it and songs are picked again.', target: ['.sf-len'] },
  { title: 'How it fits', text: 'The whole set with the ticked songs and the gaps between them.', target: ['.sf-answer', '.sf-say'] },
  { title: 'The songs', text: 'Songs of this act that are not in the set yet, with a change of key and tempo from one to the next. Untick any you don’t want.', target: ['.sf-list'] },
  { title: 'Another mix', text: 'Different songs for the same time. Unticked ones stay out.', target: ['#sf-again'] },
  { title: 'Add', text: 'They go at the end, or before the encore. What is in the set stays as it is.', target: ['#sf-add'] },
]);
