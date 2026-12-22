// Gear photos (docs/layout.md; docs/developers.md, The thirty): the Photos fold on an item's sheet, the small picture on its
// card, the theft report under the sheet's More, and the photos an inventory can carry. A photo is a file of its own with
// of 'gear' (js/files.js); deleting the item deletes its photos (js/store.js).
import { h, nodes, sheet, toast, todayISO, fmtLong } from './util.js';
import { db, byId, subscribe, qtyOf, unitValue, totalValue } from './store.js';
import { fmtMoney } from './model.js';
import { gateWork } from './licence-state.js';
import { filesOf, fileStrip, fileUrl } from './files.js';
import { printElement, docPage, saveFile, fileName } from './print.js';
import { sheetTutorial } from './tour.js';

const REPORT = 'Theft report', ICON = 96, INVENTORY = 700, FULL = 1200; // the long (an icon: the short) side in pixels
const text = v => String(v ?? '').trim();
const nameOf = g => text(g.name) || 'Unnamed item';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const photosOf = gearId => filesOf('gear', gearId).filter(f => f.type !== 'application/pdf');

// A photo made smaller, as a data: address (a saved page carries it with it); null while its file is not on this device.
async function picture(id, side, square = false) {
  const url = await fileUrl(id).catch(() => null); if (!url) return null;
  try {
    const img = new Image(); img.src = url; await img.decode();
    const w = img.naturalWidth, t = img.naturalHeight, cut = Math.min(w, t), k = Math.min(1, side / (square ? cut : Math.max(w, t)));
    const c = h('canvas', { width: Math.max(1, Math.round((square ? cut : w) * k)), height: Math.max(1, Math.round((square ? cut : t) * k)) }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    if (square) g.drawImage(img, (w - cut) / 2, (t - cut) / 2, cut, cut, 0, 0, c.width, c.height); else g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } catch { return null; }
}

/* ------------------------------- the card's picture ------------------------------- */
// Its first photo in a box of a fixed size, read only once the card comes near the screen and kept for the visit, so typing
// in the search does not make it blink. null with no photo: the card is then as it always was.
const icons = new Map(); // file id → its small picture
const near = typeof IntersectionObserver !== 'function' ? null : new IntersectionObserver(list => list.forEach(e => {
  if (!e.isIntersecting && e.target.isConnected) return;
  near.unobserve(e.target);
  if (e.isIntersecting) fill(e.target);
}), { rootMargin: '200px' });
const show = (box, src) => box.replaceChildren(h('img', { src, alt: '' }));
async function fill(box) {
  const id = box.dataset.photo, src = icons.get(id) || await picture(id, ICON, true);
  if (src) { icons.set(id, src); show(box, src); }
}
export function cardPhoto(gearId) {
  const f = photosOf(gearId)[0]; if (!f) return null;
  const box = h('span', { class: 'gp-pic', 'aria-hidden': 'true', 'data-photo': f.id });
  if (icons.has(f.id)) show(box, icons.get(f.id)); else if (near) near.observe(box); else fill(box);
  return box;
}

/* ------------------------------- the fold on an item's sheet ------------------------------- */
// photoFold(gearId) → a function that draws the fold again, for the sheet's own redraw: it stays open, and the focus stays in it.
export function photoFold(gearId) {
  let el = null, open = false;
  return () => {
    const a = document.activeElement, key = el && el.contains(a) ? a.dataset.fk || a.id || '-' : '', n = photosOf(gearId).length;
    const body = h('div', { class: 'twirl-body' });
    const strip = () => body.replaceChildren(fileStrip('gear', gearId, { key: 'gp', noun: 'photo', pdf: false, label: 'Photos', empty: 'Take the whole item, its serial number and any marks.' }));
    el = h('details', { class: 'twirl gp-fold', open, ontoggle: e => { if (e.currentTarget.open === open) return; open = e.currentTarget.open; if (open) strip(); } },
      h('summary', { 'data-fk': 'gp-fold' }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '📷'),
        h('span', null, h('span', { class: 'twirl-name' }, n ? `Photos (${n})` : 'Photos'), !n && h('span', { class: 'twirl-sub' }, 'None yet'))),
      body);
    if (open) strip();
    const now = el;
    if (key) queueMicrotask(() => { if (now.isConnected) ([...now.querySelectorAll('[data-fk], [id]')].find(e => (e.dataset.fk || e.id) === key) || now.querySelector('#gp-photo-btn') || now.querySelector('summary')).focus({ preventScroll: true }); });
    return el;
  };
}

/* ------------------------------- photos on a document ------------------------------- */
// The pictures of these items, by file id, added to `have` ('' for one that is not on this device).
export async function loadPhotos(items, side = INVENTORY, have = new Map()) {
  for (const g of items) for (const f of photosOf(g.id)) if (!have.get(f.id)) have.set(f.id, await picture(f.id, side) || '');
  return have;
}
function pictures(g, pics) {
  const list = photosOf(g.id).filter(f => pics.has(f.id)), there = list.filter(f => pics.get(f.id)), missing = list.length - there.length;
  return [there.length > 0 && h('div', { class: 'gp-doc' + (there.length === 1 ? ' one' : '') }, there.map((f, i) => h('img', { src: pics.get(f.id), alt: `${nameOf(g)}, photo ${i + 1}` }))),
    missing > 0 && h('p', { class: 'cs-pre' }, `${plural(missing, 'photo')} not on this device yet.`)];
}
// The inventory's photos, after its table: one part per item that has any, under the number it has in the list.
export const inventoryPhotos = (items, pics) => items.map((g, i) => photosOf(g.id).some(f => pics.has(f.id)) &&
  h('section', { class: 'cs-sec gp-item' }, h('h4', null, `${i + 1}. ${[nameOf(g), text(g.serial) && 'S/N ' + text(g.serial)].filter(Boolean).join(' · ')}`), pictures(g, pics)));
