// Case list (docs/layout.md; docs/developers.md, The next thirty: 15): what is packed in each case, what it weighs and
// whether that is over an airline's limit. Backline → ⋯ More → Case list; an item's weight is on its own form and sheet.
// A case is { id, name, gearIds, empty (kg), notes }; an item's weight is gear.weight, in kg, for one of it. A case holds
// every one of an item that is owned. Weights are kept in kg and shown in kg, or in lb where people weigh in pounds.
import { h, sheet, empty, byName, groupBy, fmtLong, todayISO } from './util.js';
import { db, byId, upsert, remove, update, subscribe, qtyOf, unitValue, totalValue } from './store.js';
import { GEAR_CATS, fmtMoney } from './model.js';
import { mine } from './money-currency.js';
import { moneyShown } from './roles.js';
import { unit as distance } from './legs.js';
import { openForm } from './form.js';
import { copyText, plural } from './show-common.js';
import { printElement } from './print.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Case list', PAPER = 'Print or copy', LIMIT_KEY = 'tourbook-case-limit', LB = 0.45359237, FEW = 8, AT_ONCE = 5;
const LIMITS = { kg: { light: 23, heavy: 32 }, lb: { light: 50, heavy: 70 } }; // as airlines say them in each unit
const text = v => (typeof v === 'string' ? v.trim() : '');
const line = v => text(v).replace(/\s+/g, ' ');
const nameOf = g => line(g.name) || 'Unnamed item';
const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
const and = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/* ------------------------------- weights ------------------------------- */
// Pounds where the person's country uses them (Britain drives in miles but weighs in kilograms), else kilograms.
export function weightUnit() {
  const c = mine(); if (distance() !== 'mi') return 'kg';
  return ['GB', 'IM', 'JE', 'GG'].includes(c.country) || (!c.country && c.code === 'GBP') ? 'kg' : 'lb';
}
const known = v => (typeof v === 'number' || text(v)) && Number.isFinite(Number(v)) && Number(v) >= 0; // 0 counts, for a case: a bag that weighs next to nothing
const kgOf = g => (known(g.weight) ? Number(g.weight) : 0);
const inUnit = (kg, d = 1) => round(weightUnit() === 'lb' ? kg / LB : kg, d);
const say = (kg, d) => `${inUnit(kg, d).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${weightUnit()}`;
// A weight as a form shows it, and back again in kg: one left as it was keeps what is stored, whatever the unit.
export const weightShown = kg => (known(kg) ? inUnit(Number(kg), 2) : '');
export const weightTyped = (v, was) => (!known(v) ? '' : Number(v) === weightShown(was) ? Number(was) : round(weightUnit() === 'lb' ? Number(v) * LB : Number(v), 3));
// For an item's sheet: "3.6 kg", "0.3 kg each · 1.2 kg in all", or '' while it is not known; and the cases it is in.
export const weightText = g => (!(kgOf(g) > 0) ? '' : qtyOf(g) > 1 ? `${say(kgOf(g), 2)} each · ${say(kgOf(g) * qtyOf(g), 2)} in all` : say(kgOf(g), 2));
export const casesText = id => and(allCases().filter(c => c.items.some(g => g.id === id)).map(c => c.name));

/* ------------------------------- what is stored, read safely ------------------------------- */
const catOf = g => line(g.category) || 'Other', rank = c => { const i = GEAR_CATS.indexOf(c); return i < 0 ? GEAR_CATS.length - 1.5 : i; };
const byCat = list => byName(list, nameOf).sort((a, b) => rank(catOf(a)) - rank(catOf(b)) || catOf(a).localeCompare(catOf(b)));
const weigh = (items, own) => ({ kg: items.reduce((n, g) => n + kgOf(g) * qtyOf(g), known(own) ? Number(own) : 0), missing: items.filter(g => !(kgOf(g) > 0)).length, bare: !known(own) });
const readCase = c => { const items = byCat([...new Set(Array.isArray(c.gearIds) ? c.gearIds : [])].map(id => byId('gear', id)).filter(Boolean)); return { rec: c, id: c.id, name: line(c.name) || 'Unnamed case', items, ...weigh(items, c.empty) }; };
const allCases = () => byName((Array.isArray(db.cases) ? db.cases : []).filter(c => c && typeof c === 'object' && c.id).map(readCase), c => c.name);
const count = items => items.reduce((n, g) => n + qtyOf(g), 0);
const title = g => nameOf(g) + (qtyOf(g) > 1 ? ` ×${qtyOf(g)}` : '');

