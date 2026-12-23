// Releases (docs/layout.md; docs/developers.md, The thirty): each release with its day and a short job list dated back from
// it. Opened from Songs → ⋯ More, or from its one line when a job is due. A record (db.releases): { id, title, type, actId,
// date, songIds, tasks: [{ id, t, due, done }], notes }. How a job is read, and when it is due, is decided in one place,
// js/bookings-kit.js (releaseJobs, releaseJobsDue), which the Songs page reads without fetching this file.
import { h, empty, toast, todayISO, fmtShort, parseISO, daysUntil, uid } from './util.js';
import { db, byId, upsert, patch, remove } from './store.js';
import { actName } from './model.js';
import { openForm } from './form.js';
import { liveSheet } from './setlist.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { actWord } from './roles.js';
import { daysIcs } from './ics.js';
import { saveFile } from './print.js';
import { dueLine, runPlus } from './plus.js';
import { boardLine } from './album-board.js';
import { addDays, daysBetween, capital, plural, sortByName, releaseJobs, releaseJobsDue, releaseDay } from './bookings-kit.js';

const LIST = 'Releases', ONE = 'Release', NEW = 'New release', EDIT = 'Edit release', NEW_JOB = 'New job', EDIT_JOB = 'Edit job';
const SHORT = 5, SOON = 3; // rows before "Show all": a list, and what to do next
const TYPES = [['single', 'Single'], ['ep', 'EP'], ['album', 'Album']];
// The jobs a new release starts with, and how many days before the release each is due.
const JOBS = [['Masters finished', 42], ['Artwork finished', 35], ['Send to your distributor', 28], ['Pitch it to playlists', 21], ['Pre-save link ready', 14], ['Register the songs', 14], ['Announce it', 7], ['Release-day posts', 0]];

