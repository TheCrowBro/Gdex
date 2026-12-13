// Merch (owner list 27 Nov, item 1): the merch a role takes to shows, how many of each are left, and the sales made at
// the table. "Sales should subtract from the existing quantity in stock"; "If it's a producer or manager there should be
// separate inventories per band they manage"; "Let users fill in the information themselves and give prices. Plus have
// preset lists of items generally sold at shows"; "Yes to the shirt sizes" (S to XXL); "Sales should just be the price of
// the item" (no cash or card, no discounts).
//
// Records (js/store.js): db.merch, the items ({ id, actId (a producer's or a manager's, the act it is for), name, preset,
// price, sizes }), and db.merchlog, an add-only ledger ({ id, itemId, size, qty, kind: 'in' | 'sale', bookingId, price,
// at }). Stock is worked out from the ledger (model.js merchStock), never stored, so a sale on two devices at once is
// two entries that Google Drive's merge keeps both of. "Set stock" writes a correcting stock-in. The ledger only grows
// (about 190 bytes a sale); Undo takes the last sale out again. Every write goes through the store (the licence's gate).
// The Merch page (js/pages/merch.js) and a show's Merch box (js/blocks/merch.js) share what is drawn here.
import { h, sheet, toast, announce, uid } from './util.js';
import { db, update, upsert, remove, byId } from './store.js';
import { merchStock, merchSales, merchSizes, MERCH_SIZES, fmtMoney, currency } from './model.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';
import { merchByAct, sectionName } from './roles.js';

// What is usually sold at shows: tapped in the Add sheet as "Add <name>". Clothing comes in sizes.
export const PRESETS = [
  { id: 'tshirt', name: 'T-shirt', icon: '👕', sizes: true },
  { id: 'hoodie', name: 'Hoodie', icon: '🧥', sizes: true },
  { id: 'longsleeve', name: 'Long-sleeve top', icon: '👚', sizes: true },
  { id: 'tote', name: 'Tote bag', icon: '👜' },
  { id: 'vinyl', name: 'Vinyl LP', icon: '💿' },
  { id: 'cd', name: 'CD', icon: '📀' },
  { id: 'cassette', name: 'Cassette', icon: '📼' },
  { id: 'poster', name: 'Poster', icon: '🖼️' },
  { id: 'sticker', name: 'Sticker', icon: '🏷️' },
  { id: 'badge', name: 'Badge or pin', icon: '📌' },
  { id: 'cap', name: 'Cap or beanie', icon: '🧢' },
  { id: 'patch', name: 'Patch', icon: '🧵' },
  { id: 'photo', name: 'Signed photo', icon: '✍️' },
  { id: 'download', name: 'Download card', icon: '🎟️' },
];
export const OWN_TITLE = 'Add your own';
export const EDIT_TITLE = 'Edit merch item'; // Backline's gear form is "Edit item"
export const PICK_TITLE = 'Add merch';
export const IN_TITLE = 'Add stock';
export const SET_TITLE = 'Set stock';
export const LOW = 3; // this many left, or fewer, is low
const presetOf = id => PRESETS.find(p => p.id === id) || null;
export const iconOf = item => (presetOf(item && item.preset) || { icon: '🛍️' }).icon;
const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? 0 : Number(v));
const whole = v => Math.max(0, Math.round(num(v)));
export const priceOf = item => Math.max(0, num(item && item.price));
export const nameOf = item => String((item && item.name) || '').trim() || 'Item';
// "T-shirt (M)", or "Vinyl LP".
export const label = (item, size) => (size ? `${nameOf(item)} (${size})` : nameOf(item));
export const money = n => fmtMoney(Math.round(num(n) * 100) / 100, currency());
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ------------------------------- whose inventory ------------------------------- */
// A producer or a manager keeps one inventory per act (the act picked on the page, or the show's act); everyone else one
// for everything. The act picked stays for the visit, and a show's "Open Merch" picks its act.
let picked = null;
export const pickAct = id => { picked = id || ''; };
const actIds = () => new Set(db.acts.map(a => a.id));
const actOfItem = m => (m.actId && actIds().has(m.actId) ? m.actId : '');
// The acts to choose from: every act (A to Z), and "No act" while an item is in none.
export function inventories() {
  const acts = [...db.acts].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' })).map(a => ({ id: a.id, name: a.name || 'Unnamed act' }));
  if (db.merch.some(m => !actOfItem(m)) || !acts.length) acts.push({ id: '', name: 'No act' });
  return acts;
}
// The act whose inventory is shown ('' for none): the one picked while it is still there, else the first with merch.
export function currentAct() {
  const list = inventories();
  if (picked != null && list.some(x => x.id === picked)) return picked;
  const withMerch = list.find(x => db.merch.some(m => actOfItem(m) === x.id));
  return (withMerch || list[0] || { id: '' }).id;
}
// The items of an inventory, A to Z: the act's (by act), or every item.
export const itemsOf = (actId = merchByAct() ? currentAct() : null) => db.merch.filter(m => actId == null || actOfItem(m) === actId)
  .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }));

