// Album board (docs/layout.md; docs/developers.md, The next thirty, 27): the songs of a release, an album or everything,
// by stage, from demo to done. Opened from Songs → ⋯ More, or from a release's own line (js/releases.js) with { releaseId }.
// A song's place is song.stage. Its Status, set in the song's form or on a session, is the same fact in the app's older
// words, so a move here writes both, and a Status changed elsewhere since wins over the stage (stageOf).
import { h, fmtShort, daysUntil, todayISO, announce } from './util.js';
import { db, byId, patch } from './store.js';
import { actName, albumOf, albumKey, bookingTitle } from './model.js';
import { liveSheet } from './setlist.js';
import { sheetTutorial } from './tour.js';
import { openSong } from './pages/songs.js';
import { toFix, openMixNotes } from './mixnotes.js';
import { plural, releaseDay } from './bookings-kit.js';

const TITLE = 'Album board', SHORT = 5; // songs of one stage before "Show all"
// Its key, its name, the Status it is, and what a song there still needs.
const STAGES = [['demo', 'Demo', 'demo', 'to demo'], ['writing', 'Writing', 'writing', 'to write'], ['recording', 'Recording', 'recording', 'to record'],
  ['mixing', 'Mixing', 'mixing', 'to mix'], ['mastering', 'Mastering', 'mixing', 'to master'], ['done', 'Done', 'mastered', '']];
const OF_STATUS = { idea: 'demo', demo: 'demo', writing: 'writing', recording: 'recording', mixing: 'mixing', mastered: 'done', released: 'done' };
const at = key => STAGES.findIndex(s => s[0] === key);
const str = x => (typeof x === 'string' ? x.trim() : '');
const list = x => (Array.isArray(x) ? x : []);
const titleOf = s => str(s.title) || 'Untitled song';
const byTitle = (a, b) => titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: 'base', numeric: true });

export function stageOf(s) {
  const said = OF_STATUS[str(s.status)], own = STAGES[at(s.stage)];
  return own && (!said || said === OF_STATUS[own[2]]) ? own[0] : said || 'demo';
}
const songsOf = r => [...new Set(list(r && r.songIds))].map(id => byId('songs', id)).filter(Boolean);
const doneOf = songs => songs.filter(s => stageOf(s) === 'done').length;
const mastered = songs => (doneOf(songs) === songs.length ? 'All mastered' : `${doneOf(songs)} of ${songs.length} mastered`);
// The line on a release's own sheet; '' while no songs are picked for it.
export const boardLine = r => { const songs = songsOf(r); return songs.length ? `${TITLE}: ${mastered(songs).replace('All', 'all')}` : ''; };
// "3 of 10 mastered · next: 2 to mix": next is the stage nearest to finished.
function answer(songs) {
  const next = [...STAGES].reverse().find(([key]) => key !== 'done' && songs.some(s => stageOf(s) === key));
  return mastered(songs) + (next ? ` · next: ${songs.filter(s => stageOf(s) === next[0]).length} ${next[3]}` : '');
}
function dayLine(r) {
  const d = releaseDay(r), n = d ? daysUntil(d) : 0;
  return !d ? 'No release day yet' : n < 0 ? 'Out already' : n === 0 ? 'Out today' : `Out ${fmtShort(d)} · ${plural(n, 'day')}`;
}