const str = x => (typeof x === 'string' ? x.trim() : '');
const titleOf = r => str(r.title) || 'Untitled release';
const typeOf = r => (TYPES.find(t => t[0] === r.type) || TYPES[0])[1];
const songsOf = r => (Array.isArray(r.songIds) ? r.songIds : []).map(id => byId('songs', id)).filter(Boolean);
// The year is said only for a day far off (over ten months either way).
const day = x => (Math.abs(daysUntil(x)) < 300 ? fmtShort(x) : parseISO(x).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
const out = r => !!releaseDay(r) && releaseDay(r) < todayISO();

// "12 days · 3 of 8 done"
function whenLine(r) {
  const d = releaseDay(r), n = d ? daysUntil(d) : 0, jobs = releaseJobs(r);
  return [d && (n > 0 ? plural(n, 'day') : n === 0 ? 'Out today' : 'Out'), jobs.length > 0 && `${jobs.filter(j => j.done).length} of ${jobs.length} done`].filter(Boolean).join(' · ');
}
const aboutLine = (r, type) => [actName(r.actId), type && typeOf(r), releaseDay(r) ? day(releaseDay(r)) : 'No date'].filter(Boolean).join(' · ');
function dueText(j) {
  if (!j.due) return 'No date';
  const n = daysUntil(j.due);
  return n < 0 ? `Late: was due ${day(j.due)}` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due ${day(j.due)}`;
}
const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999');

/* ------------------------------- changes ------------------------------- */
const saveJobs = (id, change) => { const r = byId('releases', id); return r ? patch('releases', id, { tasks: change(releaseJobs(r)) }) : null; };
function tick(id, job, done) {
  const ok = saveJobs(id, list => list.map(j => (j.id === job.id ? { ...j, done } : j)));
  if (ok) toast(done ? `Done: ${job.t}` : 'Back on the list');
  return !!ok;
}
// The first jobs, each its days before the release and never before today; a release already out needs none.
const firstJobs = date => (date < todayISO() ? [] : JOBS.map(([t, before]) => { const due = addDays(date, -before); return { id: uid(), t, due: due < todayISO() ? todayISO() : due, done: false }; }));
// The day moved: the jobs still open move as many days with it, never into the past.
function movedJobs(r, date) {
  const was = releaseDay(r), n = was && date ? daysBetween(was, date) : 0, today = todayISO();
  return releaseJobs(r).map(j => { if (!n || j.done || !j.due) return j; const due = addDays(j.due, n); return { ...j, due: due < today ? (j.due < today ? j.due : today) : due }; });
}

function editRelease(r = {}) {
  const isNew = !r.id, word = actWord();
  openForm({
    title: isNew ? NEW : EDIT, saveLabel: isNew ? 'Add' : 'Save', confirmDelete: 'Delete this release and its jobs?',
    values: { title: str(r.title), type: (TYPES.find(t => t[0] === r.type) || TYPES[0])[0], actId: isNew ? (db.acts.length === 1 ? db.acts[0].id : '') : byId('acts', r.actId) ? r.actId : '', date: releaseDay(r), notes: str(r.notes) },
    fields: [
      { key: 'title', label: 'Title', required: true, placeholder: 'e.g. Harbour Lights' },
      { key: 'type', label: 'Type', type: 'select', options: TYPES },
      db.acts.length > 0 && { key: 'actId', label: capital(word), type: 'select', options: [['', `No ${word}`], ...sortByName(db.acts).map(a => [a.id, a.name || `Unnamed ${word}`])] },
      { key: 'date', label: 'Release day', type: 'date', required: true, hint: isNew ? 'Not sure yet? Guess: the jobs move with it.' : 'Jobs still to do move with it.' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
    ].filter(Boolean),
    onSave: v => {
      if (isNew) {
        const made = upsert('releases', { ...v, songIds: [], tasks: firstJobs(v.date) });
        if (made) { toast('Release added'); openRelease(made.id); }
        return;
      }
      const now = byId('releases', r.id); if (!now) return;
      const moved = releaseDay(now) && releaseDay(now) !== v.date && releaseJobs(now).some(j => !j.done && j.due);
      if (patch('releases', r.id, { ...v, tasks: movedJobs(now, v.date) })) toast(moved ? 'Saved. The jobs moved too' : 'Saved');
    },
    onDelete: isNew ? null : () => { if (remove('releases', r.id) !== false) toast('Release deleted'); },
  });
}
function editJob(id, job = {}) {
  const isNew = !job.id;
  openForm({
    title: isNew ? NEW_JOB : EDIT_JOB, saveLabel: isNew ? 'Add' : 'Save', confirmDelete: 'Delete this job?', values: { t: job.t || '', due: job.due || '' },
    fields: [{ key: 't', label: 'Job', required: true, placeholder: 'e.g. Film the video' }, { key: 'due', label: 'Due', type: 'date' }],
    onSave: v => { if (saveJobs(id, list => (isNew ? [...list, { id: uid(), t: v.t, due: v.due, done: false }] : list.map(j => (j.id === job.id ? { ...j, ...v } : j))))) toast(isNew ? 'Job added' : 'Saved'); },
    onDelete: isNew ? null : () => { if (saveJobs(id, list => list.filter(j => j.id !== job.id))) toast('Job deleted'); },
  });
}

/* ------------------------------- pieces both sheets use ------------------------------- */
// A job: the box ticks it; its words open it (in a release) or its release (on the list, where `of` names it).
function jobRow(r, j, { of = '', next, open }) {
  const key = `${r.id}-${j.id}`, late = !j.done && j.due && j.due < todayISO();
  const box = h('input', { type: 'checkbox', checked: j.done, 'aria-label': `Done: ${j.t}`, id: 'rl-tick-' + key, 'data-fk': 'rl-tick-' + key, onchange: () => { if (next) next(); if (!tick(r.id, j, box.checked)) box.checked = j.done; } });
  return h('div', { class: 'card card-row rl-job' + (j.done ? ' done' : ''), 'data-job': j.id }, h('label', { class: 'check' }, box),
    h('button', { type: 'button', class: 'rl-open', 'data-fk': 'rl-job-' + key, onclick: open }, h('strong', null, j.t),
      !(j.done && !of) && h('span', { class: 'small ' + (late ? 'rl-late' : 'muted') }, [dueText(j), of].filter(Boolean).join(' · '))));
}
// Five rows (or n), then "Show all"; and folds that stay as they were left while the sheet is open.
function pieces() {
  const full = new Set(), open = new Set();
  return {
    rows: (ctx, id, list, row, n = SHORT) => [h('div', { class: 'list' }, (full.has(id) ? list : list.slice(0, n)).map(row)),
      list.length > n && !full.has(id) && h('button', { type: 'button', class: 'btn ghost small', id: 'rl-all-' + id, onclick: () => { full.add(id); ctx.focus(row(list[n], n).querySelector('[data-fk]').dataset.fk); ctx.repaint(); } }, `Show all (${list.length})`)],
    fold: (id, ico, name, sub, body) => {
      const d = h('details', { class: 'twirl', 'data-group': id, open: open.has(id) }, h('summary', { id: 'rl-fold-' + id, 'data-fk': 'rl-fold-' + id }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, ico), h('span', null, h('span', { class: 'twirl-name' }, name), sub && h('span', { class: 'twirl-sub' }, sub))), h('div', { class: 'twirl-body' }, body));
      d.addEventListener('toggle', () => { if (d.open) open.add(id); else open.delete(id); });
      return d;
    },
  };
}
// Ticked, a row goes: the focus goes to the row after it, or to the button that is always there.
const nextKey = (list, i, r, last) => { const j = list[i + 1] || list[i - 1]; return j ? `rl-tick-${(j.r || r).id}-${(j.job || j).id}` : last; };

/* ------------------------------- one release ------------------------------- */
function openRelease(id) {
  const P = pieces();
  liveSheet(ONE, ctx => {
    const r = byId('releases', id); if (!r) return null;
    const jobs = releaseJobs(r), todo = jobs.filter(j => !j.done).sort(byDue), done = jobs.filter(j => j.done).sort(byDue);
    const row = list => (j, i) => jobRow(r, j, { next: () => ctx.focus(nextKey(list, i, r, 'rl-job-add')), open: () => editJob(id, j) });
    // Its act's songs, and any picked before that are another act's now.
    const picked = songsOf(r), ids = new Set(picked.map(s => s.id));
    const songs = db.songs.filter(s => ids.has(s.id) || !byId('acts', r.actId) || s.actId === r.actId).sort((a, b) => str(a.title).localeCompare(str(b.title), undefined, { numeric: true }));
    const songBox = s => { const key = 'rl-song-' + s.id, box = h('input', { type: 'checkbox', checked: ids.has(s.id), 'data-fk': key, onchange: () => {
      const now = songsOf(byId('releases', id) || {}).map(x => x.id).filter(x => x !== s.id);
      if (!patch('releases', id, { songIds: box.checked ? [...now, s.id] : now })) box.checked = ids.has(s.id);
    } }); return h('label', { class: 'check' }, box, h('span', null, str(s.title) || 'Untitled song')); };
    const board = dueLine(boardLine(r), () => runPlus('px-album', { releaseId: id }), 'rl-board'); if (board) board.dataset.fk = 'rl-board';
    return [
      h('div', null, h('h2', null, titleOf(r)), h('p', { class: 'muted' }, aboutLine(r, true)), whenLine(r) && h('p', { class: 'rl-when' }, whenLine(r))),
      str(r.notes) && h('p', { class: 'prewrap' }, str(r.notes)),
      h('section', { 'aria-label': 'Jobs' }, h('div', { class: 'rl-top' }, h('h3', null, 'Jobs'), h('button', { type: 'button', class: 'btn primary small', id: 'rl-job-add', 'data-fk': 'rl-job-add', onclick: () => editJob(id) }, '+ Job')),
        todo.length ? P.rows(ctx, 'todo', todo, row(todo)) : h('p', { class: 'muted' }, done.length ? 'All done.' : 'No jobs yet.')),
      done.length > 0 && P.fold('done', '✅', `Done (${done.length})`, '', done.map(row(done))),
      songs.length > 0 && P.fold('songs', '🎼', 'Songs', picked.length > 3 ? `${picked.length} picked` : picked.map(s => str(s.title) || 'Untitled song').join(', ') || 'None picked yet', h('div', { class: 'checks' }, songs.map(songBox))),
      board,
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', id: 'rl-edit', 'data-fk': 'rl-edit', onclick: () => editRelease(byId('releases', id) || r) }, '✎ Edit')),
    ];
  }, { cls: 'rl' });
}

/* ------------------------------- the list ------------------------------- */
const comingDays = () => { const today = todayISO(); return db.releases.flatMap(r => [
  ...releaseJobs(r).filter(j => !j.done && j.due >= today).map(j => ({ id: `${r.id}-${j.id}`, date: j.due, title: `${j.t}: ${titleOf(r)}`, note: actName(r.actId) })),
  ...(releaseDay(r) >= today ? [{ id: r.id, date: releaseDay(r), title: `${titleOf(r)} is out`, note: actName(r.actId) }] : [])]).sort((a, b) => a.date.localeCompare(b.date)); };
function exportDays() {
  saveFile(daysIcs(comingDays(), 'Tourbook releases'), 'tourbook-releases.ics', 'text/calendar')
    .then(done => { if (done) toast('Calendar file saved. Open it to add the dates.'); }).catch(() => toast('The calendar file could not be saved here.'));
}
const releaseRow = r => h('div', { class: 'card card-row rl-row', 'data-id': r.id }, h('button', { type: 'button', class: 'rl-open', id: 'rl-' + r.id, 'data-fk': 'rl-' + r.id, onclick: () => openRelease(r.id) },
  h('strong', null, titleOf(r)), h('span', { class: 'muted small' }, aboutLine(r)), whenLine(r) && h('span', { class: 'small' }, whenLine(r))));

export function openReleases() {
  const P = pieces();
  liveSheet(LIST, ctx => {
    const add = h('button', { type: 'button', class: 'btn primary', id: 'rl-add', 'data-fk': 'rl-add', onclick: () => editRelease() }, '+ Release');
    if (!db.releases.length) return [empty('Plan a single, EP or album: pick its day, and get the jobs to do before it.', add)];
    const by = (a, b) => (releaseDay(a) || '9999').localeCompare(releaseDay(b) || '9999') || titleOf(a).localeCompare(titleOf(b));
    const coming = db.releases.filter(r => !out(r)).sort(by), past = db.releases.filter(out).sort((a, b) => by(b, a));
    const due = releaseJobsDue(), late = due.filter(x => x.late).length;
    const next = coming.flatMap(r => releaseJobs(r)).filter(j => !j.done && j.due).sort(byDue)[0];
    return [
      h('div', { class: 'rl-top' }, h('div', { class: 'rl-sum' }, h('strong', null, late ? `${plural(late, 'job')} late` : due.length ? `${plural(due.length, 'job')} due soon` : 'Nothing due yet'),
        !due.length && next && h('span', { class: 'muted small' }, `Next: ${next.t}, ${day(next.due)}`)),
      h('div', { class: 'rl-end' }, moreButton([comingDays().length > 0 && { ico: '📆', label: 'Export dates', sub: 'Jobs and release days as a calendar file (.ics)', id: 'rl-export', onclick: exportDays }], { name: 'More release tools', fk: 'rl-more' }), add)),
      due.length > 0 && h('section', { 'data-group': 'due', 'aria-label': 'Do next' }, h('h3', null, 'Do next'),
        P.rows(ctx, 'due', due, ({ r, job }, i) => jobRow(r, job, { of: titleOf(r), next: () => ctx.focus(nextKey(due, i, r, 'rl-add')), open: () => openRelease(r.id) }), SOON)),
      coming.length > 0 && h('section', { 'data-group': 'coming', 'aria-label': 'Coming out' }, h('h3', null, 'Coming out'), P.rows(ctx, 'coming', coming, releaseRow)),
      past.length > 0 && P.fold('past', '💿', `Out already (${past.length})`, '', P.rows(ctx, 'past', past, releaseRow)),
    ];
  }, { cls: 'rl' });
}

sheetTutorial(LIST, [
  { title: 'Releases', text: 'What’s late or due soon comes first, then your releases, the next one on top.', target: ['.rl'] },
  { title: '+ Release', text: 'Give it a title and a day. The jobs are dated back from it for you.', target: ['#rl-add'] },
]);
sheetTutorial(ONE, [
  { title: 'Jobs', text: 'The next one due is on top. Tick it when it’s done; tap its words to change it or its date.', target: ['.rl-job'] },
  { title: 'Songs', text: 'Tick the songs that are on it.', target: ['#rl-fold-songs'] },
  { title: 'Edit', text: 'Move the release day here, and the jobs still to do move with it.', target: ['#rl-edit'] },
]);
const FORM_STEPS = [{ title: 'Release day', text: 'The day it comes out. The jobs are dated back from it.', target: ['.sheet [data-key=date]'] }];
sheetTutorial(NEW, FORM_STEPS); sheetTutorial(EDIT, FORM_STEPS);
const JOB_STEPS = [{ title: 'Due', text: 'Songs reminds you three days before. Leave it empty for no reminder.', target: ['.sheet [data-key=due]'] }];
sheetTutorial(NEW_JOB, JOB_STEPS); sheetTutorial(EDIT_JOB, JOB_STEPS);
