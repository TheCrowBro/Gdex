// Your year in gigs (Acts → ⋯ More; docs/layout.md): one year of the times seen (act.seen, js/model.js) on one card, and the
// same card as a picture to share. Nothing is stored and nothing leaves the device: the picture is drawn on a canvas here,
// in the theme's own colours and fonts, and goes to the device's share sheet or its downloads. On it: bands, venues, scores
// and days, never a note, an address or a name of the person's, but their first name when they tick it (never remembered).
// A gig is a day at a place: three bands on one bill are one gig. A year is only offered when something was seen in it.
import { h, sheet, toast, empty, todayISO, parseISO, ymd, fmtShort } from './util.js';
import { db, subscribe, SAMPLE_PROFILE } from './store.js';
import { seenOf, seenWhere, ratingOf } from './model.js';
import { redrawIn } from './blocks/budget.js';
import { saveFile, fileName } from './print.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Your year in gigs', ENOUGH = 3, TOP = 5;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const times = n => (n === 1 ? 'once' : n === 2 ? '2 times' : `${n} times`);
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && ymd(parseISO(String(s))) === s;
const placeOf = s => String(seenWhere(s) || '').trim();
const someOf = (names, max) => (names.length > max ? `${names.slice(0, max).join(', ')} and ${names.length - max} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');
const monthName = (m, month) => new Date(2024, m, 1).toLocaleDateString(undefined, { month });

/* ------------------------------- the sums ------------------------------- */
// Every time seen on a day that exists and has come, the newest first: [{ actId, name, date, where, score }].
function sightings() {
  const today = todayISO();
  return db.acts.filter(a => a && typeof a === 'object').flatMap(a => seenOf(a).filter(s => isDay(s.date) && s.date <= today)
    .map(s => ({ actId: a.id, name: String(a.name || '').trim() || 'Untitled act', date: s.date, where: placeOf(s), score: ratingOf(s) }))).sort((x, y) => y.date.localeCompare(x.date));
}
const yearOf = s => Number(s.date.slice(0, 4));
// Days at a place. A time logged without its place belongs to that day's gig, whichever it was.
function gigsIn(list) {
  const days = new Map();
  for (const s of list) { if (!days.has(s.date)) days.set(s.date, new Set()); if (s.where) days.get(s.date).add(s.where.toLowerCase()); }
  return [...days].flatMap(([date, places]) => Array(Math.max(1, places.size)).fill(date));
}
function figures(all, year) {
  const list = all.filter(s => yearOf(s) === year), gigs = gigsIn(list), bands = new Map();
  for (const s of list) { const b = bands.get(s.actId) || { name: s.name, n: 0, best: null, last: s }; b.n++; if (s.score != null && (!b.best || s.score > b.best.score)) b.best = s; bands.set(s.actId, b); }
  const byName = (a, b) => a.name.localeCompare(b.name), each = [...bands.values()];
  const often = each.slice().sort((a, b) => b.n - a.n || (b.best?.score || 0) - (a.best?.score || 0) || byName(a, b));
  const scored = each.filter(b => b.best).sort((a, b) => b.best.score - a.best.score || b.best.date.localeCompare(a.best.date) || byName(a, b));
  const most = often.filter(b => b.n === often[0].n), old = new Set(all.filter(s => yearOf(s) < year).map(s => s.actId));
  return {
    year, gigs: gigs.length, bands: bands.size, venues: new Set(list.map(s => s.where.toLowerCase()).filter(Boolean)).size,
    months: Array.from({ length: 12 }, (_, m) => gigs.filter(d => Number(d.slice(5, 7)) === m + 1).length),
    // The top scores, each band once; a year with none scored lists its bands by how often they were seen.
    head: scored.length ? (scored.length >= TOP ? 'Top five' : 'Top scores') : 'The bands',
    top: (scored.length ? scored : often).slice(0, TOP).map(b => ({ name: b.name, value: scored.length ? String(b.best.score) : times(b.n), when: [fmtShort((b.best || b.last).date), (b.best || b.last).where].filter(Boolean).join(' · ') })),
    scored: scored.length > 0,
    most: scored.length && often[0]?.n > 1 ? `${someOf(most.map(b => b.name), 2)}, ${times(often[0].n)}${most.length > 1 ? ' each' : ''}` : '',
    // New bands: not seen in any year before. The first year ever logged would call every band new, so it says nothing.
    fresh: old.size ? [...bands].filter(([id]) => !old.has(id)).map(([, b]) => b.name).sort((a, b) => a.localeCompare(b)) : [],
  };
}

/* ------------------------------- the picture ------------------------------- */
const W = 1080, H = 1350, PAD = 76;
const firstName = () => { const n = String((db.profile && db.profile.name) || '').trim(); return n && n !== SAMPLE_PROFILE.name ? n.split(/\s+/)[0] : ''; };
function drawPicture(f, name) {
  const cv = h('canvas', { width: W, height: H }), c = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement), col = k => css.getPropertyValue('--' + k).trim(), font = getComputedStyle(document.body).fontFamily;
  const ink = col('text'), soft = col('muted'), hot = col('accent'), right = W - PAD, wide = W - 2 * PAD;
  const face = (size, weight) => { c.font = `${weight} ${size}px ${font}`; };
  // One line of text, made smaller down to `least`, then cut with an ellipsis, so that it never leaves `max`.
  const put = (text, x, y, size, weight, color, max = wide, align = 'left', least = size) => {
    let t = String(text); face(size, weight);
    while (size > least && c.measureText(t).width > max) face(size -= 2, weight);
    if (c.measureText(t).width > max) { const all = [...t]; while (all.length && c.measureText(all.join('').trimEnd() + '…').width > max) all.pop(); t = all.join('').trimEnd() + '…'; }
    c.fillStyle = color; c.textAlign = align; c.fillText(t, x, y);
    return c.measureText(t).width;
  };
  const box = (x, y, w, hgt, r, color) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, hgt, r); c.fill(); };
  c.textBaseline = 'alphabetic';
  c.fillStyle = col('bg'); c.fillRect(0, 0, W, H);
  // The record, off the top corner.
  const [rx, ry] = [930, 118], disc = (r, color) => { c.fillStyle = color; c.beginPath(); c.arc(rx, ry, r, 0, Math.PI * 2); c.fill(); };
  disc(290, '#0c0a10'); c.strokeStyle = '#2a2633'; c.lineWidth = 2;
  for (let r = 122; r < 284; r += 9) { c.beginPath(); c.arc(rx, ry, r, 0, Math.PI * 2); c.stroke(); }
  disc(100, hot); disc(11, '#0c0a10');
  put(name ? `${name}’s year in gigs` : 'My year in gigs', PAD, 112, 50, 700, ink, 540, 'left', 30);
  put(f.year, PAD - 6, 288, 196, 800, hot);
  // Then the parts, with the room left over shared between them.
  const parts = [];
  parts.push([150, y => [[f.gigs, 'gig'], [f.bands, 'band'], [f.venues, 'venue']].forEach(([n, w], i) => {
    const bw = (wide - 40) / 3, x = PAD + i * (bw + 20);
    box(x, y, bw, 150, 26, col('card')); put(n, x + 30, y + 86, 82, 800, ink, bw - 60, 'left', 40); put(n === 1 ? w : w + 's', x + 30, y + 128, 32, 500, soft, bw - 60);
  })]);
  const [first, ...rest] = f.top, valueW = (t, size) => { face(size, 800); return c.measureText(t).width + 30; };
  parts.push([50 + 138 + rest.length * 60, y => {
    put(f.head, PAD, y + 28, 32, 700, soft);
    y += 50; box(PAD, y, wide, 138, 26, col('card')); box(PAD, y + 24, 10, 90, 5, hot);
    const big = f.scored ? 82 : 44, room = wide - 84 - valueW(first.value, big);
    put(first.name, PAD + 40, y + 66, 50, 800, ink, room, 'left', 38); put(first.when, PAD + 40, y + 110, 30, 500, soft, room);
    put(first.value, right - 34, y + (f.scored ? 98 : 84), big, 800, hot, 400, 'right');
    y += 138;
    for (const r of rest) { y += 60; put(r.name, PAD + 40, y - 8, 38, 600, ink, wide - 84 - valueW(r.value, 38)); put(r.value, right - 34, y - 8, 38, 800, ink, 300, 'right'); }
  }]);
  const lines = [f.most && ['Seen most', f.most], f.fresh.length && ['First time seen', plural(f.fresh.length, 'band')]].filter(Boolean);
  if (lines.length) parts.push([lines.length * 46, y => lines.forEach(([k, v]) => { y += 46; const w = put(k, PAD, y - 12, 32, 500, soft); put(v, PAD + w + 18, y - 12, 32, 700, ink, wide - w - 18); })]);
  parts.push([106, y => {
    const most = Math.max(1, ...f.months), step = wide / 12;
    f.months.forEach((n, m) => { const hgt = n ? 12 + 52 * n / most : 6; box(PAD + m * step + 5, y + 64 - hgt, step - 10, hgt, Math.min(10, hgt / 2), n ? hot : col('line')); put(monthName(m, 'narrow'), PAD + (m + .5) * step, y + 100, 26, 600, soft, step, 'center'); });
  }]);
  const from = 346, to = 1258, gap = Math.min(140, (to - from - parts.reduce((t, [n]) => t + n, 0)) / (parts.length - 1));
  let y = from; for (const [hgt, draw] of parts) { draw(y); y += hgt + gap; }
  c.fillStyle = hot; c.beginPath(); c.arc(PAD + 10, 1307, 10, 0, Math.PI * 2); c.fill();
  put('Tourbook', PAD + 34, 1317, 30, 800, soft);
  return cv;
}
async function sharePicture(f, name) {
  const blob = await new Promise((res, rej) => drawPicture(f, name).toBlob(b => (b ? res(b) : rej(new Error('no picture'))), 'image/png'));
  if (await saveFile(blob, fileName(`My year in gigs ${f.year}`, 'png'), 'image/png') && !matchMedia('(pointer: coarse)').matches) toast('Picture saved.');
}

/* ------------------------------- the sheet ------------------------------- */
export function openYear() {
  const box = h('div', { class: 'stack yr' });
  let year = 0, named = false, off = () => {};
  const go = y => { year = y; again(); };
  const draw = () => {
    const all = sightings(), years = [...new Set(all.map(yearOf))].sort((a, b) => a - b);
    if (!years.length) return box.replaceChildren(empty('Log a time you saw a band, on its card, and your year in gigs adds up here.'));
    // It opens on the latest year with enough in it: early in January that is the year just gone.
    if (!years.includes(year)) year = years.slice().reverse().find(y => gigsIn(all.filter(s => yearOf(s) === y)).length >= ENOUGH) || years[years.length - 1];
    const f = figures(all, year), at = years.indexOf(year), now = year === Number(todayISO().slice(0, 4)), name = firstName();
    const turn = (id, y, sign, label) => h('button', { type: 'button', id, 'aria-label': y ? `${label} (${y})` : label, disabled: !y, onclick: () => go(y) }, sign);
    const picker = years.length > 1 ? h('div', { class: 'seg mn-year', role: 'group', 'aria-label': 'Year' }, turn('yr-prev', years[at - 1], '‹', 'Earlier year'), h('span', { class: 'mn-year-now', 'aria-live': 'polite' }, String(year)), turn('yr-next', years[at + 1], '›', 'Later year'))
      : h('strong', { class: 'mn-year-now' }, String(year));
    if (f.gigs < ENOUGH) return box.replaceChildren(picker, h('p', { class: 'yr-few' }, now ? `${plural(f.gigs, 'gig')} so far, and a good start. Log ${plural(ENOUGH - f.gigs, 'more gig').replace('more gigs', 'more')} and your year gets its own picture to share.` : `${plural(f.gigs, 'gig')} that year. A quiet one, and still worth remembering.`));
    const stat = (n, w) => h('div', { class: 'stat' }, h('b', null, String(n)), h('span', null, n === 1 ? w : w + 's')), most = Math.max(1, ...f.months);
    const share = h('button', { type: 'button', class: 'btn primary', id: 'yr-share', onclick: async () => {
      share.disabled = true;
      try { await sharePicture(f, named ? name : ''); } catch (e) { console.warn(e); toast('The picture could not be made on this device.'); }
      share.disabled = false;
    } }, 'Share picture');
    box.replaceChildren(...[
      picker,
      h('div', { class: 'card yr-card' },
        h('div', { class: 'stats' }, stat(f.gigs, 'gig'), stat(f.bands, 'band'), stat(f.venues, 'venue')),
        h('section', { 'aria-label': f.head }, h('h3', null, f.head),
          h('ol', { class: 'yr-top' }, f.top.map((r, i) => h('li', null, h('span', null, h('span', { class: 'yr-name' }, r.name), i === 0 && h('span', { class: 'small muted' }, r.when)), h('b', null, r.value))))),
        (f.most || f.fresh.length > 0) && h('dl', { class: 'yr-lines' },
          f.most && h('div', null, h('dt', null, 'Seen most'), h('dd', null, f.most)),
          f.fresh.length > 0 && h('div', null, h('dt', null, 'New to you'), h('dd', null, someOf(f.fresh, 2)))),
        h('div', { class: 'yr-months', role: 'img', 'aria-label': `Gigs by month: ${f.months.map((n, m) => n && `${monthName(m, 'long')} ${n}`).filter(Boolean).join(', ')}` },
          f.months.map((n, m) => h('span', { class: n ? 'on' : null }, h('i', { style: `height:${n ? Math.round(6 + 26 * n / most) : 3}px` }), monthName(m, 'narrow'))))),
      name && h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'yr-name', checked: named, onchange: e => { named = e.target.checked; } }), h('span', null, `Put my first name on it (${name})`)),
      share,
    ].filter(Boolean));
  };
  const again = () => redrawIn(box, draw);
  draw();
  sheet(TITLE, box, { onClose: () => off() });
  off = subscribe(again);
}
sheetTutorial(TITLE, [
  { title: 'Your year', text: 'It adds up the times you logged seeing a band. Several bands on one night at one place are one gig.', target: ['.yr-card .stats', '.yr'] },
  { title: 'Top scores', text: 'Your best score for each band that year, with the day and place of the very best.', target: ['.yr-top'] },
  { title: 'Other years', text: 'Turn to any year you logged a gig in.', target: ['.yr .seg'] },
  { title: 'Share picture', text: 'Makes a picture of this card. It never shows your notes, and your first name only if you tick it.', target: ['#yr-share'] },
]);
