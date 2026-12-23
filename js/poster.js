// Show poster (docs/layout.md; docs/developers.md, The next thirty, 24): a show as a picture to share, drawn on a canvas on
// this device. A booking's ⋯ More opens it. On it: the act, the day, the doors, the place and its town, who else plays, one
// line of the person's own and the ticket link with its code, when there is one. Never the fee, the street or a phone number.
// Four styles in any of a few colours, in three shapes. Every line of text is measured before it is drawn: a long name gets
// smaller, then wraps, then breaks, and never leaves its space. What was chosen stays on the booking (booking.poster); a
// picture picked from the device is only kept when the person keeps it with the show's files.
import { h, sheet, toast, parseISO, ymd, safeUrl, fmtShort } from './util.js';
import { byId, subscribe } from './store.js';
import { actName, venueOf } from './model.js';
import { saveBooking } from './show-common.js';
import { isAct, sortedRows } from './blocks/running.js';
import { colorOf } from './acts-docs.js';
import { addFiles, filesOf, fileUrl } from './files.js';
import { saveFile, fileName, printElement } from './print.js';
import { loadQR } from './qr.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Show poster', W = 1080, M = 72;
// Shape: height, what a phone's own buttons cover at the top and the bottom of a story, and how much larger it is saved.
const SHAPES = [['square', 'Square', 1080, 0, 0, 1], ['story', 'Story', 1920, 210, 230, 1], ['print', 'A4 print', 1527, 0, 0, 2]];
const STYLES = [['type', 'Big type'], ['spotlight', 'Spotlight'], ['record', 'Record'], ['playbill', 'Playbill']];
const COLORS = [['#ff4b33', 'Red'], ['#ff8a1f', 'Orange'], ['#ffc62e', 'Yellow'], ['#2fbf71', 'Green'], ['#2d7ff9', 'Blue'], ['#8b5cf6', 'Purple'], ['#ff4f93', 'Pink']];
const SURE = ['confirmed', 'advanced', 'done', 'settled'];
const str = (v, max = 200) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && ymd(parseISO(String(s))) === s;
const clock = t => (/^\d{1,2}:\d{2}$/.test(String(t || '')) ? String(t) : '');

