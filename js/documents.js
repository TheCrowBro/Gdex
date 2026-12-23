// Documents: when people's passports, visas and permits run out (docs/layout.md; docs/developers.md, The next thirty, 12).
// db.docs: { id, personId, kind, name, country, expires, notes }. Never a document's number: the form says so. One sheet, from
// People's ⋯ More, and one line on People while something has run out or will within its warning time. Whether a booking
// abroad needs one is not worked out: Tourbook cannot know.
import { h, sheet, empty, toast, todayISO, parseISO, daysUntil, ymd } from './util.js';
import { db, byId, upsert, remove, subscribe } from './store.js';
import { PEOPLE_GROUPS } from './model.js';
import { openForm } from './form.js';
import { fmtSpan } from './away.js';
import { dueLine, plusItems, runPlus } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Documents', SHORT = 5, TOOL = 'px-documents'; // SHORT: rows before "Show all"
const KINDS = [['passport', 'Passport'], ['visa', 'Visa'], ['permit', 'Permit'], ['licence', 'Driving licence'], ['other', 'Other']];
const PASSPORT_MONTHS = 6, DAYS = 60; // how long before the day each one warns
const text = v => (typeof v === 'string' ? v.trim() : '');
const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const nameOf = p => text(p && p.name) || 'No name';
const kindOf = r => (KINDS.some(k => k[0] === r.kind) ? r.kind : 'other');
const what = r => text(r.name) || (kindOf(r) === 'other' ? 'Document' : KINDS.find(k => k[0] === kindOf(r))[1]);
const whose = r => { const p = nameOf(byId('people', r.personId)); return `${p === 'No name' ? 'Someone' : p.split(/\s+/)[0]}’s ${text(r.name) || what(r).toLowerCase()}`; };

/* ------------------------------- what runs out, and when ------------------------------- */
// Every document that can be read, of a person still in People: what has run out first, then the soonest.
const all = () => (Array.isArray(db.docs) ? db.docs : []).filter(r => r && isIso(r.expires) && byId('people', r.personId))
  .sort((a, b) => a.expires.localeCompare(b.expires) || nameOf(byId('people', a.personId)).localeCompare(nameOf(byId('people', b.personId))));
const isOut = r => daysUntil(r.expires) < 0; // its last day still counts
function isSoon(r) {
  if (isOut(r)) return false;
  if (kindOf(r) !== 'passport') return daysUntil(r.expires) <= DAYS;
  const [y, m, d] = todayISO().split('-').map(Number), k = m - 1 + PASSPORT_MONTHS;
  return r.expires <= ymd(new Date(y, k, Math.min(d, new Date(y, k + 1, 0).getDate())));
}
const long = n => (n < 14 ? plural(n, 'day') : n < 60 ? plural(Math.round(n / 7), 'week') : n < 700 ? plural(Math.round(n / 30.44), 'month') : plural(Math.round(n / 365.25), 'year'));
const whenText = r => { const n = daysUntil(r.expires); return n < 0 ? `ran out ${n === -1 ? 'yesterday' : long(-n) + ' ago'}` : `runs out ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + long(n)}`; };
const outText = out => (out.length === 1 ? `${whose(out[0])} has run out` : `${out.length} documents have run out`);

// People's one line, while something has run out or will within its warning time, for a role that has the tool; else null.
export function documentsLine() {
  const list = all(), out = list.filter(isOut), soon = list.filter(isSoon);
  if (!(out.length + soon.length) || !plusItems('people').some(x => x.id === TOOL)) return null;
  const say = !soon.length ? outText(out)
    : out.length ? `${plural(out.length, 'document')} ${out.length === 1 ? 'has' : 'have'} run out, ${soon.length} ${soon.length === 1 ? 'runs' : 'run'} out soon`
      : soon.length > 1 ? `${soon.length} documents run out soon`
        : `${whose(soon[0])} runs out ${daysUntil(soon[0].expires) === 0 ? 'today' : fmtSpan(soon[0].expires)}`;
  return dueLine(say, () => runPlus(TOOL), 'dx-due');
}

