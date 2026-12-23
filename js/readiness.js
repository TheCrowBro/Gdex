// Song readiness: who in an act knows which songs, from Songs ⋯ More (docs/layout.md; docs/developers.md, The next
// thirty, 06). A mark is song.ready[personId] = 0 (not yet), 1 (nearly) or 2 (knows it); no mark is not known either.
import { h, sheet, empty, byName, fmtShort } from './util.js';
import { db, byId, patch, subscribe, upcoming } from './store.js';
import { actName } from './model.js';
import { actWord } from './roles.js';
import { sheetTutorial } from './tour.js';
import { liveSheet } from './setlist.js';
import { editSong } from './pages/songs.js';
import { openAct } from './pages/acts.js';

const TITLE = 'Song readiness', ONE = 'Who knows it', SHORT = 5; // songs before "Show all"
const LEVELS = ['Not yet', 'Nearly', 'Knows it'];
const str = v => (typeof v === 'string' || Number.isFinite(v) ? String(v).trim() : '');
const titleOf = s => str(s.title) || 'Untitled';
const nameOf = p => str(p.name) || 'No name';
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const members = act => [...new Set(act && Array.isArray(act.members) ? act.members : [])].map(id => byId('people', id)).filter(Boolean);
// A person's mark on a song: 0, 1 or 2, or null when they have none.
const levelOf = (s, id) => (s && isMap(s.ready) && [0, 1, 2].includes(s.ready[id]) ? s.ready[id] : null);

// readyOf(song, act) → { state, who } for the act's members now (act: the act or its id; the song's own act when left
// out). state: null when nobody is marked, else the lowest mark, no mark counting as 0, so 2 is "everyone knows it".
// who: [{ id, name, level }] of those who don't know it yet, least ready first; level is null for someone not marked.
export function readyOf(song, act) {
  const a = typeof act === 'string' ? byId('acts', act) : act || (song && byId('acts', song.actId));
  const all = members(a).map(p => ({ id: p.id, name: nameOf(p), level: levelOf(song, p.id) }));
  const who = all.filter(x => x.level !== 2).sort((x, y) => (x.level || 0) - (y.level || 0));
  return { state: all.some(x => x.level !== null) ? Math.min(...all.map(x => x.level || 0)) : null, who };
}
// The song's own sheet: "Everyone" or "2 of 4", and nothing until someone in its act is marked.
export function knownBy(song) {
  const { state, who } = readyOf(song), n = members(byId('acts', song.actId)).length;
  return state === null ? '' : who.length ? `${n - who.length} of ${n}` : 'Everyone';
}

/* ------------------------------- the lists ------------------------------- */
const known = (s, team) => team.reduce((t, p) => t + (levelOf(s, p.id) || 0), 0);
const isReady = (s, act) => readyOf(s, act).state === 2;
// "Not yet: Leo · Nearly: Maya": two names at most, then a number. A first name two members share is given in full.
function whoWords(s, act, team) {
  const { state, who } = readyOf(s, act), first = n => n.split(/\s+/)[0];
  if (state === null) return 'Not marked yet';
  const short = n => (team.filter(p => first(nameOf(p)) === first(n)).length > 1 ? n : first(n));
  return [[0, 'Not yet'], [1, 'Nearly'], [null, 'Not marked']].map(([lv, word]) => {
    const l = who.filter(x => x.level === lv);
    return l.length ? `${word}: ${l.length > 2 ? `${l.length} people` : l.map(x => short(x.name)).join(', ')}` : '';
  }).filter(Boolean).join(' · ');
}
// The act's next show with songs in its setlist, and those songs, each once: { date, songs } or null.
function nextSet(actId) {
  for (const b of upcoming()) {
    if (b.kind !== 'show' || b.actId !== actId) continue;
    const l = byId('setlists', b.setlistId), items = l && Array.isArray(l.items) ? l.items : [];
    const songs = [...new Set(items.map(it => it && it.songId))].map(id => byId('songs', id)).filter(Boolean);
    if (songs.length) return { date: b.date, songs };
  }
  return null;
}
// It opens on the act of the next show that has songs, else on the act with the most songs.
function firstAct(acts) {
  const next = upcoming().find(b => b.kind === 'show' && acts.some(a => a.id === b.actId));
  const count = a => db.songs.filter(s => s.actId === a.id).length;
  return next ? next.actId : [...acts].sort((a, b) => count(b) - count(a))[0].id;
}

