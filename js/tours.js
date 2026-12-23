// Tours (docs/layout.md; docs/developers.md, The thirty): shows grouped into one run. A tour is { id, name, actId, notes }
// and a show joins it with booking.tourId, so everything a tour says is worked out from its shows.
//   openTours()        the list, the next tour first, past ones folded (⋯ More on Bookings, js/plus.js)
//   openTour(id)       one tour: its totals, then its shows in order; its day sheets print from its own More
//   tourTotals(tour)   its sums (see below); tourShows(id): its shows, first to last, cancelled ones included
//   tourLine(b)        the line on a show's header, only when the show is on a tour
import { h, sheet, toast, todayISO, fmtShort, parseISO, closeSheets } from './util.js';
import { db, byId, subscribe, update, upsert, remove, byDayPlay } from './store.js';
import { bookingIncome, incomeInvoice, venueOf, actName, bookingTitle, isLive } from './model.js';
import { sums, sumsText, sumText, docCur, mine } from './money-currency.js';
import { isoOk, daysBetween, plural, capital, pill } from './bookings-kit.js';
import { openForm } from './form.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { roleId, moneyShown, actWord } from './roles.js';
import { gateWork } from './licence-state.js';
import { daySheetData, markSent } from './daysheet.js';
import { renderDaySheet, dsDocCss } from './daysheet-doc.js';
import { printElement } from './print.js';
import { PLUS } from './plus.js';
import { legLine } from './legs.js';
import { budgetLine, openTourBudget } from './tour-budget.js';

/* ------------------------------- the sums ------------------------------- */
const AGREED = ['confirmed', 'advanced', 'done', 'settled'];
const SHORT = 8; // shows on screen before "Show all"
const nameOf = t => String((t && t.name) || '').trim() || 'Tour';
const ok = b => !!b && isoOk(b.date);
const endOf = b => (isoOk(b.endDate) && b.endDate > b.date ? b.endDate : b.date);
const incomeCur = b => { const inv = incomeInvoice(b); return inv ? docCur(inv) : mine(); };
// A deal edited by hand into something that is no deal counts for nothing, rather than breaking the sheet.
const income = b => { try { return Number(bookingIncome(b)) || 0; } catch { return 0; } };

// The tour's shows, first to last; those with no date yet at the end.
export const tourShows = id => (id ? db.bookings.filter(b => b && b.kind === 'show' && b.tourId === id) : [])
  .sort((a, b) => ok(b) - ok(a) || (ok(a) ? byDayPlay(a, b) : 0));
// What a tour comes to. Cancelled shows count for nothing; the days run from the first show to the last.
//   { shows, days, off (days without a show), from, to ('' with no dates), agreed, open, openShows }
// agreed is what the shows agreed bring in (js/model.js bookingIncome) and open what those on hold or offered would add,
// each a list with one sum per currency: [{ sym, code, amount }] (js/money-currency.js), never added together.
export function tourTotals(tour) {
  const live = tourShows(tour && tour.id).filter(isLive), dated = live.filter(ok);
  const from = dated.length ? dated[0].date : '', to = dated.reduce((d, b) => (endOf(b) > d ? endOf(b) : d), '');
  const agreed = sums(), open = sums();
  let off = 0, last = '', openShows = 0;
  for (const b of dated) { if (last) off += Math.max(0, daysBetween(last, b.date) - 1); if (endOf(b) > last) last = endOf(b); }
  for (const b of live) { const yes = AGREED.includes(b.status); if (!yes) openShows += 1; (yes ? agreed : open).add(incomeCur(b), income(b)); }
  return { shows: live.length, days: from ? daysBetween(from, to) + 1 : 0, off, from, to, agreed: agreed.list(), open: open.list(), openShows };
}