/* ------------------------------- the form ------------------------------- */
function editDocument(rec = {}) {
  const stored = !!rec.id, rank = p => { const i = PEOPLE_GROUPS.findIndex(g => g[0] === p.group); return i < 0 ? 99 : i; };
  const people = [...db.people].sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
  openForm({
    title: stored ? 'Edit document' : 'Add a document', saveLabel: stored ? 'Save' : 'Add',
    values: { ...rec, personId: rec.personId || (people.length === 1 ? people[0].id : ''), kind: stored ? kindOf(rec) : 'passport', country: text(rec.country), name: text(rec.name), notes: text(rec.notes) },
    fields: [
      { key: 'personId', label: 'Who', type: 'select', options: [['', 'Choose…'], ...people.map(p => [p.id, nameOf(p)])] },
      { key: 'kind', label: 'What', type: 'select', options: KINDS },
      { key: 'country', label: 'Country' },
      { key: 'expires', label: 'Expires', type: 'date', required: true },
      { key: 'name', label: 'Name', placeholder: 'Tour visa, work permit…' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'Where it’s kept, when to renew…' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), wrap = k => at(k).closest('.field');
      at('personId').required = true;
      const said = [text(rec.name), text(rec.notes)].filter(Boolean).join(' · ');
      const fold = h('details', { class: 'twirl ml-fold' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, 'Name and notes'), h('span', { class: 'twirl-sub' }, said || 'If you want to keep them'))),
        h('div', { class: 'twirl-body' }, wrap('name'), wrap('notes')));
      const actions = form.querySelector('.form-actions');
      form.insertBefore(h('p', { class: 'muted small dx-hint' }, 'Don’t type document numbers here. The date is all Tourbook needs.'), actions);
      form.insertBefore(fold, actions);
      const kind = () => { const k = at('kind').value; at('country').placeholder = k === 'visa' || k === 'permit' ? 'Where it’s for' : 'Who issued it'; if (k === 'other') fold.open = true; };
      at('kind').addEventListener('change', kind); kind();
    },
    onSave: v => {
      if (!byId('people', v.personId)) return toast('That person was deleted meanwhile.');
      if (!isIso(v.expires)) return;
      const r = { ...(stored ? byId('docs', rec.id) || {} : {}), ...(stored ? { id: rec.id } : {}), personId: v.personId, kind: v.kind, name: v.name, country: v.country, expires: v.expires, notes: v.notes };
      if (upsert('docs', r)) toast(`${whose(r)} ${isOut(r) ? 'has run out' : 'runs out ' + fmtSpan(r.expires)}`);
    },
    confirmDelete: 'Delete this document’s date? This can’t be undone.',
    onDelete: stored ? () => { if (remove('docs', rec.id) !== false) toast('Deleted'); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
function answer(list) {
  const out = list.filter(isOut), next = list.find(r => !isOut(r)), day = r => (daysUntil(r.expires) === 0 ? 'today' : fmtSpan(r.expires));
  if (out.length) return `${outText(out)}.${next ? ` Next: ${whose(next)}, ${day(next)}.` : ''}`;
  return `Next to run out: ${whose(next)}, ${day(next)}.`;
}
function row(r) {
  const out = isOut(r);
  return h('button', { type: 'button', class: 'card tap aw-row', 'data-fk': 'dx-' + r.id, onclick: () => editDocument(r) },
    h('span', { class: 'aw-top' }, h('strong', null, nameOf(byId('people', r.personId))), h('span', { class: 'aw-dates' }, fmtSpan(r.expires))),
    h('span', { class: 'muted small' }, [what(r), text(r.country)].filter(Boolean).join(' · '), (out || isSoon(r)) && [' · ', h('span', { class: out ? 'gc-late' : null }, whenText(r))]));
}

export function openDocuments() {
  let every = false, unsub = null, queued = false;
  const body = h('div', { class: 'dx' });
  sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'dx-add', 'data-fk': 'dx-add', onclick: () => editDocument() }, '+ Document');
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '', list = all();
    if (!db.people.length) {
      body.replaceChildren(empty('Add the people you play or work with first. Then note when their documents run out.',
        h('button', { type: 'button', class: 'btn primary', id: 'dx-person', onclick: () => import('./pages/people.js').then(m => m.editPerson({ group: 'band' })) }, '+ Add a person')));
    } else if (!list.length) {
      body.replaceChildren(empty('Note when passports, visas and permits run out, and Tourbook warns you in good time.', add()));
    } else {
      body.replaceChildren(...[
        h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer', role: 'status' }, answer(list)), add()),
        h('div', { class: 'list' }, (every ? list : list.slice(0, SHORT)).map(row)),
        !every && list.length > SHORT && h('button', { type: 'button', class: 'btn ghost small gc-all', id: 'dx-all', onclick: () => { every = true; draw(); body.querySelectorAll('.aw-row')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${list.length})`),
      ].filter(Boolean));
    }
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#dx-add'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Documents', text: 'What has run out, and what runs out next.', target: ['.aw-answer', '.dx .empty'] },
  { title: 'Add one', text: 'Pick who and what, and the day it expires. Leave the document’s number out.', target: ['#dx-add'] },
  { title: 'The list', text: 'People warns you 6 months before a passport runs out, and 60 days before the rest. Renewed one? Tap it and change the date.', target: ['.dx .list'] },
]);
const formSteps = [{ title: 'Expires', text: 'The last day it can be used. Leave the document’s number out.', target: ['[data-key=expires]'] }];
sheetTutorial('Add a document', formSteps);
sheetTutorial('Edit document', formSteps);
