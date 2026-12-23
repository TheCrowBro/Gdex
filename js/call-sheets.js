// Personal call sheets (docs/developers.md, The next thirty, 09): one page for each person on a booking, with their own call
// time, place and note (booking.calls), the day's times, the place, the contacts, the travel and their own room. Built from
// the day sheet's own facts (js/daysheet.js) and drawn by its renderer, less what isn't for one person. Never any money,
// a booking's or a room's notes, a care detail, or anyone else's call.
import { h, sheet, toast } from './util.js';
import { byId, subscribe } from './store.js';
import { bookingTitle } from './model.js';
import { openForm } from './form.js';
import { moreButton } from './more-menu.js';
import { printElement } from './print.js';
import { saveBooking, copyText } from './show-common.js';
import { sheetTutorial } from './tour.js';
import { staysOf } from './blocks/travel.js';
import { daySheetData, dayTimes, choices } from './daysheet.js';
import { cleanDaySheet, renderDaySheet, daySheetTextFrom, dsDocCss, dayLabel, TIME_LABELS } from './daysheet-doc.js';

const str = v => (typeof v === 'string' ? v.trim() : '');
const time = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(str(v)) ? str(v) : '');
const nameOf = p => str(p && p.name) || 'No name';
const roleOf = p => str(p.instrument) || str(p.role) || { band: 'Band', session: 'Session player', crew: 'Crew', contact: 'Contact' }[p.group] || '';
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const TYPES = { single: 'single', twin: 'twin', double: 'double' };

/* ------------------------------- the facts ------------------------------- */
// When someone with no time of their own is called: the load-in, else the first time of the day. { k, t } or null.
const usual = b => { const l = dayTimes(b); return l.find(x => x.k === 'loadIn') || l[0] || null; };
// One person's call: { at, place, note, late (after midnight) }, whatever is stored.
function callOf(b, id) {
  const c = isObj(b.calls) && Object.prototype.hasOwnProperty.call(b.calls, id) && isObj(b.calls[id]) ? b.calls[id] : {};
  const day = dayTimes(b), u = usual(b), own = time(c.at), at = own || (u ? u.t : '');
  return { at, place: str(c.place), note: str(c.note), late: own ? own < '06:00' && !!day.length && !day[0].n && day[0].t >= '12:00' : !!(u && u.n) };
}
// Everyone on the booking once, first call first; no time last.
const everyone = b => [...new Set(Array.isArray(b.people) ? b.people : [])].map(id => byId('people', id)).filter(Boolean)
  .map((p, i) => { const c = callOf(b, p.id); return { p, c, i, key: !c.at ? '9' : (c.late ? '1' : '0') + c.at }; })
  .sort((a, z) => (a.key < z.key ? -1 : a.key > z.key ? 1 : a.i - z.i));

// Their hotels: the room they are in, and who with. A hotel for the same night as the one their room is in is left out.
function staysFor(b, id) {
  const refs = choices().travelRefs, rooms = (Array.isArray(b.rooms) ? b.rooms : []).filter(r => isObj(r) && Array.isArray(r.people) && r.people.includes(id));
  const all = staysOf(b).map(s => ({ ...s, mine: rooms.find(r => r.stayId === s.id) })), mine = all.filter(s => s.mine);
  return all.filter(s => s.mine || !mine.some(m => m.checkIn === s.checkIn)).map(({ mine: r, notes, ref, ...s }) => {
    const others = r ? [...new Set(r.people)].filter(x => x !== id).map(x => byId('people', x)).filter(Boolean).map(nameOf) : [];
    const what = r ? [str(r.name), TYPES[r.type]].filter(Boolean).join(', ') : '';
    return { ...s, ref: refs ? ref : '', rooms: r ? [`Your room${what ? ': ' + what : ''}`, others.length && `sharing with ${others.join(' and ')}`].filter(Boolean).join(', ') : '' };
  });
}
// The day sheet's own data, with only what this person needs left on it.
function dataFor(b, p) {
  const d = daySheetData(b);
  return cleanDaySheet({ ...d, people: [], running: [], setlist: null, songs: [], due: [], gear: [], provided: '', hospitality: '', guests: null, notes: '',
    place: { ...d.place, stage: '', pa: '', noise: '' }, stays: staysFor(b, p.id) });
}
const callWords = c => `${c.at || 'Time to be confirmed'}${c.at && c.late ? ' (after midnight)' : ''}`;