/* ------------------------------- words ------------------------------- */
const thisYear = iso => iso.slice(0, 4) === todayISO().slice(0, 4);
const dayWord = iso => parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(thisYear(iso) ? {} : { year: 'numeric' }) });
const span = t => (!t.from ? 'No dates yet' : t.from === t.to ? dayWord(t.from) : `${dayWord(t.from)} – ${dayWord(t.to)}`);
const when = b => (!ok(b) ? 'No date' : endOf(b) > b.date ? `${fmtShort(b.date)} – ${fmtShort(endOf(b))}` : fmtShort(b.date));
// The venue and its town (the last part of its address, as a press kit has it).
function where(b) {
  const v = venueOf(b), parts = String(v.address || '').split(',').map(s => s.trim()).filter(Boolean);
  return [v.name, parts.length > 1 && parts[parts.length - 1]].filter(Boolean).join(', ');
}
const some = list => list.some(e => e.amount > 0);
const sumsNode = list => (list.length === 1 ? sumsText(list) : list.map(e => h('span', { class: 'mn-cur-line' }, sumText(e))));
const hasTours = () => { const p = PLUS.find(x => x.id === 'px-tours'); return !p || !p.roles || p.roles.includes(roleId()); };

// A sheet that is drawn again whenever the data changes, with the focus kept on the same control (data-fk). draw()
// returns what is in it, or null to close it (its record is gone).
function liveSheet(title, draw) {
  const body = h('div', { class: 'tr-sheet' });
  let off = () => {}, s = null;
  const paint = () => {
    const at = document.activeElement, fk = body.contains(at) ? (at.closest('[data-fk]') || {}).dataset?.fk : '';
    const kids = draw(paint);
    if (!kids) { s && s.close(); return; }
    body.replaceChildren(...kids.flat().filter(Boolean));
    if (fk) body.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  };
  paint();
  s = sheet(title, body, { onClose: () => off() });
  off = subscribe(paint);
  return s;
}

/* ------------------------------- the list ------------------------------- */
export function openTours() {
  const row = t => {
    const T = tourTotals(t), pay = moneyShown() && some(T.agreed);
    return h('button', { type: 'button', class: 'card tap tr-tour', 'data-fk': 'tr-t-' + t.id, onclick: () => openTour(t.id) },
      h('span', { class: 'tr-main' }, h('strong', { class: 'tr-t' }, nameOf(t)),
        h('span', { class: 'muted small' }, [db.acts.length > 1 && actName(t.actId), span(T), plural(T.shows, 'show')].filter(Boolean).join(' · '))),
      pay && h('span', { class: 'mn-amt' }, h('b', null, sumsNode(T.agreed)), h('span', { class: 'muted small' }, 'agreed')));
  };
  let pastOpen = false;
  return liveSheet('Tours', () => {
    const today = todayISO(), all = db.tours.filter(t => t && t.id).map(t => ({ t, ...tourTotals(t) }));
    if (!all.length) return [h('div', { class: 'empty' }, h('p', null, 'Group the shows of one run to see its dates, its days off and what it pays together.'), newButton())];
    const past = all.filter(x => x.to && x.to < today).sort((a, b) => b.to.localeCompare(a.to));
    const next = all.filter(x => !past.includes(x)).sort((a, b) => (a.from || '9').localeCompare(b.from || '9') || nameOf(a.t).localeCompare(nameOf(b.t)));
    return [h('div', { class: 'tr-top' }, newButton()),
      h('div', { class: 'list tr-list' }, next.map(x => row(x.t))),
      past.length > 0 && fold(`Past tours (${past.length})`, 'tr-past', pastOpen, o => { pastOpen = o; }, past.map(x => row(x.t)))];
  });
}
const newButton = () => h('button', { type: 'button', class: 'btn primary', id: 'tr-new', 'data-fk': 'tr-new', onclick: () => editTour(null) }, '+ New tour');
function fold(text, cls, open, keep, kids) {
  const d = h('details', { class: 'twirl tr-fold ' + cls, open, ontoggle: () => keep(d.open) }, h('summary', { 'data-fk': cls }, h('span', { class: 'twirl-name' }, text)), h('div', { class: 'twirl-body' }, h('div', { class: 'list' }, kids)));
  return d;
}

