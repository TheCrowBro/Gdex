// Tip jar (My card and Merch → ⋯ More; docs/layout.md): the person's own payment link as a QR code, to show full screen on
// the stage, print as a card for the table or save as a picture. The link is one of the Pay buttons' (js/money-pay.js) or
// one typed here, https only, and its site is always written under the code. Kept in db.billing.tip { url, line, from }:
// from is the Pay button it follows, read afresh each time so a changed payment name never leaves an old address on the
// code. Nothing is sent anywhere: the phone that scans it opens the link.
import { h, sheet, toast, safeUrl } from './util.js';
import { db, update, subscribe } from './store.js';
import { roleId } from './roles.js';
import { payButtons } from './money-pay.js';
import { loadQR, qrSvg } from './qr.js';
import { openForm } from './form.js';
import { moreButton } from './more-menu.js';
import { printElement, saveFile, fileName } from './print.js';
import { redrawIn } from './blocks/budget.js';
import { sheetTutorial } from './tour.js';
import { openBig } from './pages/card.js';

const TITLE = 'Tip jar', LINK_MAX = 300, LINE_MAX = 60;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const txt = v => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim();
const nameNow = () => txt(obj(db.profile).business) || txt(obj(db.profile).name);

/* ------------------------------- the link ------------------------------- */
// A link that may go on the code: { url, site }, or null. site: what is written under it (the page too when it is short).
export function linkOf(typed) {
  const t = String(typeof typed === 'string' ? typed : '').trim(), s = safeUrl(t);
  if (!/^https:\/\//i.test(s) || /\s/.test(s)) return null;
  let u; try { u = new URL(s); } catch { return null; }
  if (u.username || u.password || !/[^.]\.[^.]/.test(u.hostname) || u.href.length > LINK_MAX) return null;
  const host = u.host.replace(/^www\./, ''), all = host + u.pathname.replace(/\/+$/, '');
  return { url: u.href, site: (!u.search || u.search === '?txn=pay') && all.length <= 34 ? all : host };
}
// The Pay buttons' links, with no amount (own: false leaves out a payment page that needs one): [{ id, label, url, site }].
const choices = () => {
  const b = obj(db.billing), pay = Object.fromEntries(Object.entries(b).filter(([, v]) => typeof v === 'string'));
  return payButtons(pay, { own: false }).map(p => ({ id: p.id, label: p.id === 'link' ? 'Payment page' : p.label.replace('Pay with ', ''), ...linkOf(p.href) })).filter(c => c.url);
};
const saved = () => obj(obj(db.billing).tip);
function current() {
  const t = saved(), list = choices(), own = !t.from && linkOf(t.url);
  const l = own || list.find(c => c.id === t.from) || list[0];
  return l ? { url: l.url, site: l.site, from: own ? '' : l.id } : null;
}
const lineNow = () => (typeof saved().line === 'string' ? txt(saved().line).slice(0, LINE_MAX) : `Tips keep ${roleId() === 'solo' ? 'me' : 'us'} on the road`);

function editLink() {
  const list = choices(), now = current();
  openForm({
    title: 'Tip jar link',
    fields: [
      list.length > 0 && { key: 'from', label: 'Link', type: 'select', options: [...list.map(c => [c.id, `${c.label} (${c.site})`]), ['', 'Another link']] },
      { key: 'url', label: 'Payment link', type: 'url', placeholder: 'https://…', hint: 'The page where people can pay you. It must start with https://.' },
      { key: 'line', label: 'Short line', placeholder: 'Tips keep us on the road' },
    ].filter(Boolean),
    values: { from: now ? now.from : '', url: typeof saved().url === 'string' ? saved().url : '', line: lineNow() },
    onReady(form) {
      const from = form.querySelector('[data-key=from]'), url = form.querySelector('[data-key=url]');
      form.querySelector('[data-key=line]').maxLength = LINE_MAX;
      const check = () => {
        const typed = !from || !from.value;
        url.closest('.field').hidden = !typed;
        url.setCustomValidity(!typed || !url.value.trim() || linkOf(url.value) ? '' : 'Enter a full link that starts with https://');
      };
      url.addEventListener('input', check); if (from) from.addEventListener('change', check);
      check();
    },
    onSave(v) {
      const l = linkOf(v.url), tip = { url: l ? l.url : '', line: txt(v.line).slice(0, LINE_MAX), ...(v.from ? { from: v.from } : {}) };
      update(d => { d.billing = { ...obj(d.billing), tip, updatedAt: Date.now() }; });
    },
  });
}

/* ------------------------------- on paper ------------------------------- */
// Each size: the paper, the card and the code on it (mm). Four fit an A4 page and a US Letter one.
const SIZES = { a5: { page: '148mm 210mm;margin:0', w: 148, hgt: 209, qr: 112, n: 1 }, a6: { page: '105mm 148mm;margin:0', w: 105, hgt: 147, qr: 78, n: 1 }, four: { page: 'auto;margin:8mm', w: 95, hgt: 127, qr: 66, n: 4 } };
const printCss = z => {
  const pt = k => `${(z.w * k).toFixed(2)}mm`, P = '#print-root ';
  return `@page{size:${z.page}}body.print-doc{margin:0!important;padding:0!important;min-height:0!important}
${P}.tj-print{display:flex;flex-wrap:wrap;width:${z.n > 1 ? z.w * 2 : z.w}mm;margin:0 auto}
${P}.tj-paper{box-sizing:border-box;width:${z.w}mm;height:${z.hgt}mm;padding:${pt(.05)};overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${pt(.03)};text-align:center;border:1px dashed #bbb;break-inside:avoid;color:#111;background:#fff}
${P}.tj-paper p{margin:0;max-width:100%;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;flex:none}
${P}.tj-paper .tj-p-name{font-weight:800;font-size:${pt(.075)};line-height:1.15}${P}.tj-paper .tj-p-line{font-weight:600;font-size:${pt(.052)};line-height:1.25}${P}.tj-paper .tj-p-site{font-size:${pt(.036)};line-height:1.3;color:#333}
${P}.tj-p-qr{width:${z.qr}mm;height:${z.qr}mm;flex:none}${P}.tj-p-qr svg{display:block;width:100%;height:100%}`;
};
function printCard() {
  openForm({
    title: 'Print a table card', saveLabel: 'Print', values: { size: 'a5' },
    fields: [{ key: 'size', label: 'Size', type: 'select', options: [['a5', 'A5, one card'], ['a6', 'A6, one card'], ['four', 'Four small cards to a page']], hint: 'On larger paper, cut along the dashed edge.' }],
    async onSave({ size }) {
      const l = current(), z = SIZES[size] || SIZES.a5; if (!l) return;
      try {
        const svg = await qrSvg(l.url, { level: 'M' }), name = nameNow(), line = lineNow();
        const one = () => h('div', { class: 'tj-paper' }, name && h('p', { class: 'tj-p-name' }, name), h('div', { class: 'tj-p-qr', html: svg }), line && h('p', { class: 'tj-p-line' }, line), h('p', { class: 'tj-p-site' }, l.site));
        printElement(h('div', { class: 'tj-print' }, Array.from({ length: z.n }, one)), printCss(z));
      } catch (e) { console.warn(e); toast('The card could not be made. Try again.'); }
    },
  });
}

/* ------------------------------- the picture ------------------------------- */
async function drawPicture(l) {
  const make = await loadQR(), qr = make(0, 'M'); qr.addData(l.url, 'Byte'); qr.make(); // an address from URL() is plain ASCII
  const W = 1080, H = 1350, cv = h('canvas', { width: W, height: H }), c = cv.getContext('2d'), font = getComputedStyle(document.body).fontFamily, wide = W - 140;
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  // Text in the middle, made smaller down to `least`, then cut with an ellipsis.
  const put = (text, y, size, weight, color, least) => {
    let t = text; const face = () => { c.font = `${weight} ${size}px ${font}`; }; face();
    while (size > least && c.measureText(t).width > wide) { size -= 2; face(); }
    if (c.measureText(t).width > wide) { const all = [...t]; while (all.length && c.measureText(all.join('').trimEnd() + '…').width > wide) all.pop(); t = all.join('').trimEnd() + '…'; }
    c.fillStyle = color; c.textAlign = 'center'; c.fillText(t, W / 2, y);
  };
  const name = nameNow(), line = lineNow(), n = qr.getModuleCount(), cell = Math.floor(900 / (n + 4)), side = n * cell, x = Math.round((W - side) / 2), top = 190 + Math.round((900 - side) / 2);
  if (name) put(name, 130, 76, 800, '#111', 40);
  c.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(x + k * cell, top + r * cell, cell, cell);
  if (line) put(line, 1190, 56, 700, '#111', 30);
  put(l.site, 1275, 38, 500, '#333', 26);
  return cv;
}
async function savePicture() {
  const l = current(); if (!l) return;
  try {
    const cv = await drawPicture(l), blob = await new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('no picture'))), 'image/png'));
    if (await saveFile(blob, fileName(['Tip jar', nameNow()].filter(Boolean).join(' - '), 'png'), 'image/png') && !matchMedia('(pointer: coarse)').matches) toast('Picture saved.');
  } catch (e) { console.warn(e); toast('The picture could not be made on this device.'); }
}

