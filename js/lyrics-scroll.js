// Scrolling lyrics (docs/layout.md; docs/developers.md, The next thirty, 01): Stage view's Lyrics control. A tap lays the
// song's words over its title, large on black, each chord over its word and in the key it is shown in on the song
// (js/chords.js shownRows). They scroll by themselves so that the last line arrives as the song ends; a tap on the words
// pauses, − and + change the speed (song.scroll, 1 = as timed), and a hand on the words moves them. The pedal still
// changes the song, and the next one with words starts by itself.
import { h } from './util.js';
import { byId, patch } from './store.js';
import { fmtDur } from './model.js';
import { shownRows } from './chords.js';

const MIN = .3, MAX = 3, LINE = 4; // LINE: seconds for each sung line of a song with no length
const TAB = /^\s*[A-Ga-g][#b♯♭]?\s*[|:]?-{2,}|^\s*[A-Ga-g][#b♯♭]?\s*\|.*-/, PART = /^\s*\[([^\]]+)\]\s*$/;
const rateOf = s => { const n = Number(s && s.scroll); return n >= MIN && n <= MAX ? n : 1; };
const wordsOf = s => (s && typeof s.lyrics === 'string' && s.lyrics.trim() ? s.lyrics : '');
const still = () => document.documentElement.dataset.motion === 'off';

/* ------------------------------- the words ------------------------------- */
// A line of chords and the line under it as one: each word keeps its chords when the line wraps. A chord typed just before
// a word belongs to that word.
function pair(chords, line) {
  const marks = new Map();
  for (const m of chords.matchAll(/\S+/g)) {
    let at = m.index;
    if (/\s/.test(line[at] || '')) { const q = at + line.slice(at).search(/\S|$/); if (q < line.length && q <= at + m[0].length) at = q; }
    marks.set(at, marks.has(at) ? `${marks.get(at)} ${m[0]}` : m[0]);
  }
  const seg = (mark, t) => h('span', { class: 'sl-seg' }, mark && h('b', null, mark), t || ' ');
  const out = [];
  for (const m of line.matchAll(/^\s+|\S+\s*/g)) {
    const from = m.index, to = from + m[0].length, cuts = [from, ...[...marks.keys()].filter(k => k > from && k < to), to];
    if (!m[0].trim() && !marks.has(from) && cuts.length === 2) continue; // only the line's indent
    out.push(h('span', { class: 'sl-word' }, cuts.slice(0, -1).map((c, i) => seg(marks.get(c), line.slice(c, cuts[i + 1])))));
  }
  for (const [at, mark] of marks) if (at >= line.length) out.push(h('span', { class: 'sl-word' }, seg(mark, ' ')));
  return h('p', { class: 'sl-line' }, out);
}
function inWords(line, chords) { // [Am] stays where it is typed, in the chords' colour
  const out = []; let at = 0;
  for (const c of chords) {
    const open = line.lastIndexOf('[', c.at), shut = line.indexOf(']', c.at), whole = open >= at && shut > 0 && !line.slice(open + 1, shut).includes(' ');
    const from = whole ? open : c.at, to = whole ? shut + 1 : c.at + c.len;
    if (from < at) continue;
    out.push(line.slice(at, from), h('b', { class: 'sl-in' }, line.slice(from, to))); at = to;
  }
  return h('p', { class: 'sl-line' }, out, line.slice(at));
}
// → { els, sung: how many lines are sung }
function draw(rows) {
  const els = []; let sung = 0, gap = false;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], n = rows[i + 1]; let el;
    if (!r.line.trim()) { gap = els.length > 0; continue; }
    const part = !r.chords.length && PART.exec(r.line);
    if (part) el = h('p', { class: 'sl-part' }, part[1]);
    else if (TAB.test(r.line)) el = h('p', { class: 'sl-line sl-tab' }, r.line);
    else if (r.own && n && n.line.trim() && !n.chords.length && !PART.test(n.line) && !TAB.test(n.line)) { el = pair(r.line, n.line); i++; sung++; }
    else if (r.own) el = h('p', { class: 'sl-line sl-chords' }, r.line);
    else { el = r.chords.length ? inWords(r.line, r.chords) : h('p', { class: 'sl-line' }, r.line.trim()); sung++; }
    if (gap) el.classList.add('sl-gap');
    gap = false; els.push(el);
  }
  return { els, sung };
}

