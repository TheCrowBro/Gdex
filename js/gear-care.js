// Gear care (docs/layout.md; docs/developers.md, The thirty): what was done to a piece of gear and when it is due again.
// Backline → ⋯ More → Gear care, one line and Log care on an item's sheet, and one line on the page when something is due.
// A record is { id, gearId, kind: 'strings' | 'service' | 'repair' | 'other', date, nextDue, note, cost, + its currency }.
// Only the latest record of each job on an item says when that job is due: logging it again answers the date before it.
import { h, sheet, empty, toast, todayISO, parseISO, daysUntil, ymd } from './util.js';
import { db, byId, upsert, remove, subscribe } from './store.js';
import { mine, mineFields, docCur, sumsText } from './money-currency.js';
import { moneyShown } from './roles.js';
import { gateWork } from './licence-state.js';
import { openForm } from './form.js';
import { fmtSpan } from './away.js';
import { dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Gear care', KINDS = [['strings', 'Strings'], ['service', 'Service'], ['repair', 'Repair'], ['other', 'Other']];
const SOON = 30, NEAR = 7, SHORT = 5, LATELY = 3; // days that count as soon; days the page speaks of; rows before "Show all"
const text = v => (typeof v === 'string' ? v.trim() : '');
const cost = v => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) || n < 0 ? 0 : n; };
const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const itemName = id => text((byId('gear', id) || {}).name) || 'Unnamed item';

