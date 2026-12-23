// Loan log (docs/layout.md; docs/developers.md, The next thirty, 16): gear lent out or borrowed, who has it and when it is due.
// Backline → ⋯ More → Loan log; "With Jo until 3 Jan" on an item's card while it is out, one line on the page when a loan is
// late or nearly due, and a warning in a booking's gear box when an item it needs is lent out on its days.
// A loan is { id, dir: 'out' | 'in', gearId | what (typed), personId | who (typed), qty, from, due, back, notes }. It is open until back is a day.
import { h, sheet, empty, toast, announce, todayISO, parseISO, daysUntil, ymd } from './util.js';
import { db, byId, upsert, patch, remove, subscribe, qtyOf, usedQty, lastDay } from './store.js';
import { isLive } from './model.js';
import { gateWork } from './licence-state.js';
import { openForm } from './form.js';
import { fmtSpan } from './away.js';
import { dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Loan log', SHORT = 5, NEAR = 2; // rows before "Show all"; days ahead the page speaks of
const text = v => (typeof v === 'string' ? v.trim() : '');
const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const day = v => (isIso(v) ? v : '');

/* ------------------------------- what is stored, read safely ------------------------------- */
// Every loan that can be read, late ones first, then by the day it is due; one with no such day comes last.
const all = () => (Array.isArray(db.loans) ? db.loans : []).filter(r => r && r.id).map(r => {
  const g = byId('gear', r.gearId), p = byId('people', r.personId);
  return { id: r.id, rec: r, out: r.dir !== 'in', gearId: g ? g.id : '', what: text((g || {}).name) || text(r.what), who: text((p || {}).name) || text(r.who) || 'someone',
    qty: Math.max(1, Math.floor(Number(r.qty)) || 1), from: day(r.from), due: day(r.due), back: day(r.back) };
}).filter(l => l.gearId || l.what).map(l => ({ ...l, what: l.what || 'Unnamed item' }))
  .sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.from.localeCompare(b.from));
const begun = l => l.from <= todayISO();
const isLate = l => !!l.due && daysUntil(l.due) < 0;
const open = () => all().filter(l => !l.back);
const outNow = gearId => open().filter(l => l.out && l.gearId === gearId && begun(l));

const dueText = l => { const n = daysUntil(l.due); return n < 0 ? `${-n} day${n === -1 ? '' : 's'} late` : n === 0 ? 'due back today' : n === 1 ? 'due back tomorrow' : `due back ${fmtSpan(l.due)}`; };
const whoText = l => (l.out ? 'With ' : 'From ') + l.who;
const itemWho = l => `${l.what}${l.qty > 1 ? ` ×${l.qty}` : ''} ${l.out ? 'with' : 'from'} ${l.who}`;
const named = l => l.what + (l.qty > 1 ? ` ×${l.qty}` : '');

/* ------------------------------- for Backline and a booking ------------------------------- */
// "With Jo until 3 Jan", only while the item is out; else ''.
export function loanText(gearId) {
  const l = outNow(gearId); if (!l.length) return '';
  return whoText(l[0]) + (l.length > 1 ? ` and ${l.length - 1} more` : isLate(l[0]) ? `, ${dueText(l[0])}` : l[0].due ? ` until ${fmtSpan(l[0].due)}` : '');
}
// The page's one line, only while a loan is late or due within 2 days; else null.
export function loanLine() {
  const near = open().filter(l => begun(l) && l.due && daysUntil(l.due) <= NEAR); if (!near.length) return null;
  return dueLine(near.length > 1 ? `${near.length} loans due back` : `${itemWho(near[0])}: ${dueText(near[0])}`, () => openLoans(), 'ln-due');
}
// "Lent to Jo until 3 Jan" when too few of an item are left for a booking still to come; else ''. The day it is due back
// counts as lent, and a loan that is late, or has no such day, counts until it is back.
export function loanClash(b, g) {
  if (!isLive(b) || !isIso(b.date) || lastDay(b) < todayISO()) return '';
  const l = open().filter(x => x.out && x.gearId === g.id && x.from <= lastDay(b) && (!x.due || isLate(x) || x.due >= b.date)); if (!l.length) return '';
  const need = usedQty(b, g.id), left = Math.max(0, qtyOf(g) - l.reduce((s, x) => s + x.qty, 0)); if (need <= left) return '';
  const said = `ent to ${l[0].who}${l.length > 1 ? ` and ${l.length - 1} more` : isLate(l[0]) ? `, ${dueText(l[0])}` : l[0].due ? ` until ${fmtSpan(l[0].due)}` : ''}`;
  return qtyOf(g) > 1 ? `${need} needed, ${left} not lent out: l${said}` : 'L' + said;
}

