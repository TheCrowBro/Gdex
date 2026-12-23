// Setlist flow check (docs/layout.md; docs/developers.md, The next thirty, 03): the setlist editor's ⋯ More → Check the flow.
// A read-out that only advises and never writes: one sentence for each thing to look at, a tap away from its song in the
// editor, and the set's tempo as one small line that is also said in words. Running times are model.setlistLength's.
import { h, announce, todayISO, fmtShort } from './util.js';
import { db, byId } from './store.js';
import { fmtDur, venueOf, byDayPlay } from './model.js';
import { liveSheet, setlistPlan, fitNote, shortKey, plural } from './setlist.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Setlist flow';
const SLOW = 90, JUMP = 50, RUN = 3, FEW = 6; // BPM under which a song is slow; BPM of a big jump; songs in a row; findings before "Show all"
const COUNT = ['', '', '', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const q = r => `“${r.title}”`;
const names = run => (run.length === RUN ? `${q(run[0])}, ${q(run[1])} and ${q(run[2])}` : `${q(run[0])} to ${q(run[run.length - 1])}`);
const bpmOf = r => (r.kind === 'song' && Number(r.bpm) > 0 ? Math.round(Number(r.bpm)) : 0);
const isSong = r => r.kind === 'song' || (r.kind === 'free' && !!r.it.fromSong); // a song deleted from the library is kept by its title
// A song has no capo of its own: it is what the item's note (or, failing that, the tuning) says, as in "capo 2".
const capoOf = r => { const m = /\bcapo\D{0,12}?(\d{1,2})/i.exec(typeof r.it.note === 'string' ? r.it.note : '') || /\bcapo\D{0,12}?(\d{1,2})/i.exec(String(r.tuning || '')); return m ? Number(m[1]) : 0; };
const capoText = n => (n ? `fret ${n}` : 'none');

// The setlist's rows, each with prev: the library song straight before it. A set break, the encore, a free item such as a
// drum solo and a song deleted from the library all come between two songs, so nothing is compared across them.
function rowsOf(list) {
  const plan = setlistPlan({ ...list, items: Array.isArray(list.items) ? list.items : [] });
  let last = null, encore = false;
  for (const r of plan.rows) {
    const starts = !!r.it.encore && !encore; encore = encore || starts;
    r.prev = r.kind === 'song' && !starts ? last : null;
    last = r.kind === 'song' ? r : null;
  }
  return plan;
}
// Runs of neighbours that share same(row) (a value, or '' when the song has none), RUN songs or longer.
function runs(rows, same) {
  const out = []; let run = [];
  const end = () => { if (run.length >= RUN) out.push(run); run = []; };
  for (const r of rows) {
    const v = r.kind === 'song' ? same(r) : '';
    if (!v || !r.prev || !run.length || same(run[0]) !== v) end();
    if (v) run.push(r);
  }
  end(); return out;
}

// The slot to fit: the editor's; else the next show with this setlist that has a set length. { min, where }
function slotOf(list, { target, bookingId } = {}) {
  if (Number(target) > 0) return { min: Number(target), where: '' };
  if (bookingId) return { min: 0, where: '' };
  const b = db.bookings.filter(x => x.kind === 'show' && x.setlistId === list.id && x.status !== 'cancelled' && Number(x.setLength) > 0 && (x.date || '') >= todayISO()).sort(byDayPlay)[0];
  return b ? { min: Number(b.setLength), where: ` ${venueOf(b).name ? `at ${venueOf(b).name}` : 'you have'} on ${fmtShort(b.date)}` } : { min: 0, where: '' };
}

// What to look at: [ { kind, id (the item it is about), text } ], the running time first, then in playing order.
export function flowFindings(list, opts = {}) {
  const plan = rowsOf(list), { rows } = plan, played = rows.filter(r => r.kind !== 'break'), out = [], along = [];
  if (!played.length) return [];
  const slot = slotOf(list, opts), fit = fitNote(plan.sec, slot.min), at = rows.indexOf.bind(rows);
  if (fit.tone === 'over') {
    const cut = played.find(r => r.start + r.dur > slot.min * 60) || played[played.length - 1];
    out.push({ kind: 'over', id: cut.it.id, text: `${fit.text}${slot.where}: time runs out ${cut.start >= slot.min * 60 ? 'before' : 'during'} ${q(cut)}.` });
  }
  const bare = played.filter(r => isSong(r) && !r.dur);
  if (fit.tone === 'under') out.push({ kind: 'under', id: played[played.length - 1].it.id, text: `${fit.text}${slot.where}${bare.length ? ', before the songs with no length' : ': room for another song or two'}.` });
  if (bare.length) out.push({ kind: 'length', id: bare[0].it.id, text: bare.length === 1 ? `${q(bare[0])} has no length, so the set is longer than it looks.` : `${bare.length} songs have no length, so the set is longer than it looks. The first is ${q(bare[0])}.` });
  const add = (r, kind, text) => along.push({ kind, id: r.it.id, text, at: at(r) });
  for (const run of runs(rows, r => (bpmOf(r) && bpmOf(r) < SLOW ? 'slow' : ''))) add(run[0], 'slow', `${COUNT[run.length] || run.length} slow songs in a row (under ${SLOW} BPM): ${names(run)}.`);
  for (const run of runs(rows, r => shortKey(r.key))) add(run[0], 'key', `${COUNT[run.length] || run.length} songs in a row in ${shortKey(run[0].key)}: ${names(run)}.`);
  for (const r of rows) {
    const p = r.prev; if (!p) continue;
    const a = bpmOf(p), b = bpmOf(r), time = p.it.segue || !p.gapAfter ? 'with no gap to change' : `with ${p.gapAfter} seconds to change`;
    if (a && b && Math.abs(a - b) >= JUMP) add(r, 'tempo', `A big ${b > a ? 'jump' : 'drop'} in tempo into ${q(r)}: ${a} to ${b} BPM.`);
    if (r.tuneFrom) add(r, 'tuning', `Retune for ${q(r)}: ${r.tuneFrom} to ${r.tuning || 'Standard'}, ${time}.`);
    if (capoOf(p) !== capoOf(r)) add(r, 'capo', `Capo change for ${q(r)}: ${capoText(capoOf(p))} to ${capoText(capoOf(r))}, ${time}.`);
  }
  return [...out, ...along.sort((x, y) => x.at - y.at)].map(({ kind, id, text }) => ({ kind, id, text }));
}

/* ------------------------------- the tempo line ------------------------------- */
const NS = 'http://www.w3.org/2000/svg', W = 320, H = 48, PAD = 6;
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
// One dot for each song with a BPM, joined to the song straight before it. Nothing with fewer than two of them.
function tempoStrip(rows) {
  const songs = rows.filter(isSong), timed = songs.filter(bpmOf); if (timed.length < 2) return null;
  const lo = timed.reduce((a, r) => (bpmOf(r) < bpmOf(a) ? r : a)), hi = timed.reduce((a, r) => (bpmOf(r) > bpmOf(a) ? r : a)), min = bpmOf(lo), max = bpmOf(hi);
  const x = r => PAD + (songs.indexOf(r) / (songs.length - 1)) * (W - PAD * 2), y = r => (max === min ? H / 2 : H - PAD - ((bpmOf(r) - min) / (max - min)) * (H - PAD * 2));
  const d = timed.map(r => `${r.prev && bpmOf(r.prev) ? 'L' : 'M'}${x(r).toFixed(1)} ${y(r).toFixed(1)}`).join('');
  return h('figure', { class: 'sf-tempo' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, svg('path', { d }),
      ...timed.map(r => svg('circle', { cx: x(r).toFixed(1), cy: y(r).toFixed(1), r: 4 }, svg('title', {}, `${r.title}: ${bpmOf(r)} BPM`)))),
    h('figcaption', { class: 'small muted' }, max === min ? `Tempo: ${min} BPM all the way through.` : `Tempo: slowest ${q(lo)} at ${min} BPM, fastest ${q(hi)} at ${max}.`));
}
// What could not be looked at, so "Reads well" never says more than it knows.
function blind(rows) {
  const songs = rows.filter(r => r.kind === 'song'), no = [[songs.filter(r => !bpmOf(r)).length, 'tempo'], [songs.filter(r => !shortKey(r.key)).length, 'key']].filter(x => x[0]);
  return no.length ? `Not checked: ${no.map(([n, w]) => `the ${w} of ${n === songs.length && n > 1 ? 'every song' : plural(n, 'song')}`).join(' and ')} (none entered).` : '';
}

/* ------------------------------- the sheet ------------------------------- */
// opts: { target (the editor's slot in minutes), bookingId }. It opens over the editor, and a finding goes back to its song there.
export function openSetFlow(id, opts = {}) {
  let all = false;
  const s = liveSheet(TITLE, ctx => {
    const list = byId('setlists', id); if (!list) return null;
    const { rows, sec } = rowsOf(list), found = flowFindings(list, opts), n = found.length;
    if (!rows.some(isSong)) return h('p', { class: 'muted' }, 'No songs in this setlist yet. Add some, then check how they flow.');
    return [
      h('div', null, h('p', { class: 'aw-answer', id: 'sf-answer', role: 'status' }, n ? `${plural(n, 'thing')} to look at` : 'Reads well'), h('p', { class: 'small muted' }, `${plural(rows.filter(isSong).length, 'song')}, ${fmtDur(sec)}. Only advice: nothing is changed.`)),
      tempoStrip(rows),
      n > 0 && h('ul', { class: 'sf-list', 'aria-label': 'Things to look at' }, (all ? found : found.slice(0, FEW)).map((f, i) => h('li', null,
        h('button', { type: 'button', class: 'card tap sf-row', 'data-kind': f.kind, 'data-fk': 'sf-' + i, onclick: () => { s.close(); goTo(f.id); } }, h('span', null, f.text), h('span', { 'aria-hidden': 'true' }, '›'))))),
      n > FEW && h('button', { type: 'button', class: 'btn ghost small sf-all', id: 'sf-all', 'data-fk': 'sf-all', onclick: () => { all = !all; ctx.repaint(); } }, all ? 'Show fewer' : `Show all (${n})`),
      blind(rows) && h('p', { class: 'small muted', id: 'sf-blind' }, blind(rows)),
    ];
  }, { cls: 'sf' });
  return s;
}
// The song's row in the editor underneath: in view, its handle focused (its length, note and moves are there) and marked for a moment.
function goTo(itemId) {
  const grip = document.querySelector(`.sg-ed [data-fk="${CSS.escape('h' + itemId)}"]`), li = grip && grip.closest('li'); if (!li) return;
  grip.focus({ preventScroll: true }); li.scrollIntoView({ block: 'center' });
  li.classList.add('sf-here'); setTimeout(() => li.classList.remove('sf-here'), 2500);
  announce(`${(li.querySelector('.sg-t') || li).textContent}, in the setlist`);
}

sheetTutorial(TITLE, [
  { target: ['#sf-answer'], title: 'How it reads', text: `Looks for ${RUN} slow songs or ${RUN} in one key in a row, big tempo jumps, retuning or a capo change between two songs, missing lengths, and a set too long or short for its slot.` },
  { target: ['.sf-tempo'], title: 'Tempo', text: 'The speed of each song, first to last. Higher is faster.' },
  { target: ['.sf-row'], title: 'Something to look at', text: 'Tap it to go to that song in the setlist, then move or change it. If it’s how you want it, leave it.' },
]);