/* ------------------------------- dates ------------------------------- */
const addDays = (day, n) => { const d = parseISO(day); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (day, n) => { const [y, m, d] = day.split('-').map(Number); return ymd(new Date(y, m - 1 + n, Math.min(d, new Date(y, m + n, 0).getDate()))); };
const daysFrom = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
// A gap is { m: months } or { d: days }; one that is nearly whole months is said, and suggested, in months.
const after = (day, gap) => (gap.m ? addMonths(day, gap.m) : addDays(day, gap.d));
function gapOf(a, b) {
  const d = daysFrom(a, b), m = Math.round(d / 30.44);
  return d < 1 ? null : m && (addMonths(a, m) === b || Math.abs(d - m * 30.44) <= 3) ? { m } : { d };
}
const gapText = g => (g.d ? plural(g.d, 'day') : g.m % 12 ? plural(g.m, 'month') : plural(g.m / 12, 'year'));
const long = n => (n < 14 ? plural(n, 'day') : n < 60 ? plural(Math.round(n / 7), 'week') : n < 700 ? plural(Math.round(n / 30.44), 'month') : plural(Math.round(n / 365.25), 'year'));
const agoText = day => { const n = -daysUntil(day); return n < 0 ? fmtSpan(day) : n === 0 ? 'today' : n === 1 ? 'yesterday' : `${long(n)} ago`; };
const dueText = day => { const n = daysUntil(day); return n < 0 ? `${long(-n)} late` : n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : `due ${fmtSpan(day)}`; };

/* ------------------------------- what is stored, read safely ------------------------------- */
const kindOf = r => (KINDS.some(k => k[0] === r.kind) ? r.kind : 'other');
const jobOf = r => r.gearId + '|' + kindOf(r) + (kindOf(r) === 'other' ? '|' + text(r.note).toLowerCase() : ''); // other jobs are told apart by their note
const jobName = r => { const n = text(r.note).split('\n')[0]; return kindOf(r) !== 'other' ? KINDS.find(k => k[0] === kindOf(r))[1] : !n ? 'Other care' : n.length > 60 ? n.slice(0, 59) + '…' : n; };
const spoken = r => (kindOf(r) === 'other' && text(r.note) ? jobName(r) : jobName(r).toLowerCase());
// Every record that can be read, on an item still in Backline, newest first.
const records = gearId => (Array.isArray(db.care) ? db.care : []).filter(r => r && isIso(r.date) && byId('gear', r.gearId) && (!gearId || r.gearId === gearId))
  .sort((a, b) => b.date.localeCompare(a.date) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
// The latest record of each job that has a next date, soonest first.
function dues(gearId) {
  const latest = new Map(); for (const r of records(gearId)) if (!latest.has(jobOf(r))) latest.set(jobOf(r), r);
  return [...latest.values()].filter(r => isIso(r.nextDue)).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}
// The gap to suggest for a job: the one planned the last time; else, never filled in, the one between its last two times.
function lastGap(rec) {
  const [a, b] = records(rec.gearId).filter(r => r.id !== rec.id && jobOf(r) === jobOf(rec));
  if (a && isIso(a.nextDue)) return { gap: gapOf(a.date, a.nextDue), planned: true };
  const gap = a && b && daysFrom(b.date, a.date) >= 7 ? gapOf(b.date, a.date) : null;
  return { gap, planned: false };
}

/* ------------------------------- for Backline ------------------------------- */
// "Strings: 6 weeks ago · due 3 Feb" for an item's sheet, or '' while it has no care.
export function careText(gearId) {
  const last = records(gearId)[0]; if (!last) return '';
  const due = dues(gearId)[0];
  return `${jobName(last)}: ${agoText(last.date)}` + (!due ? '' : ` · ${jobOf(due) === jobOf(last) ? '' : jobName(due) + ' '}${dueText(due.nextDue)}`);
}
// The page's one line, only while something is late or due within 7 days; else null.
export function careLine() {
  const near = dues().filter(r => daysUntil(r.nextDue) <= NEAR); if (!near.length) return null;
  return dueLine(near.length > 1 ? `${near.length} things due on your gear` : `${itemName(near[0].gearId)} ${spoken(near[0])}: ${dueText(near[0].nextDue)}`, () => openGearCare(), 'gc-due');
}

/* ------------------------------- the form ------------------------------- */
// start: a stored record to edit (it has an id), or what to fill in for a new one ({ gearId, kind, note }).
export const logCare = (start = {}) => gateWork(() => editCare(start));
function editCare(start) {
  const stored = !!start.id, today = todayISO(), money = moneyShown(), own = stored && cost(start.cost) ? docCur(start) : mine();
  const items = [...db.gear].sort((a, b) => itemName(a.id).localeCompare(itemName(b.id)));
  const usual = id => (['Guitars', 'Basses'].includes((byId('gear', id) || {}).category) ? 'strings' : 'service');
  const first = start.gearId || (items.length === 1 ? items[0].id : '');
  openForm({
    title: stored ? 'Edit care' : 'Log care', saveLabel: stored ? 'Save' : 'Log it',
    values: { ...start, gearId: first, kind: start.gearId && start.kind ? kindOf(start) : usual(first), date: start.date || today, nextDue: isIso(start.nextDue) ? start.nextDue : '', note: text(start.note), cost: cost(start.cost) || '' },
    fields: [
      { key: 'gearId', label: 'Item', type: 'select', options: [['', 'Choose…'], ...items.map(g => [g.id, [itemName(g.id), text(g.make)].filter(Boolean).join(' · ')])] },
      { key: 'kind', label: 'What', type: 'select', options: KINDS },
      { key: 'date', label: 'Done on', type: 'date', required: true },
      { key: 'nextDue', label: 'Next due in', type: 'date' },
      { key: 'note', label: 'Note', placeholder: 'String gauge, who did it…' },
      ...(money ? [{ key: 'cost', label: `Cost (${own.sym})`, type: 'number', min: 0, step: 'any' }] : []),
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), wrap = k => at(k).closest('.field');
      at('gearId').required = true;
      const said = [text(start.note), money && cost(start.cost) && sumsText([{ ...own, amount: cost(start.cost) }])].filter(Boolean).join(' · ');
      const fold = h('details', { class: 'twirl ml-fold gc-fold' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, money ? 'Note and cost' : 'Note'), h('span', { class: 'twirl-sub' }, said || 'If you want to keep them'))),
        h('div', { class: 'twirl-body' }, wrap('note'), money && wrap('cost')));
      fold.addEventListener('invalid', () => { fold.open = true; }, true); // a box that needs attention is never hidden
      form.insertBefore(fold, form.querySelector('.form-actions'));
      // Next due: a gap from the day it was done, or any day. A gap picked moves with that day; a day typed stays.
      const chips = h('div', { class: 'chips gc-chips', role: 'group', 'aria-label': 'Next due in' }), next = at('nextDue');
      const hint = h('small', { class: 'muted', role: 'status' });
      next.before(chips); next.after(hint); wrap('nextDue').classList.add('wide'); next.setAttribute('aria-label', 'Next due date');
      const day = () => (isIso(at('date').value) ? at('date').value : '');
      let gap = stored && isIso(start.nextDue) ? gapOf(start.date, start.nextDue) : null, mineNow = stored, offered = null; // mineNow: the person has chosen
      if (gap && after(start.date, gap) !== start.nextDue) gap = null;
      const same = (a, b) => !!a && !!b && a.m === b.m && a.d === b.d;
      const draw = () => {
        const list = [{ m: 1 }, { m: 3 }, { m: 6 }, { m: 12 }];
        for (const g of [offered, gap]) if (g && !list.some(x => same(x, g))) list.push(g);
        list.sort((a, b) => (a.d || a.m * 30.44) - (b.d || b.m * 30.44));
        chips.replaceChildren(...list.map(g => h('button', { type: 'button', class: 'chip' + (same(g, gap) ? ' on' : ''), 'aria-pressed': String(same(g, gap)), 'aria-label': 'In ' + gapText(g), 'data-gap': gapText(g),
          onclick: () => { mineNow = true; put(same(g, gap) ? null : g); chips.querySelector(`[data-gap="${gapText(g)}"]`)?.focus({ preventScroll: true }); } }, gapText(g))));
        next.min = day() ? addDays(day(), 1) : '';
        hint.textContent = gap && same(gap, offered) && !mineNow ? 'Same as last time.' : 'Leave blank if it isn’t due again.';
      };
      const put = g => { gap = g; next.value = g && day() ? after(day(), g) : ''; draw(); };
      const suggest = () => {
        const { gap: g, planned } = lastGap({ id: start.id, gearId: at('gearId').value, kind: at('kind').value, note: at('note').value });
        offered = g; if (mineNow) draw(); else put(planned ? g : null);
      };
      const other = () => { if (at('kind').value === 'other') fold.open = true; at('note').placeholder = at('kind').value === 'other' ? 'What was done: new heads, new valves…' : 'String gauge, who did it…'; };
      let kindSet = stored || !!start.kind;
      at('gearId').addEventListener('change', () => { if (!kindSet) at('kind').value = usual(at('gearId').value); other(); suggest(); });
      at('kind').addEventListener('change', () => { kindSet = true; other(); suggest(); });
      at('note').addEventListener('change', () => { if (at('kind').value === 'other') suggest(); });
      for (const ev of ['input', 'change']) {
        at('date').addEventListener(ev, () => { if (gap && day()) next.value = after(day(), gap); draw(); });
        next.addEventListener(ev, () => { mineNow = true; if (gap && !(day() && after(day(), gap) === next.value)) gap = null; draw(); });
      }
      if (!stored || start.date <= today) at('date').max = today;
      other(); suggest();
    },
    onSave: v => {
      if (!byId('gear', v.gearId)) return toast('That item was deleted meanwhile.');
      if (!isIso(v.date)) return;
      const due = isIso(v.nextDue) && v.nextDue > v.date ? v.nextDue : '', paid = cost(v.cost) || '';
      const rec = { ...v, nextDue: due, cost: paid, ...(paid && !(stored && cost(start.cost)) ? mineFields() : {}) };
      if (upsert('care', rec)) toast(due ? `Saved. Next due ${fmtSpan(due)}` : 'Saved');
    },
    confirmDelete: 'Delete this care note? This can’t be undone.',
    onDelete: stored ? () => { if (remove('care', start.id) !== false) toast('Deleted'); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
// All the gear, or one item's care ({ gearId }: a tap on the line on its sheet).
export const openGearCare = ({ gearId = '' } = {}) => gateWork(() => careSheet(gearId));
function careSheet(gearId) {
  const every = new Set(); let laterOpen = false, unsub = null, queued = false;
  const body = h('div', { class: 'gc aw' });
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'gc-add', 'data-fk': 'gc-add', onclick: () => logCare({ gearId }) }, '+ Care');
  const names = r => (gearId ? [jobName(r)] : [itemName(r.gearId), jobName(r)]); // an item's own sheet does not say its name on every row
  const open = (r, fk, main, sub) => h('button', { type: 'button', class: 'pt-open', 'data-fk': fk, onclick: () => logCare(r) }, h('strong', null, main), h('span', { class: 'muted small' }, sub));
  const dueRow = r => { const [main, ...sub] = names(r), late = daysUntil(r.nextDue) < 0; return h('div', { class: 'card card-row pt-row gc-row' },
    open(r, 'gc-d-' + r.id, main, [...sub.map(x => x + ' · '), h('span', { class: late ? 'gc-late' : null }, dueText(r.nextDue))]),
    h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'gc-done-' + r.id, 'aria-label': `Done: ${itemName(r.gearId)} ${spoken(r)}`, onclick: () => logCare({ gearId: r.gearId, kind: kindOf(r), note: kindOf(r) === 'other' ? text(r.note) : '' }) }, 'Done')); };
  const doneRow = r => { const [main, ...sub] = names(r); return h('div', { class: 'card pt-row gc-row' }, open(r, 'gc-r-' + r.id, main,
    [...sub, agoText(r.date), kindOf(r) !== 'other' && text(r.note), moneyShown() && cost(r.cost) > 0 && sumsText([{ ...docCur(r), amount: cost(r.cost) }])].filter(Boolean).join(' · '))); };
  const part = (key, name, list, few, row) => list.length > 0 && h('section', { class: 'aw-group gc-' + key }, h('h3', null, name), (every.has(key) ? list : list.slice(0, few)).map(row),
    !every.has(key) && list.length > few && h('button', { type: 'button', class: 'btn ghost small gc-all', id: 'gc-all-' + key, onclick: () => { every.add(key); draw(); body.querySelectorAll(`.gc-${key} .pt-open`)[few]?.focus({ preventScroll: true }); } }, `Show all (${list.length})`));
  function answer(now, next) {
    const say = now.length ? `${plural(now.length, 'thing')} due now.` : next ? `Nothing due now. Next: ${gearId ? '' : itemName(next.gearId) + ' '}${spoken(next)}, ${fmtSpan(next.nextDue)}.` : 'Nothing due.';
    return gearId ? `${itemName(gearId)}: ${say.charAt(0).toLowerCase()}${say.slice(1)}` : say;
  }
  function draw() {
    queued = false;
    if (gearId && !byId('gear', gearId)) return s.close(); // the item was deleted meanwhile
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '';
    const list = records(gearId), all = dues(gearId), left = r => daysUntil(r.nextDue), later = all.filter(r => left(r) > SOON);
    if (!list.length) body.replaceChildren(empty('Log a string change, a service or a repair, and Tourbook says when it’s due again.', add()));
    else body.replaceChildren(...[
      h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer', role: 'status' }, answer(all.filter(r => left(r) <= 0), all.find(r => left(r) > 0))), add()),
      part('now', 'Due now', all.filter(r => left(r) <= 0), SHORT, dueRow),
      part('soon', 'Due soon', all.filter(r => left(r) > 0 && left(r) <= SOON), SHORT, dueRow),
      part('recent', 'Recent', list, LATELY, doneRow),
      later.length > 0 && h('details', { class: 'twirl gc-later', open: laterOpen, ontoggle: e => { laterOpen = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'gc-later' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '📅'), h('span', null, h('span', { class: 'twirl-name' }, 'Due later'), h('span', { class: 'twirl-sub' }, `From ${fmtSpan(later[0].nextDue)}`)), h('span', null, h('span', { class: 'tag' }, String(later.length)))),
        h('div', { class: 'twirl-body' }, later.map(dueRow))),
    ].filter(Boolean));
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#gc-add'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Gear care', text: 'What is due now, or what comes next.', target: ['.aw-answer', '.gc .empty'] },
  { title: 'Log it', text: 'Pick the item, what was done and when it is due again. Next time, the same gap is suggested.', target: ['#gc-add'] },
  { title: 'What’s due', text: 'Tap Done when you’ve done it, to log it with today’s date. Tap the row to change its date.', target: ['.gc-now', '.gc-soon'] },
  { title: 'Recent', text: 'The latest work, newest first. Tap one to change or delete it.', target: ['.gc-recent'] },
]);
const steps = [{ title: 'Next due', text: 'Tap a gap, or pick a day. Leave it blank if it isn’t due again.', target: ['.gc-chips'] }];
sheetTutorial('Log care', steps);
sheetTutorial('Edit care', steps);
