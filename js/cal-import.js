// Import a calendar: the dates in an .ics file (Google, Apple and Outlook all export one, and so does Tourbook) become
// bookings. The file is read here and sent nowhere (docs/layout.md; docs/developers.md, The thirty).
//
// A time is kept as it was typed: one with a time zone (TZID) keeps the clock time of that place, which is the time on
// the poster, and only a UTC one is changed to this device's time. An event's description is never brought in: a
// booking's notes go on the day sheet, and a description can name a fee.
import { h, sheet, toast, announce, uid, ymd, pad, parseISO, todayISO, daysUntil } from './util.js';
import { db, update, byId, subscribe, nightMin } from './store.js';
import { KINDS, STATUSES, statusesFor, kindLabel, bookingTitle, venueOf, sameName, actNames, isAfterMidnight } from './model.js';
import { summaryOf } from './ics.js';
import { moneyShown, blockShown, kindOrder } from './roles.js';
import { workMark } from './licence-state.js';
import { addDays, daysBetween, capital, plural } from './bookings-kit.js';
import { showWord } from './pages/bookings.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Import a calendar', LIMIT = 5 * 1024 * 1024, SHORT = 8, AT_ONCE = 500;
const OWN = /^(.+)@tourbook\.crowmade\.app$/;

/* ------------------------------- reading the file ------------------------------- */
const zones = new Map();
const zoneFormat = tz => {
  if (!zones.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-GB', { ...(tz ? { timeZone: tz } : {}), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { /* not a zone this browser knows */ } zones.set(tz, f); }
  return zones.get(tz);
};
// A moment as the clock in a zone reads it ('' or an unknown zone: this device's).
function wallIn(ms, tz) {
  const p = Object.fromEntries((zoneFormat(tz || '') || zoneFormat('')).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { date: `${p.year.padStart(4, '0')}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
// DATE and DATE-TIME: { date, time ('' for a whole day), tz }, or null when it is not one.
function readWhen(value, tzid = '', into = '') {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})(?:T(\d{2}):?(\d{2})(?::?\d{2})?(Z)?)?$/i.exec(String(value || '').trim()); if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`, d = parseISO(date);
  if (+m[1] < 1900 || ymd(d) !== date || +m[4] > 23 || +m[5] > 59) return null;
  if (!m[4]) return { date, time: '', tz: '' };
  if (m[6]) return { ...wallIn(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), into), tz: into };
  return { date, time: `${m[4]}:${m[5]}`, tz: tzid };
}
const plain = s => String(s || '').replace(/\\([nN,;\\])/g, (_, c) => (/n/i.test(c) ? '\n' : c)).trim();
// "NAME;PARAM=x;PARAM="a:b":value", or null. A colon inside quotes is part of its parameter.
function readLine(line) {
  let q = false, at = -1;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') q = !q; else if (c === ':' && !q) { at = i; break; } }
  if (at < 1) return null;
  const [name, ...params] = line.slice(0, at).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/), p = {};
  for (const x of params) { const e = x.indexOf('='); if (e > 0) p[x.slice(0, e).toUpperCase()] = x.slice(e + 1).replace(/^"|"$/g, ''); }
  return { name: name.toUpperCase(), p, value: line.slice(at + 1) };
}
// DTSTART + DURATION ("P2D", "PT1H30M") when an event has no DTEND.
function plusDuration(from, text) {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(String(text || '').trim()); if (!m) return null;
  const days = (+m[1] || 0) * 7 + (+m[2] || 0), mins = (+m[3] || 0) * 60 + (+m[4] || 0);
  if (days > 4000 || mins > 6e6) return null;
  if (!from.time) return { ...from, date: addDays(from.date, days) };
  const all = +from.time.slice(0, 2) * 60 + +from.time.slice(3) + mins;
  return { ...from, date: addDays(from.date, days + Math.floor(all / 1440)), time: `${pad(Math.floor(all / 60) % 24)}:${pad(all % 60)}` };
}

const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const dayOf = iso => (parseISO(iso).getDay() + 6) % 7; // Monday is 0
// The days a weekly or monthly rule lands on from `from` to `to`; null for a rule this does not expand (daily, yearly, or
// one with parts it does not know), of which only the first date is brought in.
export function expandRule(text, start, from, to) {
  const r = Object.fromEntries(String(text || '').toUpperCase().split(';').map(x => x.split('=')).filter(x => x.length === 2));
  if (!['WEEKLY', 'MONTHLY'].includes(r.FREQ) || Object.keys(r).some(k => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYSETPOS', 'WKST'].includes(k))) return null;
  const step = Math.max(1, Math.floor(Number(r.INTERVAL)) || 1), count = Math.floor(Number(r.COUNT)) || 0;
  const by = r.BYDAY ? r.BYDAY.split(',').map(x => /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(x)) : [];
  if (by.some(x => !x)) return null;
  const last = r.UNTIL ? readWhen(r.UNTIL, '', start.tz) : null;
  const until = !last ? '' : last.date + (last.time && start.time ? 'T' + last.time : 'T99'), late = d => d > to || (until && `${d}T${start.time}` > until);
  const out = []; let n = 0;
  const take = d => { if (d < start.date) return true; if (late(d) || (count && ++n > count)) return false; if (d >= from) out.push(d); return true; };
  if (r.FREQ === 'WEEKLY') {
    if (r.BYMONTHDAY || r.BYSETPOS || by.some(x => x[1])) return null;
    const wk = Math.max(0, DAYS.indexOf(r.WKST || 'MO')), off = iso => (dayOf(iso) - wk + 7) % 7, week = addDays(start.date, -off(start.date));
    const on = (by.length ? by.map(x => (DAYS.indexOf(x[2]) - wk + 7) % 7) : [off(start.date)]).sort((a, b) => a - b);
    // With no COUNT nothing before `from` need be counted: a rehearsal every week since 1990 starts near today.
    for (let k = count ? 0 : Math.max(0, Math.floor(daysBetween(week, from) / 7 / step) - 1), i = 0; i < 6000; k++, i++) for (const o of on) if (!take(addDays(week, k * step * 7 + o))) return out;
    return out;
  }
  const pos = Number(r.BYSETPOS) || 0;
  if (r.BYSETPOS && (by.length !== 1 || by[0][1] || !pos)) return null; // "the first Monday", as Outlook writes it
  const md = r.BYMONTHDAY ? r.BYMONTHDAY.split(',').map(Number) : [];
  if (md.some(x => !x || Math.abs(x) > 31) || (md.length && by.length)) return null;
  const y0 = +start.date.slice(0, 4), m0 = +start.date.slice(5, 7) - 1;
  for (let i = 0; i < 3000; i++) {
    const first = new Date(y0, m0 + i * step, 1), len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), days = new Set(), one = ymd(first);
    if (late(one)) return out;
    if (by.length) for (const x of by) {
      const f = (DAYS.indexOf(x[2]) - dayOf(one) + 7) % 7 + 1, all = []; for (let d = f; d <= len; d += 7) all.push(d);
      const nth = Number(x[1]) || pos; (nth ? [nth > 0 ? all[nth - 1] : all[all.length + nth]] : all).forEach(d => d && days.add(d));
    } else (md.length ? md : [+start.date.slice(8)]).forEach(d => { const x = d > 0 ? d : len + 1 + d; if (x >= 1 && x <= len) days.add(x); });
    for (const d of [...days].sort((a, b) => a - b)) if (!take(one.slice(0, 8) + pad(d))) return out;
  }
  return out;
}

const WORDS = [
  ['rehearsal', /\b(rehears\w*|practi[cs]es?|jam|run[- ]?through)\b/i],
  ['session', /\b(studio|sessions?|record(ing)?|track(ing)|mix(ing|down)?|master(ing)|overdubs?|pre-?production)\b/i],
  ['show', /\b(gigs?|shows?|concerts?|festival|live (at|in|from)|headlin\w+|support(ing)? (slot|for)|open mic|sound ?check|doors|dj set|tour)\b/i],
];
const splitTitle = t => t.split(/\s+(?:@|at|–|—|-|\||•)\s+/i);
const actNamed = name => (name ? db.acts.find(a => actNames(a).some(n => sameName(n, name))) || null : null);
// A saved venue by the place's whole name, or its first part ("The Lantern Rooms, 12 Canal St").
function venueNamed(loc) {
  const parts = loc.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
  for (let n = parts.length; n > 0; n--) { const name = parts.slice(0, n).join(', '), v = db.venues.find(x => x.name && sameName(x.name, name)); if (v) return v; }
  return null;
}

// The events of a calendar file, soonest first, or null when it is not one. Each: { uid, title, place, status, date, time,
// endDate, endTime, tz, dates (the days to bring in), repeat ('' | 'run' | 'first': only its first), own }.
export function parseIcs(text, today = todayISO()) {
  const lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  if (!lines.some(l => /^BEGIN:VCALENDAR\s*$/i.test(l))) return null;
  const raw = [], at = []; let e = null;
  for (const l of lines) {
    const x = readLine(l.trimEnd()); if (!x) continue;
    if (x.name === 'BEGIN') { at.push(x.value.trim().toUpperCase()); if (at[at.length - 1] === 'VEVENT') { e = { ex: [] }; raw.push(e); } continue; }
    if (x.name === 'END') { at.pop(); if (at[at.length - 1] !== 'VEVENT') e = null; continue; }
    if (!e || at[at.length - 1] !== 'VEVENT') continue; // an alarm inside an event has a UID and a description of its own
    if (x.name === 'EXDATE') e.ex.push(x); else if (!(x.name in e)) e[x.name] = x;
  }
  const val = (ev, k) => plain(ev[k] && ev[k].value), when = (x, into) => (x ? readWhen(x.value, x.p.TZID || '', into) : null);
  const until = `${+today.slice(0, 4) + 1}${today.slice(4)}`, moved = new Map(), found = new Map(); let n = 0;
  for (const ev of raw) {
    const start = when(ev.DTSTART); if (!start) continue;
    const id = val(ev, 'UID'), inst = when(ev['RECURRENCE-ID'], start.tz), key = id ? (inst ? `${id}#${inst.date}` : id) : `?${n++}`;
    if (inst && id) { if (!moved.has(id)) moved.set(id, new Set()); moved.get(id).add(inst.date); }
    const seq = Number(val(ev, 'SEQUENCE')) || 0, was = found.get(key);
    if (was && was.seq > seq) continue; // the same event twice: the later version
    found.set(key, { ev, start, id: id ? key : '', base: id, inst: !!inst, seq });
  }
  const out = [];
  for (const { ev, start, id, base, inst } of found.values()) {
    const sum = val(ev, 'SUMMARY').replace(/\s+/g, ' ').slice(0, 200);
    if (/^CANCELLED$/i.test(val(ev, 'STATUS')) || /^cancell?ed:/i.test(sum)) continue;
    let end = when(ev.DTEND, start.tz) || (ev.DURATION && plusDuration(start, ev.DURATION.value)) || start;
    if (end.date < start.date || (end.date === start.date && end.time < start.time)) end = start;
    let time = start.time, endTime = end.time, endDate = end.date;
    if (time === '00:00' && endTime === '00:00' && endDate > start.date) time = endTime = ''; // midnight to midnight: whole days
    if (!time) { endTime = ''; if (endDate > start.date) endDate = addDays(endDate, -1); }
    else if (endDate > start.date && endTime <= time) endDate = addDays(endDate, -1); // it ends after midnight: the last night, not the day after
    let dates = [start.date], repeat = '';
    if (ev.RRULE && !inst) {
      const out12 = expandRule(ev.RRULE.value, start, today, until), off = new Set(moved.get(base) || []);
      for (const x of ev.ex) for (const v of x.value.split(',')) { const d = readWhen(v, '', start.tz); if (d) off.add(d.date); }
      if (!out12) repeat = 'first';
      else { const live = out12.filter(d => !off.has(d)); if (live.length) dates = live; else if (off.has(start.date)) continue; repeat = live.length ? 'run' : start.date > until ? 'first' : ''; }
    }
    const loc = val(ev, 'LOCATION').slice(0, 500), own = OWN.exec(id) ? ownFacts(val(ev, 'DESCRIPTION')) : null;
    out.push({ uid: id.slice(0, 500), title: own ? sum.replace(/^(Studio|Rehearsal): /, '') : sum, sum, place: /^\w+:\/\//.test(loc) ? '' : loc, words: `${sum} ${val(ev, 'CATEGORIES')}`,
      status: /^TENTATIVE$/i.test(val(ev, 'STATUS')) ? 'hold' : 'confirmed', date: start.date, time, endTime: time && endTime !== time ? endTime : '', endDate, tz: start.tz, dates, repeat, own });
  }
  return out.sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.time.localeCompare(b.time));
}
// What Tourbook's own file says of a booking in its description (js/ics.js descriptionOf): its kind, status, act and times.
function ownFacts(desc) {
  const [kind = '', status = ''] = desc.split('\n')[0].split(' · '), k = KINDS.find(x => x[1] === kind), s = STATUSES.find(x => x[1] === status);
  const at = name => (new RegExp(`^${name} (\\d{2}:\\d{2})(?: \\((\\d+) min set\\))?$`, 'm').exec(desc) || []), act = /^(?:Act|Artist): (.+)$/m.exec(desc);
  const stage = at('On stage'), venue = /^Venue: (.+)$/m.exec(desc);
  return { kind: k ? k[0] : '', status: s ? s[0] : '', act: act ? act[1].trim() : '', venue: venue ? venue[1].trim() : '', setLength: Number(stage[2]) || 0,
    times: { loadIn: at('Load-in')[1], soundcheck: at('Soundcheck')[1], doors: at('Doors')[1], setTime: stage[1], curfew: at('Curfew')[1] } };
}
// The kind it looks like: Tourbook's own word, the words in it, a studio or a rehearsal room it is at, an act of yours.
export function guessKind(ev) {
  if (ev.own && ev.own.kind) return ev.own.kind;
  const hit = text => (WORDS.find(w => w[1].test(text)) || [])[0], v = venueNamed(ev.place), room = v && { studio: 'session', rehearsal: 'rehearsal' }[v.kind];
  return hit(ev.words) || room || (v && v.kind !== 'other') && 'show' || (splitTitle(ev.title).some(actNamed) ? 'show' : '') || hit(ev.place.split(/[,\n]/)[0]) || 'other';
}

/* ------------------------------- a booking from an event ------------------------------- */
function recordOf(ev, kind, day) {
  const own = ev.own, show = kind === 'show', span = daysBetween(ev.date, ev.endDate);
  const v = venueNamed(ev.place) || (own && own.venue ? venueNamed(own.venue) : null), parts = ev.place.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
  const place = own && own.venue && ev.place.startsWith(own.venue) ? own.venue : parts[0] || '';
  const act = kind === 'other' && !own ? null : own && own.act ? actNamed(own.act) : actNamed(ev.title) || actNamed(splitTitle(ev.title)[0]);
  const status = (own && own.status) || ev.status;
  const rec = {
    kind, status: !moneyShown() ? 'confirmed' : statusesFor(kind).some(s => s[0] === status) ? status : 'confirmed', title: ev.title,
    actId: act ? act.id : '', client: !act && own ? own.act : '', date: day, endDate: span > 0 ? addDays(day, span) : '',
    venueId: v ? v.id : '', venueName: v ? '' : place, address: v ? '' : /^\d/.test(place) ? ev.place : ev.place.slice(place.length).replace(/^[\s,]+/, ''),
    contact: v ? { name: v.contact || '', role: '', phone: v.phone || '', email: v.email || '' } : {}, setlistId: '',
    people: act && blockShown('lineup') ? (Array.isArray(act.members) ? act.members : []).filter(id => byId('people', id)) : [], gear: [], gearQty: {}, kits: [], checks: {},
    ...(kind === 'session' ? { rateUnit: 'hour' } : {}), importUid: ev.repeat === 'run' ? ev.uid && `${ev.uid}#${day}` : ev.uid,
  };
  if (!show) { if (ev.time) { rec.start = ev.time; if (ev.endTime) rec.end = ev.endTime; } } else if (own) {
    for (const [k, t] of Object.entries(own.times)) if (t) rec[k] = t;
    if (own.setLength) rec.setLength = own.setLength;
  } else if (ev.time) {
    // The one time a calendar gives for a show: before 18:00 it is when a band has to be there, from then on the doors.
    // Its end is the curfew when it is long enough to be a night, not a calendar's usual one hour.
    rec[moneyShown() && ev.time >= '06:00' && ev.time < '18:00' ? 'loadIn' : 'doors'] = ev.time;
    if (ev.endTime && (nightMin(ev.endTime) - nightMin(ev.time) + 1440) % 1440 >= 120) rec.curfew = ev.endTime;
  }
  // A show's small hours are the night before's (js/ics.js eventWhen moves them on as it writes).
  if (show && ev.time && ev.time < '06:00' && isAfterMidnight(rec)) { rec.date = addDays(rec.date, -1); if (rec.endDate) rec.endDate = addDays(rec.endDate, -1); }
  if (bookingTitle({ ...rec, title: '' }) === rec.title) rec.title = ''; // "Act @ Venue" fills itself in, and follows a new name
  return rec;
}
// Whether a booking is here already: the same event, or one on that day with that title. Looked up once per drawing.
function hereNow() {
  const uids = new Set(), days = new Map();
  for (const b of db.bookings) { uids.add(`${b.id}@tourbook.crowmade.app`); if (typeof b.importUid === 'string') uids.add(b.importUid); if (!days.has(b.date)) days.set(b.date, []); days.get(b.date).push(b); }
  return (rec, ev) => !!(rec.importUid && uids.has(rec.importUid)) || (days.get(rec.date) || []).some(b => [bookingTitle(b), summaryOf(b)].some(t => sameName(t, bookingTitle(rec)) || (ev.sum && sameName(t, ev.sum))));
}

/* ------------------------------- the words of a row ------------------------------- */
const fmtDay = iso => parseISO(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(Math.abs(daysUntil(iso)) > 300 ? { year: 'numeric' } : {}) });
// "Berlin time", when the event's zone is not the one here on that day.
function zoneNote(ev) {
  if (!ev.time || !ev.tz || !zoneFormat(ev.tz)) return '';
  const t = +parseISO(ev.dates[0]) + 432e5, a = wallIn(t, ev.tz), b = wallIn(t, '');
  return a.date === b.date && a.time === b.time ? '' : ` (${ev.tz.split('/').pop().replace(/_/g, ' ')} time)`;
}
function rowText(r) {
  const { ev } = r, rec = r.recs[0], days = rec.endDate ? `${fmtDay(rec.date)} – ${fmtDay(rec.endDate)}` : fmtDay(rec.date), where = venueOf(rec).name;
  const many = r.recs.length > 1 ? `Repeats: ${r.recs.length} dates` : ev.repeat === 'first' ? 'Repeats: only this date is added' : '';
  return { name: bookingTitle(rec), when: [days + (ev.time ? `, ${ev.time}${zoneNote(ev)}` : ''), where && !bookingTitle(rec).includes(where) && where].filter(Boolean).join(' · '), many };
}

