// Scouting board (docs/layout.md; docs/developers.md, The next thirty): the acts being watched, from Watching to Signed, each
// with its next step and a date. Opened from Acts → ⋯ More, or one act of it (openScout) from the quiet line on that act's own
// page. It is kept on the act: act.scout = { stage, next, by, notes, town, followers, draw }, absent when off the board, and
// read only through js/bookings-kit.js scoutOf, which the act's page reads without fetching this file.
import { h, closeSheets, empty, toast, fmtShort, parseISO, todayISO } from './util.js';
import { db, byId, update } from './store.js';
import { seenStats, actNames, isLive, lastDate } from './model.js';
import { openForm } from './form.js';
import { liveSheet } from './setlist.js';
import { sheetTutorial } from './tour.js';
import { moreButton } from './more-menu.js';
import { actWord } from './roles.js';
import { SCOUT_STAGES, scoutOf, capital, plural, sortByName } from './bookings-kit.js';
import { openAct, addActNamed } from './pages/acts.js';

const BOARD = 'Scouting board', ONE = 'Scouting', ADD = 'Add to the board', EDIT = 'Edit scouting', SIDE = 'Side by side';
const SHORT = 5, MOST = 3; // rows before "Show all"; how many can be compared
const CLOSED = ['signed', 'passed']; // folded: nothing left to win
const nameOf = a => String(a.name || '').trim() || 'Unnamed act';
const stageName = id => SCOUT_STAGES.find(s => s[0] === id)[1];
const day = iso => (iso.slice(0, 4) === todayISO().slice(0, 4) ? fmtShort(iso) : parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }));
const score = n => (n == null ? '' : `${n}/100`);
const times = n => (n === 1 ? 'once' : plural(n, 'time'));

// The next step as a line: { text, late }, or null when there is none.
function step(s) {
  if (!s.next && !s.by) return null;
  const t = todayISO(), when = !s.by ? '' : s.by < t ? `was due ${day(s.by)}` : s.by === t ? 'today' : s.next ? day(s.by) : `by ${day(s.by)}`;
  return { text: [s.next || 'Next step', when].filter(Boolean).join(' · '), late: !!s.by && s.by < t };
}
const stepLine = (s, tag = 'span') => { const x = step(s); return x && h(tag, { class: x.late ? 'sc-late' : null }, x.text); };
// How many they draw: what was typed, else the crowd counted at their latest show (its report, or the tickets in its settlement).
function drawOf(a) {
  const typed = scoutOf(a).draw; if (typed) return typed;
  const n = b => [(b.report || {}).attendance, (b.settlement || {}).tickets].map(x => (x === '' || x == null ? NaN : Number(x))).find(x => Number.isInteger(x) && x > 0);
  const last = db.bookings.filter(b => b && b.actId === a.id && b.kind === 'show' && b.date && isLive(b) && lastDate(b) <= todayISO() && n(b)).sort((x, y) => y.date.localeCompare(x.date))[0];
  return last ? String(n(last)) : '';
}
// "seen 3 times · draws 140"
const facts = a => { const t = seenStats(a).times, d = drawOf(a); return [t > 0 && `seen ${times(t)}`, d && `draws ${d}`].filter(Boolean).join(' · '); };
// The next step due first; those without a day after them, by name.
const board = () => db.acts.filter(a => a && scoutOf(a)).sort((a, b) => (scoutOf(a).by || '9999').localeCompare(scoutOf(b).by || '9999') || nameOf(a).localeCompare(nameOf(b)));