export function openReadiness() {
  let actId = '', every = false, readyOpen = false, setOnly = false;
  liveSheet(TITLE, ctx => {
    const acts = byName(db.acts.filter(a => db.songs.some(s => s.actId === a.id)), a => a.name);
    const loose = db.songs[0];
    if (!acts.length) return empty(`Mark who in the ${actWord()} knows each song. First say whose songs they are.`, h('button', { class: 'btn primary', type: 'button', 'data-fk': 'rd-song', onclick: () => editSong(loose || {}) }, loose ? `✎ Edit “${titleOf(loose)}”` : '+ Add a song'));
    if (!acts.some(a => a.id === actId)) actId = firstAct(acts);
    const act = byId('acts', actId), team = members(act), set = team.length ? nextSet(actId) : null, only = setOnly && !!set;
    const pickAct = acts.length > 1 && h('select', { id: 'rd-act', 'aria-label': `Songs of which ${actWord()}`, 'data-fk': 'rd-act', onchange: e => { actId = e.target.value; every = false; ctx.repaint(); } },
      acts.map(a => h('option', { value: a.id, selected: a.id === actId }, a.name || `Unnamed ${actWord()}`)));
    const setChip = set && h('button', { type: 'button', class: 'chip' + (only ? ' on' : ''), id: 'rd-set', 'data-fk': 'rd-set', 'aria-pressed': String(only), onclick: () => { setOnly = !only; every = false; ctx.repaint(); } }, 'Next show’s set');
    const pick = (pickAct || setChip) && h('div', { class: 'rd-pick' }, pickAct, setChip);
    if (!team.length) return [pick, empty(`Add who plays in ${actName(actId) || `this ${actWord()}`}, then mark who knows each song.`, h('button', { class: 'btn primary', type: 'button', 'data-fk': 'rd-team', onclick: () => { const id = actId; ctx.close(); openAct(id); } }, '+ Add members'))];

    const songs = byName(only ? set.songs : db.songs.filter(s => s.actId === actId), titleOf), n = songs.length;
    const ready = songs.filter(s => isReady(s, act)), left = songs.filter(s => !isReady(s, act)).sort((a, b) => known(a, team) - known(b, team));
    const few = every ? left : left.slice(0, SHORT), all = only ? ` for ${fmtShort(set.date)}` : team.length > 1 ? ' for everyone' : '', fresh = songs.every(s => readyOf(s, act).state === null); // fresh: nobody is marked at all
    const row = (s, list) => h('button', { type: 'button', class: 'card tap rd-song', 'data-fk': 'rd-open-' + s.id, onclick: () => openOne(list.map(x => x.id), s.id, actId) },
      h('strong', null, titleOf(s)), !fresh && !isReady(s, act) && h('span', { class: 'rd-who muted small' }, whoWords(s, act, team)));
    return [
      h('p', { class: 'ry-answer rd-answer', role: 'status' }, left.length ? [h('b', null, `${ready.length} of ${n}`), ` ${n === 1 ? 'song' : 'songs'} ready${all}`] : n === 1 ? `The song is ready${all}` : [h('b', null, `All ${n}`), ` songs ready${all}`]),
      pick,
      fresh && h('p', { class: 'rd-why muted small' }, 'Tap a song to mark who knows it.'),
      left.length > 0 && h('div', { class: 'list rd-list' }, few.map(s => row(s, left))),
      few.length < left.length && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'rd-all', onclick: () => { every = true; ctx.focus('rd-open-' + left[SHORT].id); ctx.repaint(); } }, `Show all (${left.length})`),
      ready.length > 0 && h('details', { class: 'twirl rd-ready', open: readyOpen, ontoggle: e => { readyOpen = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'rd-ready' }, h('span', { class: 'twirl-name' }, 'Ready'), h('span', { class: 'tag' }, String(ready.length))),
        h('div', { class: 'twirl-body' }, ready.map(s => row(s, ready)))),
    ];
  }, { cls: 'ry-sheet rd-sheet' });
}