/* ------------------------------- the control ------------------------------- */
export function lyricsControl(getSong) {
  let on = false, item = '', drawn = '', t = 0, dur = 0, guessed = false, rate = 1, playing = false; // t: how far into the song, in seconds at speed 1
  let raf = 0, was = 0, set = 0, range = -1, held = false, hand = 0; // set, range: where the words were last put; hand: when a hand last moved them
  const btn = h('button', { type: 'button', class: 'sv-click', id: 'sv-lyrics', 'aria-pressed': 'false', onclick: () => { on = !on; item = ''; follow(); } }, 'Lyrics');
  const box = h('div', { class: 'sl-words' });
  const play = h('button', { type: 'button', class: 'sv-click', id: 'sl-play', onclick: () => toggle() });
  const pace = h('span', { class: 'sl-rate', role: 'status' });
  const step = (by, sign, name, id) => h('button', { type: 'button', class: 'sv-click', id, 'aria-label': name, onclick: () => speed(by) }, sign);
  const foot = h('div', { class: 'sl-foot' }, play, h('div', { class: 'sl-speed', role: 'group', 'aria-label': 'Speed' }, step(-1, '−', 'Slower', 'sl-down'), pace, step(1, '+', 'Faster', 'sl-up')));
  const panel = h('div', { class: 'sl', role: 'group', 'aria-label': 'Lyrics' }, box, foot);
  const songNow = () => { const g = getSong(), s = g && g.id ? byId('songs', g.id) : null; return wordsOf(s) ? { g, s } : null; };

  const size = () => Math.max(0, box.scrollHeight - box.clientHeight);
  const keepSet = y => { box.scrollTop = y; set = box.scrollTop; };
  function place() {
    range = size();
    let y = dur ? Math.min(1, t / dur) * range : 0;
    if (still() && t < dur) { // a whole line at a time
      const l = [...box.children].slice(1), first = l.length ? l[0].offsetTop : 0;
      y = l.reduce((best, e) => { const at = e.offsetTop - first; return at <= y && at > best ? at : best; }, 0);
    }
    if (Math.abs(y - set) >= .2) keepSet(y);
  }
  // The words were moved by hand: the song goes on from there. (A new size moves them too; that is not a hand.)
  function adopt() {
    if (size() !== range) { place(); return; }
    const y = box.scrollTop; if (Math.abs(y - set) <= 2) return;
    set = y; hand = performance.now(); t = range ? Math.min(1, y / range) * dur : 0;
  }
  function paint() {
    const left = Math.ceil((dur - t) / rate), done = t >= dur, time = (guessed ? '~' : '') + fmtDur(left);
    const label = done ? '↺ Again' : `${playing ? '❚❚' : '▶'} ${time}`, name = done ? 'Again, from the top' : `${playing ? 'Pause' : 'Play'}, ${guessed ? 'about ' : ''}${fmtDur(left)} left`;
    if (play.textContent !== label) { play.textContent = label; play.setAttribute('aria-label', name); }
    play.classList.toggle('sl-stopped', !playing);
  }
  function frame() {
    raf = 0; if (!playing || !panel.isConnected) return;
    const now = performance.now(), by = (now - was) / 1000; was = now;
    adopt();
    if (!held && now - hand > 400) { t = Math.min(dur, t + by * rate); place(); }
    if (t >= dur && !held) playing = false;
    paint(); if (playing) raf = requestAnimationFrame(frame);
  }
  function run(yes) { playing = yes; was = performance.now(); paint(); if (yes && !raf) raf = requestAnimationFrame(frame); }
  function toggle() { if (t >= dur) { t = 0; hand = 0; place(); run(true); } else run(!playing); }
  function speed(by) {
    const now = songNow(); if (!now) return;
    rate = Math.min(MAX, Math.max(MIN, Math.round((rate + by * .1) * 10) / 10));
    tellPace(); paint(); patch('songs', now.s.id, { scroll: rate });
  }
  const tellPace = () => { const v = `${rate}×`; if (pace.dataset.v !== v) { pace.dataset.v = v; pace.replaceChildren(h('small', null, 'Speed'), h('b', null, v)); } };

  // The song changed, or something in it did: another item starts from the top, the same one keeps its place.
  function follow() {
    const now = songNow(), sv = btn.closest('.sv');
    btn.hidden = !now; btn.setAttribute('aria-pressed', String(on));
    if (!on || !now || !sv) { playing = false; item = drawn = ''; if (panel.contains(document.activeElement)) document.getElementById('sv-on')?.focus({ preventScroll: true }); panel.remove(); return; }
    if (!panel.isConnected) { sv.append(panel); set = 0; }
    const { g, s } = now, fresh = item !== g.item, shown = shownRows(s), sign = JSON.stringify([s.id, s.title, g.dur, g.note, shown.key, shown.capo, shown.rows.map(r => r.line)]);
    item = g.item; rate = rateOf(s); tellPace();
    if (sign !== drawn) {
      const { els, sung } = draw(shown.rows), at = dur ? t / dur : 0;
      drawn = sign; guessed = !(g.dur > 0); dur = guessed ? Math.min(420, Math.max(60, sung * LINE)) : g.dur; t = at * dur;
      box.replaceChildren(h('div', { class: 'sl-head' }, h('h1', null, g.title), (shown.key || shown.capo > 0) && h('p', null, shown.key && h('b', null, shown.key), shown.capo > 0 && ` Capo ${shown.capo}`), g.note && h('p', null, g.note)), ...els);
    }
    if (fresh) { t = 0; hand = 0; held = false; keepSet(0); place(); run(!still()); } else { place(); paint(); }
  }

  box.addEventListener('click', toggle);
  box.addEventListener('scroll', () => { if (!playing) { adopt(); paint(); } });
  box.addEventListener('touchstart', () => { held = true; }, { passive: true });
  for (const n of ['touchend', 'touchcancel']) box.addEventListener(n, e => { held = e.touches.length > 0; }, { passive: true });
  // After a tap the focus goes back to Next, so the pedal's Space does not press that button again.
  foot.addEventListener('click', e => { if (e.detail > 0) document.getElementById('sv-on')?.focus({ preventScroll: true }); });
  const room = new ResizeObserver(() => { if (panel.isConnected) place(); }); room.observe(box);
  btn.addEventListener('stage-song', follow);
  btn.addEventListener('stage-close', () => { on = playing = false; cancelAnimationFrame(raf); room.disconnect(); });
  follow();
  return btn;
}