const LEVELS = ['light', 'heavy', 'none'];
const level = () => { try { const v = localStorage.getItem(LIMIT_KEY); return LEVELS.includes(v) ? v : 'light'; } catch { return 'light'; } };
const limitOf = v => LIMITS[weightUnit()][v] || 0;
const overBy = kg => { const l = limitOf(level()), n = l && round(inUnit(kg) - l, 1); return n > 0 ? n : 0; }; // compared as it is shown
const overText = kg => (overBy(kg) ? `${overBy(kg).toLocaleString()} ${weightUnit()} over ${limitOf(level())} ${weightUnit()}` : '');
// "21.4 kg so far (2 items and the case not weighed)": what is not known is said, so a case never looks lighter than it is.
const weightLine = c => (c.kg > 0 ? say(c.kg) : 'No weight yet') + (c.kg > 0 && (c.missing || c.bare) ? ` so far (${[c.missing && plural(c.missing, 'item'), c.bare && 'the case'].filter(Boolean).join(' and ')} not weighed)` : '');
function answer(list) {
  const kg = list.reduce((n, c) => n + c.kg, 0), over = list.filter(c => overBy(c.kg)).length, part = list.some(c => c.missing || c.bare);
  return [plural(list.length, 'case'), kg > 0 && say(kg) + (part ? ' so far' : ''), over && `${over} over ${limitOf(level())} ${weightUnit()}`].filter(Boolean).map(x => x.replace(/ /g, '\u00a0')).join(' · '); // breaks between the parts only
}

/* ------------------------------- forms ------------------------------- */
function editCase(rec = {}) {
  const cur = (rec.id && byId('cases', rec.id)) || {}, others = allCases().filter(c => c.id !== cur.id), items = byCat(db.gear.filter(Boolean));
  openForm({
    title: cur.id ? 'Edit case' : 'New case', saveLabel: cur.id ? 'Save' : 'Add case',
    values: { name: text(cur.name), empty: weightShown(cur.empty), gearIds: Array.isArray(cur.gearIds) ? cur.gearIds : [], notes: text(cur.notes) },
    fields: [
      { key: 'name', label: 'Case', required: true, placeholder: 'e.g. Pedalboard, Mic case, Rack 1' },
      { key: 'empty', label: `Empty weight (${weightUnit()})`, type: 'number', min: 0, step: 'any' },
      { key: 'gearIds', label: 'What’s in it', type: 'checks', options: items.map(g => { const at = others.filter(c => c.items.includes(g)).map(c => c.name);
        return { value: g.id, label: title(g), group: catOf(g), hint: [weightText(g) && say(kgOf(g) * qtyOf(g), 2), at.length && `in ${and(at)}`].filter(Boolean).join(' · ') }; }) },
      { key: 'notes', label: 'Notes', placeholder: 'Lock code, wheels, where it goes…' },
    ],
    onReady: form => {
      form.classList.add('cl-form');
      // The weight as it is packed, under the list.
      const boxes = [...form.querySelectorAll('.checks input[type=checkbox]')], own = form.querySelector('[data-key=empty]'), sum = h('p', { class: 'cl-sum', role: 'status' });
      const draw = () => { const c = weigh(items.filter((g, i) => boxes[i] && boxes[i].checked), own.value === '' ? '' : weightTyped(own.value)), over = overText(c.kg);
        sum.replaceChildren(weightLine(c), ...(over ? [' · ', h('span', { class: 'gc-late' }, over)] : [])); };
      form.querySelector('.checks')?.after(sum); form.addEventListener('input', draw); form.addEventListener('change', draw); draw();
    },
    onSave: v => upsert('cases', { ...(cur.id ? { ...byId('cases', cur.id), id: cur.id } : {}), name: text(v.name) || 'Case', empty: weightTyped(v.empty, cur.empty), gearIds: v.gearIds, notes: v.notes }),
    confirmDelete: 'Delete this case? The gear in it stays in Backline.',
    onDelete: cur.id ? () => remove('cases', cur.id) : null,
  });
}
// The weights not known yet of what is in the cases, a few at a time.
const unweighed = list => [...new Set(list.flatMap(c => c.items))].filter(g => !(kgOf(g) > 0));
function editWeights() {
  const items = byCat(unweighed(allCases())).slice(0, AT_ONCE); if (!items.length) return;
  openForm({
    title: 'Add weights', values: {},
    fields: items.map((g, i) => ({ key: 'w' + i, label: `${nameOf(g)} (${weightUnit()}${qtyOf(g) > 1 ? ' each' : ''})`, type: 'number', min: 0, step: 'any' })),
    onSave: v => { const typed = new Map(items.map((g, i) => [g.id, weightTyped(v['w' + i])]).filter(e => e[1] > 0));
      if (typed.size) update(d => { for (const g of d.gear) if (typed.has(g.id)) { g.weight = typed.get(g.id); g.updatedAt = Date.now(); } }); },
  });
}