/* ------------------------------- one song ------------------------------- */
// Each member with the three choices. ids: the songs of the list it was tapped in, for Next song; that order stays while
// it is open, however the marks change the list behind it.
function openOne(ids, id, actId) {
  const body = h('div', { class: 'rd-one' }), under = [...document.querySelectorAll('.rd-sheet')].pop();
  let queued = false, close = () => {}, unsub = () => {};
  const mark = marks => {
    const s = byId('songs', id); if (!s) return;
    if (!patch('songs', id, { ready: { ...(isMap(s.ready) ? s.ready : {}), ...marks } })) draw(); // refused by the licence: what is stored shows again
  };
  function draw(top) {
    queued = false;
    const s = byId('songs', id), team = members(byId('acts', actId));
    if (!s || !team.length) return close();
    const a = document.activeElement, fk = body.contains(a) && a.dataset.fk, next = ids.slice(ids.indexOf(id) + 1).find(x => byId('songs', x));
    body.replaceChildren(
      h('h2', { class: 'rd-title', tabindex: '-1' }, titleOf(s)),
      ...team.map(p => h('div', { class: 'rd-person' }, h('span', { class: 'pref-label', id: 'rd-n-' + p.id }, nameOf(p)),
        h('div', { class: 'seg wide', role: 'group', 'aria-labelledby': 'rd-n-' + p.id }, LEVELS.map((word, i) => {
          const on = levelOf(s, p.id) === i;
          return h('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), 'data-fk': `rd-${p.id}-${i}`, onclick: () => mark({ [p.id]: i }) }, word);
        })))),
      h('div', { class: 'actions' },
        team.length > 1 && !isReady(s, byId('acts', actId)) && h('button', { type: 'button', class: 'btn ghost', id: 'rd-everyone', 'data-fk': 'rd-everyone', onclick: () => mark(Object.fromEntries(team.map(p => [p.id, 2]))) }, 'Everyone knows it'),
        h('button', { type: 'button', class: 'btn primary', id: 'rd-next', 'data-fk': 'rd-next', onclick: () => { if (!next) return close(); id = next; draw(true); } }, next ? 'Next song' : 'Done')));
    if (top) { body.parentElement.scrollTop = 0; body.querySelector('h2').focus({ preventScroll: true }); }
    else if (fk) (body.querySelector(`[data-fk="${CSS.escape(fk)}"]`) || body.querySelector('#rd-next')).focus({ preventScroll: true });
  }
  // The song may have left its place in the list behind: the focus then goes to that sheet, never to nothing.
  ({ close } = sheet(ONE, body, { onClose: () => { unsub(); if (under && under.isConnected && !under.contains(document.activeElement)) under.focus({ preventScroll: true }); } }));
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Ready songs', text: 'The songs everyone in the act knows.', target: ['.rd-answer', '.rd-sheet .empty'] },
  { title: 'Still to learn', text: 'Least ready first. Tap a song to mark who knows it.', target: ['.rd-list', '.rd-ready', '.rd-sheet'] },
  { title: 'The next show', text: 'With a setlist on the next show, you can look at just those songs.', target: ['.rd-pick', '.rd-sheet'] },
]);
sheetTutorial(ONE, [
  { title: 'Who knows it', text: 'Pick Not yet, Nearly or Knows it for each person. It saves as you tap.', target: ['.rd-person'] },
  { title: 'The next song', text: 'Goes on to the next song in the list.', target: ['#rd-next'] },
]);
