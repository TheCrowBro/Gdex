// Merch report (item 20 of the thirty; js/merch-report.js): Merch → ⋯ More → Merch report. The takings of a period first,
// what sells best, the average per show and per head, sizes, then what to reorder with a number for each and Copy the
// list. The same sums as the Merch page, one act's inventory for a manager, nothing written, a backup edited by hand,
// and 320 px with extra-large text.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Merch report"]';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
const shot = (page, n) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/i20-${n}.png` }) : null);
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const Y = new Date().getFullYear(), sh = page.locator(S), flat = async l => (await l.innerText()).replace(/\s+/g, ' ');
  const openIt = async () => { await moreTool(page, 'Merch report'); await page.waitForSelector(S); await sleep(150); };
  const seg = async id => { await sh.locator('#mr-' + id).click(); await sleep(150); };

  /* ---------------- where it is ---------------- */
  for (const r of ['all', 'producer', 'manager', 'band', 'solo', 'scout']) { await role(page, r); await go(page, 'merch'); ok(`${r}: Merch report is under Merch’s More, once`, (await moreNames(page)).join() === (r === 'scout' ? 'Merch report' : 'Merch report,Tip jar')); }
  await role(page, 'all'); await go(page, 'merch');

  /* ---------------- nothing sold yet ---------------- */
  await openIt();
  ok('no sales yet: one sentence, one button, and nothing else', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.sheet-body button').count()) === 1 && !(await sh.locator('.mr-sizes, .seg, h3').count()), await flat(sh));
  await sh.locator('.btn.primary').click(); await sleep(300);
  ok('…which goes back to Sell', !(await sh.count()) && (await page.locator('#mc-v-sell.on').count()) === 1);

  /* ---------------- sales ----------------
     Last 30 days: s-past (226 through the door) 6 tees M + 2 L ($160) and 5 LP ($125); s-g2 (no count) 4 LP ($100); at the
     table, no show, 1 tote ($12): 18 pieces, $397. 400 days ago or more: 10 LP at $20. */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => {
    const now = Date.now(), add = (id, itemId, size, qty, price, bookingId, days = 1) => d.merchlog.push({ id, itemId, ...(size ? { size } : {}), qty, kind: 'sale', price, ...(bookingId ? { bookingId } : {}), at: now - days * 864e5 });
    d.bookings.push({ id: 's-g2', kind: 'show', status: 'done', title: 'Second night', date: '2020-02-02', people: [] });
    add('a1', 's-tee', 'M', 6, 20, 's-past'); add('a2', 's-tee', 'L', 2, 20, 's-past'); add('a3', 's-lp', '', 5, 25, 's-past');
    add('a4', 's-lp', '', 4, 25, 's-g2'); add('a5', 's-tote', '', 1, 12, ''); add('a6', 's-lp', '', 10, 20, 's-gone', 800);
    d.merchlog.push({ id: 'in2', itemId: 's-lp', qty: 10, kind: 'in', at: now }); // 6 LP left, 9 sold in 30 days
  })));
  const before = await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify([s.db.merch, s.db.merchlog, s.db.bookings])));
  await openIt();
  const head = await flat(sh.locator('.mr-head'));
  ok('the takings come first, for 30 days', /^\$397 taken in the last 30 days/.test(head), head);
  ok('pieces, the average per show, and per head only where the door was counted', /18 pieces/.test(head) && /\$192\.50 a show over 2 shows/.test(head) && /\$1\.26 a head where the door was counted/.test(head), head);
  ok('what was counted by hand on a settlement is said to be left out, once', /Not counted: \$370 counted by hand on settlements/.test(head), head);
  const best = await sh.locator('.mr-best .mr-row').allInnerTexts().then(l => l.map(t => t.replace(/\s+/g, ' ').trim()));
  ok('best sellers, most first, with pieces and takings', best.join('|') === 'Vinyl LP 9 sold · $225|T-shirt 8 sold · $160|Tote bag 1 sold · $12', best.join('|'));
  const bars = await sh.locator('.mr-best .progress i').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width * 100)));
  ok('their bars are in proportion', bars.join() === '100,89,11', bars.join());
  ok('the sizes are folded, saying which sells most', (await sh.locator('.mr-sizes[open]').count()) === 0 && /M sells most/.test(await flat(sh.locator('.mr-sizes summary'))));
  await sh.locator('.mr-sizes summary').click();
  ok('…and each size sold, smallest first', /M 6 L 2/.test(await flat(sh.locator('.mr-sizes .twirl-body'))), await flat(sh.locator('.mr-sizes .twirl-body')));
  // LP: 2 × 9 − 6 = 12. Tote: 2 left, at least 6 to have, so 4. Tee M: 6 left, 6 sold: 6. XXL: 2 left, never sold.
  const re = await sh.locator('.mr-again .mr-need').allInnerTexts().then(l => l.map(t => t.replace(/\s+/g, ' ').trim()));
  ok('to reorder: what runs out within 30 days or is low, soonest first, with a number and why', re.length === 3 && /^Vinyl LP Order 12 6 left, about 20 days’ worth$/.test(re[0]) && /^T-shirt \(M\) Order 6 6 left, about 30 days’ worth$/.test(re[1]) && /^Tote bag Order 4 2 left, about 60 days’ worth$/.test(re[2]), re.join('|'));
  ok('low but never sold is not suggested, and says so in a line', /not selling.*T-shirt \(XXL\)/.test(await flat(sh.locator('.mr-again'))), await flat(sh.locator('.mr-again')));
  ok('one filled button', (await sh.locator('.btn.primary').count()) === 1);
  await sh.locator('#mr-copy').click(); await sleep(200);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  ok('Copy the list: a line each, ready to send', copied === 'Merch to reorder\n12 × Vinyl LP\n6 × T-shirt (M)\n4 × Tote bag', JSON.stringify(copied));
  await sh.locator('.mr-sizes summary').click();
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); });
  if (process.env.SHOTS) {
    await sh.locator('.sheet-body').evaluate(e => { e.scrollTop = 0; }); await sleep(3500); await shot(page, 'light');
    const scheme = v => page.evaluate(x => { document.documentElement.dataset.scheme = x; }, v);
    await scheme('dark'); await shot(page, 'dark'); await scheme('light');
    await sh.locator('.sheet-body').evaluate(e => { e.scrollTop = 1e5; }); await shot(page, 'light-end');
  }

  /* ---------------- the period ---------------- */
  await seg('all');
  const all = await flat(sh.locator('.mr-head'));
  const pageSays = await page.evaluate(() => document.querySelector('.mc-stats').innerText.replace(/\s+/g, ' '));
  ok('All is what the Merch page says', /^\$597 taken in all/.test(all) && /28 pieces/.test(all) && /28 sold \$597 takings/.test(pageSays), all + ' | ' + pageSays);
  ok('the old show’s sales, its booking gone, are in the takings and not in the average', /over 2 shows/.test(all), all);
  ok('the reorder list does not change with the period', (await sh.locator('.mr-again .mr-need').count()) === 3 && /Order 12/.test(await flat(sh.locator('.mr-again'))));
  await seg('year');
  ok('This year names the year', new RegExp(`taken in ${Y}`).test(await flat(sh.locator('.mr-head'))) && !/\$597/.test(await flat(sh.locator('.mr-head'))));
  await seg('30');
  ok('it changed nothing', before === await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify([s.db.merch, s.db.merchlog, s.db.bookings]))));
  await page.evaluate(() => import('./js/merch.js').then(m => import('./js/store.js').then(s => m.sell(s.byId('merch', 's-tote'))))); await sleep(300);
  ok('a sale made meanwhile shows at once', /^\$409/.test(await flat(sh.locator('.mr-head'))) && /19 pieces/.test(await flat(sh.locator('.mr-head'))));
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.merchlog.forEach(e => { if (e.kind === 'sale' && e.id !== 'a6') e.at = Date.now() - 500 * 864e5; }); d.merchlog.push({ id: 'in3', itemId: 's-lp', qty: 40, kind: 'in' }, { id: 'in4', itemId: 's-tote', qty: 40, kind: 'in' }); }))); await sleep(200);
  ok('nothing sold in the period: one line, no empty lists', /Nothing sold in the last 30 days/.test(await flat(sh)) && !(await sh.locator('.mr-best, .mr-sizes, .btn.primary').count()), await flat(sh));
  ok('…and nothing to reorder in one line', /Nothing to reorder/.test(await flat(sh)), await flat(sh));
  await page.keyboard.press('Escape'); await sleep(200);
  await openIt();
  ok('it opens on the first period with sales', (await sh.locator('#mr-all[aria-pressed=true]').count()) === 1);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- one act’s inventory ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.merch.push({ id: 'cd', actId: 's-sablea', name: 'CD', price: 10 }); d.merchlog.push({ id: 'cds', itemId: 'cd', qty: 3, kind: 'sale', price: 10, at: Date.now() }); })));
  await role(page, 'manager'); await go(page, 'merch'); await page.click('#mc-act-s-sablea'); await sleep(300); await openIt();
  const sable = await flat(sh);
  ok('a manager: only the act in view, by name', /\$30 taken for Sable/.test(sable) && /CD/.test(sable) && !/Vinyl|T-shirt/.test(sable) && !/\$370/.test(sable), sable);
  ok('a count below nothing counts as none left', /CD Order 6 none left/.test(sable), sable);
  await sh.locator('#mr-copy').click(); await sleep(200);
  ok('…and the copied list names the act', /^Merch to reorder \(Sable\)\n6 × CD$/.test(await page.evaluate(() => navigator.clipboard.readText())));
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- odd data, a long list, small screens ---------------- */
  await role(page, 'all');
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => {
    const at = Date.now();
    d.bookings.push({ id: 'odd', kind: 'show', date: 'soon', settlement: { merch: [null, 3], tickets: 'x' } }, { id: 'odd2', kind: 'show', settlement: 'y', report: 4 });
    d.merch.push({ id: 'o1' }, { id: 'o2', name: 7, price: 'x', sizes: true });
    d.merchlog.push(null, 'x', { id: 'z1', itemId: 'o1', qty: 'lots', kind: 'sale', at }, { id: 'z2', itemId: 'o2', size: 'XS', qty: 1, kind: 'sale', at, bookingId: 'odd' }, { id: 'z3', itemId: 'o2', size: 'M', qty: 1, kind: 'sale', at: 'then', bookingId: 'odd2' });
    for (let i = 0; i < 7; i++) { d.merch.push({ id: 'm' + i, name: 'The Remarkably Long Named Orchestra tour shirt ' + i, price: 100, sizes: true }); d.merchlog.push({ id: 'n' + i, itemId: 'm' + i, size: 'XXL', qty: 1000 + i, kind: 'sale', price: 100, at }); }
  })));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"text":"xlarge"}')); await page.reload(); await page.waitForSelector('#deck .dk-next'); await go(page, 'merch');
  await openIt();
  ok('odd records break nothing; a long list shows the first few, then Show all', (await sh.locator('.mr-best .mr-row').count()) === 5 && (await sh.locator('.mr-again .mr-need').count()) === 5 && /Show all \(\d+\)/.test(await flat(sh)), await flat(sh));
  await shot(page, '320-top');
  await sh.locator('#mr-again-all').click(); await sh.locator('#mr-best-all').click();
  ok('Show all shows them all', (await sh.locator('.mr-best .mr-row').count()) > 7 && (await sh.locator('.mr-again .mr-need').count()) > 7);
  ok('no sideways scroll at 320 px with extra-large text', await page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }));
  await shot(page, '320');
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => { const s = m.sheetSteps('Merch report'); return (typeof s === 'function' ? s() : s || []).length; }));
  ok('it has a short walkthrough', steps >= 2 && steps <= 4, String(steps));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