/* ------------------------------- the sheet ------------------------------- */
const HOW = [
  ['Google Calendar', 'On a computer, open calendar.google.com, then Settings, Import & export, Export. Open the .zip it saves, and choose the .ics file inside.'],
  ['Apple Calendar', 'On a Mac, click the calendar’s name in Calendar, then File, Export, Export…'],
  ['Outlook', 'In classic Outlook on Windows: File, Save Calendar. On outlook.com: Settings, Calendar, Shared calendars, publish it, then open its ICS link to save the file.'],
];
async function readFile(file) {
  if (file.size > LIMIT) return { error: 'That file is bigger than 5 MB. Export one calendar on its own, or a shorter stretch of it.' };
  let buf; try { buf = await file.arrayBuffer(); } catch { return { error: 'That file could not be read. Try saving it again.' }; }
  const b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) return { error: 'That is a .zip. Open it first, then choose the .ics file inside.' };
  const code = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
  let text; try { text = new TextDecoder(code, { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
  let events = null; try { events = parseIcs(text); } catch (e) { console.warn('The calendar file could not be read', e); }
  if (!events) return { error: 'That is not a calendar file. Choose one whose name ends in .ics.' };
  return events.length ? { events } : { error: 'There are no dates in that file. Is it the right calendar?' };
}

export function openCalImport() {
  let rows = null, error = '', unsub = null, queued = false, adding = false;
  const all = {}, opened = {}; // the lists shown in full, and the folds open
  const body = h('div', { class: 'ci' });
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const input = h('input', { type: 'file', id: 'ci-file', accept: '.ics,.ical,text/calendar', hidden: true, tabindex: '-1', onchange: async () => {
    const f = input.files[0]; input.value = ''; if (!f) return;
    const r = await readFile(f); if (!body.isConnected) return;
    error = r.error || ''; rows = r.events ? makeRows(r.events) : null; draw();
    const to = rows ? body.querySelector('.ci-answer') : body.querySelector('#ci-pick'); if (to) to.focus({ preventScroll: true });
  } });
  // A free Audiophile adds only shows (js/pages/bookings.js showsOnly): there is no kind to choose, and only what looks like one is ticked.
  const only = () => !!workMark();
  const makeRows = events => { const rs = events.map((ev, i) => ({ i, ev, guess: guessKind(ev), kind: '', tick: null })); rs.forEach(r => { r.kind = r.guess; }); return rs; };
  // Each row's bookings (those not here yet, or all of them when every one is), and which list it is in.
  function sort() {
    const isHere = hereNow(), today = todayISO();
    for (const r of rows) {
      const recs = r.ev.dates.map(d => recordOf(r.ev, only() ? 'show' : r.kind, d)), fresh = recs.filter(x => !isHere(x, r.ev));
      r.recs = fresh.length ? fresh : recs; const end = r.recs[r.recs.length - 1];
      r.list = !fresh.length ? 'here' : (end.endDate || end.date) < today ? 'past' : 'next';
      if (r.tick === null) r.tick = r.list === 'next' && (!only() || r.guess === 'show');
      if (r.list === 'here' && !r.forced) r.tick = false;
    }
  }
  const total = () => rows.reduce((n, r) => n + (r.tick ? r.recs.length : 0), 0);
  function count() {
    const n = total(), btn = body.querySelector('#ci-add'), note = body.querySelector('.ci-many'); if (!btn) return;
    btn.textContent = n ? `Add ${plural(n, 'booking')}` : 'Add bookings'; btn.disabled = !n || n > AT_ONCE; note.hidden = n <= AT_ONCE;
    body.querySelectorAll('.ci-toggle').forEach(b => { const on = rows.some(r => r.list === b.dataset.list && r.tick); b.textContent = on ? 'Untick all' : 'Tick all'; });
  }
  const kindName = k => (k === 'show' ? capital(showWord()) : k === 'session' ? 'Session' : kindLabel(k));
  function rowEl(r) {
    const t = rowText(r), id = `ci-${r.i}`;
    return h('li', { class: 'ci-row' },
      h('label', { class: 'ci-label' },
        h('input', { type: 'checkbox', class: 'ci-tick', id, 'data-fk': id, checked: r.tick, onchange: e => { r.tick = e.target.checked; r.forced = r.tick; count(); } }),
        h('span', { class: 'ci-text' }, h('strong', null, t.name), h('span', { class: 'muted small' }, t.when), t.many && h('span', { class: 'muted small' }, t.many))),
      !only() && h('select', { class: 'ci-kind', 'data-fk': id + '-kind', 'aria-label': `Kind: ${t.name}`, onchange: e => { r.kind = e.target.value; draw(); } },
        kindOrder().map(k => h('option', { value: k, selected: k === r.kind }, kindName(k)))));
  }
  const toggle = (list, id) => list.length > 1 && h('button', { type: 'button', class: 'btn ghost small ci-toggle', 'data-list': id, 'data-fk': 'ci-t-' + id, onclick: () => { const on = !list.some(r => r.tick); list.forEach(r => { r.tick = r.forced = on; }); draw(); } }, 'Untick all');
  function listEl(list, id, name) {
    const few = all[id] ? list : list.slice(0, SHORT);
    return [
      h('ul', { class: 'ci-list', 'aria-label': name }, few.map(rowEl)),
      few.length < list.length && h('button', { type: 'button', class: 'btn ghost small ci-all', onclick: () => { all[id] = true; draw(); body.querySelector(`#ci-${list[SHORT].i}`)?.focus({ preventScroll: true }); } }, `Show all (${list.length})`),
    ];
  }
  const fold = (list, id, ico, name) => {
    if (!list.length) return null;
    const box = h('div', { class: 'twirl-body' }), fill = () => { if (!box.firstChild) box.append(...[toggle(list, id), ...listEl(list, id, name)].filter(Boolean)); };
    if (opened[id]) fill();
    return h('details', { class: 'twirl', id: 'ci-' + id, open: !!opened[id], ontoggle: e => { opened[id] = e.currentTarget.open; if (opened[id]) { fill(); count(); } } },
      h('summary', { 'data-fk': 'ci-f-' + id }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, ico), h('span', { class: 'twirl-name' }, name), h('span', null, h('span', { class: 'tag' }, String(list.length)))), box);
  };
  const pick = (label, cls) => h('button', { type: 'button', class: cls, id: 'ci-pick', 'data-fk': 'ci-pick', onclick: () => input.click() }, label);
  function draw() {
    queued = false;
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || '' : '', top = body.parentNode ? body.parentNode.scrollTop : 0;
    if (!rows) {
      body.replaceChildren(...[
        h('p', { class: 'ci-intro' }, 'Bring in the dates from your own calendar. You choose which ones, and the file stays on this device.'),
        error && h('p', { class: 'warn small', role: 'alert' }, error),
        pick('Choose a calendar file', 'btn primary'), input,
        h('div', { class: 'ci-how' }, h('h3', null, 'Where to get the file'), HOW.map(([name, text]) => h('details', { class: 'twirl' },
          h('summary', null, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '📆'), h('span', { class: 'twirl-name' }, name)), h('div', { class: 'twirl-body' }, h('p', { class: 'small' }, text))))),
      ].filter(Boolean));
    } else {
      sort();
      const by = id => rows.filter(r => r.list === id), next = by('next'), past = by('past').reverse(), here = by('here'), dates = next.reduce((n, r) => n + r.recs.length, 0);
      const answer = next.length ? `${plural(dates, 'new date')} coming up` : !past.length ? 'Every date in this file is in Tourbook already.' : `No new dates coming up. ${plural(past.length, 'past one')} below.`;
      body.replaceChildren(...[
        h('div', { class: 'ci-head' }, h('p', { class: 'ci-answer', tabindex: '-1' }, answer), toggle(next, 'next')), input,
        only() && next.length > 0 && h('p', { class: 'muted small ci-only' }, `Tick the ones that are ${showWord()}s.`),
        ...(next.length ? listEl(next, 'next', 'Coming up') : []),
        fold(past, 'past', '🕘', 'Past'), fold(here, 'here', '✓', 'Already in Tourbook'),
        next.length || past.length ? h('div', { class: 'ci-bar' }, h('p', { class: 'small ci-many', role: 'status', hidden: true }, `Up to ${AT_ONCE} at a time. Untick some first.`), h('button', { type: 'button', class: 'btn primary', id: 'ci-add', 'data-fk': 'ci-add', onclick: add }, 'Add'))
          : pick('Choose another file', 'btn ghost'),
      ].filter(Boolean));
      count();
    }
    if (body.parentNode) body.parentNode.scrollTop = top;
    if (key) body.querySelector(`[data-fk="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function add() {
    if (adding) return;
    const now = Date.now(), made = rows.filter(r => r.tick).flatMap(r => { const rid = r.recs.length > 1 ? uid() : ''; return r.recs.map(x => ({ ...x, ...(rid ? { repeatId: rid } : {}), id: uid(), createdAt: now, updatedAt: now })); });
    if (!made.length || made.length > AT_ONCE) return;
    const ids = new Set(made.map(x => x.id)); made.forEach(x => { if (!x.importUid) delete x.importUid; });
    adding = true; const done = update(d => { d.bookings.push(...made); }); adding = false;
    if (!done) return; // the licence said so itself: the ticks stay
    s.close(); undoToast(`${plural(made.length, 'booking')} added`, ids);
  }
  draw();
  unsub = subscribe(() => { if (!queued && !adding && rows) { queued = true; queueMicrotask(() => { if (body.isConnected) draw(); else queued = false; }); } });
}

// "12 bookings added [Undo]", for ten seconds (longer while it is pointed at or has the focus). It goes at the next change
// of any kind, so Undo only ever takes out bookings nothing else has touched.
function undoToast(text, ids) {
  let timer = 0, off = null;
  const gone = () => { clearTimeout(timer); if (off) off(); off = null; const had = box.contains(document.activeElement); box.remove(); if (had) (document.querySelector('[data-fk="bk-cal-more"]') || document.getElementById('page'))?.focus({ preventScroll: true }); };
  const wait = () => { clearTimeout(timer); timer = setTimeout(gone, 10000); }, stay = () => clearTimeout(timer);
  const box = h('div', { class: 'toast ci-toast', onpointerenter: stay, onpointerleave: wait, onfocusin: stay, onfocusout: wait }, h('span', null, text),
    h('button', { type: 'button', class: 'btn ghost small', id: 'ci-undo', onclick: () => {
      if (off) off(); off = null;
      const done = update(d => { const now = Date.now(); d.bookings = d.bookings.filter(b => !ids.has(b.id)); ids.forEach(id => { d.deleted[id] = now; }); });
      gone(); if (done) toast(`${plural(ids.size, 'booking')} taken out again`);
    } }, '↶ Undo'));
  document.body.append(box); wait(); announce(`${text}. Undo is at the end of the page.`);
  off = subscribe(reason => { if (reason === 'data') gone(); });
}

sheetTutorial(TITLE, () => [
  { title: 'The file', text: 'Google, Apple and Outlook each save a calendar as an .ics file. Choose it here; nothing is sent anywhere.', target: ['#ci-pick'] },
  { title: 'What comes in', text: 'Ticked dates are added. Those already in Tourbook, and past ones, are folded below. A repeating date comes in for the next 12 months.', target: ['.ci-list'] },
  { title: 'The kind', text: 'Tourbook guesses it from the words. Change any it got wrong.', target: ['.ci-kind'] },
  { title: 'Add', text: 'A show’s start goes in as its load-in, or its doors from 18:00: check each show’s times afterwards.', target: ['#ci-add'] },
].filter(x => document.querySelector(x.target[0])));