/* ------------------------------- what it says ------------------------------- */
// What was chosen for this show. `of` is the show's own id: a copy of the booking starts afresh.
const chosen = b => { const p = b && b.poster; return p && typeof p === 'object' && p.of === b.id ? p : {}; };
// The show's ticket link (booking.ticketLink, shared with js/next-shows.js): http or https, else ''.
const asLink = v => { const u = safeUrl(str(v, 600)); try { return u && new URL(u).hostname.includes('.') ? new URL(u).href : ''; } catch { return ''; } };
export const ticketLinkOf = b => asLink(b && b.ticketLink);
// The town out of an address: its last part that is not a country or a postcode, with a state's two letters kept.
const COUNTRY = /^(uk|usa|us|u\.s\.a?\.?|united kingdom|great britain|england|scotland|wales|northern ireland|ireland|united states( of america)?|canada|australia|new zealand|germany|deutschland|france|spain|españa|italy|italia|netherlands|nederland|belgium|portugal|sweden|norway|denmark|austria|switzerland)$/i;
export function townOf(address) {
  const parts = String(address || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  let state = '';
  for (let i = parts.length - 1; i > 0; i--) {
    const p = parts[i].split(/\s+/).filter(w => !/\d/.test(w)).join(' ').trim();
    if (!p || COUNTRY.test(p)) continue;
    if (/^[A-Z]{2,3}$/.test(p) && i > 1 && !state) { state = p; continue; }
    return [p, state].filter(Boolean).join(', ');
  }
  return '';
}
const support = b => { const me = actName(b.actId).toLowerCase(); return sortedRows(b).filter(r => isAct(r) && !r.ours).map(r => str(r.act, 80).replace(/\s*\((main |tour )?support( act)?\)$/i, '')).filter(n => n && n.toLowerCase() !== me).reverse(); };
const listed = t => String(t || '').split(/[\n,]/).map(s => str(s, 80)).filter(Boolean).slice(0, 12);
function days(b) {
  if (!isDay(b.date)) return null;
  const a = parseISO(b.date), z = isDay(b.endDate) && b.endDate > b.date ? parseISO(b.endDate) : null, f = (d, o) => d.toLocaleDateString(undefined, o);
  const far = Math.abs(a - new Date()) > 300 * 864e5 ? { year: 'numeric' } : {}, two = (o) => { const x = f(a, o), y = z ? f(z, o) : x; return x === y ? x : `${x}–${y}`; };
  const long = { weekday: 'long', day: 'numeric', month: 'long', ...far }, short = { weekday: 'short', day: 'numeric', month: 'short', ...far };
  let line = f(a, long);
  if (z) try { line = new Intl.DateTimeFormat(undefined, short).formatRange(a, z); } catch { line = `${f(a, short)} – ${f(z, short)}`; }
  return { line, week: two({ weekday: z ? 'short' : 'long' }), day: z ? `${a.getDate()}–${z.getDate()}` : String(a.getDate()), month: two({ month: z || far.year ? 'short' : 'long' }) + (far.year ? ' ' + a.getFullYear() : '') };
}
function words(b) {
  const p = chosen(b), v = venueOf(b), link = ticketLinkOf(b), site = link && link.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
  return {
    act: str(actName(b.actId)) || str(b.client) || str(b.title) || 'Live music', date: days(b),
    time: clock(b.doors) ? `Doors ${clock(b.doors)}` : clock(b.setTime) ? `On stage ${clock(b.setTime)}` : '',
    venue: str(v.name), town: typeof p.town === 'string' ? str(p.town, 80) : townOf(v.address || b.address),
    acts: typeof p.acts === 'string' ? listed(p.acts) : support(b), line: str(p.line, 120), link, site: site && site.length > 34 ? site.split('/')[0] : site || '',
  };
}
const spoken = d => [d.act, d.acts.length > 0 && 'with ' + d.acts.join(', '), d.line, d.date && d.date.line, d.time, d.venue, d.town, d.link && 'a ticket code'].filter(Boolean).join(', ');

/* ------------------------------- colour ------------------------------- */
const rgb = x => { let s = String(x).slice(1); if (s.length < 6) s = [...s].slice(0, 3).map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16) || 0); };
const css = a => `#${a.map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => { const y = rgb(b); return css(rgb(a).map((n, i) => n + (y[i] - n) * t)); };
const alpha = (x, a) => `rgba(${rgb(x).join(',')},${a})`;
const light = x => { const [r, g, b] = rgb(x).map(n => (n /= 255) <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
// A colour moved toward `to` until it reads on `on`.
const reads = (x, on, to, min = 4.6) => { let t = 0, y = x; while (contrast(y, on) < min && t < 1) y = mix(x, to, t += .05); return y; };

/* ------------------------------- type ------------------------------- */
const SANS = "Inter, 'Helvetica Neue', 'Segoe UI', Roboto, system-ui, Arial, sans-serif", SERIF = "Didot, 'Bodoni 72', 'Playfair Display', Georgia, 'Noto Serif', 'Liberation Serif', 'Times New Roman', serif";
const heavy = { w: 900, fam: SANS, tight: -.03 }, bold = { w: 700, fam: SANS }, wide = { w: 700, fam: SANS, tight: .14 };
const roman = { w: 700, fam: SERIF }, italic = { w: 400, fam: SERIF, it: true };
function font(c, size, f) {
  c.font = `${f.it ? 'italic ' : ''}${f.w} ${size}px ${f.fam}`;
  if ('letterSpacing' in c) c.letterSpacing = `${((f.tight || 0) * size).toFixed(2)}px`;
}
const chars = s => (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s]);
// The lines of a text at a size, broken between words; null when a word is wider than the space, unless `cut` breaks it.
function wrap(c, text, size, f, max, cut) {
  font(c, size, f);
  const fits = t => c.measureText(t).width <= max, rows = []; let row = '';
  for (const word of text.split(' ')) {
    if (row && fits(row + ' ' + word)) { row += ' ' + word; continue; }
    if (!row && fits(word)) { row = word; continue; }
    if (row) rows.push(row);
    row = word;
    if (fits(word)) continue;
    if (!cut) return null;
    row = ''; for (const ch of chars(word)) { if (row && !fits(row + ch)) { rows.push(row); row = ''; } row += ch; }
  }
  return row ? [...rows, row] : rows;
}
const inkOf = (c, size, f, t) => { font(c, size, f); const m = c.measureText(t); return [m.actualBoundingBoxAscent || size * .75, Math.max(0, m.actualBoundingBoxDescent || 0)]; };
// The largest size at which a text fits a box: { size, rows, h, step, f }. At the least size a word may be broken, and what
// still does not fit ends in …
function fit(c, text, f, { w, h: high = 1e6, max, min = 24, lines = 1, lead = 1.08 }) {
  if (!text) return { h: 0, rows: [], f };
  const made = (size, rows) => { const step = size * lead, up = inkOf(c, size, f, rows[0])[0], down = inkOf(c, size, f, rows[rows.length - 1])[1]; return { size, rows, step, up, h: up + step * (rows.length - 1) + down, f }; };
  for (let size = max; size >= min; size -= Math.max(1, size * .03)) {
    const rows = wrap(c, text, size, f, w);
    if (!rows || rows.length > lines) continue;
    // Even lines: the narrowest space that takes no more of them.
    let best = rows;
    if (rows.length > 1) for (let k = .95; k > .4; k -= .05) { const r = wrap(c, text, size, f, w * k); if (!r || r.length > rows.length) break; best = r; }
    const m = made(size, best);
    if (m.h <= high) return m;
  }
  let rows = wrap(c, text, min, f, w, true), n = Math.min(rows.length, lines);
  while (n > 1 && made(min, rows.slice(0, n)).h > high) n--;
  if (rows.length > n) { rows = rows.slice(0, n); const last = chars(rows[n - 1]); font(c, min, f); while (last.length && c.measureText(last.join('').trimEnd() + '…').width > w) last.pop(); rows[n - 1] = last.join('').trimEnd() + '…'; }
  return { ...made(min, rows), cut: rows[rows.length - 1].endsWith('…') };
}
// The longest word of a list in two halves, with a hyphen: for a name whose one long word would make it tiny. false: too short.
function halve(list) {
  const i = list.reduce((a, t, j) => (t.length > list[a].length ? j : a), 0), all = chars(list[i]), at = Math.ceil(all.length / 2);
  if (all.length < 14) return false;
  list.splice(i, 1, all.slice(0, at).join('') + '-', all.slice(at).join('')); return true;
}
// The act's name: fit(), its longest word halved while that makes it larger.
function fitName(c, name, f, o) {
  let m = fit(c, name, f, o); const list = name.split(' ');
  for (let n = 0; n < 5 && m.size < 80 && halve(list); n++) { const k = fit(c, list.join(' '), f, o); if (m.cut || k.size > m.size * 1.15) m = k; else break; }
  return m;
}
// Draws what fit() made, its top at y. Returns the y under it.
function put(c, m, x, y, color, align = 'left') {
  if (!m.rows.length) return y;
  font(c, m.size, m.f); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic';
  m.rows.forEach((r, i) => c.fillText(r, x + (align === 'center' ? (m.f.tight || 0) * m.size / 2 : 0), y + m.up + i * m.step));
  return y + m.h;
}
// Wood type: a name in rows that each fill the width, together filling the height, taller or wider as they need.
function stack(c, name, { x, y, w, h: high }, color) {
  let list = name.toUpperCase().split(' ');
  while (list.length > 10) { let at = 0; list.forEach((t, i) => { if (i && (t + list[i - 1]).length < (list[at] + list[at + 1]).length) at = i - 1; }); list.splice(at, 2, list[at] + ' ' + list[at + 1]); }
  const gap = Math.min(26, high * .035);
  const plan = () => {
    let best = null;
    for (let cuts = 0; cuts < 2 ** (list.length - 1); cuts++) {
      const rows = ['']; list.forEach((t, i) => { if (i && cuts & (1 << (i - 1))) rows.push(''); rows[rows.length - 1] += (rows[rows.length - 1] ? ' ' : '') + t; });
      const each = rows.map(t => { font(c, 100, heavy); const m = c.measureText(t), l = m.actualBoundingBoxLeft || 0, r = m.actualBoundingBoxRight || m.width, up = m.actualBoundingBoxAscent || 72, down = Math.max(0, m.actualBoundingBoxDescent || 0); return { t, l, up, down, wide: Math.max(1, l + r) }; });
      const sizes = each.map(e => w / e.wide), sum = each.reduce((n, e, i) => n + sizes[i] * (e.up + e.down), 0), need = (high - gap * (rows.length - 1)) / sum;
      const score = Math.abs(Math.log(need / 1.25)) + .4 * Math.log(Math.max(...sizes) / Math.min(...sizes));
      if (!best || score < best.score) best = { score, each, sizes, need, low: Math.min(...each.map((e, i) => sizes[i] * e.up)) };
    }
    return best;
  };
  let p = plan();
  // One very long word would be a thin line: it is broken in two.
  for (let n = 0; n < 5 && p.low < 60 && list.length < 10 && halve(list); n++) p = plan();
  const tall = Math.min(1.6, Math.max(.8, p.need)), all = Math.min(1, p.need / tall); // all: rows made narrower only when they would be squashed
  let top = y + Math.max(0, high - gap * (p.each.length - 1) - p.each.reduce((n, e, i) => n + p.sizes[i] * (e.up + e.down) * tall * all, 0)) / 2;
  font(c, 100, heavy); c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  p.each.forEach((e, i) => { const sx = p.sizes[i] * all, sy = sx * tall; c.save(); c.translate(x + e.l * sx, top + e.up * sy); c.scale(sx, sy); c.fillText(e.t, 0, 0); c.restore(); top += (e.up + e.down) * sy + gap; });
}

/* ------------------------------- shapes ------------------------------- */
const disc = (c, x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const bar = (c, x, y, w, hgt, color) => { c.fillStyle = color; c.fillRect(x, y, w, hgt); };
// A picture filling a box, its middle kept (a little above it: faces).
function cover(c, img, x, y, w, hgt) {
  const k = Math.max(w / img.width, hgt / img.height), sw = w / k, sh = hgt / k;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) * .35, sw, sh, x, y, w, hgt);
}
const over = (c, mode, color, x, y, w, hgt) => { c.save(); c.globalCompositeOperation = mode; c.fillStyle = color; c.fillRect(x, y, w, hgt); c.restore(); };
const fade = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, color]) => g.addColorStop(at, color)); return g; };
// The ticket code on a white tile, its modules on whole pixels so it scans. Returns the tile's side.
const QR = 224;
function code(c, qr, x, y) {
  const n = qr.getModuleCount(), m = Math.max(1, Math.floor(QR / (n + 8))), off = Math.floor((QR - m * n) / 2);
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x, y, QR, QR, 14); c.fill(); c.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(Math.round(x) + off + k * m, Math.round(y) + off + r * m, m, m);
}
const cap = s => String(s || '').toUpperCase();
const joined = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');

/* ------------------------------- the four styles ------------------------------- */
// Each: draw(c, { d, H, top, foot, hue, img, qr }), top and foot being the first and last y text may use.
const DARK = '#15110f', NIGHT = '#08070c';
const DRAW = {
  // Wood type on one flat colour, as pasted on a wall. With a picture: a black and white print, the type in the colour.
  type(c, { d, H, top, foot, hue, img, qr }) {
    const ink = img ? reads(hue, '#565656', '#ffffff', 3.4) : contrast(hue, DARK) >= 4.6 ? DARK : '#ffffff', w = W - 2 * M;
    if (img) { cover(c, img, 0, 0, W, H); over(c, 'saturation', '#808080', 0, 0, W, H); over(c, 'source-over', 'rgba(10,8,10,.68)', 0, 0, W, H); } else {
      bar(c, 0, 0, W, H, hue);
      // Printed dots, growing toward the foot.
      const dot = mix(hue, ink === DARK ? '#000000' : '#ffffff', .1), pitch = 27;
      for (let r = 0, y = H * .3; y < H + pitch; y += pitch * .87, r++) for (let x = r % 2 ? pitch / 2 : 0; x < W + pitch; x += pitch) disc(c, x, y, 12.5 * ((y - H * .3) / (H * .7)) * (.55 + .45 * x / W), dot);
    }
    const side = d.date && d.time ? w * .62 : w;
    const day = fit(c, cap(d.date && d.date.line), heavyish, { w: side, max: 46, min: 26, lines: 2 }), time = fit(c, cap(d.time), heavyish, { w: w * .34, max: 46, min: 26 });
    put(c, day, M, top, ink); put(c, time, day.h ? W - M : M, top, ink, day.h ? 'right' : 'left');
    let y = top + Math.max(day.h, time.h) + 24; if (y > top + 24) { bar(c, M, y, w, 12, ink); y += 12; }
    const tw = qr ? w - QR - 36 : w;
    const venue = fit(c, cap(d.venue), heavy, { w: tw, h: 190, max: 92, min: 34, lines: 3, lead: .98 }), town = fit(c, d.town, bold, { w: tw, max: 42, min: 26 }), site = fit(c, d.site && `Tickets: ${d.site}`, bold, { w: tw, max: 34, min: 22 });
    const block = [venue, town, site].filter(m => m.h), bh = Math.max(qr ? QR : 0, block.reduce((n, m) => n + m.h, 0) + 20 * Math.max(0, block.length - 1));
    let b = foot - bh; let by = b; for (const m of block) by = put(c, m, M, by, ink) + 20;
    if (qr) code(c, qr, W - M - QR, foot - QR);
    if (bh) { b -= 36; bar(c, M, b, w, 12, ink); }
    const extra = [fit(c, d.acts.length ? `+ ${d.acts.join(' + ')}` : '', heavyish, { w, h: 150, max: 54, min: 26, lines: 3, lead: 1.15 }), fit(c, d.line, bold, { w, max: 38, min: 24, lines: 2 })].filter(m => m.h);
    let ey = b - 30 - extra.reduce((n, m) => n + m.h, 0) - 22 * Math.max(0, extra.length - 1), end = extra.length ? ey : b;
    for (const m of extra) ey = put(c, m, M, ey, ink) + 22;
    stack(c, d.act, { x: M, y: y + 36, w, h: end - 36 - y - 36 }, ink);
  },
  // A dark stage and its lights. With a picture: the picture, going dark toward the words.
  spotlight(c, { d, H, top, foot, hue, img, qr }) {
    const glow = reads(hue, '#1b1822', '#ffffff', 5.5), w = W - 2 * M, mid = W / 2;
    bar(c, 0, 0, W, H, NIGHT);
    if (img) { cover(c, img, 0, 0, W, H * .8); over(c, 'multiply', mix(hue, '#ffffff', .55), 0, 0, W, H * .8); bar(c, 0, 0, W, H, fade(c, 0, 0, 0, H, [[0, 'rgba(8,7,12,.45)'], [.22, 'rgba(8,7,12,.08)'], [.45, 'rgba(8,7,12,.62)'], [.66, 'rgba(8,7,12,.94)'], [.8, NIGHT]])); } else {
      bar(c, 0, 0, W, H, fade(c, 0, 0, 0, H, [[0, mix(hue, NIGHT, .72)], [.6, NIGHT], [1, NIGHT]]));
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const [from, to, half, a] of [[.08, .62, .15, .34], [.36, .2, .13, .26], [.64, .8, .13, .26], [.92, .38, .15, .34]]) {
        const x = W * from, end = H * .9; c.fillStyle = fade(c, x, 0, W * to, end, [[0, alpha(mix(hue, '#ffffff', .35), a * 1.6)], [.35, alpha(hue, a * .7)], [1, alpha(hue, 0)]]);
        c.beginPath(); c.moveTo(x - 12, -10); c.lineTo(x + 12, -10); c.lineTo(W * (to + half), end); c.lineTo(W * (to - half), end); c.fill();
      }
      for (const x of [.08, .36, .64, .92]) { const g = c.createRadialGradient(W * x, 0, 0, W * x, 0, 130); g.addColorStop(0, alpha(mix(hue, '#ffffff', .7), .95)); g.addColorStop(.25, alpha(hue, .5)); g.addColorStop(1, alpha(hue, 0)); c.fillStyle = g; c.fillRect(W * x - 130, 0, 260, 130); }
      c.restore();
    }
    // The foot: the day, the place and the code side by side.
    const dw = d.date ? 250 : 0, tw = w - (dw ? dw + 40 : 0) - (qr ? QR + 40 : 0), dx = M + dw / 2, tx = dw ? M + dw + 40 : M;
    const date = d.date ? [fit(c, cap(d.date.week), wide, { w: dw, max: 30, min: 18 }), fit(c, d.date.day, heavy, { w: dw, max: 128, min: 40 }), fit(c, cap(d.date.month), wide, { w: dw, max: 30, min: 18 })] : [];
    const place = [fit(c, d.venue, heavy, { w: tw, h: 150, max: 58, min: 30, lines: 3, lead: 1.04 }), fit(c, d.town, bold, { w: tw, max: 34, min: 22 }), fit(c, d.time, bold, { w: tw, max: 34, min: 22 }), fit(c, d.site && `Tickets: ${d.site}`, bold, { w: tw, max: 28, min: 18 })];
    const tall = (list, gap) => { const l = list.filter(m => m.h); return l.reduce((n, m) => n + m.h, 0) + gap * Math.max(0, l.length - 1); };
    const fh = Math.max(tall(date, 20), tall(place, 18), qr ? QR : 0), fy = foot - fh, column = (list, gap, x, align, colors) => { let y = fy + (fh - tall(list, gap)) / 2; list.forEach((m, i) => { if (m.h) y = put(c, m, x, y, colors[i], align) + gap; }); };
    const soft = '#cfc9d8';
    column(date, 20, dx, 'center', [glow, '#ffffff', glow]);
    column(place, 18, tx, 'left', ['#ffffff', soft, glow, soft]);
    if (dw && tall(place, 18)) bar(c, M + dw + 18, fy, 3, fh, alpha(glow, .7));
    if (qr) code(c, qr, W - M - QR, fy + (fh - QR) / 2);
    const extra = [fit(c, d.acts.length ? `with ${joined(d.acts)}` : '', bold, { w, h: 150, max: 48, min: 26, lines: 3, lead: 1.2 }), fit(c, cap(d.line), wide, { w, max: 30, min: 18, lines: 2, lead: 1.35 })];
    let y = fy - (fh ? 64 : 0) - tall(extra, 26); const under = y; for (const [i, m] of extra.entries()) if (m.h) y = put(c, m, mid, y, i ? glow : '#ffffff', 'center') + 26;
    const room = under - 44 - top, name = fitName(c, cap(d.act), heavy, { w, h: img ? Math.min(room, H * .36) : room, max: 360, min: 44, lines: 5, lead: .96 });
    const ny = img ? under - 44 - name.h : top + (room - name.h) * (H > 1200 ? .56 : .6);
    c.save(); c.shadowColor = hue; c.shadowBlur = 70; put(c, name, mid, ny, '#ffffff', 'center'); c.shadowBlur = 24; put(c, name, mid, ny, '#ffffff', 'center'); c.restore();
  },
  // A record on paper, words set on a grid under it. With a picture: a picture disc.
  record(c, { d, H, top, foot, hue, img, qr }) {
    const paper = '#f3eee3', ink = '#16130f', w = W - 2 * M, deep = reads(hue, paper, '#000000', 4.6);
    bar(c, 0, 0, W, H, paper);
    const tw = qr ? w - QR - 40 : w, cw = (tw - 32) / 2;
    const cell = (label, m, x, y) => { bar(c, x, y, m.w, 5, ink); const l = fit(c, label, bold, { w: m.w, max: 26, min: 18 }); y = put(c, l, x, y + 22, deep) + 16; for (const t of m.text) if (t.h) y = put(c, t, x, y, ink) + 12; };
    const cells = [
      d.date && ['When', [fit(c, d.date.line, heavyish, { w: cw, h: 120, max: 44, min: 26, lines: 3, lead: 1.1 }), fit(c, d.time, bold, { w: cw, max: 34, min: 22 })]],
      (d.venue || d.town) && ['Where', [fit(c, d.venue, heavyish, { w: cw, h: 120, max: 44, min: 24, lines: 3, lead: 1.1 }), fit(c, d.town, bold, { w: cw, max: 34, min: 22 })]],
    ].filter(Boolean);
    const sum = l => l.filter(m => m.h).reduce((n, m) => n + m.h + 12, 0), site = fit(c, d.site && `Tickets: ${d.site}`, bold, { w: tw, max: 30, min: 20 });
    const grid = cells.length ? 66 + Math.max(...cells.map(x => sum(x[1]))) : 0, fh = Math.max(grid + (site.h ? site.h + 18 : 0), qr ? QR : 0), fy = foot - fh;
    cells.forEach(([label, text], i) => cell(label, { w: cw, text }, M + i * (cw + 32), fy)); put(c, site, M, foot - site.h, ink);
    if (qr) code(c, qr, W - M - QR, fy);
    const extra = [fit(c, d.acts.length ? `with ${joined(d.acts)}` : '', bold, { w, h: 140, max: 46, min: 26, lines: 3, lead: 1.18 }), fit(c, d.line, bold, { w, max: 34, min: 22, lines: 2 })].filter(m => m.h);
    let y = fy - 48 - extra.reduce((n, m) => n + m.h, 0) - 20 * Math.max(0, extra.length - 1); const under = extra.length ? y - 34 : fy - 48;
    for (const [i, m] of extra.entries()) y = put(c, m, M, y, i || !d.acts.length ? deep : ink) + 20;
    const name = fitName(c, d.act, heavy, { w, h: Math.min(under - top - 200, H * .42), max: 300, min: 44, lines: 5, lead: .95 }), ny = under - name.h;
    put(c, name, M - name.size * .04, ny, ink);
    // The record takes what is left above, running off the top and the side.
    const room = ny - 44, r = Math.min(W * .56, Math.max(260, room * .72)), x = W - r * .78, cy = room - r;
    if (img) { c.save(); c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.clip(); cover(c, img, x - r, Math.max(0, cy - r), Math.min(W, x + r) - x + r, cy + r - Math.max(0, cy - r)); c.restore(); } else { disc(c, x, cy, r, '#0f0d10'); c.save(); c.beginPath(); c.arc(x, cy, r, 0, Math.PI * 2); c.clip(); for (const a of [-.62, 2.52]) { c.beginPath(); c.moveTo(x, cy); c.arc(x, cy, r, a - .17, a + .17); c.fillStyle = 'rgba(255,255,255,.09)'; c.fill(); } c.restore(); }
    c.lineWidth = 1.6; for (let k = r * .44, i = 0; k < r - 8; k += r * .021, i++) { c.strokeStyle = img ? 'rgba(255,255,255,.13)' : i % 7 === 6 ? '#000000' : 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(x, cy, k, 0, Math.PI * 2); c.stroke(); }
    if (!img) { disc(c, x, cy, r * .38, hue); c.strokeStyle = alpha(DARK, .35); c.lineWidth = 3; c.beginPath(); c.arc(x, cy, r * .33, 0, Math.PI * 2); c.stroke(); }
    if (!img) disc(c, x, cy, r * .035, paper); // never a hole in somebody’s face
  },
  // An old theatre bill: a frame, serifs, everything on the middle line. With a picture: it
  // stands in an arch, or faintly behind the words where there is no room for one.
  playbill(c, { d, H, top, foot, hue, img, qr }) {
    const paper = '#faf3e2', ink = '#201813', deep = reads(hue, paper, '#1a0d06', 4.8), mid = W / 2, w = W - 2 * M - 70;
    bar(c, 0, 0, W, H, paper);
    const box = (n, lw) => { c.lineWidth = lw; c.strokeStyle = deep; const k = 34, x = n, y = n, X = W - n, Y = H - n; c.beginPath(); c.moveTo(x + k, y); c.lineTo(X - k, y); c.arc(X, y, k, Math.PI, Math.PI / 2, true); c.lineTo(X, Y - k); c.arc(X, Y, k, -Math.PI / 2, Math.PI, true); c.lineTo(x + k, Y); c.arc(x, Y, k, 0, -Math.PI / 2, true); c.lineTo(x, y + k); c.arc(x, y, k, Math.PI / 2, 0, true); c.closePath(); };
    box(48, 3);
    if (!img) { c.save(); c.clip(); c.translate(mid, H * .44); c.fillStyle = alpha(hue, .17); for (let i = 0; i < 28; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, H, i * Math.PI / 14, (i + .5) * Math.PI / 14); c.fill(); } c.restore(); const g = c.createRadialGradient(mid, H * .44, 60, mid, H * .44, W * .52); g.addColorStop(0, paper); g.addColorStop(.45, alpha(paper, .8)); g.addColorStop(1, alpha(paper, 0)); c.fillStyle = g; c.fillRect(60, 60, W - 120, H - 120); }
    box(30, 9); c.stroke(); box(48, 3); c.stroke();
    top += 36; foot -= 36;
    const rule = { h: 18, draw: y => { const l = 170; y += 9; bar(c, mid - l, y - 1.5, l - 26, 3, deep); bar(c, mid + 26, y - 1.5, l - 26, 3, deep); c.save(); c.translate(mid, y); c.rotate(Math.PI / 4); bar(c, -8, -8, 16, 16, deep); c.restore(); } };
    const tall = H > 1200, row = qr && !tall; // row: on a square the code stands beside the day and the place, not under them
    // Everything on the bill at one size of type (z: 1, or less until it fits), the name taking what the rest leaves.
    const bill = z => {
      const text = (t, f, { h: high = 1e6, max, min, fn = fit, ...o }, color, tw = w, x = mid) => { const m = fn(c, t, f, { w: tw, h: high * z, max: max * z, min: min * z, ...o }); return m.h ? { h: m.h, cut: m.cut, draw: y => put(c, m, x, y, color, 'center') } : null; };
      const tw = row ? w - QR - 36 : w, tx = row ? mid - w / 2 + tw / 2 : mid, gap = 22 * z;
      const head = text(d.line || 'Live in concert', italic, { max: 42, min: 26, lines: 2, lead: 1.2 }, deep);
      const acts = d.acts.length ? [text('with', italic, { max: 34, min: 34 }, deep), text(joined(d.acts), roman, { h: 150, max: tall ? 54 : 46, min: 26, lines: 3, lead: 1.18 }, ink)] : [];
      const facts = [text(d.date && d.date.line, roman, { max: tall ? 64 : 52, min: 28, lines: 2, lead: 1.1 }, deep, tw, tx), text(d.venue, roman, { h: 130, max: tall ? 54 : 44, min: 26, lines: 3, lead: 1.12 }, ink, tw, tx), text(d.town, roman, { max: 36, min: 22 }, ink, tw, tx), text(d.time, italic, { max: 38, min: 26 }, ink, tw, tx), !row && qr && { h: QR, draw: y => code(c, qr, mid - QR / 2, y) }, text(d.site && `Tickets: ${d.site}`, italic, { max: 30, min: 20 }, ink, tw, tx)].filter(Boolean);
      const sum = (l, g) => l.reduce((n, m) => n + m.h, 0) + g * Math.max(0, l.length - 1), side = Math.max(QR, sum(facts, 14 * z));
      const last = row ? [{ h: side, draw: y => { code(c, qr, mid + w / 2 - QR, y + (side - QR) / 2); y += (side - sum(facts, 14 * z)) / 2; for (const m of facts) { m.draw(y); y += m.h + 14 * z; } } }] : facts;
      const rest = [head, rule, ...acts, ...(last.length ? [rule] : []), ...last], free = foot - top - sum(rest, gap) - gap;
      const name = text(cap(d.act), roman, { h: free * (img ? tall ? .5 : .45 : .94) / z, max: tall ? 210 : 170, min: 40, lines: 5, lead: 1.02, fn: fitName }, ink);
      return { rest, name, gap, spare: free - name.h };
    };
    let z = 1, b = bill(1); while ((b.spare < 0 || b.name.cut) && z > .45) b = bill(z -= .07);
    const ah = img ? Math.min(b.spare - b.gap, tall ? 900 : 480) : 0, aw = Math.min(w, ah * (tall ? .86 : 1.7));
    const arch = ah > 170 && { h: ah, draw: y => { const x = mid - aw / 2, r = Math.min(aw / 2, ah * .5), way = () => { c.beginPath(); c.moveTo(x, y + ah); c.lineTo(x, y + r); c.ellipse(mid, y + r, aw / 2, r, 0, Math.PI, 0); c.lineTo(x + aw, y + ah); c.closePath(); }; c.save(); way(); c.clip(); cover(c, img, x, y, aw, ah); over(c, 'saturation', '#808080', x, y, aw, ah); over(c, 'multiply', mix(deep, '#ffffff', .72), x, y, aw, ah); c.restore(); way(); c.strokeStyle = deep; c.lineWidth = 5; c.stroke(); } };
    if (img && !arch) { c.save(); box(48, 3); c.clip(); cover(c, img, 48, 48, W - 96, H - 96); over(c, 'saturation', '#808080', 0, 0, W, H); over(c, 'source-over', alpha(paper, .84), 0, 0, W, H); c.restore(); box(48, 3); c.stroke(); }
    const [head, line, ...under] = b.rest, all = [arch, head, line, b.name, ...under].filter(Boolean), spare = foot - top - all.reduce((a, m) => a + m.h, 0), g = Math.min(tall ? 64 : 40, spare / Math.max(1, all.length - 1));
    let y = top + (spare - g * (all.length - 1)) / 2; for (const m of all) { m.draw(y); y += m.h + g; }
  },
};
const heavyish = { w: 800, fam: SANS, tight: -.01 };

// The poster on a canvas. scale: 1 is 1080 across.
export function drawPoster({ d, style, hue, shape, img = null, qr = null }, scale) {
  const [, , H, over_, under, big] = SHAPES.find(s => s[0] === shape) || SHAPES[0], k = scale || big;
  const cv = h('canvas', { width: Math.round(W * k), height: Math.round(H * k) }), c = cv.getContext('2d');
  c.scale(k, k); c.imageSmoothingQuality = 'high';
  (DRAW[style] || DRAW.type)(c, { d, H, top: Math.max(M, over_), foot: H - Math.max(M, under), hue, img, qr });
  return cv;
}

/* ------------------------------- the sheet ------------------------------- */
// A picture made ready to draw: turned the right way up, and at most 2200 px, so a phone keeps up.
async function readPicture(src) {
  const img = new Image(); img.src = src; await img.decode();
  const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight)); if (!(img.naturalWidth > 0)) throw new Error('empty picture');
  const cv = h('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); return cv;
}
async function codeFor(link) {
  if (!link) return null;
  try { const make = await loadQR(), qr = make(0, link.length > 120 ? 'L' : 'M'); qr.addData(link, 'Byte'); qr.make(); return qr.getModuleCount() + 8 <= QR / 2 ? qr : null; } catch (e) { console.warn(e); return null; }
}
export function openPoster(booking) {
  const id = booking && booking.id, now = () => byId('bookings', id); if (!now()) return;
  const own = colorOf(byId('acts', now().actId)).slice(0, 7), mine = own.length === 7 ? [[own.toLowerCase(), 'The act’s colour']] : [], was = chosen(now());
  const st = { style: STYLES.some(s => s[0] === was.style) ? was.style : 'type', hue: /^#[0-9a-f]{6}$/i.test(was.hue || '') ? was.hue : own.length === 7 ? own.toLowerCase() : COLORS[0][0], shape: 'square', pic: str(was.pic) };
  // The act's own colour first, in place of one much like it.
  const colors = [...mine, ...COLORS.filter(c => !mine.length || Math.hypot(...rgb(c[0]).map((n, i) => n - rgb(own)[i])) > 60)];
  let img = null, file = null, qr = null, qrOf = '', open = true, turn = 0;
  if (!colors.some(c => c[0].toLowerCase() === st.hue.toLowerCase())) st.hue = colors[0][0];

  // What was chosen, on the booking: only when something changed, and never on a show deleted meanwhile.
  const keep = (more = {}) => { const b = now(); if (!b) return; const cur = chosen(b), next = { ...cur, of: id, style: st.style, hue: st.hue, pic: st.pic, ...more }; if (Object.keys(next).some(k => (next[k] ?? '') !== (cur[k] ?? '')) && (touched || Object.keys(more).length)) saveBooking(id, x => { x.poster = next; }); };
  let touched = false;
  const shot = h('div', { class: 'ps-shot' }), warn = h('p', { class: 'ps-warn', role: 'status' }), pics = h('div', { class: 'ps-pics' });
  const paint = async () => {
    const b = now(), me = ++turn; if (!b || !open) return;
    const d = words(b); if (d.link !== qrOf) { const made = await codeFor(d.link); if (me !== turn) return; qr = made; qrOf = d.link; }
    const look = { d, style: st.style, hue: st.hue, shape: st.shape, img, qr };
    const cv = drawPoster(look, 1); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `Poster: ${spoken(d)}`); cv.dataset.shape = st.shape; shot.replaceChildren(cv);
    styles.querySelectorAll('button').forEach(el => { const on = el.dataset.style === st.style; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); el.firstChild.replaceWith(Object.assign(drawPoster({ ...look, style: el.dataset.style, shape: 'square' }, .2), { ariaHidden: 'true' })); });
    hues.querySelectorAll('button').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.hue === st.hue)));
    shapes.querySelectorAll('button').forEach(el => { const on = el.dataset.shape === st.shape; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); });
    print.hidden = st.shape !== 'print';
    warn.textContent = SURE.includes(b.status) ? '' : 'This show isn’t confirmed yet.'; warn.hidden = !warn.textContent;
  };
  const pick = (k, v) => { st[k] = v; if (k !== 'shape') touched = true; paint(); };
  const styles = h('div', { class: 'ps-styles', role: 'group', 'aria-label': 'Style' }, STYLES.map(([k, name]) => h('button', { type: 'button', 'data-style': k, onclick: () => pick('style', k) }, h('canvas', { width: 1, height: 1 }), h('span', null, name))));
  const hues = h('div', { class: 'ps-hues', role: 'group', 'aria-label': 'Colour' }, colors.map(([x, name]) => h('button', { type: 'button', 'data-hue': x, 'aria-label': name, title: name, style: `--ps:${x}`, onclick: () => pick('hue', x) })));
  const shapes = h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Shape' }, SHAPES.map(([k, name]) => h('button', { type: 'button', 'data-shape': k, onclick: () => pick('shape', k) }, name)));

  // The picture: one from this device, one already with the show's files, or none.
  const load = async (src, then) => { try { const got = await readPicture(src); if (!open) return; img = got; then && then(); drawPics(); paint(); } catch (e) { console.warn(e); toast('That picture couldn’t be opened. Try a JPEG or PNG.'); } };
  const attached = () => filesOf('booking', id).filter(f => /^image\//.test(String(f.type)));
  const use = async f => { const url = await fileUrl(f.id); if (!url) return toast('That picture isn’t on this device yet.'); await load(url, () => { file = null; st.pic = f.id; touched = true; }); };
  const input = h('input', { type: 'file', id: 'ps-file', accept: 'image/*', hidden: true, tabindex: '-1', onchange: async () => { const f = input.files[0]; input.value = ''; if (!f) return; const url = URL.createObjectURL(f); await load(url, () => { file = f; st.pic = ''; touched = true; }); URL.revokeObjectURL(url); } });
  function drawPics() {
    const list = attached().filter(f => f.id !== st.pic), held = pics.contains(document.activeElement) && document.activeElement.id;
    pics.replaceChildren(...[
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'ps-pick', onclick: () => input.click() }, img ? 'Change picture' : 'Choose a picture'),
        img && h('button', { type: 'button', class: 'btn ghost small', id: 'ps-none', onclick: () => { img = null; file = null; st.pic = ''; touched = true; drawPics(); paint(); } }, 'Remove'),
        file && h('button', { type: 'button', class: 'btn ghost small', id: 'ps-keep', onclick: async e => { e.currentTarget.disabled = true; const [rec] = await addFiles('booking', id, [file], { noun: 'picture' }); if (rec) { file = null; st.pic = rec.id; keep(); } drawPics(); } }, 'Keep with this show')),
      list.length > 0 && h('div', { class: 'ps-from', role: 'group', 'aria-label': 'From this show’s files' }, h('span', { class: 'small muted' }, 'From this show’s files'), list.map(f => h('button', { type: 'button', class: 'chip', onclick: () => use(f) }, f.name || 'Picture'))),
      file && h('p', { class: 'small muted' }, 'Only on this poster, unless you keep it with the show.'),
    ].filter(Boolean));
    if (held) (pics.querySelector('#' + held) || pics.querySelector('#ps-pick'))?.focus({ preventScroll: true });
  }
  // The words. What is typed shows on the poster as it is typed, and is kept when the box is left.
  let wait = 0;
  const field = (key, label, value, { hint, area, write, ...o } = {}) => {
    const el = h(area ? 'textarea' : 'input', { id: 'ps-' + key, value, rows: area ? 2 : null, type: area ? null : 'text', autocomplete: 'off', ...o, oninput: () => { clearTimeout(wait); wait = setTimeout(save, 350); }, onchange: () => { clearTimeout(wait); save(); } });
    const save = () => (write ? write(el.value) : keep({ [key]: el.value.trim() })), box = h('div', { class: 'field' }, h('label', { for: el.id }, label), el, hint && h('small', { class: 'muted' }, hint)); return box;
  };
  const start = words(now());
  const fold = h('details', { class: 'twirl ps-more' }, h('summary', null, h('span', { class: 'twirl-name' }, 'Words and picture', h('span', { class: 'twirl-sub' }, 'Other acts, ticket link, background'))),
    h('div', { class: 'twirl-body' }, pics, input,
      field('acts', 'Also playing', start.acts.join('\n'), { area: true, hint: 'One per line. The running order fills this in.' }),
      field('town', 'Town', start.town), field('line', 'Your own line', start.line, { maxLength: 120, placeholder: 'Album launch, 18+…' }),
      field('link', 'Ticket link', ticketLinkOf(now()), { write: v => { const u = asLink(v), b = now(); if (b && u !== str(b.ticketLink, 600)) saveBooking(id, x => { x.ticketLink = u; }); }, inputMode: 'url', placeholder: 'https://', hint: 'Adds a code to scan.' })));

  const named = () => { const b = now(); return fileName(`${words(b).act} ${fmtShort(b.date)} poster`, 'png'); };
  const picture = async () => { const b = now(), d = words(b); const cv = drawPoster({ d, style: st.style, hue: st.hue, shape: st.shape, img, qr: d.link === qrOf ? qr : await codeFor(d.link) }); return new Promise((res, rej) => cv.toBlob(x => (x ? res(x) : rej(new Error('no picture'))), 'image/png')); };
  const busy = (el, fn) => async () => { if (!now()) return toast('This show was deleted.'); el().disabled = true; try { keep(); await fn(); } catch (e) { console.warn(e); toast('The picture could not be made on this device.'); } el().disabled = false; };
  // A phone's share sheet takes files; elsewhere saving is the one way, and the main button.
  const canShare = (() => { try { return !!(matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] })); } catch { return false; } })();
  const share = canShare && h('button', { type: 'button', class: 'btn primary', id: 'ps-share', onclick: busy(() => share, async () => { await saveFile(await picture(), named(), 'image/png'); }) }, 'Share');
  const save = h('button', { type: 'button', class: 'btn ' + (canShare ? 'ghost' : 'primary'), id: 'ps-save', onclick: busy(() => save, async () => {
    const url = URL.createObjectURL(await picture()), a = h('a', { href: url, download: named() }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); toast('Picture saved.');
  }) }, 'Save picture');
  const print = h('button', { type: 'button', class: 'btn ghost', id: 'ps-print', hidden: true, onclick: busy(() => print, async () => {
    const url = URL.createObjectURL(await picture()), pic = h('img', { src: url, alt: '' }); await pic.decode();
    printElement(pic, '@page{margin:0}#print-root img{display:block;width:100vw;height:99vh;object-fit:contain}'); setTimeout(() => URL.revokeObjectURL(url), 95000);
  }) }, 'Print');

  const body = h('div', { class: 'ps' }, warn, shot, shapes, styles, hues, fold, h('div', { class: 'form-actions' }, print, save, share));
  drawPics(); paint();
  let off = () => {};
  const s = sheet(TITLE, body, { onClose: () => { open = false; off(); clearTimeout(wait); keep(); } });
  off = subscribe(() => { if (!now()) return s.close(); if (st.pic && !byId('files', st.pic)) { st.pic = ''; img = null; } drawPics(); paint(); });
  const first = st.pic && attached().find(f => f.id === st.pic); if (first) use(first).then(() => { touched = false; }); else st.pic = '';
}
sheetTutorial(TITLE, [
  { title: 'Your poster', text: 'The act, day, doors and place come from the booking. It never shows the fee.', target: ['.ps-shot'] },
  { title: 'The look', text: 'Pick a shape, a style and a colour. Square suits a post, Story fills a phone, and A4 is for the wall.', target: ['.ps .seg', '.ps-styles'] },
  { title: 'Words and picture', text: 'Add the other acts, a line of your own, a ticket link that becomes a code, and a picture behind it all.', target: ['.ps-more'] },
]);
