// Chord transpose (docs/layout.md; docs/developers.md, The thirty): a song's Lyrics & chords shown in another key or as
// the shapes to play with a capo. Only what is shown changes (per song, on this device: tourbook-chords); the stored text
// changes only with Save in this key.
//   chordsIn(text)              → the chords found, in order (['Am7', 'D/F#'])
//   transpose(text, n, { key }) → the text with its chords n semitones up; words, labels and tab are left as they are
//   moveKey(key, n), keyName(key) → a stored key ('G major') moved, and its short name ('Am')
//   shownRows(song)            → its lines as shown on this device, for Stage view (js/lyrics-scroll.js)
//   chordFold(song, sub)        → the inside of the song sheet's fold; sub: the closed box's one line, kept up to date
import { h, toast } from './util.js';
import { byId, patch } from './store.js';
import { NOTES, actName } from './model.js';
import { moreButton } from './more-menu.js';
import { printElement } from './print.js';

const LETTERS = 'CDEFGAB', NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod = n => ((Math.round(Number(n) || 0) % 12) + 12) % 12;
const pcOf = (letter, acc) => mod(NATURAL[letter] + (/[#♯]/.test(acc) ? 1 : /[b♭]/.test(acc) ? -1 : 0));
const pretty = s => s.replace(/#/g, '♯').replace(/^([A-G])b/, '$1♭');

/* ------------------------------- finding chords ------------------------------- */
const DEG = '(?:13|11|[2-79])', ALT = `[#b♯♭+-]?${DEG}`;
const QUAL = `(?:maj|Maj|MAJ|min|Min|ma|Ma|mi|m|M|dim|aug|sus|add|alt|no|omit|[°ºøØΔ△+]|o(?=7)|[#b♯♭-]?${DEG}|/${DEG}|,(?=${ALT})|\\((?:maj|add|sus|no|omit|${ALT}|[,/ ])+\\))*`;
const EDGE = '\\s|,;:()\\[\\]–—→>~*-';
const CHORD = new RegExp(`([A-G])([#b♯♭]?)(${QUAL})(?:/([A-G])([#b♯♭]?))?(?=$|[${EDGE}])`, 'y');
const EDGE1 = new RegExp(`[${EDGE}]`);

// Every chord standing on its own in a string: [{ at, len, text, … }].
function scan(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    if (i && !EDGE1.test(s[i - 1])) continue;
    CHORD.lastIndex = i;
    const m = CHORD.exec(s); if (!m) continue;
    let acc = m[2], qual = m[3];
    if (/^(?:[CF][b♭]|[EB][#♯])\d/.test(m[0])) { qual = acc + qual; acc = ''; } // Cb5 is C with a flat five, not C♭
    out.push({ at: i, len: m[0].length, text: m[0], root: pcOf(m[1], acc), qual, bass: m[4] ? pcOf(m[4], m[5]) : null });
    i += m[0].length - 1;
  }
  return out;
}
const blank = s => ' '.repeat(s.length);
const NEUTRAL = /^(?:x\d+|\d+x|n\.?c\.?|[/%.…_=]+)$/i, WORDS = /^(?:x\d+|\d+x|n\.?c\.?|[/%.…_=]+|\d+|repeat|times?|hold|stop|riff|then|let|ring|twice)$/i;
const TAB = /^\s*[A-Ga-g][#b♯♭]?(?:\s*[|:]\s?[-\d]|-{2,})/;
// The chords of a line that holds nothing else (a label before them, bar lines, x2 and a note in brackets are all right),
// or null for any other line: "A long way home" and "Am I dreaming" are words.
function chordLine(line) {
  if (TAB.test(line)) return null;
  let m = line.replace(/^\s*(?:\[([^\]]*)\]|[A-Za-z][\w '’.-]*:)/, (all, inner) => (inner !== undefined && chordLine(inner) ? all : blank(all)));
  m = m.replace(/(^|\s)\(([^()]*)\)/g, (all, pre, inner) => (chordLine(inner) ? all : blank(all)));
  const found = scan(m); if (!found.length) return null;
  let rest = '', at = 0;
  for (const c of found) { rest += m.slice(at, c.at) + ' '; at = c.at + c.len; }
  const left = (rest + m.slice(at)).split(new RegExp(`[${EDGE}]+`)).filter(Boolean);
  return left.every(t => NEUTRAL.test(t)) || (found.length > 1 && left.every(t => WORDS.test(t))) ? found : null;
}
const LONE = /^\s*\[[A-G]\]\s*$/;
const within = (line, re) => [...line.matchAll(re)].flatMap(m => { const c = chordLine(m[1]); return c ? c.map(x => ({ ...x, at: x.at + m.index + 1 })) : []; });
const inBrackets = line => within(line, /\[([^[\]]*)\]/g), inParens = line => within(line, /\(((?:[^()]|\([^()]*\))*)\)/g);
// Line by line: { line, chords, own (a line of chords, whose columns are kept) }. A letter alone needs company to be a
// chord: [B] on a line of its own is a section's name unless the song's other lines have chords in brackets, and (C) in the
// words counts only where the song has chords such as (Am7), or several, in round brackets.
function read(text) {
  const rows = String(text ?? '').split('\n').map(line => { const c = chordLine(line); return { line, own: !!c, chords: c || inBrackets(line), round: c ? [] : inParens(line) }; });
  const inline = rows.some(r => !LONE.test(r.line) && inBrackets(r.line).length);
  const round = rows.flatMap(r => r.round), roundOk = round.length > 2 || round.some(c => !/^[A-G]$/.test(c.text));
  for (const r of rows) {
    if (LONE.test(r.line) && !inline) r.chords = [];
    if (roundOk && r.round.length) r.chords = [...r.chords, ...r.round.filter(c => !r.chords.some(x => x.at === c.at))].sort((a, b) => a.at - b.at);
  }
  return rows;
}
export const chordsIn = text => read(text).flatMap(r => r.chords.map(c => c.text));

/* ------------------------------- keys and spelling ------------------------------- */
function parseKey(key) {
  const m = /^\s*([A-G])([#b♯♭]?)(?:\/[A-G][#b♯♭]?)?(?=$|[\sm-])(.*)$/.exec(typeof key === 'string' ? key : '');
  if (!m) return null;
  return { pc: pcOf(m[1], m[2]), minor: /^\s*m(?!aj)/i.test(m[3]), rest: m[3] };
}
// The relative major decides the signs. At six of them: F♯ major, but E♭ minor.
const flats = (rel, minor) => [5, 10, 3, 8, 1].includes(rel) || (minor && rel === 6);
const relOf = k => mod(k.pc + (k.minor ? 3 : 0));
const tonic = k => pretty((flats(relOf(k), k.minor) ? FLAT : SHARP)[k.pc]);
export function keyName(key) {
  const k = parseKey(key); if (!k) return '';
  const rest = k.rest.trim();
  return tonic(k) + (/^maj(or)?$/i.test(rest) ? '' : /^(m|min|minor)$/i.test(rest) ? 'm' : rest ? ' ' + rest : '');
}
export function moveKey(key, n) {
  const k = parseKey(key); if (!k || !mod(n)) return key || '';
  const to = { ...k, pc: mod(k.pc + mod(n)) };
  return (/^\s/.test(k.rest) ? NOTES[to.pc] : tonic(to)) + k.rest;
}
const isDim = q => /^(?:dim|[°ºøØ]|o)/.test(q) || /^(?:m|min|mi|-)7?\(?[b♭-]5/.test(q), isMinor = q => /^(?:Min|m(?!a)|-)/.test(q);
// With no key on the song, the key its chords fit best (only for the choice of flats or sharps).
function guess(chords) {
  let best = 0, top = -1;
  for (let rel = 0; rel < 12; rel++) {
    const n = chords.reduce((t, c) => { const i = mod(c.root - rel), min = isMinor(c.qual), dim = isDim(c.qual); return t + (dim ? (i === 11 ? 1 : 0) : min ? ([2, 4, 9].includes(i) ? 1 : 0) : [0, 5, 7].includes(i) ? 1 : i === 4 ? 0.5 : 0); }, 0)
      + [chords[0], chords[chords.length - 1]].reduce((t, c) => t + (c && mod(c.root - rel) === (isMinor(c.qual) ? 9 : 0) ? 0.5 : 0), 0);
    if (n > top) { top = n; best = rel; }
  }
  return best;
}
// A note outside the key: ♭3, ♭6, ♭7 and ♭2 as a major chord; a sharp where it leads up to the next (a diminished chord).
function spell(pc, rel, flat, qual) {
  const i = mod(pc - rel);
  if ([0, 2, 4, 5, 7, 9, 11].includes(i)) return (flat ? FLAT : SHARP)[pc];
  const f = isDim(qual) ? i === 10 : isMinor(qual) ? i === 3 || i === 10 : i !== 6;
  return ((flat && !isDim(qual)) || f ? FLAT : SHARP)[pc];
}
// A bass note that belongs to its chord takes the letter it has there: D/F#, E/G#, Cm/Eb.
function spellBass(pc, root, rootPc, qual, rel, flat) {
  const up = mod(pc - rootPc), dim = isDim(qual), steps = up === 4 ? 2 : up === 3 && (dim || isMinor(qual)) ? 2 : up === 7 || (up === 6 && dim) ? 4 : up === 10 || up === 11 ? 6 : 0;
  if (steps) {
    const l = LETTERS[(LETTERS.indexOf(root[0]) + steps) % 7], d = mod(pc - NATURAL[l] + 6) - 6;
    if (d === 0) return l;
    if (Math.abs(d) === 1 && SHARP[pc].length > 1) return l + (d > 0 ? '#' : 'b');
  }
  return spell(pc, rel, flat, '');
}

export function transpose(text, n, { key = '' } = {}) {
  const by = mod(n), src = String(text ?? ''); if (!by) return src;
  const rows = read(src), all = rows.flatMap(r => r.chords); if (!all.length) return src;
  const k = parseKey(key), rel = mod((k ? relOf(k) : guess(all)) + by), flat = flats(rel, !!(k && k.minor));
  const signs = all.some(c => /[♯♭]/.test(c.text)) ? s => pretty(s) : s => s; // ♯ and ♭ where the song is typed with them
  const move = c => {
    const pc = mod(c.root + by), root = spell(pc, rel, flat, c.qual);
    const qual = c.qual.replace(new RegExp(`^[#b♯♭]${DEG}`), '($&)'); // C(b5) into D: never Db5
    return signs(root) + qual + (c.bass === null ? '' : '/' + signs(spellBass(mod(c.bass + by), root, pc, c.qual, rel, flat)));
  };
  return rows.map(({ line, chords, own }) => {
    let out = '', at = 0, drift = 0; // drift: how far the chords now sit from their columns, taken up by the next wide gap
    for (const c of chords) {
      out += line.slice(at, c.at).replace(/ {2,}/g, gap => { if (!own || !drift) return gap; const w = Math.max(1, gap.length - drift); drift -= gap.length - w; return ' '.repeat(w); });
      const to = move(c); out += to; drift += to.length - c.len; at = c.at + c.len;
    }
    return out + line.slice(at);
  }).join('\n');
}

/* ------------------------------- on this device ------------------------------- */
// tourbook-chords: { songId: { k: semitones up (0–11), c: capo (0–9), from } }. from is the song as it was (its key and
// first chord): once another device saves the song in a new key, the shift here is over.
const STORE = 'tourbook-chords';
let kept = null; // only when the browser keeps nothing
function all() {
  if (kept) return kept;
  try { const v = JSON.parse(localStorage.getItem(STORE) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
}
const markOf = s => `${typeof s.key === 'string' ? s.key : ''}|${chordsIn(s.lyrics)[0] || ''}`;
function viewOf(s) {
  const v = all()[s.id], c = v && Number(v.c);
  if (!v || typeof v !== 'object') return { k: 0, c: 0 };
  return { k: v.from === markOf(s) ? mod(v.k) : 0, c: Number.isInteger(c) && c > 0 && c < 10 ? c : 0 };
}
function keep(s, k, c) {
  const next = Object.fromEntries(Object.entries(all()).filter(([id]) => id !== s.id && byId('songs', id)));
  if (mod(k) || c) next[s.id] = { k: mod(k), c, from: markOf(s) };
  try { if (Object.keys(next).length) localStorage.setItem(STORE, JSON.stringify(next)); else localStorage.removeItem(STORE); kept = null; } catch { kept = next; }
}

// The song's lines as this device shows them, for Stage view's words: { rows: [{ line, chords, own }], key: 'Am', capo }.
export function shownRows(s) {
  const { k, c } = viewOf(s);
  return { rows: read(transpose(s.lyrics, k - c, { key: s.key })), key: keyName(moveKey(s.key, k)), capo: c };
}

/* ------------------------------- the fold ------------------------------- */
const signed = k => { const n = mod(k) > 6 ? mod(k) - 12 : mod(k); return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'; };
export function chordFold(song, sub) {
  const words = h('pre', { class: 'sg-lyrics' });
  if (!chordsIn(song.lyrics).length) { words.textContent = song.lyrics; return [words]; }
  const bar = h('div', { class: 'ch-bar', role: 'group', 'aria-label': 'Key and capo' }), note = h('p', { class: 'small muted ch-note', role: 'status' });
  const fresh = () => byId('songs', song.id) || song;
  const set = (k, c, fk) => { keep(fresh(), k, c); draw(); bar.querySelector(`[data-fk="${fk}"]`)?.focus({ preventScroll: true }); };
  function draw() {
    const s = fresh(), { k, c } = viewOf(s), name = keyName(moveKey(s.key, k)), at = name || signed(k);
    const shown = transpose(s.lyrics, k - c, { key: s.key });
    const step = (by, sign, label, fk) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, 'data-fk': fk, onclick: () => set(k + by, c, fk) }, sign);
    const capo = h('select', { id: 'ch-capo', 'data-fk': 'ch-capo', onchange: e => set(k, Number(e.target.value), 'ch-capo') },
      Array.from({ length: 10 }, (_, i) => h('option', { value: String(i), selected: i === c }, i ? String(i) : 'None')));
    bar.replaceChildren(
      h('div', { class: 'ch-f' }, h('span', { 'aria-hidden': 'true' }, 'Key'), h('div', { class: 'stepper' }, step(-1, '−', 'Key down', 'ch-down'), h('b', { class: 'ch-key', role: 'status', 'aria-label': name ? `Key ${name}` : k ? `${at} from as written` : 'As written' }, at), step(1, '+', 'Key up', 'ch-up'))),
      h('label', { class: 'ch-f' }, h('span', null, 'Capo'), capo),
      moreButton([
        { ico: '🖨', label: 'Print', sub: 'The words and chords as shown here', onclick: () => printSong(s, shown, name, c) },
        k !== 0 && { ico: '💾', label: 'Save in this key', sub: name ? `The song’s own key becomes ${name}` : 'The chords are stored as moved', onclick: () => save(k, c) },
        (k !== 0 || c > 0) && { ico: '↩️', label: 'Back to the original', sub: 'As the song is saved, with no capo', onclick: () => set(0, 0, 'ch-more') },
      ], { name: 'More for these chords', fk: 'ch-more' }));
    note.hidden = !c;
    note.textContent = !c ? '' : name ? `Play ${keyName(moveKey(s.key, k - c))} shapes. It sounds in ${name}.` : `Play these shapes with the capo on ${c}.`;
    words.textContent = shown;
    if (sub) sub.textContent = [k && (name ? `Shown in ${name}` : `Shown ${at}`), c && `Capo ${c}`].filter(Boolean).join(' · ');
  }
  // The capo stays on, so what is on the screen does not move.
  function save(k, c) {
    const s = byId('songs', song.id); if (!s) return;
    const done = patch('songs', s.id, { lyrics: transpose(s.lyrics, k, { key: s.key }), key: moveKey(s.key, k) });
    if (!done) return; // refused by the licence: nothing was stored
    keep(done, 0, c); draw();
    toast(keyName(done.key) ? `Saved in ${keyName(done.key)}` : 'Chords saved');
  }
  draw();
  return [bar, note, words];
}

function printSong(s, text, key, capo) {
  printElement(h('div', { class: 'cs-doc' }, h('h2', null, s.title || 'Untitled'),
    h('div', { class: 'cs-sub' }, [actName(s.actId), key && `Key ${key}`, capo && `Capo ${capo}`].filter(Boolean).join(' · ')),
    h('pre', { class: 'ch-doc' }, text)), '#print-root .ch-doc{white-space:pre-wrap;overflow-wrap:anywhere;font:10.5pt/1.5 ui-monospace,Menlo,Consolas,monospace;margin:14px 0 0}');
}

/* ------------------------------- for the songbook (js/songbook.js) ------------------------------- */
// chordRows(text): line by line, { line, chords, own (a line of chords) }. viewOf(song): how this device shows it, { k, c }.
// wordsOnly(text): the words with their chords and tab taken out, and the labels kept.
export { read as chordRows, viewOf };
export function wordsOnly(text) {
  const out = [];
  for (const { line, chords, own } of read(text)) {
    if (TAB.test(line)) continue;
    if (own) {
      const label = /^\s*(?:\[[^\]]*\]|[A-Za-z][\w '’.-]*:)/.exec(line);
      if (label && !chords.some(c => c.at < label[0].length)) out.push(label[0].trim());
      continue;
    }
    const kept = line.replace(/\[[^[\]]*\]|\((?:[^()]|\([^()]*\))*\)/g, (all, at) => (chords.some(c => c.at > at && c.at < at + all.length) && chordLine(all.slice(1, -1)) ? '' : all));
    if (kept === line) out.push(line.trimEnd());
    else if (kept.trim()) out.push(kept.replace(/ {2,}/g, ' ').trim());
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