/* ------------------------------- the form ------------------------------- */
function editLoan(id) {
  const r = (id && byId('loans', id)) || {}, stored = !!r.id, today = todayISO();
  openForm({
    title: stored ? 'Edit loan' : 'Add a loan', saveLabel: stored ? 'Save' : 'Add',
    values: { dir: r.dir === 'in' ? 'in' : 'out', gearId: byId('gear', r.gearId) ? r.gearId : '', what: text(r.what), taken: text((byId('gear', r.gearId) || {}).name) || text(r.what), qty: Math.max(1, Math.floor(Number(r.qty)) || 1),
      personId: byId('people', r.personId) ? r.personId : '', who: text(r.who), due: day(r.due), from: day(r.from) || today, back: day(r.back), notes: text(r.notes) },
    fields: [
      { key: 'dir', label: 'Lent or borrowed', type: 'select', options: [['out', 'Lent out'], ['in', 'Borrowed']] },
      { key: 'gearId', textKey: 'what', label: 'Item', type: 'combo', placeholder: 'e.g. Bass amp', words: { many: 'items', fresh: 'Not in Backline. It’s kept as typed.' },
        items: () => db.gear.map(g => ({ id: g.id, name: text(g.name), sub: [text(g.make), text(g.model)].filter(Boolean).join(' ') })).filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name)) },
      { key: 'taken', label: 'Item', placeholder: 'e.g. Bass amp' },
      { key: 'qty', label: 'How many', type: 'number', min: 1 },
      { key: 'personId', textKey: 'who', label: 'Who', type: 'combo', placeholder: 'A name', words: { many: 'people', fresh: 'Not in People. It’s kept as typed.' },
        items: () => db.people.map(p => ({ id: p.id, name: text(p.name), sub: text(p.role) })).filter(x => x.name).sort((a, b) => a.name.localeCompare(b.name)) },
      { key: 'due', label: 'Due back', type: 'date', hint: 'Leave blank if you haven’t agreed a day.' },
      { key: 'from', label: 'Since', type: 'date', required: true },
      ...(stored ? [{ key: 'back', label: 'Came back', type: 'date', hint: 'Leave blank while it’s still on loan.' }] : []),
      { key: 'notes', label: 'Notes', placeholder: 'What went with it, its condition…' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), wrap = k => at(k).closest('.field');
      const fold = h('details', { class: 'twirl ml-fold' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, 'Dates and notes'), h('span', { class: 'twirl-sub' }, text(r.notes) || `Since ${fmtSpan(day(r.from) || today)}`))),
        h('div', { class: 'twirl-body' }, wrap('from'), stored && wrap('back'), wrap('notes')));
      fold.addEventListener('invalid', () => { fold.open = true; }, true); // a box that needs attention is never hidden
      form.insertBefore(fold, form.querySelector('.form-actions'));
      at('personId').required = true;
      const sync = () => {
        const lent = at('dir').value === 'out', g = lent && byId('gear', at('gearId').dataset.id), own = g ? qtyOf(g) : 1;
        wrap('gearId').hidden = !lent; at('gearId').required = lent; wrap('taken').hidden = lent; at('taken').required = !lent;
        wrap('qty').hidden = own < 2; at('qty').max = own; if (own < 2) at('qty').value = 1; // only of an item there are several of
        // Two of the same name: the one meant is picked, never guessed.
        for (const k of ['gearId', 'personId']) at(k).setCustomValidity(at(k).dataset.tied && (k !== 'gearId' || lent) ? 'Pick the one you mean from the list.' : '');
        at('due').min = at('from').value; if (stored) { at('back').min = at('from').value; at('back').max = today; }
      };
      for (const ev of ['input', 'change', 'combochange']) form.addEventListener(ev, sync);
      sync();
    },
    onSave: v => {
      const lent = v.dir === 'out', what = lent ? v.what : v.taken, cur = stored ? byId('loans', r.id) : {};
      if (!cur) return toast('That loan was deleted meanwhile.');
      const rec = { ...cur, dir: v.dir, gearId: lent ? v.gearId : '', what: lent && v.gearId ? '' : what, personId: v.personId, who: v.personId ? '' : v.who, qty: Math.max(1, Number(v.qty) || 1), from: day(v.from) || today, due: day(v.due), back: day(v.back), notes: v.notes };
      if ((!rec.gearId && !rec.what) || (!rec.personId && !rec.who)) return toast('A loan needs an item and a name.');
      if (upsert('loans', rec)) toast('Saved');
    },
    confirmDelete: 'Delete this loan? This can’t be undone.',
    onDelete: stored ? () => { if (remove('loans', r.id) !== false) toast('Deleted'); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
function answer(now) {
  if (!now.length) return 'Nothing is on loan now.';
  const out = now.filter(l => l.out).length, own = now.length - out, late = now.filter(isLate).length;
  return `${[out && `${out} lent out`, own && `${own} borrowed`].filter(Boolean).join(', ')}.${late ? ` ${late} ${late === 1 ? 'is' : 'are'} late.` : ''}`;
}
export const openLoans = () => gateWork(loansSheet);
function loansSheet() {
  let every = false, pastOpen = false, undo = null, unsub = null, queued = false; // undo: the loan just marked back
  const body = h('div', { class: 'aw ln' });
  sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'ln-add', 'data-fk': 'ln-add', onclick: () => gateWork(() => editLoan()) }, '+ Loan');
  const main = (l, sub) => h('button', { type: 'button', class: 'pt-open', 'data-fk': 'ln-' + l.id, onclick: () => gateWork(() => editLoan(l.id)) }, h('strong', null, named(l)), h('span', { class: 'muted small' }, sub));
  const row = l => h('div', { class: 'card card-row pt-row gc-row ln-row' },
    main(l, [whoText(l), ' · ', h('span', { class: isLate(l) ? 'gc-late' : null }, !begun(l) ? `starts ${fmtSpan(l.from)}` : l.due ? dueText(l) : l.from ? `since ${fmtSpan(l.from)}` : 'no day agreed')]),
    begun(l) && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'ln-back-' + l.id, 'aria-label': `Back: ${itemWho(l)}`, onclick: () => {
      if (!patch('loans', l.id, { back: todayISO() })) return;
      undo = l; draw(); body.querySelector('#ln-undo')?.focus({ preventScroll: true }); announce(said(l));
    } }, 'Back'));
  const said = l => (l.out ? `${named(l)} is back.` : `${named(l)} went back to ${l.who}.`);
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '';
    const list = all(), live = list.filter(l => !l.back), past = list.filter(l => l.back).sort((x, y) => y.back.localeCompare(x.back));
    if (undo && !past.some(l => l.id === undo.id)) undo = null;
    if (!list.length) body.replaceChildren(empty('Note what you lend or borrow, and Tourbook says who has it and when it’s due back.', add()));
    else body.replaceChildren(...[
      h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer', role: 'status' }, answer(live.filter(begun))), add()),
      undo && h('div', { class: 'mc-undo' }, h('span', null, said(undo)), h('button', { type: 'button', class: 'btn ghost small', id: 'ln-undo', 'aria-label': `Undo: ${named(undo)}`,
        onclick: () => { const id = undo.id; if (!patch('loans', id, { back: '' })) return; undo = null; every ||= open().findIndex(l => l.id === id) >= SHORT; draw(); body.querySelector(`[data-fk="${CSS.escape('ln-back-' + id)}"]`)?.focus({ preventScroll: true }); } }, 'Undo')),
      live.length > 0 && h('div', { class: 'aw-group ln-list' }, (every ? live : live.slice(0, SHORT)).map(row),
        !every && live.length > SHORT && h('button', { type: 'button', class: 'btn ghost small gc-all', id: 'ln-all', onclick: () => { every = true; draw(); body.querySelectorAll('.ln-list .pt-open')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${live.length})`)),
      past.length > 0 && h('details', { class: 'twirl gc-later ln-past', open: pastOpen, ontoggle: e => { pastOpen = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'ln-past' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '🕘'), h('span', { class: 'twirl-name' }, 'Past'), h('span', null, h('span', { class: 'tag' }, String(past.length)))),
        h('div', { class: 'twirl-body' }, past.map(l => h('div', { class: 'card pt-row gc-row' }, main(l, `${l.out ? 'Lent to' : 'Borrowed from'} ${l.who} · back ${fmtSpan(l.back)}`))))),
    ].filter(Boolean));
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector(`#${CSS.escape(key)}`) || body.querySelector('#ln-add'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Loan log', text: 'What is lent out or borrowed now, and how much of it is late.', target: ['.aw-answer', '.ln .empty'] },
  { title: 'Add a loan', text: 'Pick the item, who has it and the day it’s due back. A booking that needs it on those days says so.', target: ['#ln-add'] },
  { title: 'It’s back', text: 'Tap Back when it’s returned. Tap a row to change or delete it.', target: ['.ln-list'] },
]);
const steps = [{ title: 'Due back', text: 'Backline reminds you two days before. Leave it blank if you haven’t agreed a day.', target: ['[data-key=due]'] }];
sheetTutorial('Add a loan', steps);
sheetTutorial('Edit loan', steps);