/* ------------------------------- changes ------------------------------- */
// Changes an act's place on the board (null takes it off). True, or false when nothing was saved. Blank boxes are not kept.
function setScout(id, change) {
  if (!byId('acts', id)) return false;
  return !!update(d => {
    const a = d.acts.find(x => x.id === id), was = scoutOf(a) || {};
    if (change) a.scout = Object.fromEntries(Object.entries({ ...was, ...change }).filter(([, v]) => v !== '' && v != null)); else delete a.scout;
    a.updatedAt = Date.now();
  });
}
const KEYS = ['stage', 'next', 'by', 'notes', 'town', 'followers', 'draw'];
const only = v => Object.fromEntries(KEYS.map(k => [k, v[k] ?? '']));
const FIELDS = [
  { key: 'stage', label: 'Stage', type: 'select', options: SCOUT_STAGES },
  { key: 'next', label: 'Next step', placeholder: 'e.g. Call their manager' },
  { key: 'by', label: 'By', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
  { key: 'town', label: 'Town' },
  { key: 'followers', label: 'Followers', placeholder: 'e.g. 12,000' },
  { key: 'draw', label: 'Usual draw', placeholder: 'e.g. 150' },
];
function foldRest(form) {
  const boxes = ['town', 'followers', 'draw'].map(k => form.querySelector(`[data-key="${k}"]`)), said = boxes.map(b => b.value).filter(Boolean).join(' · ');
  const fields = boxes.map(b => b.closest('.field')), at = fields[0].previousSibling;
  at.after(h('details', { class: 'twirl ml-fold' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, 'More details'), h('span', { class: 'twirl-sub' }, said || 'Town, followers and usual draw'))), h('div', { class: 'twirl-body' }, fields)));
}
// typed: what was typed in "+ Act" for one already here, laid over what is kept so nothing is lost or changed unseen.
function editScout(a, typed = {}) {
  openForm({ title: EDIT, values: { ...scoutOf(a), ...typed }, fields: FIELDS, onReady: foldRest, onSave: v => { if (setScout(a.id, only(v))) toast('Saved'); } });
}
const items = () => sortByName(db.acts).map(a => { const s = scoutOf(a); return { id: a.id, name: nameOf(a), names: actNames(a), group: 0, sub: s ? `On the board: ${stageName(s.stage)}` : '' }; });
function addScout() {
  const word = actWord();
  openForm({
    title: ADD, saveLabel: 'Add',
    fields: [{ key: 'actId', textKey: 'name', label: capital(word), type: 'combo', items, words: { many: word + 's', fresh: `New. They’ll be added to your ${word}s too.` }, placeholder: 'Type a name' }, ...FIELDS],
    onReady: form => {
      foldRest(form);
      const box = form.querySelector('[data-key=actId]'); box.required = true;
      // Nothing typed, or two of that name: the form stays (the line under the box asks for a pick), and none is made twice.
      form.parentNode.addEventListener('submit', e => { if (e.target !== form || (box.value.trim() && !box.dataset.tied)) return; e.preventDefault(); e.stopPropagation(); box.focus(); }, true);
    },
    onSave: v => {
      const a = byId('acts', v.actId) || (v.name && addActNamed(v.name)); if (!a) return; // refused by the licence, which says so
      if (scoutOf(a)) { toast(`${nameOf(a)} is already on the board`); return editScout(a, Object.fromEntries(Object.entries(only(v)).filter(([k, x]) => x && !(k === 'stage' && x === SCOUT_STAGES[0][0])))); }
      if (setScout(a.id, only(v))) toast('On the board');
    },
  });
}

/* ------------------------------- one act ------------------------------- */
export function openScout(id) {
  liveSheet(ONE, () => {
    const a = byId('acts', id), s = scoutOf(a); if (!s) return null;
    const st = seenStats(a), line = [st.latest != null && `last score ${score(st.latest)}`, facts(a), s.town, s.followers && `${s.followers} followers`].filter(Boolean).join(' · ');
    return [
      h('div', { class: 'ws-sum' }, h('h2', null, nameOf(a)), h('p', null, stageName(s.stage)), line && h('p', { class: 'muted' }, capital(line))),
      step(s) && h('div', { class: 'card card-row' }, h('div', { class: 'ws-sum' }, h('span', { class: 'muted small' }, 'Next step'), stepLine(s, 'strong')),
        h('button', { type: 'button', class: 'btn ghost small', id: 'sc-done', 'data-fk': 'sc-done', onclick: () => { if (setScout(id, { next: '', by: '' })) toast('Step done'); } }, '✓ Done')),
      s.notes && h('p', { class: 'sc-notes' }, s.notes),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'sc-edit', 'data-fk': 'sc-edit', onclick: () => editScout(byId('acts', id)) }, step(s) ? '✎ Edit' : '+ Next step'),
        h('button', { type: 'button', class: 'btn ghost', id: 'sc-act', onclick: () => { closeSheets(); openAct(id); } }, `Open the ${actWord()}`),
        moreButton([{ ico: '✕', label: 'Take off the board', sub: 'Their page and scores stay', id: 'sc-off', onclick: () => { if (setScout(id, null)) toast('Taken off the board'); } }], { name: 'More for this act', fk: 'sc-more' })),
    ];
  }, { cls: 'ws' });
}

