// Songbook (docs/developers.md, The next thirty, 07): Songs ⋯ More and the setlist editor's ⋯ More. The words and chords of
// a whole setlist, or of songs picked by hand, as one document to print or save as a web page: a contents page, then each
// song from the top of its own page. Every song is in the key the set plays it in, or else as its own sheet shows it on
// this device (js/chords.js: the key and the capo). A song without words is left out, or gets a page with its title.
import { h, byName, fmtLong, todayISO } from './util.js';
import { db, byId } from './store.js';
import { actName, venueOf, byDayPlay } from './model.js';
import { chordRows, keyName, moveKey, transpose, viewOf, wordsOnly } from './chords.js';
import { liveSheet, setlistPlan, plural } from './setlist.js';
import { docFoot, printDoc, saveDoc } from './show-common.js';
import { moreButton } from './more-menu.js';
import { sheetTutorial } from './tour.js';
import { editSong } from './pages/songs.js';

const TITLE = 'Songbook', FEW = 5;
const str = v => (typeof v === 'string' ? v.trim() : '');
const titleOf = s => str(s.title) || 'Untitled';

/* ------------------------------- the book ------------------------------- */
const rootOf = key => { const m = /^\s*([A-G][#b♯♭]?)/.exec(typeof key === 'string' ? key : ''); return m ? keyName(m[1] + ' major') : ''; };
// How a song is played here: k semitones from as written, c the capo, key its name.
function playedAs(song, itemKey) {
  const { k: shown, c } = viewOf(song), from = rootOf(song.key), to = rootOf(itemKey);
  let k = shown;
  if (from && to) for (k = 0; k < 11 && rootOf(moveKey(from + ' major', k)) !== to;) k++;
  return { k, c, key: keyName(moveKey(song.key, k)) || keyName(itemKey) };
}
const LABEL = /^\s*(?:\[[^\]]*\]|[A-Za-z][\w '’.-]*:)\s*$/gm;
// The text to print, or '' when there is none (labels alone are not words).
function textOf(song, as, chords) {
  if (!str(song.lyrics)) return '';
  const src = song.lyrics.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd(), text = chords ? transpose(src, as.k - as.c, { key: song.key }) : wordsOnly(src);
  return text.replace(LABEL, '').trim() ? text : '';
}
// list: a setlist, or songs: the songs picked. Each entry: { n, title, kind: 'song'|'free'|'break', song, as, text, note, page }.
export function bookOf({ list = null, songs = [], chords = true, bare = false }) {
  const rows = list ? setlistPlan({ ...list, items: Array.isArray(list.items) ? list.items : [] }).rows : songs.map(song => ({ kind: 'song', song, it: {}, title: titleOf(song) }));
  const seen = new Map(); let n = 0;
  return rows.map(r => {
    const e = { n: r.n || 0, title: r.title, kind: r.kind, note: str(r.it.note), page: 0 };
    if (r.kind !== 'song') return e;
    const as = playedAs(r.song, r.it.key), text = textOf(r.song, as, chords), same = `${r.song.id}|${as.k}`;
    Object.assign(e, { song: r.song, as, text });
    if (!list) { if (!text && !bare) return e; e.n = ++n; } // songs picked by hand are numbered as they are printed
    if (seen.has(same)) { e.page = seen.get(same); e.again = true; } else if (text || bare) seen.set(same, e.page = e.n);
    return e;
  });
}

/* ------------------------------- the document ------------------------------- */
const untab = s => { let out = ''; for (const c of s) out += c === '\t' ? ' '.repeat(8 - (out.length % 8)) : c; return out; };
// A line of chords and the words under it, cut together wherever both have a space, so they never come apart.
function together(chords, words) {
  const n = Math.max(chords.length, words.length), a = chords.padEnd(n), b = words.padEnd(n), cuts = [0];
  for (let i = 1; i < n; i++) if (a[i - 1] === ' ' && b[i - 1] === ' ' && (a[i] !== ' ' || b[i] !== ' ')) cuts.push(i);
  return h('div', { class: 'sb-pair' }, cuts.map((at, i) => h('span', { class: 'sb-bit' }, h('b', null, a.slice(at, cuts[i + 1])), '\n' + b.slice(at, cuts[i + 1]))));
}
function verses(text, chords) {
  if (!chords) return text.split(/\n\s*\n/).map(v => h('p', { class: 'sb-verse' }, v));
  const rows = chordRows(text.split('\n').map(untab).join('\n')), out = [];
  let verse = null;
  for (let i = 0; i < rows.length; i++) {
    const { line, own } = rows[i], next = rows[i + 1];
    if (!line.trim()) { verse = null; continue; }
    if (!verse) out.push(verse = h('div', { class: 'sb-verse' }));
    if (own && next && !next.own && next.line.trim() && !/^\s*\[[^\]]*\]\s*$/.test(next.line)) { verse.append(together(line.trimEnd(), next.line.trimEnd())); i++; }
    else verse.append(h('div', null, own ? h('b', null, line) : line));
  }
  return out;
}
// Under a song's title: what to know before the first bar.
function facts({ song, as, note }, chords, acts) {
  const shapes = keyName(moveKey(song.key, as.k - as.c)), tuning = str(song.tuning);
  return [acts && actName(song.actId), as.key && `Key ${as.key}`, Number(song.bpm) > 0 && `${Number(song.bpm)} BPM`,
    chords && as.c > 0 && `Capo ${as.c}${shapes ? ` (${shapes} shapes)` : ''}`, tuning && !/^standard$/i.test(tuning) && tuning, note].filter(Boolean).join(' · ');
}
export function bookDoc(entries, { name = TITLE, act = '', booking = null, chords = true, large = false } = {}) {
  const pages = entries.filter(e => e.page && !e.again), acts = new Set(pages.map(e => actName(e.song.actId))).size > 1, venue = booking && venueOf(booking).name;
  const row = e => {
    if (e.kind === 'break') return h('li', { class: 'sb-break' }, e.title);
    const kids = [h('span', { class: 'sb-n' }, String(e.n || '')), h('span', { class: 'sb-t' }, e.title), h('span', { class: 'sb-k' }, e.again ? `see ${e.page}` : !e.page ? (e.song ? 'no words' : '') : e.as.key)];
    return h('li', { class: e.page ? '' : 'sb-out' }, e.page ? h('a', { href: `#songbook-${e.page}` }, kids) : h('div', null, kids));
  };
  return h('div', { class: `cs-doc sb-doc${large ? ' sb-large' : ''}${chords ? '' : ' sb-words'}` },
    pages.length > 1 && h('section', { class: 'sb-contents' },
      h('div', { class: 'cs-head' }, h('div', null, h('div', { class: 'cs-brand' }, act || 'Songs'), h('div', { class: 'cs-kicker' }, 'SONGBOOK')),
        booking && h('div', { class: 'cs-when' }, booking.date && h('b', null, fmtLong(booking.date)), venue)),
      h('h2', null, name), h('ol', null, entries.filter(e => e.kind !== 'song' || e.n).map(row)), docFoot()),
    pages.map(e => h('section', { class: 'sb-song', id: `songbook-${e.page}` },
      h('div', { class: 'sb-top' }, h('h2', null, e.title), pages.length > 1 && h('span', { class: 'sb-no' }, String(e.n))),
      h('p', { class: 'cs-sub' }, facts(e, chords, acts)), e.text && verses(e.text, chords))));
}
const MONO = 'ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace';
export const BOOK_CSS = (pre = '') => [
  ['.sb-doc', 'font-size:11pt;line-height:1.4;color:#000'], ['.sb-large', 'font-size:17pt'],
  ['.sb-contents ol', 'list-style:none;margin:10px 0;padding:0'], ['.sb-contents li', 'break-inside:avoid;border-bottom:1px solid #ddd'],
  ['.sb-contents li > *', 'display:flex;gap:10px;align-items:baseline;padding:5px 0;color:#000;text-decoration:none'],
  ['.sb-contents .sb-out > *', 'color:#666'], ['.sb-contents li.sb-break', 'padding:9px 0 4px;font-size:.8em;font-weight:700;letter-spacing:.12em'],
  ['.sb-n', 'min-width:1.8em;text-align:right;color:#666'], ['.sb-t', 'flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere'], ['.sb-k', 'white-space:nowrap'],
  ['.sb-song', 'padding-top:26px'], ['.sb-song + .sb-song', 'margin-top:26px;border-top:1px solid #999'],
  ['.sb-top', 'display:flex;justify-content:space-between;gap:16px;align-items:baseline;border-bottom:2px solid #000'],
  ['.sb-top h2', 'margin:0;font-size:1.7em;line-height:1.2;overflow-wrap:anywhere;min-width:0'], ['.sb-no', 'font-size:1.7em;font-weight:700;color:#666'],
  ['.sb-song .cs-sub', 'margin:4px 0 0;font-size:.9em;break-after:avoid'],
  ['.sb-verse', `margin:1em 0 0;white-space:pre-wrap;overflow-wrap:anywhere;break-inside:avoid;font-family:${MONO}`], ['.sb-words .sb-verse', 'font-family:inherit;font-size:1.1em'],
  ['.sb-pair', 'white-space:normal;break-inside:avoid'], ['.sb-bit', 'display:inline-block;vertical-align:top;white-space:pre'],
].map(([sel, decl]) => `${pre}${sel}{${decl}}`).join('') + `@media print{${pre}.sb-song{padding-top:0}${pre}.sb-song + .sb-song,${pre}.sb-contents + .sb-song{margin-top:0;border-top:0;break-before:page}}`;

/* ------------------------------- the sheet ------------------------------- */
const opts = { chords: true, large: false, bare: false }; // kept until the page is loaded again
const songsIn = l => (Array.isArray(l.items) ? l.items : []).some(it => it && !it.isBreak && byId('songs', it.songId));
function firstList() {
  const next = db.bookings.filter(b => b && b.status !== 'cancelled' && (b.endDate || b.date || '') >= todayISO() && byId('setlists', b.setlistId)).sort(byDayPlay).map(b => byId('setlists', b.setlistId)).find(songsIn);
  return next || db.setlists.filter(l => l && songsIn(l)).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))[0] || null;
}
export function openSongbook(ctx) {
  const given = ctx && byId('setlists', ctx.setlistId), start = given || firstList();
  const st = { from: start ? start.id : '', picks: null, q: '', open: false, all: false };
  let box = null;

  liveSheet(TITLE, live => {
    if (!db.songs.length) return h('div', { class: 'sb-sheet' }, h('p', null, 'Add songs with their words and chords, then print them as one book.'), h('button', { class: 'btn primary', type: 'button', onclick: () => editSong({}) }, '+ Add a song'));
    const lists = byName(db.setlists.filter(l => l && songsIn(l)), l => l.name), songs = byName(db.songs, titleOf), acts = new Set(songs.map(s => actName(s.actId))).size > 1;
    const list = lists.find(l => l.id === st.from) || null, set = (k, v) => { st[k] = v; live.repaint(); };
    if (!list && !st.picks) st.picks = new Set(songs.filter(s => str(s.lyrics)).map(s => s.id));
    const picked = list ? [] : songs.filter(s => st.picks.has(s.id)), entries = bookOf({ list, songs: picked, ...opts });
    const count = entries.filter(e => e.page && !e.again).length, none = [...new Map(entries.filter(e => e.song && !e.text).map(e => [e.song.id, e.song])).values()];
    const booking = given && list === given ? byId('bookings', ctx.bookingId) : null, name = list ? str(list.name) || 'Setlist' : 'Songs';
    const doc = () => bookDoc(entries, { name, act: list ? actName(list.actId) : acts ? '' : actName(songs[0].actId), booking, ...opts });
    const tick = (k, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'sb-' + k, 'data-fk': 'sb-' + k, checked: opts[k], onchange: e => { opts[k] = e.target.checked; live.repaint(); } }), h('span', null, label));
    const either = (v, label) => h('button', { type: 'button', 'data-fk': 'sb-bare-' + v, class: opts.bare === v ? 'on' : '', 'aria-pressed': String(opts.bare === v), onclick: () => { opts.bare = v; live.repaint(); } }, label);

    // Songs picked by hand: a short box that scrolls, and keeps its place when a tick draws the sheet again.
    const find = () => { const q = st.q.trim().toLowerCase(); box.querySelectorAll('.sb-tick').forEach(r => { r.hidden = !r.textContent.toLowerCase().includes(q); r.style.display = r.hidden ? 'none' : ''; }); };
    const y = box ? box.scrollTop : 0;
    if (!list) {
      box = h('div', { class: 'checks', id: 'sb-picks', role: 'group', 'aria-label': 'Songs to print' }, songs.map(s => h('label', { class: 'check sb-tick' },
        h('span', null, titleOf(s), h('span', { class: 'small muted' }, [acts && actName(s.actId), !str(s.lyrics) && 'no words'].filter(Boolean).map(t => ' · ' + t))),
        h('input', { type: 'checkbox', 'data-fk': 'sb-p-' + s.id, checked: st.picks.has(s.id), onchange: e => { st.picks[e.target.checked ? 'add' : 'delete'](s.id); live.repaint(); } }))));
      find(); queueMicrotask(() => { if (box) box.scrollTop = y; });
    } else box = null;

    return h('div', { class: 'sb-sheet' },
      h('label', { class: 'sg-f' }, h('span', null, 'Setlist'), h('select', { id: 'sb-from', 'data-fk': 'sb-from', onchange: e => set('from', e.target.value) },
        lists.map(l => h('option', { value: l.id, selected: l === list }, [str(l.name) || 'Setlist', acts && actName(l.actId)].filter(Boolean).join(' · '))), h('option', { value: '', selected: !list }, 'Songs I pick'))),
      !list && songs.length > 8 && h('input', { class: 'search', type: 'search', id: 'sb-q', 'data-fk': 'sb-q', value: st.q, placeholder: 'Search songs…', 'aria-label': 'Search songs', autocomplete: 'off', oninput: e => { st.q = e.target.value; find(); } }),
      !list && box,
      h('p', { class: 'cr-total', role: 'status' }, h('b', null, String(count)), ` ${count === 1 ? 'song' : 'songs'} in the book`),
      none.length > 0 && h('details', { class: 'twirl', id: 'sb-none', open: st.open, ontoggle: e => { st.open = e.currentTarget.open; } },
        h('summary', { 'data-fk': 'sb-none' }, h('span', null, h('span', { class: 'twirl-name' }, `${plural(none.length, 'song')} without words`), h('span', { class: 'twirl-sub' }, opts.bare ? 'A title page each' : 'Left out'))),
        h('div', { class: 'twirl-body' }, h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Songs without words' }, either(false, 'Leave out'), either(true, 'Title page')),
          h('p', { class: 'small muted' }, 'Tap a song to add its words.'),
          (st.all ? none : none.slice(0, FEW)).map(s => h('button', { type: 'button', class: 'due-line', 'data-fk': 'sb-w-' + s.id, onclick: () => editSong(s) }, h('span', null, titleOf(s)), h('span', { 'aria-hidden': 'true' }, '›'))),
          none.length > FEW && !st.all && h('button', { type: 'button', class: 'btn ghost small', 'data-fk': 'sb-all', onclick: () => set('all', true) }, `Show all (${none.length})`))),
      h('div', { class: 'sb-opts' }, tick('chords', 'Chords'), tick('large', 'Large text')),
      h('div', { class: 'actions sb-foot' },
        count > 0 && moreButton([{ ico: '🌐', label: 'Save as a web page', sub: 'One file, to send or read on a tablet', id: 'sb-save', onclick: () => saveDoc(list ? `Songbook - ${name}` : TITLE, doc(), BOOK_CSS()) }], { name: 'More songbook tools', fk: 'sb-more' }),
        h('button', { type: 'button', class: 'btn primary', id: 'sb-print', 'data-fk': 'sb-print', disabled: !count, onclick: () => printDoc(doc(), BOOK_CSS('#print-root ')) }, 'Print')));
  });
}
sheetTutorial(TITLE, [
  { title: 'What to print', text: 'A setlist in playing order, or songs you pick. A contents page comes first, then each song on its own page.', target: ['#sb-from', '.sb-sheet'] },
  { title: 'Songs without words', text: 'Leave them out, or print a page with just the title. Tap one to add its words.', target: ['#sb-none'] },
  { title: 'Chords and large text', text: 'Turn chords off for a singer’s copy. Each song prints in the key and with the capo its own page shows on this device.', target: ['.sb-opts'] },
  { title: 'Under More', text: 'Save the book as one web page, to send or to read on a tablet.', target: ['.sb-foot'] },
]);
