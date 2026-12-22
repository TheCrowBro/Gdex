// Royalty checklist: which songs are registered in the four places that pay, from Songs ⋯ More (docs/layout.md;
// docs/developers.md, The thirty). A tick is song.reg[key] = true. Names only: nothing here links or asks anyone.
import { h, toast, empty } from './util.js';
import { db, byId, patch } from './store.js';
import { SONG_STATUS, actName } from './model.js';
import { sheetTutorial } from './tour.js';
import { liveSheet } from './setlist.js';
import { openSong, editSong, splitTotal, splitOk, REG, regCount } from './pages/songs.js';

const TITLE = 'Royalty checklist', SHORT = 5; // songs before "Show all"
// key → the word under its tick, its full name, what it pays for, and examples by country.
const PLACES = {
  pro: ['Performing', 'Performing rights (PRO)', 'The song played live, on air or in public.', 'US: ASCAP or BMI. UK: PRS.'],
  mlc: ['Mechanicals', 'Mechanicals', 'The song streamed, downloaded or pressed.', 'US: The MLC. UK: MCPS.'],
  exchange: ['Recording', 'Sound recording', 'The recording played on air or in public (neighbouring rights).', 'US: SoundExchange (digital radio). UK: PPL.'],
  content: ['Content ID', 'YouTube Content ID', 'The recording used in other people’s videos.', 'Anywhere: usually through your distributor.'],
};
const str = v => (typeof v === 'string' || Number.isFinite(v) ? String(v).trim() : '');
const titleOf = s => str(s.title) || 'Untitled';
const ticked = (s, k) => !!s.reg && s.reg[k] === true;
// What the song itself lacks before it can be registered everywhere.
function lacks(s) {
  const splits = (Array.isArray(s.splits) ? s.splits : []).filter(Boolean);
  return [!splits.length ? 'No splits agreed' : !splitOk(splitTotal(splits)) ? 'Splits not at 100%' : '', !str(s.isrc) && 'No ISRC'].filter(Boolean);
}
// Done: ticked in all four, with its splits and its ISRC. The total, the list and the Done fold all count by this.
const isDone = s => regCount(s) === REG.length && !lacks(s).length;
// Released songs first, then the nearest to it; A to Z. A tick never moves a song up or down the list.
const rank = s => SONG_STATUS.findIndex(x => x[0] === s.status);
const inOrder = list => [...list].sort((a, b) => rank(b) - rank(a) || titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: 'base', numeric: true }));

export function openRoyalties() {
  let every = false, doneOpen = false, whoOpen = false;
  const todo = () => inOrder(db.songs.filter(s => !isDone(s)));
  const few = list => (every ? list : list.slice(0, SHORT));
  const tickKey = (id, k) => `ry-${id}-${k}`;

  function tick(id, k, on, ctx) {
    const s = byId('songs', id); if (!s) return;
    const was = isDone(s), at = few(todo()).findIndex(x => x.id === id);
    const reg = s.reg && typeof s.reg === 'object' && !Array.isArray(s.reg) ? { ...s.reg } : {};
    if (on) reg[k] = true; else delete reg[k];
    const rec = patch('songs', id, { reg });
    if (!rec) return ctx.repaint(); // refused by the licence: the tick shows what is stored
    // The song left the list (or Done): the focus goes to the one in its place, never to nothing.
    const shown = few(todo());
    if (!was && isDone(rec)) {
      toast(`“${titleOf(rec)}” is fully registered`);
      const next = shown[Math.min(at, shown.length - 1)];
      ctx.focus(next ? 'ry-open-' + next.id : 'ry-done');
    } else if (was && !isDone(rec)) ctx.focus(shown.some(x => x.id === id) ? tickKey(id, k) : 'ry-all');
  }
  const cell = (s, k, ctx) => h('label', { class: 'ry-tick' },
    h('input', { type: 'checkbox', checked: ticked(s, k), 'aria-label': `${PLACES[k][1]}: ${titleOf(s)}`, 'data-fk': tickKey(s.id, k), onchange: e => tick(s.id, k, e.target.checked, ctx) }),
    h('span', { 'aria-hidden': 'true' }, PLACES[k][0]));
  function row(s, acts, ctx) {
    const words = lacks(s).join(' · '), act = acts && actName(s.actId);
    return h('div', { class: 'card ry-song' },
      h('button', { type: 'button', class: 'ry-open', 'data-fk': 'ry-open-' + s.id, onclick: () => openSong(s.id) },
        h('strong', { class: 'ry-title' }, titleOf(s)), (act || words) && h('span', { class: 'small' }, act && h('span', { class: 'ry-act muted' }, act), act && words && ' · ', words && h('span', { class: 'ry-lacks' }, words))),
      // Two pairs, so large text on a small phone gives two rows of two, never three and one.
      h('div', { class: 'ry-ticks' }, [REG.slice(0, 2), REG.slice(2)].map(pair => h('div', { class: 'ry-pair' }, pair.map(k => cell(s, k, ctx))))));
  }
  const fold = (cls, name, count, open, set, kids) => h('details', { class: 'twirl ' + cls, open, ontoggle: e => set(e.currentTarget.open) },
    h('summary', { 'data-fk': cls }, h('span', { class: 'twirl-name' }, name), count && h('span', { class: 'tag' }, count)),
    h('div', { class: 'twirl-body' }, kids));

  liveSheet(TITLE, ctx => {
    const n = db.songs.length;
    if (!n) return empty('Add your songs first. Then tick where each one is registered, so its royalties reach you.', h('button', { class: 'btn primary', type: 'button', onclick: () => editSong({}) }, '+ Add a song'));
    const left = todo(), done = inOrder(db.songs.filter(isDone)), acts = new Set(db.songs.map(s => actName(s.actId))).size > 1;
    const answer = left.length ? [h('b', null, `${done.length} of ${n}`), ` ${n === 1 ? 'song' : 'songs'} fully registered`] : n === 1 ? 'Your song is fully registered' : [h('b', null, `All ${n}`), ' songs fully registered'];
    return [
      h('p', { class: 'ry-answer', role: 'status' }, answer),
      !db.songs.some(regCount) && h('p', { class: 'ry-why muted small' }, 'Tick each place a song is registered, so its royalties reach you.'),
      left.length > 0 && h('div', { class: 'list ry-list' }, few(left).map(s => row(s, acts, ctx))),
      few(left).length < left.length && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ry-all', onclick: () => { every = true; ctx.focus('ry-open-' + left[SHORT].id); ctx.repaint(); } }, `Show all (${left.length})`),
      done.length > 0 && fold('ry-done', 'Done', String(done.length), doneOpen, v => { doneOpen = v; }, done.map(s => row(s, acts, ctx))),
      fold('ry-who', 'Who to register with', '', whoOpen, v => { whoOpen = v; }, REG.map(k => h('p', { class: 'small' }, h('strong', null, PLACES[k][1] + ':'), ' ', PLACES[k][2], h('span', { class: 'ry-eg muted' }, PLACES[k][3])))),
    ];
  }, { cls: 'ry-sheet' });
}

sheetTutorial(TITLE, [
  { title: 'Fully registered', text: 'Songs ticked in all four places, with their splits agreed and an ISRC.', target: ['.ry-answer', '.ry-sheet .empty'] },
  { title: 'What’s missing', text: 'Tick a place once the song is registered there. Tap the song’s name to add its splits or ISRC.', target: ['.ry-list', '.ry-done'] },
  { title: 'Who to register with', text: 'What each one pays for, with examples for the US and the UK.', target: ['.ry-who'] },
]);
