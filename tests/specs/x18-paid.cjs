// Who's been paid (js/payouts.js): a tick on each person's share in the Settlement box, how and when they were paid, what a
// share changed afterwards leaves to pay, the closed box's line while someone is still owed, and Money's payouts per person.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Mark as paid"]', BOX = '#blk-settlement';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const paid = () => page.evaluate(() => import('./js/store.js').then(s => (s.byId('bookings', 's-past').settlement || {}).paid || {}));
  const owed = (id, year) => page.evaluate(([id, year]) => import('./js/payouts.js').then(m => m.owedTo(id, year ? { year } : undefined)), [id, year]);
  const line = () => page.locator('[data-block=settlement] summary, #blk-settlement summary').first().innerText();
  const tick = id => page.locator('#po-' + id), row = id => page.locator(BOX + ' .sh-pay-row', { has: page.locator('#po-' + id) });
  const show = async id => { await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id, { box: 'settlement' })), id); await page.waitForSelector(BOX + ' .sh-pay-row'); await sleep(300); };
  const patchS = f => page.evaluate(f => import('./js/store.js').then(s => { const b = s.byId('bookings', 's-past'); s.patch('bookings', 's-past', { settlement: { ...b.settlement, ...f } }); }), f);
  const today = new Date(), iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  await show('s-show1');
  ok('a show still to come has no ticks: no one is paid before the night', (await page.locator(BOX + ' .po-tick').count()) === 0);

  /* ---------------- the tick ---------------- */
  await show('s-past');
  ok('after the show each share has one tick', (await page.locator(BOX + ' .po-tick').count()) === 4 && (await tick('s-maya').innerText()).trim().endsWith('Paid') && /Maya Brooks.*not paid/i.test(await tick('s-maya').getAttribute('aria-label')));
  ok('the closed line says nothing of it before the show is settled', !/paid/.test(await line()), await line());
  ok('…and no one is owed yet', (await owed('s-maya')) === 0);
  await tick('s-maya').click(); await page.waitForSelector(S);
  const text = () => page.locator(S).innerText();
  ok('a tiny choice: the amount first, how and the day, one main button', /\$480\.65/.test(await text()) && /Maya Brooks/.test(await text()) && (await page.locator(S + ' .seg button').allInnerTexts()).join() === 'Cash,Bank,App' && (await page.locator(S + ' input[type=date]').inputValue()) === iso && (await page.locator(S + ' .btn.primary').count()) === 1, await text());
  await page.locator(S + ' input[type=date]').fill(`${today.getFullYear()}-01-14`);
  await page.click(S + ' .btn.primary'); await sleep(400);
  let p = await paid();
  ok('kept on the settlement: the day, how, and the amount then', JSON.stringify(p) === JSON.stringify({ 's-maya': { at: `${today.getFullYear()}-01-14`, how: 'cash', amount: 480.65 } }), JSON.stringify(p));
  ok('the row says when and how', /Paid.*14.*· cash/.test(await tick('s-maya').innerText()) && !/2\d{3}/.test(await tick('s-maya').innerText()), await tick('s-maya').innerText());
  ok('the focus is back on the tick', await page.evaluate(() => (document.activeElement || {}).id === 'po-s-maya'));
  await tick('s-leo').click(); await page.click(S + ' .seg button:has-text("Bank")'); await page.click(S + ' .btn.primary'); await sleep(300);
  await tick('s-priya').click();
  ok('the next one starts from how the last was paid', (await page.locator(S + ' .seg button[aria-pressed=true]').innerText()) === 'Bank');
  await page.keyboard.press('Escape'); await sleep(200);
  ok('closing it marks nothing', Object.keys(await paid()).length === 2);

  /* ---------------- settled ---------------- */
  await page.locator('#sh-st-settle').click(); await page.waitForSelector('#sh-st-reopen'); await sleep(300);
  ok('settled with some still owed: 2 of 4 paid', /settled · 2 of 4 paid/.test(await line()), await line());
  ok('owedTo: the ones not paid', (await owed('s-maya')) === 0 && (await owed('s-priya')) === 480.65 && (await owed('nobody')) === 0);
  await go(page, 'money');
  const y = String((await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 's-past').date))).slice(0, 4));
  while ((await page.locator('.mn-year-now').innerText()) !== y) { await page.click('#mn-year-prev'); await sleep(200); }
  const pays = async () => Object.fromEntries((await page.locator('.mn-payout').allInnerTexts()).map(t => [t.split('\n')[0], t.replace(/\n/g, ' ')]));
  let m = await pays();
  ok('Money says what is still to pay, only where it is owed', /\$480\.65 still to pay/.test(m['Priya Nair'] || Object.entries(m).find(([k]) => /^Priya/.test(k))?.[1]) && !/still to pay/.test(m['Maya Brooks']), JSON.stringify(m));
  ok('…for the year on show', (await owed('s-priya', Number(y))) === 480.65 && (await owed('s-priya', Number(y) - 1)) === 0);

  /* ---------------- a share that changes afterwards ---------------- */
  await show('s-past');
  await page.locator('#sh-w-s-maya').fill('2'); await page.locator('#sh-w-s-maya').press('Tab'); await sleep(300);
  ok('a bigger share: what is left to pay, in words', /\$288\.39 more to pay/.test(await row('s-maya').innerText()), await row('s-maya').innerText());
  ok('a smaller one: what was paid too much', /\$96\.13 paid too much/.test(await row('s-leo').innerText()), await row('s-leo').innerText());
  ok('only the ones paid in full count, and only the difference is owed', /1 of 4 paid/.test(await line()) && (await owed('s-maya')) === 288.39 && (await owed('s-leo')) === 0, await line());
  await tick('s-maya').click(); await page.waitForSelector(S);
  ok('its sheet says what was paid and what the share is now', /\$288\.39 more to pay/.test(await text()) && /\$480\.65/.test(await text()) && /\$769\.04/.test(await text()), await text());
  await page.click(S + ' .btn.primary'); await sleep(300);
  p = await paid();
  ok('paying the rest brings it up to the share, with today’s date', p['s-maya'].amount === 769.04 && p['s-maya'].at === iso && !/more to pay/.test(await row('s-maya').innerText()), JSON.stringify(p));
  await tick('s-leo').click(); await page.click(S + ' .btn.primary'); await sleep(300);
  ok('paid back what was too much', (await paid())['s-leo'].amount === 384.52 && !/too much/.test(await row('s-leo').innerText()));
  await tick('s-leo').click(); await page.click(S + ' .seg button:has-text("App")'); await page.click(S + ' .btn.primary'); await sleep(300);
  ok('a mistake can be put right', (await paid())['s-leo'].how === 'app');
  await tick('s-leo').click(); await page.click('#po-undo'); await sleep(300);
  ok('…or taken off: Not paid', !('s-leo' in await paid()) && /1 of 4 paid/.test(await line()));
  await page.click('#sh-st-more, ' + BOX + ' .more-btn'); await page.click('#sh-st-equal'); await sleep(300);
  ok('Equal shares again keeps who has been paid', 's-maya' in await paid());
  for (const id of ['s-maya', 's-leo', 's-priya', 's-jonah', 's-dee']) if (await tick(id).count()) { await tick(id).click(); await page.click(S + ' .btn.primary'); await sleep(300); }
  ok('everyone paid: the closed line is quiet again', /settled$/.test((await line()).trim()), await line());

  /* ---------------- a share of nothing, and odd data ---------------- */
  await patchS({ paid: {}, shares: { 's-leo': 0 } }); await sleep(300);
  ok('a share of nothing has no tick and is not counted', (await tick('s-leo').count()) === 0 && /0 of 3 paid/.test(await line()), await line());
  await patchS({ paid: { 's-maya': 'x', 's-priya': { at: 'soon', how: '<b>', amount: 'lots' }, gone: null }, shares: {} }); await sleep(300);
  ok('a backup edited by hand breaks nothing', (await page.locator(BOX + ' .po-tick').count()) === 4 && /not paid/i.test(await tick('s-maya').getAttribute('aria-label')) && /Paid$/.test((await tick('s-priya').innerText()).trim()), await tick('s-priya').innerText());
  await patchS({ paid: 'none' }); await sleep(300);
  ok('…nor a list that is no list', (await page.locator(BOX + ' .po-tick').count()) === 4 && /0 of 4 paid/.test(await line()));
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-past', { status: 'cancelled' }))); await sleep(200);
  ok('a cancelled show owes no one', (await owed('s-maya')) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-past', { status: 'settled' }))); await sleep(300);

  /* ---------------- long ago ---------------- */
  const past = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const redate = async n => { await page.evaluate(date => import('./js/store.js').then(s => s.patch('bookings', 's-past', { date })), past(n)); await sleep(300); };
  await patchS({ paid: {}, shares: {} }); await redate(60);
  ok('60 days past with no tick: still counted as owed', /0 of 4 paid/.test(await line()) && (await owed('s-maya')) === 480.65, await line());
  await redate(61);
  ok('longer ago with no tick at all: not known, so nothing is said of it', !/paid/.test(await line()) && (await owed('s-maya')) === 0, await line());
  ok('…its rows still offer the tick', (await page.locator(BOX + ' .po-tick').count()) === 4);
  const moneySays = async () => { await go(page, 'money'); const Y = past(61).slice(0, 4); while ((await page.locator('.mn-year-now').innerText()) !== Y) { await page.click('#mn-year-prev'); await sleep(200); } return page.locator('.mn-payouts').innerText(); };
  ok('…and Money says nothing either', !/still to pay/.test(await moneySays()));
  await show('s-past');
  await tick('s-maya').click(); await page.click(S + ' .btn.primary'); await sleep(300);
  ok('one ticked: it is followed in full again', /1 of 4 paid/.test(await line()) && (await owed('s-leo')) === 480.65 && /still to pay/.test(await moneySays()));
  await show('s-past');

  /* ---------------- everyone at once ---------------- */
  const A = '.sheet[aria-label="Everyone’s been paid"]', more = async () => { const n = await moreNames(page, BOX); return n.includes('Everyone’s been paid'); };
  await patchS({ paid: { 's-maya': { at: past(3), how: 'bank', amount: 480.65 }, 's-leo': { at: past(3), how: 'bank', amount: 400 } } }); await sleep(300);
  await moreTool(page, 'Everyone’s been paid', BOX); await page.waitForSelector(A);
  const all = await page.locator(A).innerText();
  ok('Everyone’s been paid: the total, who is owed what, and nobody already paid', /\$1,041\.95/.test(all) && /Leo Grant \$80\.65/.test(all) && /Priya Shah \$480\.65/.test(all) && !/Maya/.test(all) && (await page.locator(A + ' .btn.primary').count()) === 1, all);
  await page.click(A + ' .seg button:has-text("App")'); await page.locator(A + ' input[type=date]').fill(past(1));
  const writes = await page.evaluate(() => import('./js/store.js').then(s => { window.po18 = 0; s.afterWrite(() => window.po18++); return 0; }));
  await page.click(A + ' .btn.primary'); await sleep(400);
  p = await paid();
  const did = { at: past(1), how: 'app', amount: 480.65 };
  ok('each one owed is ticked with their amount, the one already paid as it was', ['s-leo', 's-priya', 's-jonah'].every(id => JSON.stringify(p[id]) === JSON.stringify(did)) && p['s-maya'].how === 'bank', JSON.stringify(p));
  ok('…in one write', (await page.evaluate(() => window.po18)) === writes + 1);
  ok('then the closed line is quiet and the row is gone from More', !/ paid/.test(await line()) && !(await more()));
  await page.evaluate(() => import('./js/store.js').then(s => { const b = s.byId('bookings', 's-past'), { 's-leo': _, ...paid } = b.settlement.paid; s.patch('bookings', 's-past', { settlement: { ...b.settlement, paid } }); })); await sleep(300);
  ok('with only one owed there is no such row', !(await more()) && /3 of 4 paid/.test(await line()));

  /* ---------------- someone deleted ---------------- */
  const gone = await page.evaluate(() => import('./js/store.js').then(s => {
    const b = s.byId('bookings', 's-past'), before = b.settlement.paid;
    s.upsert('bookings', { id: 'off-it', kind: 'show', date: b.date, status: 'settled', people: ['s-leo'], settlement: { paid: { 's-priya': { at: b.date, how: 'cash', amount: 5 } } } });
    s.remove('people', 's-priya');
    const now = s.byId('bookings', 's-past').settlement.paid;
    return { now: Object.keys(now).sort().join(), kept: 's-priya' in before, other: Object.keys(s.byId('bookings', 'off-it').settlement.paid).length };
  }));
  ok('deleting someone takes what they were paid with them, on every show, without changing the old object', gone.now === 's-jonah,s-maya' && gone.kept && gone.other === 0, JSON.stringify(gone));
  await patchS({ paid: 'none' }); await redate(10); await show('s-past');

  /* ---------------- a refusal ---------------- */
  await tick('s-maya').click(); await page.waitForSelector(S);
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
  await page.click(S + ' .btn.primary'); await sleep(300);
  ok('a change the licence refuses is not said to be saved: the sheet stays', (await page.locator(S).count()) === 1 && (await paid()) === 'none');
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(null)));
  await page.keyboard.press('Escape');

  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