function editTour(t) {
  const word = actWord(), acts = db.acts.filter(a => a && a.id).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  openForm({
    title: t ? 'Edit tour' : 'New tour', saveLabel: t ? 'Save' : 'Add',
    values: t ? { ...t, name: String(t.name ?? ''), notes: typeof t.notes === 'string' ? t.notes : '', actId: actName(t.actId) ? t.actId : '' } : { name: '', actId: acts.length === 1 ? acts[0].id : '', notes: '' },
    fields: [
      { key: 'name', label: 'Name', required: true, placeholder: 'Spring run' },
      acts.length > 0 && { key: 'actId', label: capital(word), type: 'select', options: [['', `Any ${word}`], ...acts.map(a => [a.id, a.name || 'Unnamed'])] },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2 },
    ].filter(Boolean),
    onSave: v => { const saved = upsert('tours', { ...(t && byId('tours', t.id)), ...v }); if (!saved) return; if (t) toast('Saved'); else openTour(saved.id); },
    onDelete: t ? () => { if (remove('tours', t.id) !== false) toast('Tour deleted. Its shows are still on your calendar.'); } : null,
    confirmDelete: 'Delete this tour? Its shows stay on your calendar.',
  });
}

/* ------------------------------- one tour ------------------------------- */
const isShow = e => !!(e && e.dataset.id);
export function openTour(id) {
  if (!byId('tours', id)) { toast('That tour is not here any more.'); return null; }
  let playedOpen = false, all = false;
  return liveSheet('Tour', paint => {
    const t = byId('tours', id); if (!t) return null;
    const T = tourTotals(t), shows = tourShows(id), today = todayISO();
    const stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
    const head = [h('h3', { class: 'tr-name' }, nameOf(t)), h('p', { class: 'muted small tr-dates' }, [actName(t.actId), span(T)].filter(Boolean).join(' · '))];
    const add = h('button', { type: 'button', class: 'btn primary', id: 'tr-add', 'data-fk': 'tr-add', onclick: () => addShows(id) }, '+ Add shows');
    const tools = h('div', { class: 'tr-tools' }, moreButton([
      { ico: '💰', label: 'Budget', sub: 'What you planned, and what it costs', show: moneyShown(), onclick: () => openTourBudget(id) },
      { ico: '📋', label: 'Day sheets', sub: 'Print them all as one document', show: T.shows > 0, onclick: () => printSheets(id) },
      { ico: '✎', label: 'Edit tour', sub: 'Its name and notes, or delete it', onclick: () => editTour(byId('tours', id) || t) },
    ], { name: 'More tour tools', fk: 'tr-more' }), add);
    const notes = typeof t.notes === 'string' && t.notes.trim() && h('p', { class: 'small tr-notes' }, t.notes.trim());
    if (!shows.length) return [head, h('p', null, 'No shows on it yet. Add them from your calendar.'), notes, tools];
    // The shows in order, with what is between two of them. Once under way, the ones played are folded.
    const past = b => ok(b) && endOf(b) < today, under = shows.some(past) && shows.some(b => !past(b)), played = [], ahead = [];
    let last = null; const asked = new Set(); // venues with no map position, each asked for once
    for (const b of shows) {
      const to = under && past(b) ? played : ahead;
      if (last && isLive(b) && ok(b)) to.push(between(last, b, asked));
      to.push(showRow(b));
      if (isLive(b) && ok(b) && (!last || endOf(b) >= endOf(last))) last = b;
    }
    const count = ahead.filter(isShow).length, cut = !all && count > SHORT + 2;
    let n = 0; const seen = cut ? ahead.filter(e => { if (n >= SHORT) return false; if (isShow(e)) n += 1; return true; }) : ahead;
    return [head,
      h('div', { class: 'stats' }, stat(String(T.shows), T.shows === 1 ? 'show' : 'shows'), stat(String(T.days), T.days === 1 ? 'day' : 'days'), moneyShown() && stat(sumsNode(T.agreed), 'fees agreed')),
      moneyShown() && some(T.open) && h('p', { class: 'muted small tr-open' }, `${plural(T.openShows, 'show')} not agreed yet: ${sumsText(T.open)} more.`),
      budgetLine(t),
      tools,
      played.length > 0 && fold(`Played (${played.filter(isShow).length})`, 'tr-played', playedOpen, o => { playedOpen = o; }, played),
      h('div', { class: 'list tr-shows' }, seen),
      cut && h('button', { type: 'button', class: 'btn ghost small', id: 'tr-all', onclick: () => { all = true; paint(); } }, `Show all (${count})`),
      notes];
  });
}
const showRow = b => h('button', { type: 'button', class: 'card tap tr-show', 'data-fk': 'tr-s-' + b.id, 'data-id': b.id, onclick: () => { closeSheets(); import('./pages/bookings.js').then(m => m.openBooking(b.id)); } },
  h('span', { class: 'tr-main' }, h('strong', null, when(b)), h('span', { class: 'muted small' }, where(b) || bookingTitle(b))), pill(b.status));
