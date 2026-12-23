// Performance list (Songs → More; docs/layout.md): every song played live, for a claim to a performing-rights society. A show
// counts once it is past (or marked done), not cancelled or still on hold or an offer, and its setlist has songs in it; a song
// counts each time it was played, a break or a free item (a solo, a word with the crowd) never. The total is what is still to
// claim: booking.claimedAt (the day it was marked) puts a show under Claimed. The songs are read from the show's setlist as it
// stands now, so a setlist changed since then changes them here too.
import { h, toast, empty, todayISO, ymd, parseISO } from './util.js';
import { db, byId, patch } from './store.js';
import { setlistLength, itemTitle, bookingTitle, venueOf, actName, lastDate, statusLabel, fmtMin } from './model.js';
import { isoOk } from './bookings-kit.js';
import { copyText, plural, docFoot } from './show-common.js';
import { liveSheet } from './setlist.js';
import { csv, saveFile, printElement } from './print.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Performance list', FEW = 5;
const str = v => (typeof v === 'string' || Number.isFinite(v) ? String(v).trim() : '');
const tx = v => { const s = str(v); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }; // text a spreadsheet must not run as a formula
const dated = iso => parseISO(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const days = b => (lastDate(b) > b.date && isoOk(lastDate(b)) ? `${dated(b.date)} → ${dated(lastDate(b))}` : dated(b.date));

/* ------------------------------- what was played ------------------------------- */
const writersOf = s => (s && Array.isArray(s.splits) ? s.splits : []).filter(p => p && str(p.name) && !/publisher/i.test(str(p.role))).map(p => str(p.name)).filter((n, i, all) => all.indexOf(n) === i).join(', ');
function songsOf(b) {
  const list = b.setlistId && byId('setlists', b.setlistId);
  return (list && Array.isArray(list.items) ? list.items : []).filter(it => it && !it.isBreak && (it.songId || it.fromSong)).map(it => {
    const s = it.songId ? byId('songs', it.songId) : null, title = str(itemTitle(it)) || 'Untitled';
    return { key: s ? s.id : title.toLowerCase(), title, writers: writersOf(s), isrc: str(s && s.isrc) };
  });
}
function read(b) {
  const list = b.setlistId && byId('setlists', b.setlistId), songs = songsOf(b), v = venueOf(b);
  const why = b.status === 'hold' ? 'Still on hold' : b.status === 'offer' ? `Still marked ${statusLabel('offer')}` : !list ? 'No setlist' : !songs.length ? 'No songs in its setlist' : '';
  const claimed = typeof b.claimedAt === 'string' && isoOk(b.claimedAt) ? b.claimedAt : '';
  const minutes = Number(b.setLength) > 0 ? Math.round(Number(b.setLength)) : songs.length ? Math.round(setlistLength(list).sec / 60) : 0;
  return { b, id: b.id, title: str(bookingTitle(b)) || 'Show', act: str(actName(b.actId)), venue: str(v.name), address: str(v.address).replace(/\s*\n\s*/g, ', '), minutes, songs, why, claimed };
}
// Every show already played, newest first.
const played = () => { const today = todayISO(); return db.bookings.filter(b => b && b.kind === 'show' && b.status !== 'cancelled' && isoOk(b.date) && (lastDate(b) < today || (b.date <= today && (b.status === 'done' || b.status === 'settled')))).sort((x, y) => y.date.localeCompare(x.date)); };
const count = shows => { const all = shows.flatMap(s => s.songs); return [String(all.length), ` ${all.length === 1 ? 'performance' : 'performances'} of ${plural(new Set(all.map(s => s.key)).size, 'song')} at ${plural(shows.length, 'show')}`]; };
const where = s => [s.venue, s.address].filter(Boolean).join(', ');
const setText = s => (s.minutes ? `${fmtMin(s.minutes)} set` : '');

/* ------------------------------- to take away ------------------------------- */
// label: the act and the dates in view. shows come oldest first, as a society's form asks for them.
const asText = (shows, label) => [`${TITLE}: ${label}`, count(shows).join(''), ...shows.flatMap(s => ['', `${days(s.b)} · ${s.title}`, [where(s), setText(s)].filter(Boolean).join(' · '),
  ...s.songs.map((x, i) => { const more = [x.writers, x.isrc && 'ISRC ' + x.isrc].filter(Boolean).join('; '); return `${i + 1}. ${x.title}${more ? ` (${more})` : ''}`; })].filter((l, i) => !i || l))].join('\n') + '\n';
const asDoc = (shows, label) => h('div', { class: 'cs-doc' },
  h('div', { class: 'cs-head' }, h('div', null, h('div', { class: 'cs-brand' }, str((db.profile || {}).business) || str((db.profile || {}).name) || 'Tourbook'), h('div', { class: 'cs-kicker' }, TITLE)), h('div', { class: 'cs-when' }, label)),
  h('p', null, h('b', null, count(shows).join(''))),
  shows.map(s => h('div', { class: 'cs-sec' }, h('h4', null, `${days(s.b)} · ${s.title}`), h('p', null, [s.act, where(s), setText(s)].filter(Boolean).join(' · ')),
    h('table', null, h('thead', null, h('tr', null, ['No.', 'Song', 'Writers', 'ISRC'].map(t => h('th', null, t)))),
      h('tbody', null, s.songs.map((x, i) => h('tr', null, h('td', null, String(i + 1)), h('td', null, x.title), h('td', null, x.writers), h('td', null, x.isrc))))))),
  docFoot());
async function saveCsv(shows, name) {
  const rows = [['Date', 'Show', 'Act', 'Venue', 'Address', 'Set length (minutes)', 'No.', 'Song', 'Writers', 'ISRC', 'Claimed']];
  for (const s of shows) s.songs.forEach((x, i) => rows.push([s.b.date, tx(s.title), tx(s.act), tx(s.venue), tx(s.address), s.minutes || '', i + 1, tx(x.title), tx(x.writers), tx(x.isrc), s.claimed]));
  if (await saveFile('\ufeff' + csv(rows), `tourbook-performances-${name}.csv`, 'text/csv')) toast(`${plural(rows.length - 1, 'performance')} exported`);
}

/* ------------------------------- the sheet ------------------------------- */
export function openPerformances() {
  const open = new Set(), today = todayISO(), yearAgo = parseISO(today); yearAgo.setFullYear(yearAgo.getFullYear() - 1); yearAgo.setDate(yearAgo.getDate() + 1);
  let when = '', act = '', from = '', to = '', every = false;
  const bookings = async (b, box) => { const m = await import('./pages/bookings.js'); if (b) m.openBooking(b.id, { box }); else m.newBooking({ kind: 'show' }); };

  liveSheet(TITLE, ctx => {
    const past = played(), go = (b, box) => { ctx.close(); bookings(b, box); };
    if (!past.length) return empty('See every song you’ve played live, ready for a royalty claim. It starts with your first past show.', h('button', { type: 'button', class: 'btn primary', onclick: () => go(null) }, '+ Add a show'));
    const years = [...new Set(past.map(b => b.date.slice(0, 4)))];
    if (!when) when = years[0];
    const span = when === 'all' ? ['', ''] : when === '12' ? [ymd(yearAgo), today] : when === 'pick' ? [from, to] : [when + '-01-01', when + '-12-31'];
    const wrong = !!span[0] && !!span[1] && span[0] > span[1];
    const acts = [...new Set(past.map(b => b.actId).filter(id => str(actName(id))))]; if (act && !acts.includes(act)) act = '';
    const list = wrong ? [] : past.filter(b => (!act || b.actId === act) && (!span[0] || b.date >= span[0]) && (!span[1] || b.date <= span[1])).map(read);
    const claimed = list.filter(s => s.claimed && s.songs.length), todo = list.filter(s => !s.why && !s.claimed), missing = list.filter(s => s.why && !claimed.includes(s));
    const label = [act && str(actName(act)), when === 'all' ? 'All dates' : when === '12' ? 'Last 12 months' : when === 'pick' ? [from && 'from ' + dated(from), to && 'to ' + dated(to)].filter(Boolean).join(' ') || 'All dates' : when].filter(Boolean).join(' · ');
    const oldest = l => [...l].sort((x, y) => x.b.date.localeCompare(y.b.date));

    const mark = (s, on) => {
      const shown = every ? todo : todo.slice(0, FEW), at = shown.findIndex(x => x.id === s.id), next = todo[at + 1] || todo[at - 1];
      if (!patch('bookings', s.id, { claimedAt: on ? todayISO() : '' })) return ctx.repaint(); // refused by the licence
      open.delete(s.id);
      toast(on ? `“${s.title}” is marked as claimed` : `“${s.title}” is back in the list`);
      ctx.focus(on ? (next ? 'pm-' + next.id : 'pm-claimed') : 'pm-' + s.id);
    };
    const row = s => { const bare = s.songs.filter(x => !x.writers).length; return h('details', { class: 'twirl', open: open.has(s.id), ontoggle: e => { if (e.target.open) open.add(s.id); else open.delete(s.id); } },
      h('summary', { 'data-fk': 'pm-' + s.id }, h('span', null, h('span', { class: 'twirl-name' }, s.title), h('span', { class: 'twirl-sub' }, [days(s.b), plural(s.songs.length, 'song'), s.claimed && `claimed ${dated(s.claimed)}`].filter(Boolean).join(' · ')))),
      h('div', { class: 'twirl-body' },
        h('p', { class: 'small' }, [where(s) || 'No venue added', setText(s).replace(/ /g, '\u00a0')].filter(Boolean).join(' · ')),
        h('ol', { class: 'pm-songs' }, s.songs.map(x => h('li', null, h('span', null, x.title), (x.writers || x.isrc) && [' ', h('span', { class: 'small muted' }, [x.writers, x.isrc].filter(Boolean).join(' · '))]))),
        bare > 0 && h('p', { class: 'small muted' }, bare === s.songs.length ? 'No writers added to these songs yet.' : `${plural(bare, 'song')} with no writers added.`),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', onclick: () => mark(s, !s.claimed) }, s.claimed ? 'Not claimed' : '✓ Mark as claimed'),
          h('button', { type: 'button', class: 'btn ghost small', onclick: () => go(s.b, 'setlist') }, 'Open the show')))); };
    const fold = (cls, name, l, kids) => l.length > 0 && h('details', { class: 'twirl ' + cls, open: open.has(cls), ontoggle: e => { if (e.target !== e.currentTarget) return; if (e.target.open) open.add(cls); else open.delete(cls); } },
      h('summary', { 'data-fk': cls }, h('span', { class: 'twirl-name' }, name), ' ', h('span', { class: 'tag' }, String(l.length))), h('div', { class: 'twirl-body' }, kids));
    const pick = (id, name, value, options, set) => h('label', { class: 'field' }, h('span', { class: 'pm-label' }, name), h('select', { id, 'data-fk': id, onchange: e => { set(e.target.value); every = false; ctx.repaint(); } }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
    const day = (id, name, value, set) => h('label', { class: 'field' }, h('span', { class: 'pm-label' }, name), h('input', { type: 'date', id, 'data-fk': id, value, onchange: e => { set(isoOk(e.target.value) ? e.target.value : ''); ctx.repaint(); } }));
    const [n, rest] = count(todo), withSongs = oldest([...todo, ...claimed]);
    return [
      h('div', { class: 'pm-top' },
        pick('pm-when', 'Dates', when, [...years.map(y => [y, y]), ['12', 'Last 12 months'], ['all', 'All dates'], ['pick', 'Choose dates…']], v => { when = v; }),
        acts.length > 1 && pick('pm-act', 'Act', act, [['', 'All acts'], ...acts.map(id => [id, str(actName(id))]).sort((x, y) => x[1].localeCompare(y[1], undefined, { sensitivity: 'base', numeric: true }))], v => { act = v; }),
        when === 'pick' && day('pm-from', 'From', from, v => { from = v; }), when === 'pick' && day('pm-to', 'To', to, v => { to = v; })),
      h('div', { class: 'pm-head' },
        h('p', { class: 'pm-answer', role: 'status' }, todo.length ? [h('b', null, n), rest] : wrong ? 'The first date is after the last' : claimed.length ? `Every show here is claimed (${claimed.length})` : missing.length ? 'No songs to claim yet' : 'No shows played on these dates'),
        withSongs.length > 0 && moreButton([
          { ico: '📋', label: 'Copy', sub: 'The songs still to claim, as text', id: 'pm-copy', show: todo.length > 0, onclick: () => copyText(asText(oldest(todo), label)) },
          { ico: '🖨️', label: 'Print', sub: 'The songs still to claim, on paper or as a PDF', id: 'pm-print', show: todo.length > 0, onclick: () => printElement(asDoc(oldest(todo), label), '#print-root tr{break-inside:avoid}#print-root h4{break-after:avoid}') },
          { ico: '⬇', label: 'Spreadsheet (CSV)', sub: 'A row for each song, claimed ones included', id: 'pm-csv', onclick: () => saveCsv(withSongs, /^\d{4}$/.test(when) ? when : todayISO()) },
        ], { name: 'More performance tools', fk: 'pm-more' })),
      todo.length > 0 && h('section', { class: 'pm-list', 'aria-label': 'Shows to claim, newest first' }, (every ? todo : todo.slice(0, FEW)).map(row),
        !every && todo.length > FEW && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'pm-all', onclick: () => { every = true; ctx.focus('pm-' + todo[FEW].id); ctx.repaint(); } }, `Show all (${todo.length})`)),
      fold('pm-missing', 'Missing', missing, [h('p', { class: 'small muted' }, 'Past shows not counted yet. Tap one to put it right.'), h('div', { class: 'list' }, missing.map(s => h('button', { type: 'button', class: 'card pm-miss', onclick: () => go(s.b, s.why.startsWith('Still') ? undefined : 'setlist') }, h('b', null, s.title), ' ', h('span', { class: 'small muted' }, `${days(s.b)} · ${s.why}`))))]),
      fold('pm-claimed', 'Claimed', claimed, claimed.map(row)),
      h('p', { class: 'small muted pm-rules' }, 'Check your own society’s rules before you claim: what counts, and by when.'),
    ];
  }, { cls: 'pm' });
}
sheetTutorial(TITLE, [
  { title: 'Still to claim', text: 'Every song played at your past shows, counted each time it was played.', target: ['.pm-answer', '.pm .empty'] },
  { title: 'Show by show', text: 'Tap a show for its songs, writers and ISRCs, as its setlist reads now. Mark it as claimed once you’ve sent it in.', target: ['.pm-list .twirl'] },
  { title: 'Missing', text: 'Past shows with no songs in a setlist, or still on hold.', target: ['.pm-missing'] },
  { title: 'Under More', text: 'Copy the list, print it or save a spreadsheet for your claim.', target: ['.pm .more-btn'] },
]);