/* ------------------------------- writes ------------------------------- */
const entry = (fields) => ({ id: uid(), at: Date.now(), ...fields });
// Write ledger entries in one change. Returns false when the licence refused it.
function log(entries) {
  if (!entries.length) return true;
  const now = Date.now();
  return update(d => { for (const e of entries) d.merchlog.push({ ...e, createdAt: now, updatedAt: now }); });
}
// One sold, at the item's price now (and at a show, with its booking).
export function sell(item, size = '', bookingId = '') {
  const left = merchStock(item).per[size] ?? 0;
  const e = entry({ itemId: item.id, ...(size ? { size } : {}), qty: 1, kind: 'sale', price: priceOf(item), ...(bookingId ? { bookingId } : {}) });
  if (!log([e])) return null;
  const what = label(item, size);
  toast(left <= 0 ? `Sold: ${what}, ${money(priceOf(item))}. The count was already at none: set the stock again.` : `Sold: ${what}, ${money(priceOf(item))}`);
  announce(`Sold ${what}. ${leftText(left - 1)}.`);
  return e;
}
// The latest sale, of these items or at this show, or null.
export function lastSale({ itemIds, bookingId } = {}) {
  const ids = itemIds ? new Set(itemIds) : null;
  let best = null;
  for (const e of db.merchlog) if (e && e.kind === 'sale' && (!bookingId || e.bookingId === bookingId) && (!ids || ids.has(e.itemId)) && (!best || num(e.at) >= num(best.at))) best = e;
  return best;
}
export function undoSale(e) {
  const item = byId('merch', e.itemId);
  if (!remove('merchlog', e.id)) return false;
  toast(`Sale taken back: ${label(item, e.size)}`);
  return true;
}