/* ------------------------------- side by side ------------------------------- */
// One measure after another, each with its name over the acts' answers; a measure nobody has is left out.
const MEASURES = [
  ['Stage', a => stageName(scoutOf(a).stage)],
  ['Last score', a => score(seenStats(a).latest)],
  ['Average score', a => score(seenStats(a).avg)],
  ['Times seen', a => seenStats(a).times],
  ['Last seen', a => { try { return seenStats(a).last ? day(seenStats(a).last) : ''; } catch { return ''; } }],
  ['Draw', drawOf],
  ['Followers', a => scoutOf(a).followers],
  ['Town', a => scoutOf(a).town],
  ['Next step', a => stepLine(scoutOf(a))],
];
function openSide(ids) {
  liveSheet(SIDE, () => {
    const acts = ids.map(id => byId('acts', id)).filter(a => a && scoutOf(a)); if (acts.length < 2) return null;
    const scored = acts.filter(a => seenStats(a).avg != null).sort((a, b) => seenStats(b).avg - seenStats(a).avg), top = scored.length > 1 && seenStats(scored[0]).avg > seenStats(scored[1]).avg && scored[0];
    return [
      top && h('p', { class: 'aw-answer' }, `Best average: ${nameOf(top)}, ${score(seenStats(top).avg)}`),
      h('table', { class: 'sc-side' },
        h('thead', null, h('tr', null, acts.map(a => h('th', { scope: 'col' }, nameOf(a))))),
        MEASURES.map(([name, of]) => [name, acts.map(of)]).filter(([, vals]) => vals.some(Boolean)).map(([name, vals]) => h('tbody', null,
          h('tr', null, h('th', { scope: 'rowgroup', colspan: String(acts.length) }, name)),
          h('tr', null, vals.map(v => h('td', null, v === 0 ? '0' : v || '–')))))),
    ];
  }, { cls: 'ws' });
}

