// Rehearsal planner (docs/layout.md; docs/developers.md, The next thirty, 05): what to run at a rehearsal, and whether it fits.
// Bookings → ⋯ More, and the Songs box of a rehearsal that has a plan. The plan is the booking's own: booking.plan
// [{ id, songId, title, minutes, note }], a song's title read from the song while there is one.
import { h, empty, toast, uid, todayISO, fmtShort } from './util.js';
import { db, byId, patch, upcoming } from './store.js';
import { actName, addMinutes, bookingTitle, byDayPlay, fmtMin, isLive, lastDate, minutesBetween, playTime, venueOf } from './model.js';
import { openForm } from './form.js';
import { liveSheet } from './setlist.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { copyText, docHead, docFoot, plural, printDoc, textDate } from './show-common.js';
import { isoOk } from './bookings-kit.js';

const TITLE = 'Rehearsal planner', ADD = 'Add to the plan', EDIT = 'Edit this line';
const SHORT = 8, NEW_SONGS = 3, NO_LENGTH = 120; // rows before "Show all"; new songs suggested at once; the minutes to fill when a rehearsal has no finish time
const str = x => (typeof x === 'string' ? x.trim() : '');
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const len = min => fmtMin(min).replace(' 00m', '');
const mins = x => { const n = Math.round(Number(x)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1440) : ''; };
const list = x => (Array.isArray(x) ? x : []);

/* ------------------------------- the plan, read ------------------------------- */
// The lines as they are drawn and stored again: each with an id of its own, a song that is still here or a title.
export function planOf(b) {
  const seen = new Set();
  return list(b && b.plan).map((x, i) => {
    if (!obj(x)) return null;
    const song = byId('songs', x.songId), title = song ? '' : str(x.title); if (!song && !title) return null;
    let id = str(x.id); if (!id || seen.has(id)) id = `line-${i}`; seen.add(id);
    return { id, songId: song ? song.id : '', title, minutes: mins(x.minutes), note: str(x.note) };
  }).filter(Boolean);
}
const nameOf = x => (x.songId ? str((byId('songs', x.songId) || {}).title) || 'Untitled' : x.title);
const total = lines => lines.reduce((n, x) => n + (x.minutes || 0), 0);
// How long the rehearsal is, in minutes; 0 when it has no start or finish.
const lengthOf = b => { const n = minutesBetween(str(b.start), str(b.end)); return Number.isFinite(n) ? n : 0; };
// "6 songs · 2h 10m": for the closed box on the rehearsal's page. '' without a plan.
export function planSummary(b) {
  const lines = planOf(b), songs = lines.filter(x => x.songId).length;
  return lines.length ? [songs ? plural(songs, 'song') : plural(lines.length, 'line'), total(lines) && len(total(lines))].filter(Boolean).join(' · ') : '';
}
// Each line with the time it starts, while the rehearsal has a start.
function timed(b, lines) {
  let at = 0; const start = playTime(b);
  return lines.map(x => { const row = { ...x, name: nameOf(x), at: start ? addMinutes(start, at) : '' }; at += x.minutes || 0; return row; });
}
// The plan to read, on the rehearsal's own page.
export const planList = b => h('ol', { class: 'sg-mini', 'aria-label': 'Rehearsal plan' }, timed(b, planOf(b)).map((x, i) => h('li', null,
  h('span', { class: 'sg-mini-n' }, `${i + 1}.`), h('span', { class: 'sg-mini-t' }, x.name), h('span', { class: 'sg-mini-m' }, x.minutes ? len(x.minutes) : '—'))));

/* ------------------------------- who knows a song (song.ready) ------------------------------- */
// { marked, know, of, level: 0 (nobody) to 1 (everyone) }, among its act's members, or whoever was marked when it has none.
function readiness(song, actId) {
  const ready = obj(song.ready) ? song.ready : {}, act = byId('acts', actId) || byId('acts', song.actId);
  const members = [...new Set(list(act && act.members))].filter(id => byId('people', id));
  const who = members.length ? members : Object.keys(ready).filter(id => byId('people', id));
  const marks = who.map(id => Math.max(0, Math.min(2, Number(ready[id]) || 0)));
  return { marked: who.some(id => ready[id] != null), know: marks.filter(m => m === 2).length, of: who.length, level: who.length ? marks.reduce((a, m) => a + m, 0) / (2 * who.length) : 0 };
}
const readyLine = x => { const s = byId('songs', x.songId), r = s && readiness(s); return r && r.marked ? (r.know === r.of ? 'Everyone knows it' : `${r.know} of ${r.of} know it`) : ''; };
const inSets = () => new Set(db.setlists.flatMap(s => list(s && s.items).map(it => obj(it) && it.songId)));
// The minutes a song is given: longest for the ones least ready, one run through for a song everyone knows.
const minutesFor = (song, r, fresh) => (r.level === 1 ? Math.max(5, Math.ceil((Number(song.duration) || 0) / 60)) : (r.marked ? r.level < 0.5 : fresh) ? 20 : 10);