// Between two shows: the days off, and the drive (js/legs.js legLine: a line or nothing).
function between(a, b, asked) {
  const off = daysBetween(endOf(a), b.date) - 1;
  let leg = null; try { leg = legLine(a, b, asked); } catch (e) { console.warn('drive between shows', e); }
  return off > 0 || leg ? h('div', { class: 'tr-gap muted small' }, off > 0 && h('span', null, `${plural(off, 'day')} off`), leg) : null;
}

/* ------------------------------- add shows ------------------------------- */
// The act's shows, nearest to the tour's own dates first (with none yet: the next one first, then the latest past one);
// one on another tour says so, and comes after the others. The tour's own are folded under them, to take off.
function addShows(id) {
  const t = byId('tours', id); if (!t) return;
  const T = tourTotals(t), today = todayISO(), act = actName(t.actId) ? t.actId : '';
  const gap = b => (T.from ? (b.date < T.from ? daysBetween(b.date, T.from) : b.date > T.to ? daysBetween(T.to, b.date) : 0) : b.date >= today ? daysBetween(today, b.date) : 1e6 + daysBetween(b.date, today));
  const other = b => (b.tourId && byId('tours', b.tourId) ? nameOf(byId('tours', b.tourId)) : '');
  const list = db.bookings.filter(b => b && b.kind === 'show' && ok(b) && isLive(b) && b.tourId !== id && (!act || b.actId === act))
    .sort((a, b) => !!other(a) - !!other(b) || gap(a) - gap(b) || a.date.localeCompare(b.date));
  const on = tourShows(id), pick = new Set(), drop = new Set();
  const save = h('button', { type: 'submit', class: 'btn primary', id: 'tr-save' });
  const label = () => { save.textContent = drop.size || !pick.size ? 'Save' : `Add ${plural(pick.size, 'show')}`; save.disabled = !pick.size && !drop.size; };
  const row = (b, set, checked) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: e => { if (e.target.checked === checked) set.delete(b.id); else set.add(b.id); label(); } }),
    h('span', null, h('strong', null, when(b)), ' ', act ? where(b) || bookingTitle(b) : bookingTitle(b), other(b) && set === pick && h('em', null, ` · on ${other(b)} now`)));
  const rest = list.slice(SHORT), more = rest.length > 0 && h('button', { type: 'button', class: 'btn ghost small', onclick: () => { const rows = rest.map(b => row(b, pick, false)); more.replaceWith(...rows); rows[0].querySelector('input').focus(); } }, `Show all (${list.length})`);
  const form = h('form', { class: 'tr-pick', onsubmit: e => {
    e.preventDefault();
    const now = Date.now(), n = pick.size;
    if (update(d => d.bookings.forEach(b => { if (pick.has(b.id)) { b.tourId = id; b.updatedAt = now; } else if (drop.has(b.id) && b.tourId === id) { b.tourId = ''; b.updatedAt = now; } })) === false) return; // read-only (the licence): what was ticked stays
    s.close(); toast(n ? `${plural(n, 'show')} added` : 'Saved');
  } },
  list.length ? [list.slice(0, SHORT).map(b => row(b, pick, false)), more] : h('p', { class: 'muted' }, `No other shows${act ? ` for ${actName(act)}` : ''}. Add one with + New on the calendar.`),
  on.length > 0 && h('details', { class: 'twirl tr-fold tr-on' }, h('summary', null, h('span', { class: 'twirl-name' }, `On this tour (${on.length})`)),
    h('div', { class: 'twirl-body' }, h('p', { class: 'muted small' }, 'Untick one to take it off. It stays on your calendar.'), on.map(b => row(b, drop, true)))),
  h('div', { class: 'form-actions' }, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'btn ghost', onclick: () => s.close() }, 'Cancel'), save));
  label();
  const s = sheet('Add shows', form, { dismissOnBackdrop: false });
}