/* ------------------------------- the board ------------------------------- */
function row(a) {
  const s = scoutOf(a), n = seenStats(a).latest, about = facts(a);
  return h('button', { type: 'button', class: 'card tap ws-row ws-seen', id: 'sc-' + a.id, 'data-fk': 'sc-' + a.id, onclick: () => openScout(a.id) },
    h('span', null, h('strong', null, nameOf(a)), stepLine(s), about && h('span', { class: 'muted small' }, capital(about))), n != null && h('b', null, score(n)));
}
export function openScouting() {
  const full = new Set(), open = new Set(), picked = new Set(); let picking = false;
  liveSheet(BOARD, ctx => {
    const all = board(), word = actWord(), of = id => all.filter(a => scoutOf(a).stage === id);
    const add = () => h('button', { type: 'button', class: 'btn primary', id: 'sc-add', 'data-fk': 'sc-add', onclick: addScout }, `+ ${capital(word)}`);
    if (!all.length) return [empty(`Keep the ${word}s you’re scouting here, from watching to signed, each with a next step.`, add())];
    for (const id of picked) if (!all.some(a => a.id === id)) picked.delete(id);
    if (all.length < 2) picking = false;
    const tick = a => h('label', { class: 'card check sc-pick' },
      h('input', { type: 'checkbox', checked: picked.has(a.id), disabled: !picked.has(a.id) && picked.size >= MOST, 'data-fk': 'sc-tick-' + a.id, onchange: e => { if (e.target.checked) picked.add(a.id); else picked.delete(a.id); ctx.repaint(); } }), h('span', null, nameOf(a)));
    const one = picking ? tick : row;
    const rows = (id, list) => [h('div', { class: 'list' }, (full.has(id) ? list : list.slice(0, SHORT)).map(one)),
      list.length > SHORT && !full.has(id) && h('button', { type: 'button', class: 'btn ghost small', id: 'sc-all-' + id, onclick: () => { full.add(id); ctx.focus((picking ? 'sc-tick-' : 'sc-') + list[SHORT].id); ctx.repaint(); } }, `Show all (${list.length})`)];
    const fold = id => { const list = of(id); if (!list.length) return null;
      const d = h('details', { class: 'twirl', open: open.has(id) }, h('summary', { id: 'sc-fold-' + id, 'data-fk': 'sc-fold-' + id }, h('span', { class: 'twirl-name' }, `${stageName(id)} (${list.length})`)), h('div', { class: 'twirl-body' }, rows(id, list)));
      d.addEventListener('toggle', () => { if (d.open) open.add(id); else open.delete(id); }); return d; };
    const live = all.filter(a => !CLOSED.includes(scoutOf(a).stage)), next = all.find(a => scoutOf(a).by && scoutOf(a).stage !== 'passed'), by = next && scoutOf(next).by;
    const mode = on => { picking = on; picked.clear(); ctx.focus(on ? 'sc-cancel' : 'sc-compare'); ctx.repaint(); };
    return [
      h('div', { class: 'aw-head' },
        picking ? h('p', { class: 'aw-answer' }, 'Tick two or three')
          : h('div', { class: 'ws-sum aw-answer' }, h('span', null, live.length ? `${plural(live.length, word)} in play` : 'Nobody in play'), next && h('span', { class: 'small ' + (by < todayISO() ? 'sc-late' : 'muted') }, `${by < todayISO() ? 'Late' : by === todayISO() ? 'Today' : 'Next'}: ${nameOf(next)}${by === todayISO() ? '' : ' · ' + day(by)}`)),
        h('div', { class: 'actions' }, picking ? h('button', { type: 'button', class: 'btn ghost', id: 'sc-cancel', 'data-fk': 'sc-cancel', onclick: () => mode(false) }, 'Cancel')
          : [all.length > 1 && h('button', { type: 'button', class: 'btn ghost', id: 'sc-compare', 'data-fk': 'sc-compare', onclick: () => mode(true) }, 'Compare'), add()])),
      SCOUT_STAGES.filter(([id]) => !CLOSED.includes(id)).map(([id, name]) => { const list = of(id); return list.length > 0 && h('section', { id: 'sc-g-' + id }, h('h3', null, name), rows(id, list)); }),
      CLOSED.map(fold),
      picking && h('div', { class: 'lo-foot' }, h('button', { type: 'button', class: 'btn primary', id: 'sc-go', 'data-fk': 'sc-go', disabled: picked.size < 2, onclick: () => openSide(all.filter(a => picked.has(a.id)).map(a => a.id)) }, picked.size ? `Compare (${picked.size})` : 'Compare')),
    ];
  }, { cls: 'ws sc' });
}

sheetTutorial(BOARD, () => [
  { title: BOARD, text: `The ${actWord()}s you’re scouting, by stage, with the next step due first. Tap one to change it.`, target: ['.sc section', '.sc'] },
  { title: `+ ${capital(actWord())}`, text: 'Pick one you have, or type a new name.', target: ['#sc-add'] },
  { title: 'Compare', text: 'Tick two or three to see their scores and next steps side by side.', target: ['#sc-compare'] },
]);
sheetTutorial(ONE, [
  { title: 'The next step', text: 'Tick it off when it’s done, then add the next one.', target: ['#sc-done', '#sc-edit'] },
  { title: 'Edit', text: 'Move them to another stage, or note their town, followers and usual draw.', target: ['#sc-edit'] },
]);
sheetTutorial(SIDE, [{ title: SIDE, text: 'Each line compares them on one thing. Scores and times seen come from your log.', target: ['.sc-side'] }]);
sheetTutorial(ADD, () => [{ title: capital(actWord()), text: `Pick from your ${actWord()}s, or type a new name to add it to them too.`, target: ['.sheet [data-key=actId]'] }]);
sheetTutorial(EDIT, [{ title: 'Next step', text: 'What to do next, and by when. The board puts the soonest first.', target: ['.sheet [data-key=next]'] }]);