// What Suggest would add: the next show's set, least ready first, then new songs (on no setlist, not out yet), then the
// songs everyone knows, as many as fit the time left. { show, lines }.
function suggest(b) {
  const lines = planOf(b), have = new Set(lines.map(x => x.songId).filter(Boolean)), day = isoOk(b.date) ? b.date : todayISO();
  const setSongs = show => [...new Set(list((byId('setlists', show.setlistId) || {}).items).map(it => obj(it) && !it.isBreak && it.songId))].map(id => byId('songs', id)).filter(Boolean);
  const show = db.bookings.filter(x => x && x.kind === 'show' && isLive(x) && isoOk(x.date) && lastDate(x) >= day && (!b.actId || x.actId === b.actId) && setSongs(x).length).sort(byDayPlay)[0] || null;
  const actId = b.actId || (show && show.actId) || '', used = inSets();
  const rate = (song, fresh) => { const r = readiness(song, actId); return { song, level: r.level, minutes: minutesFor(song, r, fresh) }; };
  const set = show ? setSongs(show).filter(s => !have.has(s.id)).map(s => rate(s)).sort((x, y) => x.level - y.level) : []; // songs level with each other keep the set's order
  const fresh = db.songs.filter(s => s && actId && s.actId === actId && !used.has(s.id) && !have.has(s.id) && s.status !== 'released').map(s => rate(s, true)).filter(x => x.level < 1)
    .sort((x, y) => (Number(y.song.createdAt) || 0) - (Number(x.song.createdAt) || 0)).slice(0, NEW_SONGS);
  let left = (lengthOf(b) || NO_LENGTH) - total(lines);
  const out = [];
  for (const x of [...set.filter(s => s.level < 1), ...fresh, ...set.filter(s => s.level === 1)]) if (x.minutes <= left) { left -= x.minutes; out.push({ id: uid(), songId: x.song.id, title: '', minutes: x.minutes, note: '' }); }
  return { show: set.length ? show : null, lines: out };
}

/* ------------------------------- changes ------------------------------- */
const savePlan = (id, change) => { const b = byId('bookings', id); return b ? patch('bookings', id, { plan: change(planOf(b)) }) : null; };
function fill(id) {
  const b = byId('bookings', id); if (!b) return;
  const more = suggest(b).lines;
  if (savePlan(id, lines => [...lines, ...more])) toast(`${plural(more.length, 'song')} added`);
}
function editLine(id, x = null) {
  const b = byId('bookings', id); if (!b) return;
  const others = planOf(b).filter(o => !x || o.id !== x.id), at = x ? planOf(b).findIndex(o => o.id === x.id) : others.length;
  const songs = [...db.songs].sort((p, q) => str(p.title).localeCompare(str(q.title), undefined, { numeric: true }))
    .map(s => ({ id: s.id, name: str(s.title) || 'Untitled', group: b.actId && s.actId !== b.actId ? 1 : 0, sub: s.actId !== b.actId ? actName(s.actId) : '' })).sort((p, q) => p.group - q.group);
  openForm({
    title: x ? EDIT : ADD, saveLabel: x ? 'Save' : 'Add', confirmDelete: 'Take this off the plan?',
    values: x ? { songId: x.songId, title: x.title, minutes: x.minutes, note: x.note, place: String(at) } : { place: String(at) },
    fields: [
      { key: 'songId', textKey: 'title', label: 'Song, or anything else', type: 'combo', items: () => songs, words: { many: 'songs', fresh: 'Not one of your songs: it goes in as typed.' }, placeholder: 'e.g. Undertow, or warm-up' },
      { key: 'minutes', label: 'Minutes', type: 'number', min: 1, max: 1440 },
      { key: 'note', label: 'Note', placeholder: 'e.g. The new ending' },
      others.length > 0 && { key: 'place', label: 'Where', type: 'select', options: [['0', 'First'], ...others.map((o, i) => [String(i + 1), `After ${nameOf(o)}`])] },
    ].filter(Boolean),
    onReady: form => {
      const box = form.querySelector('[data-key=songId]'), min = form.querySelector('[data-key=minutes]'); box.required = true;
      if (!x) box.addEventListener('combochange', () => { const s = byId('songs', box.dataset.id); if (s && !min.value) min.value = minutesFor(s, readiness(s, b.actId), !inSets().has(s.id)); });
    },
    onSave: v => {
      const title = str(v.title); if (!v.songId && !title) return;
      const line = { id: x ? x.id : uid(), songId: v.songId || '', title: v.songId ? '' : title, minutes: mins(v.minutes), note: str(v.note) };
      if (savePlan(id, lines => { const rest = lines.filter(o => o.id !== line.id); rest.splice(others.length ? Number(v.place) : rest.length, 0, line); return rest; })) toast(x ? 'Saved' : 'Added');
    },
    onDelete: x ? () => { if (savePlan(id, lines => lines.filter(o => o.id !== x.id))) toast('Taken off the plan'); } : null,
  });
}