/* ------------------------------- the list to print or copy ------------------------------- */
const brand = () => db.profile.business || db.profile.name || 'Tourbook';
const PRINT_CSS = '#print-root .cl-doc tr.cl-case td{font-weight:700;background:#f1f1f1;-webkit-print-color-adjust:exact;print-color-adjust:exact}#print-root .cl-doc tr{break-inside:avoid}#print-root .cl-doc tr.cl-case{break-after:avoid}';
const makeModel = g => [g.make, g.model].map(line).filter(Boolean).join(' ');
const worthOf = list => [...new Set(list.flatMap(c => c.items))].reduce((n, g) => n + totalValue(g), 0); // an item in two cases is worth its value once
function caseDoc(values) {
  const list = allCases(), today = todayISO(), cols = values ? 7 : 6; let n = 0;
  const td = (v, cls) => h('td', { class: cls || null }, v), th = (v, cls) => h('th', { class: cls || null }, v);
  return h('div', { class: 'cs-doc cl-doc' },
    h('div', { class: 'cs-head' }, h('div', null, h('div', { class: 'cs-kicker' }, 'CASE LIST'), h('div', { class: 'cs-brand' }, brand())), h('div', { class: 'cs-when' }, h('b', null, fmtLong(today)), [line(db.profile.phone), line(db.profile.email)].filter(Boolean).join(' · '))),
    h('div', { class: 'cs-sub' }, sums(list, values)),
    h('table', null, h('thead', null, h('tr', null, th('#'), th('Item'), th('Make and model'), th('Serial'), th('Qty', 'num'), th('Weight', 'num'), values && th('Value', 'num'))),
      h('tbody', null, list.map(c => [
        h('tr', { class: 'cl-case' }, h('td', { colSpan: cols }, `${c.name} · ${weightLine(c)}`)),
        known(c.rec.empty) && Number(c.rec.empty) > 0 && h('tr', null, td(''), td('The case, empty'), td(''), td(''), td('1', 'num'), td(say(Number(c.rec.empty)), 'num'), values && td('', 'num')),
        c.items.map(g => h('tr', null, td(String(++n)), td(nameOf(g)), td(makeModel(g)), td(line(g.serial)), td(String(qtyOf(g)), 'num'), td(kgOf(g) > 0 ? say(kgOf(g) * qtyOf(g), 2) : '—', 'num'), values && td(unitValue(g) > 0 ? fmtMoney(totalValue(g)) : '—', 'num'))),
      ]))),
    h('div', { class: 'cs-foot' }, `Made with Tourbook on ${fmtLong(today)}.`));
}
const sums = (list, values) => [plural(list.length, 'case'), plural(count(list.flatMap(c => c.items)), 'piece'), weightLine({ kg: list.reduce((n, c) => n + c.kg, 0) }), list.some(c => c.missing || c.bare) && 'some not weighed', values && `value ${fmtMoney(worthOf(list))}`].filter(Boolean).join(' · ');
function caseText(values) {
  const list = allCases();
  return [`Case list · ${brand()} · ${fmtLong(todayISO())}`, sums(list, values), ...list.flatMap(c => ['', `${c.name} · ${weightLine(c)}`,
    ...c.items.map(g => '- ' + [title(g), makeModel(g), line(g.serial) && `S/N ${line(g.serial)}`, kgOf(g) > 0 && say(kgOf(g) * qtyOf(g), 2), values && unitValue(g) > 0 && fmtMoney(totalValue(g))].filter(Boolean).join(', '))])].join('\n');
}
function openPaper() {
  let values = false;
  const paper = h('div', { class: 'cs-paper', role: 'region', 'aria-label': 'Case list preview', tabindex: '0' }, caseDoc(values));
  sheet(PAPER, h('div', { class: 'stack bl-inv-sheet cl-paper' },
    moneyShown() && h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'cl-values', onchange: e => { values = e.target.checked; paper.replaceChildren(caseDoc(values)); } }), h('span', null, 'With values')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary', id: 'cl-print', onclick: () => printElement(caseDoc(values), PRINT_CSS) }, '🖨 Print'),
      h('button', { type: 'button', class: 'btn ghost', id: 'cl-copy', onclick: () => copyText(caseText(values)) }, '⧉ Copy')), paper));
}