export const PHOTO_CSS = '#print-root .gp-doc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:6px 0}#print-root .gp-doc img{display:block;width:100%;max-height:90mm;object-fit:contain;object-position:left top}#print-root .gp-report .gp-doc{grid-template-columns:repeat(2,minmax(0,1fr))}#print-root .gp-doc.one{grid-template-columns:minmax(0,1fr)!important}#print-root .gp-item .gp-doc.one img{max-height:60mm}#print-root .gp-blank{min-height:26px;border-bottom:1px solid #999}#print-root .cs-sec.gp-item h4{font-size:13px;letter-spacing:0;text-transform:none}';
const PAGE_CSS = PHOTO_CSS.replace(/#print-root /g, '');
// Printed only once every picture on it can be drawn.
export async function printWithPhotos(doc, css) {
  await Promise.all([...doc.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  printElement(doc, css);
}

/* ------------------------------- the theft report ------------------------------- */
function reportDoc(g, pics) {
  const p = db.profile, owner = byId('people', g.owner), n = qtyOf(g), each = unitValue(g), today = fmtLong(todayISO());
  const line = (label, value) => value && h('div', { class: 'cs-kv' }, h('span', null, label), h('b', null, value));
  const blank = label => h('div', { class: 'cs-kv' }, h('span', null, label), h('div', { class: 'gp-blank' }));
  const who = owner ? [text(owner.name) || 'Unnamed', owner.phone, owner.email] : [p.business || p.name || 'The band', p.business && p.name, p.phone, p.email];
  return h('div', { class: 'cs-doc gp-report' },
    h('div', { class: 'cs-head' }, h('div', null, h('div', { class: 'cs-kicker' }, 'THEFT REPORT'), h('div', { class: 'cs-brand' }, p.business || p.name || 'Tourbook')), h('div', { class: 'cs-when' }, h('b', null, today))),
    h('h2', null, nameOf(g) + (n > 1 ? ` ×${n}` : '')),
    line('Make', text(g.make)), line('Model', text(g.model)), line('Serial number', text(g.serial) || 'Not recorded'),
    line('Value', each > 0 ? (n > 1 ? `${fmtMoney(each)} each · ${fmtMoney(totalValue(g))} in all` : fmtMoney(each)) : 'Not recorded'),
    line('Owner', who.map(text).filter(Boolean).join(' · ')),
    h('section', { class: 'cs-sec' }, h('h4', null, 'To fill in'), blank('Taken on'), blank('Taken from'), blank('Police reference')),
    photosOf(g.id).some(f => pics.has(f.id)) && h('section', { class: 'cs-sec' }, h('h4', null, 'Photos'), pictures(g, pics)));
}
export const openTheftReport = gearId => gateWork(() => reportSheet(gearId));
function reportSheet(gearId) {
  if (!byId('gear', gearId)) return;
  const pics = new Map(), body = h('div', { class: 'stack bl-inv-sheet' }); let off = () => {}, run = 0;
  const s = sheet(REPORT, body, { onClose: () => { run = -1; off(); } });
  const draw = busy => {
    const g = byId('gear', gearId), a = document.activeElement, key = a && body.contains(a) ? a.id : '';
    const lacks = [!text(g.serial) && 'serial number', !photosOf(gearId).length && 'photos'].filter(Boolean), title = `Theft report ${nameOf(g)} ${todayISO()}`;
    body.replaceChildren(...nodes(
      h('p', { class: 'muted small', role: 'status' }, busy ? 'Adding the photos…' : lacks.length ? `Better with ${lacks.join(' and ')}: add ${lacks.length > 1 || lacks[0] === 'photos' ? 'them' : 'it'} to the item first.` : 'For the police and your insurer.'),
      h('div', { class: 'actions gp-actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'gp-print', disabled: busy, onclick: () => printWithPhotos(reportDoc(g, pics), PHOTO_CSS) }, '🖨 Print'),
        h('button', { type: 'button', class: 'btn ghost', id: 'gp-html', disabled: busy, onclick: async () => { if (await saveFile(docPage(title, reportDoc(g, pics), PAGE_CSS), fileName(title, 'html'), 'text/html')) toast('Theft report saved'); } }, '⤓ Web page')),
      h('div', { class: 'cs-paper gp-paper', role: 'region', 'aria-label': 'Theft report preview', tabindex: '0' }, reportDoc(g, pics))));
    if (key) document.getElementById(key)?.focus({ preventScroll: true });
  };
  const load = async () => {
    const mine = ++run, g = byId('gear', gearId); if (!g) return s.close(); // the item was deleted meanwhile
    const wait = photosOf(gearId).some(f => !pics.get(f.id));
    draw(wait);
    if (wait) { await loadPhotos([g], FULL, pics); if (mine === run) draw(false); }
  };
  off = subscribe(load);
  load();
}
sheetTutorial(REPORT, [
  { title: 'Theft report', text: 'The item’s details and photos on one page, with lines to fill in by hand.', target: ['.gp-paper'] },
  { title: 'Print or save', text: 'Print it, or save a web page to email.', target: ['.gp-actions'] },
]);