/* ------------------------------- on paper ------------------------------- */
const hours = b => { const s = playTime(b); return s ? (lengthOf(b) ? `${s}–${str(b.end)}` : s) : ''; };
function planText(b) {
  const lines = timed(b, planOf(b)), sum = total(lines);
  return [`Rehearsal plan: ${bookingTitle(b)}`, [isoOk(b.date) && textDate(b.date), hours(b), venueOf(b).name].filter(Boolean).join(' · '), '',
    ...lines.map(x => `${[x.at, x.name].filter(Boolean).join(' ')}${x.minutes ? ` (${len(x.minutes)})` : ''}${x.note ? `: ${x.note}` : ''}`), ...(sum ? ['', `Total: ${len(sum)}`] : [])].join('\n') + '\n';
}
function printPlan(b) {
  const lines = timed(b, planOf(b)), at = lines.some(x => x.at), note = lines.some(x => x.note), sum = total(lines);
  printDoc(h('div', { class: 'cs-doc' }, docHead(b, 'Rehearsal plan'),
    h('table', null, h('thead', null, h('tr', null, at && h('th', null, 'Time'), h('th', null, 'What'), h('th', null, 'Length'), note && h('th', null, 'Note'))),
      h('tbody', null, lines.map(x => h('tr', null, at && h('td', null, x.at), h('td', null, h('b', null, x.name)), h('td', null, x.minutes ? len(x.minutes) : ''), note && h('td', null, x.note))))),
    sum > 0 && h('p', null, `Total: ${len(sum)}`), docFoot()));
}

