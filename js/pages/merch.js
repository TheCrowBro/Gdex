// Merch: what you take to shows and how many are left, by size for clothing (js/merch.js). Sell: tap an item (and its
// size) to record a sale at its price, which takes one off the stock; undo the last. Stock: the counts, stock that came
// in, and the count set again after a count at the table. A producer and a manager keep each act's merch apart (the act
// chips); everyone else keeps one inventory. A show's Merch box sells at that show (js/blocks/merch.js).
import { withMore, plusSteps } from '../plus.js';
import { h, empty } from '../util.js';
import { db, redraw } from '../store.js';
import { merchOn, merchByAct, sectionName } from '../roles.js';
import { inventories, currentAct, pickAct, itemsOf, openAddSheet, editItem, addStock, setStock, sellCard, undoBar, merchStock, merchSales, merchSizes, iconOf, nameOf, priceOf, money, plural, LOW } from '../merch.js';

let view = 'sell'; // 'sell' | 'stock', kept for the visit

function stockCard(item) {
  const st = merchStock(item), sizes = merchSizes(item), sold = merchSales({ itemIds: [item.id] });
  const cell = z => { const n = st.per[z] ?? 0; return h('div', { class: 'mc-count' + (n <= 0 ? ' mc-out' : n <= LOW ? ' mc-low' : '') }, h('span', null, z || 'In stock'), h('b', null, String(n))); };
  return h('div', { class: 'card mc-item mc-stock', 'data-id': item.id },
    h('div', { class: 'mc-item-top' }, h('span', { class: 'mc-ico', 'aria-hidden': 'true' }, iconOf(item)), h('strong', { class: 'mc-name' }, nameOf(item)), h('span', { class: 'mc-price' }, money(priceOf(item))),
      h('button', { type: 'button', class: 'icon-btn', id: 'mc-edit-' + item.id, 'aria-label': `Edit ${nameOf(item)}`, onclick: () => editItem(item) }, '✎')),
    h('div', { class: 'mc-counts' }, sizes.map(cell)),
    h('p', { class: 'small muted mc-sold' }, `${st.total <= 0 ? 'None left' : `${st.total} left`} · ${plural(sold.qty, 'sold', 'sold')} · ${money(sold.total)}`),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn ghost small', id: 'mc-in-' + item.id, 'aria-label': `Add stock of ${nameOf(item)}`, onclick: () => addStock(item) }, '+ Stock'),
      h('button', { type: 'button', class: 'btn ghost small', id: 'mc-set-' + item.id, 'aria-label': `Set the stock of ${nameOf(item)}`, onclick: () => setStock(item) }, 'Set stock')));
}

export const merch = {
  id: 'merch', label: 'Merch', icon: '👕',
  render(root) {
    const title = sectionName('merch', 'Merch');
    if (!merchOn()) {
      root.append(h('div', { class: 'mc-page' }, h('div', { class: 'page-head' }, h('h1', null, title)),
        empty('Merch is for the roles that sell at shows. Pick one under Settings → Your role to count your stock and sales.', h('button', { type: 'button', class: 'btn primary', id: 'mc-role', onclick: () => window.logiGo('settings') }, 'Your role'))));
      return;
    }
    const byAct = merchByAct(), act = byAct ? currentAct() : null, items = itemsOf(act), ids = items.map(m => m.id);
    const add = () => openAddSheet(act || '');
    const acts = byAct ? inventories() : [];
    const sales = merchSales({ itemIds: ids }), pieces = items.reduce((t, m) => t + Math.max(0, merchStock(m).total), 0);
    const actName = byAct && (acts.find(a => a.id === act) || {}).name;
    const tab = (id, text) => h('button', { type: 'button', role: 'tab', id: 'mc-v-' + id, 'aria-controls': 'mc-list', class: view === id ? 'on' : '', 'aria-selected': String(view === id), onclick: () => { view = id; redraw(); } }, text);
    root.append(h('div', { class: 'mc-page' },
      h('div', { class: 'page-head' }, h('h1', null, title), withMore('merch', 'More merch tools', 'mc-more', h('button', { type: 'button', class: 'btn primary', id: 'mc-add', 'aria-label': 'Add merch', onclick: add }, '+ Add'))),
      byAct && acts.length > 1 && h('div', { class: 'chips mc-acts', role: 'group', 'aria-label': 'Whose merch' },
        acts.map(a => h('button', { type: 'button', class: 'chip' + (a.id === act ? ' on' : ''), id: 'mc-act-' + (a.id || 'none'), 'aria-pressed': String(a.id === act), onclick: () => { pickAct(a.id); redraw(); } }, a.name))),
      byAct && !db.acts.length && h('p', { class: 'small muted' }, `Add your acts under ${sectionName('acts', 'Acts')} to keep each one’s merch apart.`),
      items.length > 0 && h('div', { class: 'stats mc-stats' },
        h('div', { class: 'stat' }, h('b', null, String(pieces)), h('span', null, 'in stock')),
        h('div', { class: 'stat' }, h('b', null, String(sales.qty)), h('span', null, 'sold')),
        h('div', { class: 'stat' }, h('b', null, money(sales.total)), h('span', null, 'takings'))),
      items.length > 0 && h('div', { class: 'seg mc-seg', role: 'tablist', 'aria-label': 'Sell or stock' }, tab('sell', 'Sell'), tab('stock', 'Stock')),
      items.length > 0 && view === 'sell' && undoBar({ itemIds: ids }),
      items.length
        ? h('div', { class: 'list mc-list', id: 'mc-list', role: 'tabpanel' }, items.map(m => (view === 'sell' ? sellCard(m) : stockCard(m))))
        : empty(byAct && actName && act ? `No merch for ${actName} yet. Add what they sell at shows: shirts, records, tapes. Sales take it off the stock.` : 'Keep count of the merch you take to shows: shirts by size, records, tapes, posters. Each sale takes one off the stock.',
          h('button', { type: 'button', class: 'btn primary', id: 'mc-add-empty', onclick: add }, '+ Add merch'))));
  },
  tutorial: () => [
    { title: 'Merch', text: 'Everything you sell at shows and how many are left. + Add picks from what is usually sold (T-shirts, hoodies, vinyl, tapes…) or your own.', target: ['.mc-page .page-head'] },
    ...(merchByAct() ? [{ title: 'Each act’s merch', text: 'Each act keeps its own merch, counts and sales. Tap an act to see theirs.', target: ['.mc-acts'] }] : []),
    { title: 'At a glance', text: 'How many pieces are left, how many sold, and what they took.', target: ['.mc-stats'] },
    { title: 'Sell or stock', text: 'Sell is for the table: one tap per sale. Stock is for counting: what came in, and the count set again.', target: ['.mc-seg'] },
    ...(view === 'sell' ? [
      { title: 'Sell one', text: 'Tap the size (or Sell one) as each sale is made: it counts at the item’s price and takes one off the stock. Low and sold-out sizes are marked.', target: ['.mc-sizes'] },
      { title: 'Undo', text: 'Tapped the wrong one? Undo takes the last sale back.', target: ['.mc-undo'] },
      { title: 'At a show', text: 'On a show’s page, the Merch box sells the same way and adds the sales to that night’s settlement.', target: ['.mc-list'] },
    ] : [
      { title: 'Counts', text: 'How many are left of each size. + Stock adds what came in; Set stock is for after a count at the table.', target: ['.mc-counts'] },
      { title: 'Edit', text: '✎ changes the name, the price or the sizes, or deletes the item.', target: ['.mc-stock .icon-btn'] },
    ]),
    ...plusSteps('merch', '.mc-page .page-head .more-btn'),
  ],
};
