// Last played here (docs/developers.md, The next thirty, 04): one quiet line in a show’s Setlist box when its act has
// played this venue before with a setlist, and the sheet behind it: what was played then, in order. Nothing is stored.
import { h, todayISO, parseISO, nodes, uid } from './util.js';
import { db, byId } from './store.js';
import { venueOf, isLive, lastDate, sameName, byDayPlayDesc, itemTitle, fmtDur } from './model.js';
import { setlistPlan, liveSheet, plural } from './setlist.js';
import { gateWork } from './licence-state.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Last played here';
const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+parseISO(s));
const fmtDay = iso => parseISO(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === todayISO().slice(0, 4) ? {} : { year: 'numeric' }) });
const songsOf = list => (list && Array.isArray(list.items) ? list.items : []).filter(it => it && !it.isBreak && (it.songId || it.fromSong)); // as setlistLength counts them

// The same place: the same venue record, or the same name when either show’s venue was only typed.
function sameVenue(a, b) {
  const v = venueOf(a), w = venueOf(b);
  return v.id && w.id ? v.id === w.id : !!v.name && !!w.name && sameName(v.name, w.name);
}
// Whether an item of one set is in the other: the same song, or the same title when either is kept only by its title.
function matcher(list) {
  const its = songsOf(list), ids = new Set(its.map(it => it.songId).filter(Boolean));
  return it => (!!it.songId && ids.has(it.songId)) || its.some(o => !(o.songId && it.songId) && sameName(itemTitle(o), itemTitle(it)));
}

// The act’s last show here, before this one, with songs in its setlist: { show, list }, or null. A past hold or offer
// never happened (model.waitingShows reads them the same way).
export function lastPlayed(b) {
  if (!b || b.kind !== 'show' || !b.actId || !byId('acts', b.actId)) return null;
  const today = todayISO(), before = isIso(b.date) && b.date < today ? b.date : today;
  const show = db.bookings.filter(o => o && o.id !== b.id && o.kind === 'show' && o.actId === b.actId && isLive(o) && !['hold', 'offer'].includes(o.status)
    && isIso(o.date) && lastDate(o) < before && sameVenue(o, b) && songsOf(byId('setlists', o.setlistId)).length).sort(byDayPlayDesc)[0];
  return show ? { show, list: byId('setlists', show.setlistId) } : null;
}

// The line in the Setlist box, or null. copy(list) starts this show’s setlist from that one (js/blocks/setlist.js).
export function lastPlayedLine(b, copy) {
  const last = lastPlayed(b);
  if (!last) return null;
  const now = byId('setlists', b.setlistId), mine = songsOf(now), n = mine.filter(matcher(last.list)).length;
  const says = !mine.length ? plural(songsOf(last.list).length, 'song') : now.id === last.list.id ? 'this same setlist'
    : n === mine.length ? 'all of these songs' : `${n || 'none'} of these songs`;
  return h('button', { type: 'button', class: 'tr-line lp-line', 'data-fk': 'lp-' + b.id, onclick: () => gateWork(() => openLastPlayed(b.id, copy)) },
    h('span', null, `Last here ${fmtDay(last.show.date)}: ${says}`), h('span', { 'aria-hidden': 'true' }, '›'));
}

function openLastPlayed(id, copy) {
  liveSheet(TITLE, ctx => {
    const b = byId('bookings', id), last = lastPlayed(b);
    if (!last) return null;
    const { show, list } = last, p = setlistPlan(list), now = byId('setlists', b.setlistId), same = !!now && now.id === list.id;
    const inNow = same ? () => false : matcher(now), both = songsOf(list).filter(inNow).length;
    let encore = false;
    const rows = p.rows.flatMap(r => {
      if (r.kind === 'break') { encore = /encore/i.test(r.title); return h('li', { class: 'sg-mini-break' }, r.title); }
      const head = r.it.encore && !encore ? h('li', { class: 'sg-mini-break' }, 'Encore') : null; if (head) encore = true;
      const hit = (r.it.songId || r.it.fromSong) && inNow(r.it);
      return [head, h('li', null, h('span', { class: 'sg-mini-n' }, r.n + '.'), h('span', { class: 'sg-mini-t' }, r.title),
        h('span', { class: 'sg-mini-m' }, r.dur ? fmtDur(r.dur) : '—', both > 0 && h('span', { class: 'lp-tick', 'aria-hidden': 'true' }, hit ? '✓' : ''), hit && h('span', { class: 'sr-only' }, ', in this show’s set')))].filter(Boolean);
    });
    return nodes(
      h('p', { class: 'lp-answer' }, h('b', null, [fmtDay(show.date), plural(p.songs, 'song'), p.sec ? fmtDur(p.sec) : ''].filter(Boolean).join(' · ')),
        songsOf(now).length > 0 && h('span', { class: 'muted small' }, same ? 'This show uses the same setlist.' : both ? `${both} of them ${both === 1 ? 'is' : 'are'} in this show’s set, marked ✓.` : 'None of them are in this show’s set.')),
      !now && h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', 'data-fk': 'lp-copy', onclick: () => { ctx.close(); copy(list); } }, 'Copy that set as a new one')),
      h('ol', { class: 'sg-mini lp-list', 'aria-label': 'What was played, in order' }, rows));
  }, { cls: 'lp' });
}
// The parts of a setlist a new one starts from, its items under ids of their own.
export const copyOfSet = list => ({ gap: list.gap, notes: list.notes, items: (Array.isArray(list.items) ? list.items : []).filter(Boolean).map(it => ({ ...it, id: uid() })) });

sheetTutorial(TITLE, [
  { title: 'Last time', text: 'The day this act last played this venue, and how much of that set is in this show’s set.', target: ['.lp-answer'] },
  { title: 'Copy that set', text: 'Starts this show’s setlist from that one. The old one stays as it was.', target: ['[data-fk="lp-copy"]'] },
  { title: 'What was played', text: 'In playing order, with each song’s length. A ✓ marks the ones in this show’s set.', target: ['.lp-list'] },
]);
