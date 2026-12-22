// Who’s away: the days people can’t play or work (db.away: { id, personId, from, to, reason }, both days counted in). One
// sheet, from People’s ⋯ More, and what the line-up box, the booking form and a person’s card ask here (docs/layout.md;
// docs/developers.md, The thirty). A warning only ever says so: nothing here stops a booking being saved.
import { h, sheet, toast, empty, todayISO, parseISO, daysUntil, fmtShort } from './util.js';
import { db, upsert, remove, byId, subscribe, activeBookings, overlaps, lastDay } from './store.js';
import { PEOPLE_GROUPS, bookingTitle, venueOf } from './model.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';

const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+parseISO(s));
const nameOf = p => String((p && p.name) || '').trim() || 'No name';
const firstName = p => nameOf(p).split(/\s+/)[0];
const TITLE = 'Who’s away', SHORT = 5, SOON = 60; // rows before "Show all"; days ahead a person’s card speaks of

// "3–10 Jan" as the person's own language writes it; a year only when it is not near.
export function fmtSpan(from, to = from) {
  const a = parseISO(from), b = parseISO(to), far = Math.abs(daysUntil(from)) > 300;
  const f = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', ...(far ? { year: 'numeric' } : {}) });
  if (from === to) return f.format(a);
  try { return f.formatRange(a, b); } catch { return `${f.format(a)} – ${f.format(b)}`; }
}
// Every time away that can be read, soonest first: a person who is still in People, a real first day, and a last day no
// earlier than it (else that one day).
const all = () => (Array.isArray(db.away) ? db.away : []).filter(r => r && isIso(r.from) && byId('people', r.personId))
  .map(r => ({ id: r.id, personId: r.personId, from: r.from, to: isIso(r.to) && r.to > r.from ? r.to : r.from, reason: typeof r.reason === 'string' ? r.reason.trim() : '' }))
  .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