/* ------------------------------- the sheet ------------------------------- */
const altOf = l => `QR code: opens ${l.site}`;
function showBig() {
  const l = current(); if (!l) return;
  openBig({ text: l.url, title: `${TITLE}, full screen`, alt: altOf(l), name: nameNow(), lines: [lineNow(), l.site].filter(Boolean) });
}
export function openTipJar() {
  const box = h('div', { class: 'stack tj' });
  let off = () => {}, made = { url: '', svg: '' };
  const code = l => {
    const el = h('div', { class: 'qr', role: 'img', 'aria-label': altOf(l) }), put = svg => el.replaceChildren(h('div', { class: 'cd-qr-svg', html: svg }));
    if (made.url === l.url) put(made.svg);
    else qrSvg(l.url, { level: 'M' }).then(svg => { made = { url: l.url, svg }; put(svg); }, () => { el.removeAttribute('role'); el.removeAttribute('aria-label'); el.textContent = 'The code could not be made. Close this and try again.'; });
    return el;
  };
  const draw = () => {
    const l = current(), name = nameNow(), line = lineNow();
    if (!l) return box.replaceChildren(h('div', { class: 'empty' }, h('p', null, 'People scan a code with their phone and tip you on your own payment page.'), h('button', { type: 'button', class: 'btn primary', id: 'tj-add', 'data-fk': 'tj-main', onclick: editLink }, 'Add your link')));
    box.replaceChildren(
      h('div', { class: 'card tj-card' }, h('strong', { class: name ? 'tj-name' : 'small muted' }, name || 'Add your name in Settings → Your details'), code(l), line && h('p', null, line), h('p', { class: 'small muted tj-site' }, l.site)),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'tj-big', 'data-fk': 'tj-main', 'aria-haspopup': 'dialog', onclick: showBig }, '⛶ Show full screen'),
        moreButton([
          { ico: '✎', label: 'Edit', sub: 'The link and the short line', id: 'tj-edit', onclick: editLink },
          { ico: '🖨', label: 'Print a table card', sub: 'A5, A6 or four to a page', id: 'tj-print', onclick: printCard },
          { ico: '⤓', label: 'Save picture', sub: 'For a poster, a screen or a post', id: 'tj-save', onclick: savePicture },
        ], { name: 'More tip jar tools', fk: 'tj-more' })));
  };
  draw();
  sheet(TITLE, box, { onClose: () => off() });
  off = subscribe(() => redrawIn(box, draw));
}
sheetTutorial(TITLE, () => (current() ? [
  { title: 'Your code', text: 'A phone camera that sees it opens your payment page. The site it opens is written under it.', target: ['.tj-card'] },
  { title: 'Show full screen', text: 'The code as big as it fits, with your name. The screen stays on until you close it.', target: ['#tj-big'] },
  { title: 'Under More', text: 'Edit changes the link and the short line. Print a table card and Save picture put the code on paper or in a post.', target: ['.tj .more-btn'] },
] : [{ title: TITLE, text: 'Add the link of your payment page and it becomes a code to show or print. Payment details from Settings are offered here too.', target: ['#tj-add'] }]));