/* ------------------------------- the sheet ------------------------------- */
export function openCases() {
  let every = false, looseOpen = false, unsub = null, queued = false;
  const body = h('div', { class: 'aw cl' });
  const row = c => { const over = overText(c.kg), shown = c.items.length > 4 ? 3 : 4, more = c.items.length - shown; return h('button', { type: 'button', class: 'card tap aw-row cl-row', 'data-fk': 'cl-' + c.id, onclick: () => editCase(c.rec) },
    h('strong', null, c.name),
    h('span', { class: 'small' }, weightLine(c), over && [' · ', h('span', { class: 'gc-late' }, over)]),
    h('span', { class: 'muted small' }, !c.items.length ? 'Nothing in it yet' : c.items.slice(0, shown).map(title).join(', ') + (more > 0 ? ` and ${more} more` : ''))); };
  function twice(list) {
    const at = new Map(); for (const c of list) for (const g of c.items) at.set(g, [...(at.get(g) || []), c.name]);
    const l = [...at].filter(e => e[1].length > 1); if (!l.length) return null;
    return h('p', { class: 'note small', id: 'cl-twice' }, l.length === 1 ? `⚠ ${nameOf(l[0][0])} is in ${and(l[0][1])}, and counted in each.`
      : `⚠ ${l.length} items are in more than one case, and counted in each: ${l.length > 4 ? `${l.slice(0, 3).map(e => nameOf(e[0])).join(', ')} and ${l.length - 3} more` : and(l.map(e => nameOf(e[0])))}.`);
  }
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || '' : '';
    const list = allCases().sort((x, y) => !!overBy(y.kg) - !!overBy(x.kg)), packed = new Set(list.flatMap(c => c.items)), loose = byCat(db.gear.filter(g => g && !packed.has(g))), bare = unweighed(list).length;
    const add = h('button', { type: 'button', class: 'btn primary', id: 'cl-add', 'data-fk': 'cl-add', onclick: () => editCase() }, '+ Case');
    if (!list.length) body.replaceChildren(empty('List what’s in each case, and see which are too heavy to fly.', add));
    else body.replaceChildren(...[
      h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer', role: 'status' }, answer(list)),
        h('div', { class: 'ml-end' }, moreButton([{ ico: '🖨', label: PAPER, sub: 'Contents and serials, for customs or a carnet', id: 'cl-paper', onclick: openPaper }], { name: 'More case tools', fk: 'cl-more' }), add)),
      h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Weight limit for one case' }, LEVELS.map(v => h('button', { type: 'button', class: v === level() ? 'on' : '', 'aria-pressed': String(v === level()), 'data-fk': 'cl-l-' + v,
        onclick: () => { try { localStorage.setItem(LIMIT_KEY, v); } catch { /* not kept */ } draw(); } }, limitOf(v) ? `${limitOf(v)} ${weightUnit()}` : 'No limit'))),
      twice(list),
      bare > 0 && h('button', { type: 'button', class: 'due-line', id: 'cl-weights', 'data-fk': 'cl-weights', onclick: editWeights }, h('span', null, `Add weights for ${plural(bare, 'item')}`), h('span', { 'aria-hidden': 'true' }, '›')),
      h('div', { class: 'aw-group' }, (every ? list : list.slice(0, FEW)).map(row),
        !every && list.length > FEW && h('button', { type: 'button', class: 'btn ghost small gc-all', onclick: () => { every = true; draw(); body.querySelectorAll('.cl-row')[FEW]?.focus({ preventScroll: true }); } }, `Show all (${list.length})`)),
      loose.length > 0 && h('details', { class: 'twirl', id: 'cl-loose', open: looseOpen, ontoggle: e => { looseOpen = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'cl-loose' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '🎸'), h('span', null, h('span', { class: 'twirl-name' }, 'Not in a case'), h('span', { class: 'twirl-sub' }, plural(count(loose), 'piece')))),
        h('div', { class: 'twirl-body' }, [...groupBy(loose, catOf)].map(([c, l]) => h('p', null, h('b', null, c + ': '), l.map(title).join(', '))))),
    ].filter(Boolean));
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#cl-add'))?.focus({ preventScroll: true });
  }
  draw();
  sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Case list', text: 'How many cases, what they weigh together and how many are over the limit.', target: ['.cl .aw-answer', '.cl .empty'] },
  { title: 'The limit', text: 'What one case may weigh. Check your airline’s own limit.', target: ['.cl .seg'] },
  { title: 'A case', text: 'Its weight and what’s in it. Tap it to pack it, rename it or delete it.', target: ['.cl-row'] },
  { title: 'Not in a case', text: 'Gear you haven’t put in a case.', target: ['#cl-loose'] },
]);
const steps = [{ title: 'What’s in it', text: 'Tick what goes in. The weight below follows; several of one thing all go in the same case.', target: ['.checks'] }];
sheetTutorial('New case', steps);
sheetTutorial('Edit case', steps);
sheetTutorial(PAPER, [{ title: 'For customs', text: 'Each case with its contents, serials and weights. Tick With values to add what each item is worth.', target: ['.cl-paper .actions'] }]);