/* ------------------------------- what can be looked at ------------------------------- */
// Releases with songs, the next out first; albums typed on songs; releases already out; every song.
function sets() {
  const today = todayISO(), far = r => releaseDay(r) || '9999';
  const releases = db.releases.filter(r => songsOf(r).length).sort((a, b) => far(a).localeCompare(far(b)))
    .map(r => ({ key: 'r:' + r.id, name: str(r.title) || 'Untitled release', group: far(r) < today ? 'Out already' : 'Releases', release: r, songs: songsOf(r) }));
  const albums = new Map();
  for (const s of db.songs) {
    const name = albumOf(s); if (!name) continue;
    const key = `a:${str(s.actId)}:${albumKey(name)}`;
    if (!albums.has(key)) albums.set(key, { key, name, group: 'Albums', songs: [] });
    albums.get(key).songs.push(s);
  }
  // An album that is also a release is listed once, as the release.
  const known = new Set(releases.map(x => `a:${str(x.release.actId)}:${albumKey(x.name)}`));
  return [...releases.filter(x => x.group === 'Releases'), ...[...albums.values()].filter(x => !known.has(x.key)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    ...releases.filter(x => x.group !== 'Releases').reverse(), { key: 'all', name: 'All songs', group: '', songs: [...db.songs] }];
}
function picker(all, set, pick) {
  const opt = x => h('option', { value: x.key, selected: x === set }, x.name);
  return h('label', { class: 'field ab-set' }, h('span', null, 'Showing'), h('select', { 'data-fk': 'ab-set', onchange: e => pick(e.target.value) },
    [...new Set(all.map(x => x.group))].map(g => { const own = all.filter(x => x.group === g).map(opt); return g ? h('optgroup', { label: g }, own) : own; })));
}

/* ------------------------------- open mix notes ------------------------------- */
// A deliverable is about the songs of its session that its name says ("Final mix – Home Again" is not about Home), or
// about all of them when it names none.
const plain = t => ` ${str(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')} `;
function about(item, songs) {
  let words = plain(item.t); const named = [];
  for (const s of [...songs].sort((a, b) => plain(b.title).length - plain(a.title).length)) { const t = plain(s.title); if (t.trim() && words.includes(t)) { named.push(s); words = words.split(t).join(' | '); } }
  return named.length ? named : songs;
}
function openNotes(songs) {
  const mine = new Set(songs);
  return db.bookings.filter(b => b.status !== 'cancelled').flatMap(b => {
    const own = songsOf(b); if (!own.some(s => mine.has(s))) return [];
    return list(b.deliverables).filter(x => x && x.id).map(item => ({ b, item, n: toFix(b.id, item.id) })).filter(x => x.n && about(x.item, own).some(s => mine.has(s)));
  });
}

/* ------------------------------- the board ------------------------------- */
export function openAlbumBoard(ctx) {
  let chosen = ctx && ctx.releaseId ? 'r:' + ctx.releaseId : '', moved = null; // moved: the last move, for Undo
  const full = new Set(), open = new Set();
  // Noted at the tap: the toggle event comes later, and a redraw before it would shut the fold again.
  const fold = (id, attrs, ico, name, sub, body) => h('details', { class: 'twirl', ...attrs, open: open.has(id) },
    h('summary', { 'data-fk': 'ab-fold-' + id, onclick: () => { if (!open.delete(id)) open.add(id); } }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, ico), h('span', null, h('span', { class: 'twirl-name' }, name), sub && h('span', { class: 'twirl-sub' }, sub))), h('div', { class: 'twirl-body' }, body));

  liveSheet(TITLE, sheet => {
    if (!db.songs.length) return null;
    const all = sets(), set = all.find(x => x.key === chosen) || all[0];
    chosen = set.key;
    const acts = new Set(set.songs.map(s => str(s.actId))).size, notes = set.key === 'all' ? [] : openNotes(set.songs);

    const move = (s, to, after) => {
      const was = { stage: s.stage, status: s.status };
      if (stageOf(s) === to || !patch('songs', s.id, { stage: to, status: STAGES[at(to)][2] })) return sheet.repaint();
      moved = { id: s.id, to, was }; announce(`${titleOf(s)}: ${STAGES[at(to)][1]}`); sheet.focus(after);
    };
    const row = (s, i, mine) => {
      const next = STAGES[at(stageOf(s)) + 1], near = mine[i + 1] || mine[i - 1], after = near ? (next ? 'ab-next-' : 'ab-to-') + near.id : 'ab-undo';
      return h('div', { class: 'ab-song' },
        h('button', { type: 'button', class: 'ry-open', 'data-fk': 'ab-song-' + s.id, onclick: () => openSong(s.id) }, h('strong', { class: 'ab-title' }, titleOf(s)), acts > 1 && actName(s.actId) && h('span', { class: 'muted small' }, actName(s.actId))),
        next && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ab-next-' + s.id, 'aria-label': `Move ${titleOf(s)} on to ${next[1]}`, onclick: () => move(s, next[0], after) }, `${next[1]} →`),
        h('span', { class: 'ab-to' }, h('span', { 'aria-hidden': 'true' }, '⋯'), h('select', { 'data-fk': 'ab-to-' + s.id, 'aria-label': `Stage of ${titleOf(s)}`, onchange: e => move(s, e.target.value, after) },
          STAGES.map(([key, name]) => h('option', { value: key, selected: key === stageOf(s) }, name)))));
    };
    const rows = (key, mine) => [h('div', { class: 'ab-list' }, (full.has(key) ? mine : mine.slice(0, SHORT)).map((s, i) => row(s, i, mine))),
      mine.length > SHORT && !full.has(key) && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ab-all-' + key, onclick: () => { full.add(key); sheet.focus('ab-song-' + mine[SHORT].id); sheet.repaint(); } }, `Show all (${mine.length})`)];
    const groups = STAGES.map(([key, name]) => {
      const mine = set.songs.filter(s => stageOf(s) === key).sort(byTitle); if (!mine.length) return null;
      return key === 'done' ? fold(key, { 'data-stage': key }, '✓', `${name} (${mine.length})`, '', rows(key, mine))
        : h('section', { class: 'sg-group', 'data-stage': key, 'aria-label': name }, h('h3', null, h('span', null, name), h('span', { class: 'sg-count' }, plural(mine.length, 'song'))), rows(key, mine));
    });

    const song = moved && byId('songs', moved.id);
    if (moved && (!song || stageOf(song) !== moved.to)) moved = null; // changed again since, here or elsewhere
    return [
      h('div', { class: 'ab-top' }, h('p', { class: 'ab-answer' }, h('strong', null, answer(set.songs))), set.release && h('p', { class: 'muted ab-day' }, dayLine(set.release))),
      all.length > 1 && picker(all, set, key => { chosen = key; moved = null; full.clear(); sheet.repaint(); }),
      ...groups,
      notes.length > 0 && fold('notes', { 'data-fold': 'notes' }, '📝', 'Mix notes', `${notes.reduce((t, x) => t + x.n, 0)} to fix`, notes.map(({ b, item, n }) =>
        h('button', { type: 'button', class: 'ry-open ab-note', 'data-fk': `ab-note-${b.id}-${item.id}`, onclick: () => openMixNotes(b, item.id) }, h('strong', null, str(item.t) || 'Untitled'), h('span', { class: 'muted small' }, `${n} to fix · ${bookingTitle(b)}`)))),
      moved && h('div', { class: 'mc-undo ab-undo' }, h('span', null, `${titleOf(song)}: ${STAGES[at(moved.to)][1]}`), h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ab-undo', onclick: () => {
        const m = moved; if (!patch('songs', m.id, m.was)) return;
        moved = null; announce('Undone'); sheet.focus('ab-song-' + m.id);
      } }, 'Undo')),
    ];
  }, { cls: 'ab' });
}

sheetTutorial(TITLE, [
  { title: 'Album board', text: 'How many songs are mastered, and what is nearest to finished. Showing picks a release, an album or all songs.', target: ['.ab-top'] },
  { title: 'Move a song', text: 'Tap the button to send it to its next stage. ⋯ puts it at any stage. Its Status in Songs follows.', target: ['.ab-song'] },
]);