/* ------------------------------- day sheets ------------------------------- */
// Every show still on, one day sheet after another, each on its own page. A day sheet has no field for money
// (js/daysheet-doc.js), and printing counts as sending, as it does for one (js/daysheet.js markSent).
function printSheets(id) {
  const list = tourShows(id).filter(isLive); if (!list.length) return;
  printElement(h('div', { class: 'tr-sheets' }, list.map(b => renderDaySheet(daySheetData(b)))), dsDocCss('#print-root ') + '\n#print-root .ds-doc + .ds-doc{break-before:page}');
  list.forEach(b => markSent(b.id));
}

/* ------------------------------- on a show's header ------------------------------- */
// "Spring run · show 3 of 8": opens the tour. Nothing for a show on no tour, or for a role without tours.
export function tourLine(b) {
  const t = b && b.kind === 'show' && b.tourId && hasTours() ? byId('tours', b.tourId) : null;
  if (!t) return null;
  const live = tourShows(t.id).filter(isLive), n = live.findIndex(x => x.id === b.id) + 1;
  return h('button', { type: 'button', class: 'tr-line', id: 'bk-tour', 'data-fk': 'bk-tour', onclick: () => gateWork(() => openTour(t.id)) },
    h('span', { 'aria-hidden': 'true' }, '🚐'), h('span', null, nameOf(t) + (n ? ` · show ${n} of ${live.length}` : '')), h('span', { 'aria-hidden': 'true' }, '›'));
}

/* ------------------------------- walkthroughs ------------------------------- */
sheetTutorial('Tours', () => [
  { title: 'Tours', text: `The shows of one run, together. The next tour is first${moneyShown() ? ', with what its agreed shows pay' : ''}. Tap one to open it.`, target: ['.tr-list', '.empty'] },
  { title: 'A new tour', text: 'Give it a name, then tick the shows that are on it.', target: ['#tr-new'] },
]);
sheetTutorial('Tour', () => [
  { title: 'At a glance', text: `How many shows, over how many days${moneyShown() ? ', and the fees agreed. Holds and offers are not counted until you confirm them' : ''}.`, target: ['.stats'] },
  { title: 'The shows', text: 'In order, with the days off and about how long the drive is between them. Tap one to open its page.', target: ['.tr-shows'] },
  { title: 'Add shows', text: 'Tick the shows that belong on this tour, or untick one to take it off.', target: ['#tr-add'] },
  { title: 'More', text: `Under More: ${moneyShown() ? 'a budget for the tour, ' : ''}every day sheet of the tour in one print, and its name and notes.`, target: ['.more-btn'] },
]);
sheetTutorial('Add shows', () => [
  { title: 'Pick the shows', text: 'The nearest dates are first. Tick as many as you like.', target: ['.tr-pick'] },
  { title: 'On this tour', text: 'The shows already on it: untick one to take it off.', target: ['.tr-on'] },
]);
for (const n of ['New tour', 'Edit tour']) sheetTutorial(n, () => [{ title: 'The tour', text: `A name is enough. Pick the ${actWord()} and Add shows offers only theirs.`, target: ['[data-key="name"]'] }]);