function docFor(b, p) {
  const d = dataFor(b, p), c = callOf(b, p.id), el = renderDaySheet(d);
  el.querySelector('.cs-kicker').textContent = 'CALL SHEET';
  el.querySelector('h2').textContent = nameOf(p);
  const sub = el.querySelector('.cs-sub'), foot = el.querySelector('.cs-foot');
  sub.textContent = [roleOf(p), d.title, dayLabel(d)].filter(Boolean).join(' · ');
  sub.after(h('div', { class: 'cl-call' }, h('span', null, 'Your call'), h('b', null, callWords(c)), c.place && h('p', null, c.place), c.note && h('p', null, c.note)));
  foot.textContent = foot.textContent.replace(/^Day sheet/, 'Call sheet');
  return el;
}
function textFor(b, p) {
  const d = dataFor(b, p), c = callOf(b, p.id), t = daySheetTextFrom(d);
  return [`CALL SHEET – ${[nameOf(p), roleOf(p)].filter(Boolean).join(', ')}`, `${d.title} · ${dayLabel(d)}`, '', 'YOUR CALL', callWords(c), c.place, c.note].filter((x, i) => x || i === 2).join('\n') + t.slice(t.indexOf('\n\nTIMES\n'));
}
const PRINT = `${dsDocCss('#print-root ')}
#print-root .cl-call{border:2px solid #111;border-radius:8px;padding:8px 12px;margin:12px 0}#print-root .cl-call span{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#666}
#print-root .cl-call b{font-size:22px}#print-root .cl-call p{margin:2px 0;white-space:pre-wrap;overflow-wrap:anywhere}#print-root .cs-doc + .cs-doc{break-before:page}`;
const print = (b, people) => printElement(h('div', null, people.map(p => docFor(b, p))), PRINT);

async function share(b, p) {
  const text = textFor(b, p);
  try { await navigator.share({ title: `Call sheet – ${nameOf(p)}`, text }); toast('Shared'); } catch (e) { if (!e || e.name !== 'AbortError') copyText(text, 'Copied: paste it into a message'); }
}

/* ------------------------------- one person ------------------------------- */
function editCall(b, p) {
  const c = callOf(b, p.id), own = isObj(b.calls) && isObj(b.calls[p.id]) ? time(b.calls[p.id].at) : '', u = usual(b);
  openForm({
    title: 'Change the call', values: { at: own, place: c.place, note: c.note },
    fields: [
      { key: 'at', label: 'Call time', type: 'time', hint: u ? `Blank: ${u.k === 'loadIn' ? 'the load-in' : TIME_LABELS[u.k].toLowerCase()}, ${u.t}.` : null },
      { key: 'place', label: 'Where', placeholder: 'e.g. Stage door' },
      { key: 'note', label: `Note for ${nameOf(p)}`, type: 'textarea', rows: 2, placeholder: 'What to bring, who to ask for', hint: 'Only on their sheet.' },
    ],
    onSave: v => {
      const call = Object.fromEntries(['at', 'place', 'note'].map(k => [k, str(v[k])]).filter(([, x]) => x));
      if (saveBooking(b.id, x => {
        const calls = isObj(x.calls) ? { ...x.calls } : {}; delete calls[p.id];
        if (Object.keys(call).length) calls[p.id] = call;
        if (Object.keys(calls).length) x.calls = calls; else delete x.calls;
      })) toast('Call saved');
    },
  });
}