/* ------------------------------- forms ------------------------------- */
const sizeKey = z => 'stock_' + (z || 'one');
// The item's form: a preset's (its name filled in), your own, or an edit.
function itemForm({ title, item = {}, actId = '', isNew }) {
  const byAct = merchByAct(), acts = byAct ? inventories().filter(a => a.id) : [];
  const fields = [
    { key: 'name', label: 'Name', required: true, placeholder: 'e.g. Tour T-shirt 2026' },
    { key: 'price', label: `Price (${currency()})`, type: 'number', min: 0, step: 'any', required: true, placeholder: 'e.g. 20', hint: 'What one sells for. Every sale counts at this price.' },
    { key: 'sizes', label: 'Sizes', type: 'checks', options: [{ value: 'sizes', label: 'Counted by size: S, M, L, XL, XXL' }] },
    ...(byAct && acts.length ? [{ key: 'actId', label: `For which ${sectionName('acts', 'Acts') === 'Artists' ? 'artist' : 'act'}`, type: 'select', options: [['', 'No act'], ...acts.map(a => [a.id, a.name])], hint: 'Each act keeps its own merch and its own counts.' }] : []),
    ...(isNew ? [
      { key: sizeKey(''), label: 'How many you have', type: 'number', min: 0, step: 1, placeholder: '0' },
      ...MERCH_SIZES.map(z => ({ key: sizeKey(z), label: `How many in ${z}`, type: 'number', min: 0, step: 1, placeholder: '0' })),
    ] : []),
  ];
  openForm({
    title, fields, saveLabel: isNew ? 'Add' : 'Save',
    values: { name: item.name || '', price: item.price ?? '', sizes: item.sizes ? ['sizes'] : [], actId: item.actId ?? actId },
    onReady: form => {
      if (!isNew) return;
      const box = form.querySelector('label[for$="-sizes"]')?.parentElement.querySelector('input[type=checkbox]');
      const fieldOf = z => form.querySelector(`[data-key="${sizeKey(z)}"]`)?.closest('.field');
      const sync = () => { const on = !!(box && box.checked); fieldOf('').hidden = on; MERCH_SIZES.forEach(z => { fieldOf(z).hidden = !on; }); };
      if (box) box.addEventListener('change', sync);
      sync();
    },
    onSave: v => {
      const sizes = (v.sizes || []).includes('sizes');
      const rec = { ...item, name: String(v.name || '').trim() || 'Item', price: Math.max(0, num(v.price)), sizes };
      if (byAct) rec.actId = acts.some(a => a.id === v.actId) ? v.actId : ''; else if (isNew) delete rec.actId;
      if (isNew) {
        const id = uid(), now = Date.now();
        const ins = (sizes ? MERCH_SIZES : ['']).map(z => [z, whole(v[sizeKey(z)])]).filter(([, n]) => n > 0).map(([z, n]) => entry({ itemId: id, ...(z ? { size: z } : {}), qty: n, kind: 'in' }));
        const ok = update(d => { d.merch.push({ ...rec, id, createdAt: now, updatedAt: now }); for (const e of ins) d.merchlog.push({ ...e, createdAt: now, updatedAt: now }); });
        if (ok) { if (byAct) pickAct(rec.actId); toast(`${rec.name} added`); }
        return;
      }
      if (upsert('merch', rec)) toast(`${rec.name} saved`);
    },
    onDelete: isNew ? null : () => { if (remove('merch', item.id)) toast(`${nameOf(item)} deleted`); },
    confirmDelete: () => `Delete ${nameOf(item)}? Its stock count and every sale recorded for it go too, so shows no longer count them.`,
  });
}
export const editItem = item => itemForm({ title: EDIT_TITLE, item, isNew: false });
// The Add sheet: "Add your own", then what is usually sold at shows.
export function openAddSheet(actId = '') {
  const go = (title, item) => { s.close(); setTimeout(() => itemForm({ title, item, actId, isNew: true }), 0); };
  const row = (id, icon, text, sub, onclick) => h('button', { type: 'button', class: 'mc-pick', id, onclick }, h('span', { class: 'mc-pick-ico', 'aria-hidden': 'true' }, icon), h('span', { class: 'mc-pick-txt' }, h('b', null, text), sub && h('small', { class: 'muted' }, sub)));
  const body = h('div', { class: 'mc-add' },
    h('p', { class: 'small muted' }, 'Pick what you sell, then give it a price and say how many you have. Clothing is counted by size.'),
    h('div', { class: 'mc-picks' },
      row('mc-own', '✏️', OWN_TITLE, 'Name it yourself', () => go(OWN_TITLE, {})),
      PRESETS.map(p => row('mc-p-' + p.id, p.icon, 'Add ' + p.name, p.sizes ? 'S to XXL' : '', () => go('Add ' + p.name, { name: p.name, preset: p.id, sizes: !!p.sizes })))));
  const s = sheet(PICK_TITLE, body);
}
// Stock that came in (added to what is there), or the count as it is now (Set stock: a correcting stock-in).
function stockForm(item, set) {
  const sizes = merchSizes(item), now = merchStock(item).per;
  openForm({
    title: set ? SET_TITLE : IN_TITLE, saveLabel: set ? 'Set' : 'Add',
    fields: sizes.map(z => ({ key: sizeKey(z), label: set ? (z ? `${z}: how many there are now` : 'How many there are now') : (z ? `${z}: how many came in` : 'How many came in'), type: 'number', min: 0, step: 1, placeholder: '0' })),
    values: set ? Object.fromEntries(sizes.map(z => [sizeKey(z), Math.max(0, now[z] || 0)])) : {},
    onSave: v => {
      const list = sizes.map(z => [z, set ? (v[sizeKey(z)] === '' ? null : whole(v[sizeKey(z)]) - (now[z] || 0)) : whole(v[sizeKey(z)])]).filter(([, n]) => n);
      if (!list.length) { toast(set ? 'The count is as it was' : 'Nothing added'); return; }
      if (log(list.map(([z, n]) => entry({ itemId: item.id, ...(z ? { size: z } : {}), qty: n, kind: 'in' })))) toast(set ? `Stock set: ${nameOf(item)}` : `Stock added: ${nameOf(item)}`);
    },
  });
}
export const addStock = item => stockForm(item, false);
export const setStock = item => stockForm(item, true);

