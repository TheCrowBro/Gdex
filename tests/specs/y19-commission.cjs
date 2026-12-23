// Commission (item 19 of the next thirty; js/commission.js): Money → ⋯ More → Commission. A rate for every show or one act,
// a show's own or none, what is owed per person and currency, Paid with Undo, the Settlement line, Profit by show, the
// rows for the Tax pack, a manager's own words, a copy never paid, a backup edited by hand, and 320 px with large text.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Commission"]';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const Y = new Date().getFullYear();
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => { d.bookings = []; d.trips = []; d.merchlog = []; d.acts = [{ id: 'a1', name: 'Ash' }, { id: 'a2', name: 'Birch' }]; });
    const add = (id, date, title, more) => s.upsert('bookings', { id, kind: 'show', status: 'done', date, title, people: [], ...more }), flat = fee => ({ type: 'guarantee', fee });
    add('cA', `${Y}-01-01`, 'Alpha', { actId: 'a1', deal: flat(1000), budget: [{ id: 'b1', cat: 'Crew', amount: 200 }], settlement: { merchTotal: 500, costs: [{ desc: 'Strings', amount: 100 }] } });
    add('cB', `${Y}-01-02`, 'Bravo', { actId: 'a2', deal: flat(600) });
    add('cC', `${Y}-01-03`, 'Charlie', { actId: 'a2', deal: flat(1), invoice: { number: '9', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Show', qty: 1, price: 800 }], payments: [] } });
    add('cD', `${Y - 1}-06-01`, 'Delta', { deal: flat(5000) });
    add('cE', `${Y + 1}-01-01`, 'Echo', { status: 'confirmed', deal: flat(9000) });
    add('cF', `${Y}-01-01`, 'Foxtrot', { status: 'cancelled', deal: flat(9000) });
  }), Y);
  const sh = page.locator(S), flat = async l => (await l.innerText()).replace(/\s+/g, ' '), row = n => sh.locator('.cr-row', { hasText: n });
  const get = fn => page.evaluate(fn), stored = id => page.evaluate(i => import('./js/store.js').then(s => s.byId('bookings', i).commission), id);
  const form = async v => { for (const [k, x] of Object.entries(v)) { const el = topSheet(page).locator(`[data-key=${k}]`); if ((await el.evaluate(e => e.tagName)) === 'SELECT') await el.selectOption(x); else await el.fill(x); } await topSheet(page).locator('button[type=submit]').click(); await sleep(300); };
  const box = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i, { box: 'settlement' })), id).then(() => sleep(500));

  for (const r of ['producer', 'manager', 'band', 'solo', 'all']) { await role(page, r); await go(page, 'money'); ok(`${r}: Commission is under Money’s More, once`, (await moreNames(page)).filter(n => n === 'Commission').length === 1); }
  await box('cA');
  ok('no rate: Settlement says nothing about commission', !(await page.locator('#sh-st-commission').count()) && (await page.locator('.sh-settle').count()) === 1);
  const profit = () => page.evaluate(Y => import('./js/profit.js').then(m => m.openProfit({ year: Y })), Y).then(() => page.waitForSelector('.sheet[aria-label="Profit by show"]')).then(async () => { const t = await flat(page.locator('.sheet[aria-label="Profit by show"]')); await page.keyboard.press('Escape'); await sleep(200); return t; });
  const before = await profit();
  ok('…nor does Profit by show', /\$1,801|\$1,800/.test(before) && !/ommission/.test(before), before.slice(0, 200));

  /* ---------------- empty, then a rate for every show ---------------- */
  await go(page, 'money'); await moreTool(page, 'Commission'); await page.waitForSelector(S);
  ok('no rate: one sentence, one button', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.btn.primary').count()) === 1 && (await sh.locator('.more-btn').count()) === 0);
  await sh.locator('#cm-add').click(); await sleep(150);
  ok('the form asks at most five things', (await topSheet(page).locator('.field').count()) === 5);
  await form({ name: 'Dana', rate: '15' });
  const head = await flat(sh.locator('.cm-owed'));
  ok('owed now comes first, a sum per currency, never added together; merch, last year, cancelled and to come left out', /^\$240 USD \+ €120 EUR owed to Dana$/.test(head), head);
  ok('each show with its amount', /Alpha 1 Jan · Dana 15% \$150 Paid|Alpha .*Dana 15% \$150 Paid/.test(await flat(row('Alpha'))) && /€120/.test(await flat(row('Charlie'))) && (await sh.locator('.cm-list .cr-row').count()) === 3, await flat(sh.locator('.cm-list')));

  /* ---------------- an act's own rate, after costs ---------------- */
  await sh.locator('summary', { hasText: 'Rates (1)' }).click(); await sh.locator('#cm-add').click(); await sleep(150);
  await form({ id: 'a1', name: 'Agent Bo', rate: '10', on: 'net' });
  ok('an act’s own rate, after its costs (1,000 − 300)', /Agent Bo 10% after costs \$70/.test(await flat(row('Alpha'))), await flat(row('Alpha')));
  ok('…and a line for each person owed', (await sh.locator('.cm-owed .cr-total').count()) === 2 && /\$70 owed to Agent Bo/.test(await flat(sh.locator('.cm-owed'))) && /\$90 USD \+ €120 EUR owed to Dana/.test(await flat(sh.locator('.cm-owed'))), await flat(sh.locator('.cm-owed')));

  /* ---------------- one show: its own, or none ---------------- */
  await row('Bravo').locator('.mn-cost').click(); await sleep(150);
  ok('a show’s form starts on the usual, with nothing more to fill in', (await topSheet(page).locator('.field:visible').count()) === 1 && /The usual \(Dana 15%\)/.test(await topSheet(page).locator('[data-key=how] option').first().innerText()));
  await topSheet(page).locator('[data-key=how]').selectOption('own'); await form({ rate: '20' });
  ok('its own rate', /Dana 20% \$120/.test(await flat(row('Bravo'))), await flat(row('Bravo')));
  await row('Bravo').locator('.mn-cost').click(); await sleep(150); await form({ how: 'none' });
  ok('none: it leaves the list', (await row('Bravo').count()) === 0 && (await stored('cB')).none === true);
  await moreTool(page, 'A show’s own rate', S); await sleep(150); await topSheet(page).locator('[data-key=id]').selectOption('cB');
  ok('More finds it again', (await topSheet(page).locator('[data-key=how]').inputValue()) === 'none');
  await form({ how: 'usual' });
  ok('…and gives it back the usual', /Dana 15% \$90/.test(await flat(row('Bravo'))) && !(await stored('cB')));

  /* ---------------- paid, with Undo ---------------- */
  await row('Bravo').getByRole('button', { name: /^Paid/ }).click(); await sleep(250);
  const p = await stored('cB');
  ok('one tap: paid today, at the rate and amount of the day', /^\d{4}-\d\d-\d\d$/.test(p.paidAt) && p.rate === 15 && p.paid.amount === 90, JSON.stringify(p));
  ok('…it stays in place with Undo, and is no longer owed', /paid/.test(await flat(row('Bravo'))) && /^€120 owed to Dana|€120.* owed to Dana/.test((await flat(sh.locator('.cm-owed'))).replace(/.*Bo /, '')), await flat(sh.locator('.cm-owed')));
  await row('Bravo').getByRole('button', { name: /^Undo/ }).click(); await sleep(250);
  ok('Undo puts it back as it was', !(await stored('cB')) && /\$90 Paid/.test(await flat(row('Bravo'))), JSON.stringify(await stored('cB')));
  await row('Bravo').getByRole('button', { name: /^Paid/ }).click(); await sleep(250);
  await page.keyboard.press('Escape'); await sleep(200); await moreTool(page, 'Commission'); await page.waitForSelector(S);
  ok('opened again: past paid is folded, with a count', (await sh.locator('.cm-list .cr-row').count()) === 2 && (await sh.locator('details[open]').count()) === 0 && /Paid \(1\)/.test(await flat(sh)));
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.billing.commission.rate = 50; }); })); await sleep(200);
  ok('a rate changed later leaves a paid show alone', !/Bravo/.test(await flat(sh.locator('.cm-list'))) && /€400/.test(await flat(row('Charlie'))));
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.billing.commission.rate = 15; }); s.patch('bookings', 'cB', { deal: { type: 'guarantee', fee: 800 } }); })); await sleep(200);
  ok('a fee that grew owes only the rest', /\$90 already paid \$30/.test(await flat(row('Bravo'))), await flat(row('Bravo')));
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 'cB', { deal: { type: 'guarantee', fee: 600 } }))); await sleep(200);

  /* ---------------- the spreadsheet and the Tax pack ---------------- */
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, `Commission ${Y} (CSV)`, S)]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'), rows = await page.evaluate(Y => import('./js/commission.js').then(m => [m.commissionRows(Y), m.commissionRows(1999), m.commissionRows(String(Y - 1))]), Y);
  ok('the spreadsheet has every show of the year', /Alpha,Ash,Agent Bo,10,fee after costs,1000\.00,300\.00,70\.00,USD,0\.00,,/.test(csv) && /Charlie,Birch,Dana,15,fee,800\.00,0\.00,120\.00,EUR/.test(csv), csv);
  ok('commissionRows(year): the header first, then a row a show', rows[0].length === 4 && rows[0][0][0] === 'Date' && rows[0].every(r => r.length === rows[0][0].length) && rows[1].length === 1 && rows[2].length === 1);

  /* ---------------- Settlement and Profit by show ---------------- */
  await page.keyboard.press('Escape'); await sleep(200); await box('cA');
  ok('Settlement: one line, only where a commission applies', /^Agent Bo 10% after costs \$70$/.test(await flat(page.locator('#sh-st-commission'))), await flat(page.locator('#sh-st-commission')));
  const settled = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/model.js'), import('./js/blocks/settlement.js')]).then(([s, m, b]) => { const x = s.byId('bookings', 'cA'); return [m.settle(x).profit, b.settlementText(x)]; }));
  ok('…the profit is as it was, and the sheet for the promoter never names it', settled[0] === 1200 && !/Agent Bo|ommission/.test(settled[1]), settled[1]);
  const after = await profit();
  ok('Profit by show takes it off, on its own line', /Commission −\$70 Kept \$1,130/.test(after.replace(/.*Alpha/, 'Alpha')) || /\$160/.test(after), after.slice(0, 400));

  /* ---------------- a copy, a manager, other data ---------------- */
  const copy = await page.evaluate(Y => Promise.all([import('./js/store.js'), import('./js/pages/bookings.js')]).then(([s, m]) => { const b = s.byId('bookings', 'cB'); return [m.copyOf(b, `${Y}-02-02`).commission, m.copyOf({ ...b, commission: { name: 'X', rate: 5, on: 'gross', paidAt: `${Y}-01-01`, paid: { amount: 1 } } }, `${Y}-02-02`).commission]; }), Y);
  ok('a duplicated show is never paid, and keeps only a rate of its own', !copy[0] && JSON.stringify(copy[1]) === '{"name":"X","rate":5,"on":"gross"}', JSON.stringify(copy));
  await role(page, 'manager'); await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.billing.commission.name = ''; }))); await go(page, 'money'); await moreTool(page, 'Commission'); await page.waitForSelector(S);
  ok('a manager’s own is “due to you”; an agent’s keeps their name', /€120.* due to you/.test(await flat(sh.locator('.cm-owed'))) && /owed to Agent Bo/.test(await flat(sh.locator('.cm-owed'))), await flat(sh.locator('.cm-owed')));
  await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(Y => import('./js/store.js').then(s => { s.update(d => {
    d.acts[1].commission = 'yes'; d.acts.push({ id: 'a3', commission: { rate: 'lots', name: 7, on: 3, from: 9 } });
    for (let i = 0; i < 8; i++) d.bookings.push({ id: 'z' + i, kind: 'show', status: 'done', date: `${Y}-01-0${i + 1}`, title: `A very long name for show number ${i} at the old town hall`, deal: { type: 'guarantee', fee: 12345.67 }, people: [], commission: [1, 'x', { rate: -4 }, { paidAt: 5 }, { rate: 900, name: {} }, { none: 1 }, { paidAt: `${Y}-01-09`, paid: 'all', rate: 10 }, null][i] });
  }); }), Y);
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"text":"xlarge"}')); await page.setViewportSize({ width: 320, height: 800 }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(500);
  await page.evaluate(() => import('./js/commission.js').then(m => m.openCommission())); await page.waitForSelector(S);
  ok('odd records break nothing; a long list shows five, then Show all', (await sh.locator('.cm-list .cr-row').count()) === 5 && /Show all \(8\)/.test(await flat(sh)), await flat(sh));
  for (const s of await sh.locator('summary').all()) await s.click();
  ok('no sideways scroll at 320 px with extra-large text', await get(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
