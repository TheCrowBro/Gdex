// Ticket sales (item 22 of the next thirty; js/ticket-sales.js): Deal & fee → ⋯ More. Counts by day, the answer first, the pace
// only with two counts and said as "about", what a % deal pays, the chart, deleting, copying, broken data, 320 px.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const SHOTS = process.env.SHOTS || '', S = '.sheet[aria-label="Ticket sales"]';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  page.on('dialog', d => d.accept().catch(() => {}));
  const rec = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', 'ts1')))));
  const set = v => page.evaluate(x => import('./js/store.js').then(s => s.patch('bookings', 'ts1', x)), v).then(() => sleep(250));
  const day = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return import('./js/util.js').then(u => u.ymd(d)); }, n);
  const sum = () => page.locator('#blk-deal .blk-sum').innerText();
  const text = async () => (await page.locator(S).innerText()).replace(/\s+/g, ' ');
  const show = async (id = 'ts1') => {
    await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(400);
    await page.evaluate(() => { const d = document.getElementById('blk-deal'); if (d && !d.open) d.querySelector('summary').click(); }); await sleep(250);
  };
  const openIt = async () => { await moreTool(page, 'Ticket sales', '#blk-deal'); await page.waitForSelector(S); await sleep(150); };
  const shut = async () => { await page.keyboard.press('Escape'); await sleep(250); };
  const add = async n => { await page.fill('#ts-sold', String(n)); await page.press('#ts-sold', 'Enter'); await sleep(300); };
  const deal = { type: 'versus', fee: 250, pct: 70, ticketPrice: 10, capacity: 300, expenses: 300 };
  const [today, ago10, ago20, on20] = [await day(0), await day(-10), await day(-20), await day(20)];
  await page.evaluate(([deal, date]) => import('./js/store.js').then(s => {
    s.upsert('venues', { id: 'tsv', kind: 'venue', name: 'The Barn', capacity: 500 });
    s.upsert('bookings', { id: 'ts1', kind: 'show', status: 'confirmed', date, title: 'Barn dance', venueId: 'tsv', people: [], deal });
  }), [deal, on20]);

  /* ---------------- empty, then one count ---------------- */
  await show();
  ok('no counts: the closed line says nothing of sales', !/sold/.test(await sum()), await sum());
  ok('one row in the box’s More', (await moreNames(page, '#blk-deal')).join('|') === 'Contract|Remove the deal|Ticket sales', (await moreNames(page, '#blk-deal')).join('|'));
  await openIt();
  ok('empty: one sentence, one box, one button', (await page.locator(`${S} .empty`).count()) === 1 && (await page.locator(`${S} input`).count()) === 1 && (await page.locator(`${S} .btn`).count()) === 1);
  await page.fill('#ts-sold', ''); await page.click('#ts-save'); await add(-4); await add(2.5);
  ok('blank, below nothing or half a ticket is not kept', !(await rec()).sales);
  await add(40);
  ok('the first count: how many, how full, the days to go', /40 of 300 sold/.test(await text()) && /13% full · 20 days to go/.test(await text()), await text());
  ok('one count: no pace, no chart', (await page.locator('#ts-pace, .ts-chart').count()) === 0 && !/about/.test(await text()));
  ok('a versus deal below its guarantee pays the guarantee', /pays \$250 at this count, the guarantee/.test(await text()), await text());
  ok('kept as a running total by day; the box is empty and has the focus', await rec().then(r => r.sales.length === 1 && r.sales[0].date === today && r.sales[0].sold === 40 && !!r.sales[0].id) && await page.evaluate(() => document.activeElement.id === 'ts-sold' && document.activeElement.value === ''));
  await add(142);
  ok('again the same day replaces it', await rec().then(r => r.sales.length === 1 && r.sales[0].sold === 142), JSON.stringify((await rec()).sales));

  /* ---------------- the pace ---------------- */
  await set({ sales: [{ id: 'c', date: today, sold: 142 }, { id: 'a', date: ago20, sold: 2 }, { id: 'b', date: ago10, sold: 92 }] });
  // 5 a day since the count ten days ago (the slower twenty days are not the pace): 142 + 5 × 20 = 242.
  ok('the pace: its last week or so, rounded, said as about', (await page.locator('#ts-pace').innerText()) === 'At this pace: about 240 by the show.', await page.locator('#ts-pace').innerText());
  const model = await page.evaluate(d => Promise.all([import('./js/model.js'), import('./js/show-common.js')]).then(([m, c]) => c.money(m.dealPays(d, 1420))), deal);
  ok('what it pays is the model’s', (await page.locator('#ts-pays').innerText()) === `The deal pays ${model} at this count.` && model === '$784', model);
  const label = await page.locator('.ts-chart').getAttribute('aria-label');
  ok('the chart: one line, a dot a count, 0 and a top, its words for a screen reader', (await page.locator('.ts-line').count()) === 1 && (await page.locator('.ts-dot').count()) === 3 && (await page.locator('.ts-y').innerText()).split(/\s+/).join() === '200,0' && /Line chart of tickets sold: 2 on .*142 on .*3 counts/.test(label), label);
  const calm = await page.evaluate(s => { const x = document.querySelector(s); return { filled: x.querySelectorAll('.btn.primary').length, folded: !x.querySelector('.ts-counts').open }; }, S);
  ok('one filled button, the counts folded', calm.filled === 1 && calm.folded, JSON.stringify(calm));
  if (SHOTS) {
    await page.setViewportSize({ width: 420, height: 900 }); await sleep(300); await page.screenshot({ path: `${SHOTS}/b22-light.png` });
    await page.evaluate(() => { localStorage.setItem('tourbook-prefs', '{"scheme":"dark"}'); }); await page.reload(); await sleep(700); await show(); await openIt();
    await page.click('.ts-counts > summary'); await sleep(200); await page.screenshot({ path: `${SHOTS}/b22-dark.png` });
    await shut(); await page.click('#blk-deal > summary'); await sleep(300); await page.locator('#blk-deal').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/b22-box.png` });
    await show(); await openIt();
  }
  await page.click('#ts-copy'); await sleep(200);
  const line = await page.evaluate(() => navigator.clipboard.readText());
  ok('the line for the promoter: the show, the count, its day, no money', /^Barn dance, .+: 142 of 300 tickets sold \(47%\), as of .+\.$/.test(line) && !/\$/.test(line), line);
  await set({ sales: [{ date: ago10, sold: 100 }, { date: today, sold: 250 }] });
  ok('it never guesses more than the room holds', /about 300 by the show, a sell-out/.test(await text()), await text());
  await set({ sales: [{ date: ago10, sold: 100 }, { date: today, sold: 90 }] });
  ok('a count that went down: no guess', (await page.locator('#ts-pace').count()) === 0);
  await set({ sales: [{ date: ago10, sold: 100 }, { date: today, sold: 310 }] });
  ok('more than the room holds: it says to check', /more than the room holds/.test(await text()) && (await page.locator('#ts-pace').count()) === 0);

  /* ---------------- deleting ---------------- */
  await page.evaluate(() => { document.querySelector('.ts-counts').open = true; }); await sleep(100);
  await page.fill('#ts-sold', '77');
  await page.locator('.ts-row button').first().click(); await sleep(300);
  ok('a count can be deleted, the newest listed first, the fold still open, a typed number kept', await rec().then(r => r.sales.length === 1 && r.sales[0].sold === 100) && (await page.locator('.ts-counts[open]').count()) === 1 && (await page.inputValue('#ts-sold')) === '77');
  await shut();
  ok('the closed line has the last count', /· 100 of 300 sold$/.test(await sum()), await sum());

  /* ---------------- other shows, broken data ---------------- */
  await set({ deal: { type: 'door', pct: 50 } }); await show(); await openIt();
  ok('no capacity in the deal: the venue’s; no price: it says what to add', /100 of 500 sold/.test(await text()) && /Add the ticket price/.test(await text()), await text());
  await set({ deal: { type: 'guarantee', fee: 100, capacity: 200 } });
  ok('a flat fee says nothing of what it pays', (await page.locator('#ts-pays').count()) === 0);
  await set({ date: await day(-1), sales: [{ date: ago20, sold: 50 }, { date: ago10, sold: 100 }] });
  ok('after the show: no days to go and no guess', !/to go|pace/.test(await text()) && /50% full/.test(await text()), await text());
  await set({ sales: [null, 7, { date: 'soon', sold: 4 }, { date: '2026-02-31', sold: 4 }, { date: ago10, sold: 'many' }, { date: ago20, sold: '12' }] });
  ok('a hand-edited backup: what can be read is, the rest left out', /12 of 200 sold/.test(await text()) && (await page.locator('.ts-row').count()) === 1, await text());
  await set({ sales: 'x' }); ok('…and nonsense is no counts', (await page.locator(`${S} .empty`).count()) === 1);
  await shut();
  await set({ sales: [{ date: ago10, sold: 100 }], settlement: { tickets: 180 } }); await show();
  ok('once the night is counted, the closed line leaves it to the settlement', !/sold/.test(await sum()), await sum());
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { const b = d.bookings.find(x => x.id === 'ts1'); delete b.deal; delete b.settlement; }))); await sleep(300);
  ok('the deal removed: its counts can still be reached', (await sum()) === 'No deal yet · 100 of 500 sold' && (await moreNames(page, '#blk-deal')).join() === 'Ticket sales', await sum());
  await set({ sales: [] }); ok('…and with none there is no More', (await page.locator('#blk-deal .more-btn').count()) === 0);
  await set({ status: 'cancelled', deal }); ok('a cancelled show with no counts has no Ticket sales', !(await moreNames(page, '#blk-deal')).includes('Ticket sales'));

  /* ---------------- 320 px, extra-large text ---------------- */
  await set({ status: 'confirmed', date: on20, deal: { ...deal, capacity: 12000 }, sales: [{ date: ago20, sold: 1040 }, { date: ago10, sold: 5000 }, { date: today, sold: 8200 }] });
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await show(); await openIt();
  const wide = await page.evaluate(s => { const b = document.querySelector(s + ' .sheet-body'), r = b.getBoundingClientRect(); return { over: b.scrollWidth - b.clientWidth, out: [...b.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.right + 1).map(e => e.className).join() }; }, S);
  ok('320 px with extra-large text: nothing off the side', wide.over <= 0 && !wide.out, JSON.stringify(wide));
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/b22-320.png` }); await page.evaluate(s => { document.querySelector(s + ' .sheet-body').scrollTop = 9999; }, S); await sleep(200); await page.screenshot({ path: `${SHOTS}/b22-320b.png` }); }
  ok('it has its own walkthrough', await topSheet(page).locator('.sheet-help').count() === 1);
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'ts1'))); await sleep(400);
  ok('the show deleted elsewhere: the sheet closes', (await page.locator(S).count()) === 0);
  ok('no errors in the console', errors.length === 0, errors.join('\n'));
  await browser.close();
})();