function openOne(bookingId, personId) {
  let off = null;
  const get = () => { const b = byId('bookings', bookingId), x = b && everyone(b).find(e => e.p.id === personId); return x ? { b, ...x } : null; };
  const said = h('p', { class: 'aw-answer', role: 'status' }), paper = h('div', { class: 'cs-paper ds-preview', role: 'region', 'aria-label': 'Call sheet preview', tabindex: '0' });
  const run = f => () => { const x = get(); if (x) f(x.b, x.p); };
  const canShare = typeof navigator.share === 'function';
  const btn = (id, cls, text, f) => h('button', { type: 'button', class: 'btn ' + cls, id, 'data-fk': id, onclick: run(f) }, text);
  const { close } = sheet('Call sheet', h('div', { class: 'aw' },
    h('div', { class: 'aw-head' }, said, btn('cl-change', 'ghost small', '✎ Change', editCall)),
    h('div', { class: 'actions cl-send' }, canShare && btn('cl-share', 'primary', '📤 Share', share),
      btn('cl-copy', canShare ? 'ghost' : 'primary', '📋 Copy text', (b, p) => copyText(textFor(b, p), 'Copied: paste it into a message')),
      btn('cl-print', 'ghost', '🖨 Print', (b, p) => print(b, [p]))),
    paper), { onClose: () => off && off() });
  const draw = () => {
    const x = get(); if (!x) return close();
    said.textContent = x.c.at ? `${nameOf(x.p)}: ${callWords(x.c)}` : `${nameOf(x.p)}: no time yet`;
    paper.replaceChildren(docFor(x.b, x.p));
  };
  draw(); off = subscribe(() => queueMicrotask(draw));
}

/* ------------------------------- everyone ------------------------------- */
function answer(list) {
  const set = list.filter(x => x.c.at), first = set[0];
  if (!first) return 'No times yet. Add them to the booking, or tap someone to set theirs.';
  if (list.length === 1) return `${nameOf(first.p)} is called at ${callWords(first.c)}.`;
  const same = set.filter(x => x.key === first.key).length;
  return same === list.length ? `Everyone is called at ${callWords(first.c)}.` : `First in: ${nameOf(first.p)}${same > 1 ? ` and ${same - 1} more` : ''}, ${callWords(first.c)}.`;
}
export function openCallSheets(booking) {
  const id = booking && booking.id; if (!byId('bookings', id)) return;
  let off = null;
  const body = h('div', { class: 'aw' });
  const { close } = sheet('Call sheets', body, { onClose: () => off && off() });
  const draw = () => {
    const b = byId('bookings', id); if (!b) return close();
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk : '', list = everyone(b);
    body.replaceChildren(...[
      h('p', { class: 'muted small cl-of' }, bookingTitle(b)),
      h('div', { class: 'aw-head' }, h('p', { class: 'aw-answer cl-answer', role: 'status' }, list.length ? answer(list) : 'Nobody is on this booking yet.'),
        list.length > 1 && moreButton([{ ico: '🖨', label: 'Print all', sub: 'A page for each person', id: 'cl-print-all', onclick: () => { const now = byId('bookings', id); if (now) print(now, everyone(now).map(x => x.p)); } }], { name: 'More call sheet tools', fk: 'cl-more' })),
      list.length > 0 && h('div', { class: 'list' }, list.map(({ p, c }) => h('button', { type: 'button', class: 'card tap aw-row cl-row', 'data-fk': 'cl-' + p.id, onclick: () => openOne(id, p.id) },
        h('span', { class: 'aw-top' }, h('strong', null, nameOf(p)), h('span', { class: 'aw-dates' }, c.at || 'No time yet')),
        (roleOf(p) || c.place) && h('span', { class: 'muted small' }, [roleOf(p), c.place].filter(Boolean).join(' · '))))),
    ].filter(Boolean));
    if (key) body.querySelector(`[data-fk="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  };
  draw(); off = subscribe(() => queueMicrotask(draw));
}

sheetTutorial('Call sheets', [
  { title: 'Who’s in first', text: 'Everyone is called at the load-in, or the start, until you give them a time of their own.', target: ['.cl-answer'] },
  { title: 'A sheet each', text: 'Tap someone to see their sheet, change their call and send it. Print all is under More.', target: ['.cl-row'] },
]);
sheetTutorial('Call sheet', [
  { title: 'Their call', text: 'Change their time, where to go, or add a note only they get.', target: ['#cl-change'] },
  { title: 'Send it', text: 'Share it, copy it into a message, or print it.', target: ['.cl-send'] },
  { title: 'What’s on it', text: 'Their call, the day’s times, the place, contacts, travel and their room. Never money, or anything private about someone else.', target: ['.ds-preview'] },
]);