/* ------------------------------- the sheet ------------------------------- */
const rehearsals = () => upcoming().filter(b => b.kind === 'rehearsal');
const label = b => [isoOk(b.date) && fmtShort(b.date), bookingTitle(b)].filter(Boolean).join(' · ');
// b: the rehearsal to open on (its own page); else the next one.
export function openRehearsalPlan(b = null) {
  let on = b && b.kind === 'rehearsal' ? b.id : '', all = false;
  liveSheet(TITLE, ctx => {
    const coming = rehearsals(), now = byId('bookings', on) || coming[0];
    if (!now) return [empty('Book a rehearsal, then plan what to run and for how long.', h('button', { type: 'button', class: 'btn primary', id: 'rp-book', 'data-fk': 'rp-book',
      onclick: () => import('./pages/bookings.js').then(m => m.newBooking({ kind: 'rehearsal' }, { onSaved: r => { on = r.id; ctx.repaint(); } })).catch(() => toast('That could not be loaded. Check the connection and try again.')) }, '+ Rehearsal'))];
    on = now.id;
    const choices = coming.includes(now) ? coming : [now, ...coming], lines = timed(now, planOf(now)), sum = total(lines), room = lengthOf(now), more = suggest(now), over = room > 0 && sum > room;
    const head = h('div', { class: 'rp-head' }, choices.length > 1
      ? h('select', { id: 'rp-pick', 'data-fk': 'rp-pick', 'aria-label': 'Rehearsal', onchange: e => { on = e.target.value; all = false; ctx.repaint(); } }, choices.map(x => h('option', { value: x.id, selected: x.id === on }, label(x))))
      : h('p', null, label(now)));
    const add = main => h('button', { type: 'button', class: 'btn ' + (main ? 'primary' : 'ghost'), id: 'rp-add', 'data-fk': 'rp-add', onclick: () => editLine(on) }, '+ Add');
    if (!lines.length) {
      const why = !more.lines.length ? 'Add the songs to run, or anything else, with the minutes for each.' : more.show ? `Suggest fills it from your set for ${bookingTitle(more.show)} on ${fmtShort(more.show.date)}, least ready songs first.` : 'Suggest fills it with your newest songs.';
      return [head, h('div', { class: 'empty' }, h('p', null, why), h('div', { class: 'actions' }, more.lines.length > 0 && h('button', { type: 'button', class: 'btn primary', id: 'rp-suggest', 'data-fk': 'rp-add', onclick: () => fill(on) }, 'Suggest'), add(!more.lines.length)))];
    }
    const row = x => h('li', null, h('button', { type: 'button', class: 'card tap rp-row', 'data-id': x.id, 'data-fk': 'rp-' + x.id, onclick: () => editLine(on, planOf(byId('bookings', on)).find(o => o.id === x.id)) },
      x.at && h('span', { class: 'muted' }, x.at), h('span', { class: 'rp-what' }, h('strong', null, x.name), (x.note || readyLine(x)) && h('span', { class: 'muted small' }, [x.note, readyLine(x)].filter(Boolean).join(' · '))),
      h('span', { class: 'rp-min' }, x.minutes ? len(x.minutes) : '—')));
    return [head,
      h('div', { class: 'rl-top' }, h('div', { class: 'rl-sum' }, h('strong', { class: 'rp-sum' }, room ? `${len(sum)} of ${len(room)}` : sum ? `${len(sum)} planned` : 'No minutes yet'),
        h('span', { class: 'small ' + (over ? 'rl-late' : 'muted') }, !room ? 'Give the rehearsal a finish time to see if it fits.' : over ? `${len(sum - room)} too long` : sum === room ? 'It fits exactly' : `${len(room - sum)} free`)),
      h('div', { class: 'rl-end' }, moreButton([
        more.lines.length > 0 && { ico: '✨', label: 'Suggest more', sub: 'Fill the time left with songs that need work', id: 'rp-fill', onclick: () => fill(on) },
        { ico: '📋', label: 'Copy', sub: 'The plan as text, to send the band', id: 'rp-copy', onclick: () => copyText(planText(byId('bookings', on)), 'Plan copied') },
        { ico: '🖨', label: 'Print', sub: 'The plan on one page', id: 'rp-print', onclick: () => printPlan(byId('bookings', on)) },
        { ico: '🗑', label: 'Clear the plan', sub: 'Asks first. The songs stay in Songs', id: 'rp-clear', onclick: () => { if (confirm('Clear this plan?') && savePlan(on, () => [])) toast('Plan cleared'); } },
      ], { name: 'More for this plan', fk: 'rp-more' }), add(true))),
      h('ol', { class: 'rp-list', 'aria-label': 'Plan' }, (all ? lines : lines.slice(0, SHORT)).map(row)),
      lines.length > SHORT && !all && h('button', { type: 'button', class: 'btn ghost small', id: 'rp-all', onclick: () => { all = true; ctx.focus('rp-' + lines[SHORT].id); ctx.repaint(); } }, `Show all (${lines.length})`)];
  }, { cls: 'rl rp' });
}

sheetTutorial(TITLE, [
  { title: 'Which rehearsal', text: 'It opens on the next one. Pick another here.', target: ['#rp-pick'] },
  { title: 'Suggest', text: 'Fills the time from the next show’s set, the songs that need most work first, and your new songs.', target: ['#rp-suggest'] },
  { title: 'Does it fit?', text: 'The minutes planned, against how long the rehearsal is.', target: ['.rp .rl-sum'] },
  { title: 'The plan', text: 'What to run, in order. Tap a line to change it, move it or take it off.', target: ['.rp-row'] },
  { title: 'More', text: 'Copy the plan for the band, print it, or start again.', target: ['.rp .more-btn'] },
]);
const LINE_STEPS = [{ title: 'Song, or anything else', text: 'Type a few letters to pick a song, or type a line of your own, such as warm-up.', target: ['.sheet [data-key=songId]'] }];
sheetTutorial(ADD, LINE_STEPS); sheetTutorial(EDIT, LINE_STEPS);