// A person's times away that touch these days (to: the last of them), soonest first.
export const awayOn = (personId, from, to = from) => (!personId || !isIso(from) ? [] : all().filter(r => r.personId === personId && r.from <= (isIso(to) && to > from ? to : from) && r.to >= from));
// Who on a booking's line-up is away on its days: [{ person, away }]. Nobody for a cancelled booking, one with no date,
// or one that is over.
const quiet = b => !b || b.status === 'cancelled' || !isIso(b.date) || lastDay(b) < todayISO();
const awayAmong = (ids, b) => (quiet(b) ? [] : [...new Set(Array.isArray(ids) ? ids : [])].map(id => ({ person: byId('people', id), away: awayOn(id, b.date, lastDay(b))[0] })).filter(x => x.person && x.away));
export const awayFor = b => awayAmong(b && b.people, b);
// "Jonah is away 3–10 Jan", or '' (a line-up's row; an ask).
export function awayText(b, p) {
  const x = p && awayAmong([p.id], b)[0];
  return x ? `${firstName(p)} is away ${fmtSpan(x.away.from, x.away.to)}` : '';
}
// For the closed line-up: "Jonah is away", "2 people are away", or ''.
export const awaySummary = b => { const l = awayFor(b); return !l.length ? '' : l.length === 1 ? `${firstName(l[0].person)} is away` : `${l.length} people are away`; };
// "Away 3–10 Jan" on a person's card and sheet: only when it is now or in the next 60 days. Else null.
export function awayLine(p) {
  const x = awayOn(p.id, todayISO(), daysAhead(SOON))[0];
  return x ? h('span', { class: 'pp-away' }, `Away ${fmtSpan(x.from, x.to)}`) : null;
}
const daysAhead = n => { const d = parseISO(todayISO()); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// The booking form (js/pages/bookings.js): one line while its days fall on the time away of someone on its line-up, or of
// a member of the act picked who would join it (members: the act's members join an empty line-up in this role).
export function wireAway(form, b, { members = true } = {}) {
  const at = k => form.querySelector(`[data-key="${k}"]`), date = at('date'); if (!date) return;
  const end = at('endDate'), act = at('actId'), line = h('p', { class: 'aw-form', role: 'status', hidden: true });
  (end || date).closest('.field').after(line);
  const sync = () => {
    const actId = act ? act.dataset.id || '' : '', on = Array.isArray(b.people) ? b.people : [];
    const join = members && actId && (!on.length || actId !== (b.actId || '')) ? (byId('acts', actId) || {}).members || [] : [];
    const l = awayAmong([...on, ...join], { ...b, date: date.value, endDate: end ? end.value : '' });
    line.hidden = !l.length;
    line.textContent = !l.length ? '' : l.length < 3 ? '⚠ ' + l.map(x => `${firstName(x.person)} is away ${fmtSpan(x.away.from, x.away.to)}`).join(' · ')
      : `⚠ ${firstName(l[0].person)}, ${firstName(l[1].person)} and ${l.length - 2} more are away then`;
  };
  for (const el of [date, end]) if (el) { el.addEventListener('input', sync); el.addEventListener('change', sync); }
  if (act) act.addEventListener('combochange', sync);
  sync();
}

/* ------------------------------- the form ------------------------------- */
function editAway(rec = {}) {
  const stored = !!rec.id;
  const rank = p => { const i = PEOPLE_GROUPS.findIndex(g => g[0] === p.group); return i < 0 ? 99 : i; };
  const people = [...db.people].sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
  openForm({
    title: stored ? 'Edit time away' : 'Add time away', saveLabel: stored ? 'Save' : 'Add',
    values: { ...rec, personId: rec.personId || (people.length === 1 ? people[0].id : ''), to: rec.to === rec.from ? '' : rec.to },
    fields: [
      { key: 'personId', label: 'Who', type: 'select', options: [['', 'Choose…'], ...people.map(p => [p.id, nameOf(p)])] },
      { key: 'from', label: 'First day', type: 'date', required: true },
      { key: 'to', label: 'Last day', type: 'date', hint: 'Leave blank for one day.' },
      { key: 'reason', label: 'Reason', placeholder: 'Holiday, another tour…' },
    ],
    onReady: form => {
      const at = k => form.querySelector(`[data-key="${k}"]`), from = at('from'), to = at('to');
      at('personId').required = true;
      const sync = () => { to.min = from.value; }; // the browser says so when the last day is before the first
      from.addEventListener('input', sync); from.addEventListener('change', sync); sync();
    },
    onSave: v => {
      const cur = stored ? byId('away', rec.id) : null, p = byId('people', v.personId);
      if (!p || !isIso(v.from)) return;
      const to = isIso(v.to) && v.to > v.from ? v.to : v.from;
      if (upsert('away', { ...(cur || {}), ...(stored ? { id: rec.id } : {}), personId: v.personId, from: v.from, to, reason: v.reason })) toast(`${firstName(p)} is away ${fmtSpan(v.from, to)}`);
    },
    confirmDelete: 'Delete this time away?',
    onDelete: stored ? () => { if (remove('away', rec.id) !== false) toast('Deleted'); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
// The bookings still to come that this lands on, in one line.
function bookedLine(r) {
  const on = activeBookings().filter(b => Array.isArray(b.people) && b.people.includes(r.personId) && isIso(b.date) && lastDay(b) >= todayISO() && overlaps(b, { date: r.from, endDate: r.to })).sort((a, b) => a.date.localeCompare(b.date));
  return on.length ? `⚠ On the line-up: ${venueOf(on[0]).name || bookingTitle(on[0])}, ${fmtShort(on[0].date)}${on.length > 1 ? ` and ${on.length - 1} more` : ''}` : '';
}
function row(r, { named = true } = {}) {
  const t = todayISO(), now = r.from <= t && t <= r.to, booked = bookedLine(r), dates = fmtSpan(r.from, r.to);
  return h('button', { type: 'button', class: 'card tap aw-row', 'data-fk': 'aw-' + r.id, onclick: () => editAway(r) },
    h('span', { class: 'aw-top' }, h('strong', null, named ? nameOf(byId('people', r.personId)) : dates), now ? h('span', { class: 'pill' }, 'Away now') : null, named && h('span', { class: 'aw-dates' }, dates)),
    r.reason && h('span', { class: 'muted small' }, r.reason),
    booked && h('span', { class: 'aw-booked small' }, booked));
}
function answer(live) {
  const t = todayISO(), now = live.filter(r => r.from <= t), next = live.find(r => r.from > t), ids = [...new Set(now.map(r => r.personId))];
  const who = r => firstName(byId('people', r.personId));
  if (ids.length === 1) return `${who(now[0])} is away now, until ${fmtSpan(now.map(r => r.to).sort().pop())}.`;
  if (ids.length) return `${ids.length} people are away now.`;
  return next ? `Nobody is away now. Next: ${who(next)}, ${fmtSpan(next.from, next.to)}.` : 'Nobody is away.';
}

export function openAway() {
  let every = false, pastOpen = false, unsub = null, queued = false;
  const body = h('div', { class: 'aw' });
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'aw-add', 'data-fk': 'aw-add', onclick: () => editAway() }, '+ Time away');
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '';
    const list = all(), t = todayISO(), live = list.filter(r => r.to >= t), past = list.filter(r => r.to < t).reverse();
    if (!db.people.length) {
      body.replaceChildren(empty('Add the people you play or work with first. Then note the days they’re away.',
        h('button', { type: 'button', class: 'btn primary', id: 'aw-person', onclick: () => import('./pages/people.js').then(m => m.editPerson({ group: 'band' })) }, '+ Add a person')));
    } else if (!list.length) {
      body.replaceChildren(empty('Note when someone can’t play or work, and a booking on those days will say so.', add()));
    } else {
      // By person only when the list is long and someone is on it more than once; else one short list, soonest first.
      const by = new Map(); live.forEach(r => by.set(r.personId, [...(by.get(r.personId) || []), r]));
      const grouped = live.length > SHORT && by.size < live.length, few = x => (every ? x : x.slice(0, SHORT)), total = grouped ? by.size : live.length;
      body.replaceChildren(...[
        h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer', role: 'status' }, answer(live)), add()),
        live.length > 0 && h('div', { class: 'list aw-list' }, grouped
          ? few([...by]).map(([id, rs]) => h('section', { class: 'aw-group' }, h('h3', null, nameOf(byId('people', id))), rs.map(r => row(r, { named: false }))))
          : few(live).map(r => row(r))),
        !every && total > SHORT && h('button', { type: 'button', class: 'btn ghost small', id: 'aw-all', onclick: () => { every = true; draw(); body.querySelectorAll('.aw-row')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${live.length})`),
        past.length > 0 && h('details', { class: 'twirl aw-past', open: pastOpen, ontoggle: e => { pastOpen = e.currentTarget.open; } },
          h('summary', { 'data-fk': 'aw-past' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '🕘'), h('span', { class: 'twirl-name' }, 'Past'), h('span', null, h('span', { class: 'tag' }, String(past.length)))),
          h('div', { class: 'twirl-body' }, past.map(r => row(r)))),
      ].filter(Boolean));
    }
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#aw-add'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Who’s away', text: 'Who is away now, or who is next.', target: ['.aw-answer', '.aw .empty'] },
  { title: 'Time away', text: 'Pick who, their first and last day, and why if you like. A booking on those days with them on its line-up says so.', target: ['#aw-add'] },
  { title: 'The list', text: 'Soonest first. Tap one to change or delete it. Past ones are folded below.', target: ['.aw-list'] },
]);
const formSteps = [{ title: 'The days', text: 'Both days are counted. Leave the last day blank for one day.', target: ['[data-key=from]'] }];
sheetTutorial('Add time away', formSteps);
sheetTutorial('Edit time away', formSteps);
