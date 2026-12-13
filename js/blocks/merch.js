// Merch at this show: sell from the act's merch (a producer's or a manager's) or from everything (anyone else), one tap
// a sale at the item's price; the sales carry the show's id, so they come off the stock on the Merch page and count in
// this show's settlement (model.js settle). Left off for a role without merch (js/roles.js blockShown).
import { h } from '../util.js';
import { db } from '../store.js';
import { merchByAct, sectionName } from '../roles.js';
import { itemsOf, pickAct, sellCard, undoBar, merchSales, salesLines, money, plural } from '../merch.js';

const itemsFor = b => (merchByAct() ? itemsOf(db.acts.some(a => a.id === b.actId) ? b.actId : '') : itemsOf(null));
const summaryOf = b => { const s = merchSales({ bookingId: b.id }); return s.qty ? `${s.qty} sold · ${money(s.total)}` : 'No sales yet'; };

export default {
  id: 'merch', title: 'Merch', icon: '👕', order: 58, kinds: ['show'],
  summary: summaryOf,
  render(b) {
    const items = itemsFor(b), sales = merchSales({ bookingId: b.id });
    const open = () => { if (merchByAct()) pickAct(db.acts.some(a => a.id === b.actId) ? b.actId : ''); window.logiGo('merch'); };
    const toPage = h('button', { type: 'button', class: 'btn ghost small', id: 'mcb-page', onclick: open }, `${sectionName('merch', 'Merch')} →`);
    if (!items.length) {
      return h('div', { class: 'mc-block' }, h('p', { class: 'small muted' }, merchByAct() && b.actId ? 'No merch for this act yet. Add what they sell on the Merch page, then sell it here on the night.' : 'No merch yet. Add what you sell on the Merch page, then sell it here on the night.'),
        h('div', { class: 'actions' }, toPage));
    }
    return h('div', { class: 'mc-block' },
      h('p', { class: 'small muted' }, 'Tap as each sale is made: it comes off the stock and counts in this show’s settlement.'),
      undoBar({ bookingId: b.id, p: 'mcb' }),
      h('div', { class: 'list mc-list' }, items.map(m => sellCard(m, { p: 'mcb', bookingId: b.id }))),
      h('div', { class: 'mc-show-sales', role: 'status' },
        h('h4', null, 'Sold at this show'),
        sales.qty ? h('div', { class: 'mc-lines' }, salesLines(sales).map(([what, n, t]) => h('div', { class: 'mc-line' }, h('span', null, `${what} × ${n}`), h('b', null, money(t)))),
          h('div', { class: 'mc-line mc-total' }, h('span', null, plural(sales.qty, 'sold', 'sold')), h('b', null, money(sales.total))))
          : h('p', { class: 'small muted' }, 'No sales yet.')),
      h('div', { class: 'actions' }, toPage));
  },
  tutorial: [
    { title: 'Merch at this show', text: 'Tap the size (or Sell one) as each sale is made. It comes off the stock and counts in this show’s settlement.', target: ['#blk-merch .mc-sizes', '#blk-merch'] },
    { title: 'Sold tonight', text: 'What sold at this show and what it took. Undo takes the last sale back.', target: ['#blk-merch .mc-show-sales', '#blk-merch'] },
  ],
};