/* ------------------------------- drawn on the page and on a show ------------------------------- */
const leftText = n => (n <= 0 ? 'none left' : `${n} left`);
const tone = n => (n <= 0 ? ' mc-out' : n <= LOW ? ' mc-low' : '');
// An item to sell from: a button per size (or one), each saying how many are left. p: the id prefix ('mc' on the page,
// 'mcb' in a show's box), bookingId: the show the sales are for.
export function sellCard(item, { p = 'mc', bookingId = '' } = {}) {
  const st = merchStock(item), price = money(priceOf(item));
  const btn = z => {
    const n = st.per[z] ?? 0;
    return h('button', { type: 'button', class: 'btn mc-sell' + tone(n), id: `${p}-sell-${item.id}-${z || 'one'}`, 'aria-label': `Sell one ${label(item, z)} at ${price}, ${leftText(n)}`, onclick: () => sell(item, z, bookingId) },
      h('b', null, z || 'Sell one'), h('small', null, leftText(n)));
  };
  return h('div', { class: 'card mc-item' + tone(st.total), 'data-id': item.id },
    h('div', { class: 'mc-item-top' }, h('span', { class: 'mc-ico', 'aria-hidden': 'true' }, iconOf(item)), h('strong', { class: 'mc-name' }, nameOf(item)), h('span', { class: 'mc-price' }, price)),
    h('div', { class: 'mc-sizes' }, merchSizes(item).map(btn)));
}
// "Last sale: T-shirt (M) · $20  [Undo]" for these items or this show, or nothing.
export function undoBar({ itemIds, bookingId, p = 'mc' } = {}) {
  const e = lastSale({ itemIds, bookingId });
  if (!e) return null;
  const item = byId('merch', e.itemId);
  return h('div', { class: 'mc-undo', role: 'status' }, h('span', null, 'Last sale: ', h('b', null, label(item, e.size)), ` · ${money(e.price)}`),
    h('button', { type: 'button', class: 'btn ghost small', id: `${p}-undo`, 'aria-label': `Undo the last sale: ${label(item, e.size)}`, onclick: () => undoSale(e) }, '↶ Undo'));
}
// What sold, line by line: [label, qty, total].
export const salesLines = sales => sales.lines.map(l => [label(byId('merch', l.itemId), l.size), l.qty, l.total]);
export { merchStock, merchSales, merchSizes };

/* ------------------------------- walkthroughs ------------------------------- */
const FORM_STEPS = (isNew) => [
  { title: 'Name and price', text: 'What it is and what one sells for. Every sale counts at this price; change it here and the sales already made keep theirs.', target: ['.sheet [data-key=name]', '.sheet [data-key=price]'] },
  { title: 'Sizes', text: 'Tick it for clothing: the count, the sales and the stock are kept for S, M, L, XL and XXL apart.', target: ['.sheet label[for$="-sizes"]'] },
  ...(merchByAct() ? [{ title: 'For which act', text: 'A producer and a manager keep each act’s merch apart: pick whose this is.', target: ['.sheet [data-key=actId]'] }] : []),
  ...(isNew ? [{ title: 'How many you have', text: 'What you have now. More can come in later: Stock on the Merch page.', target: ['.sheet [data-key^=stock_]:not([hidden])', '.sheet .form-actions'] }] : [{ title: 'Delete', text: 'Deletes the item with its count and its sales.', target: ['.sheet .form-actions .btn.danger'] }]),
];
sheetTutorial(PICK_TITLE, [
  { title: 'Your own', text: 'Anything not on the list: name it and give it a price.', target: ['#mc-own'] },
  { title: 'Usually sold at shows', text: 'T-shirts, hoodies, records, tapes and the rest. Tap one to add it with its name filled in.', target: ['.mc-picks .mc-pick:nth-child(2)'] },
]);
sheetTutorial(OWN_TITLE, () => FORM_STEPS(true));
for (const p of PRESETS) sheetTutorial('Add ' + p.name, () => FORM_STEPS(true));
sheetTutorial(EDIT_TITLE, () => FORM_STEPS(false));
sheetTutorial(IN_TITLE, [{ title: 'Stock that came in', text: 'How many came in, by size for clothing. It is added to what is there.', target: ['.sheet [data-key^=stock_]'] }]);
sheetTutorial(SET_TITLE, [{ title: 'Count it again', text: 'After a count at the table, type what is really there: the stock becomes that, and the sales stay as they were.', target: ['.sheet [data-key^=stock_]'] }]);
