// Tax pack (js/tax-pack.js): Money → More → Tax pack. What is in it and what is missing, the tax year's start kept in
// db.billing.taxYear, and the .zip itself, opened with the computer's own unzip: the spreadsheets, the receipts' own bytes
// named by day and what, and the summary, one column per currency.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { open, ok, sleep, go, moreTool, moreNames, licenceAt } = require('../helpers.cjs');
const S = '.sheet[aria-label="Tax pack"]';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
(async () => {
  const { browser, page, errors } = await open();
  await page.clock.setFixedTime(new Date('2026-08-15T12:00:00')); await licenceAt(page);
  await page.evaluate(b64 => Promise.all([import('./js/store.js'), import('./js/tickets.js')]).then(async ([s, t]) => {
    const bytes = t.fromB64(b64), at = d => new Date(d + 'T20:00').getTime();
    s.update(d => { d.profile = { ...d.profile, name: 'Ada <b>Lane</b>', currency: '£', currencyCode: 'GBP' }; });
    for (const id of ['r1', 'r2']) await t.putTicket(id, { type: 'image/png', bytes });
    s.update(d => {
      const add = (id, date, title, more) => d.bookings.push({ id, kind: 'show', status: 'done', date, title, updatedAt: 1, ...more });
      add('b-old', '2026-03-20', 'Before April', { deal: { type: 'guarantee', fee: 300 }, budget: [{ id: 'k0', cat: 'Fuel', desc: 'Old diesel', amount: 30 }],
        invoice: { number: 'INV-1', status: 'paid', issued: '2026-03-21', lines: [{ desc: 'Show', qty: 1, price: 300 }], payments: [{ id: 'p', date: '2026-04-20', amount: 300 }], currency: '£', code: 'GBP' } });
      add('b-new', '2026-05-02', '=HYPERLINK("x")', { deal: { type: 'guarantee', fee: 500 }, settlement: { costs: [{ desc: 'Strings', amount: 9.5 }], tickets: 10, settledAt: 1 },
        budget: [{ id: 'k1', cat: 'Van hire', desc: 'Splitter / van: "big"', amount: 200 }, { id: 'k2', cat: 'Fuel', desc: 'Diesel', amount: 40 }, null] });
      add('b-eur', '2026-06-01', 'Berlin', { deal: { type: 'guarantee', fee: 800 }, invoice: { number: 'INV-2', status: 'sent', issued: '2026-06-02', lines: [{ desc: 'Show', qty: 1, price: 800 }], payments: [], currency: '€', code: 'EUR' } });
      add('b-late', '2026-06-10', 'Forgotten', { status: 'confirmed', deal: { type: 'guarantee', fee: 100 } });
      add('b-next', '2027-04-06', 'Next tax year', { status: 'confirmed', deal: { type: 'guarantee', fee: 100 } });
      d.bookings.push({ id: 'b-odd', kind: 'show', status: 'done', date: 7, budget: 'x', invoice: { lines: 3 } });
      const f = (id, ownerId) => d.files.push({ id, of: 'receipt', ownerId, name: id + '.png', type: 'image/png', size: 70, at: 1, updatedAt: 1 });
      f('r1', 'k1'); f('r2', 'k1'); f('r3', 'k1'); // r3: its picture is not on this device
      d.trips.push({ id: 't1', date: '2026-05-02', from: 'Home', to: 'Hall', distance: 10, back: true, unit: 'mi', rate: 0.45, currency: '£', code: 'GBP' }, { id: 't2', date: 'soon', from: 'A', to: 'B', distance: 1, unit: 'mi' });
      d.merch.push({ id: 'm1', name: 'Tee', price: 20 });
      d.merchlog.push({ id: 'e1', itemId: 'm1', kind: 'sale', qty: 2, price: 20, bookingId: 'b-new', at: at('2026-05-03') }, { id: 'e2', itemId: 'm1', kind: 'sale', qty: 1, price: 20, at: at('2026-04-02') }, null);
    });
  }), png.toString('base64'));
  await go(page, 'money');
  ok('Money’s More has Tax pack', (await moreNames(page)).includes('Tax pack'));
  await moreTool(page, 'Tax pack'); await page.waitForSelector(S); await sleep(400);
  const text = () => page.locator(S).innerText();
  ok('what is in it, first: the calendar year to start with', /5 spreadsheets, 2 receipts and a summary/.test(await text()) && (await page.locator(S + ' .mn-year-now').innerText()) === '2026', await text());
  ok('what is missing: costs with no receipt, a receipt not here, a show not marked done', /2 costs have no receipt/.test(await text()) && /1 past booking isn’t marked done/.test(await text()), await text());
  await page.click('#tp-all'); ok('…the rest behind Show all', /1 receipt isn’t on this device yet/.test(await text()) && /1 trip has no date/.test(await text()));
  ok('one filled button, and it is not tax advice, said once', (await page.locator(S + ' .btn.primary').count()) === 1 && (await text()).match(/not tax advice/g).length === 1);
  await page.selectOption('#tp-start', '04-06'); await sleep(200);
  ok('a tax year from 6 April, kept', (await page.locator(S + ' .mn-year-now').innerText()) === '2026/27' && /6 Apr 2026|Apr 6, 2026/.test(await text()) && /5 Apr 2027|Apr 5, 2027/.test(await text()) && await page.evaluate(() => import('./js/store.js').then(s => s.db.billing.taxYear === '04-06')));
  ok('…with a time that never beats the bank details of another device', await page.evaluate(() => import('./js/store.js').then(s => s.db.billing.updatedAt < 1e6)));
  ok('only that year’s records: one cost without a receipt left', /1 cost has no receipt/.test(await text()), await text());
  await page.locator(S + ' .tp-in summary').click();
  ok('what’s in it, each with its count', /Costs\s*3/.test(await page.locator(S + ' .tp-in').innerText()) && /Merch sales\s*1/.test(await page.locator(S + ' .tp-in').innerText()), await page.locator(S + ' .tp-in').innerText());

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#tp-make')]);
  ok('one .zip, named by the tax year', dl.suggestedFilename() === 'tourbook-tax-2026-27.zip', dl.suggestedFilename());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-tax-')), file = path.join(dir, 'pack.zip'); await dl.saveAs(file);
  let test = ''; try { test = execFileSync('unzip', ['-t', file], { encoding: 'utf8' }); execFileSync('unzip', ['-q', file, '-d', path.join(dir, 'out')]); } catch (e) { test = String(e); }
  ok('unzip opens it and every CRC is right', /No errors detected/.test(test), test);
  const at = n => path.join(dir, 'out', n), read = n => (fs.existsSync(at(n)) ? fs.readFileSync(at(n), 'utf8') : '');
  const pics = fs.existsSync(at('receipts')) ? fs.readdirSync(at('receipts')).sort() : [];
  ok('the receipts: named by day and what, no name twice, the bytes as they were', pics.length === 2 && pics.every(n => /^2026-05-02 Splitter van big( 2)?\.png$/.test(n)) && fs.readFileSync(at('receipts/' + pics[0])).equals(png), pics.join(' | '));
  const rows = n => read(n).trim().split('\n');
  ok('the costs name their receipts', /Splitter/.test(read('costs.csv')) && /receipts\/2026-05-02 Splitter van big\.png; receipts\//.test(read('costs.csv')) && !/Old diesel/.test(read('costs.csv')) && rows('costs.csv').length === 4, read('costs.csv'));
  ok('invoices, shows, mileage and merch of the tax year only, with no formulas', rows('invoices.csv').length === 2 && /INV-2/.test(read('invoices.csv')) && rows('shows.csv').length === 4 && /'=HYPERLINK/.test(read('costs.csv')) && !/(^|,)"?=/m.test(read('merch-sales.csv') + read('costs.csv')) && rows('mileage.csv').length === 2 && /2026-05-02,Tee,2,20\.00,40\.00/.test(read('merch-sales.csv')) && rows('merch-sales.csv').length === 2, read('merch-sales.csv') + read('shows.csv'));
  const sum = read('summary.html').replace(/<style>[\s\S]*?<\/style>/, '');
  ok('the summary: a column per currency, never added together', /<th[^>]*>GBP<\/th><th[^>]*>EUR<\/th>/.test(sum) && /Earned: 2 bookings done, before tax<\/td><td[^>]*>£500\.00<\/td><td[^>]*>€800\.00/.test(sum) && !/1,300/.test(sum), sum.slice(0, 1500));
  ok('…merch, costs and mileage', /Merch sold<\/td><td[^>]*>£40\.00/.test(sum) && /Costs<\/td><td[^>]*>£249\.50/.test(sum) && /Mileage: 20 mi<\/td><td[^>]*>£9\.00/.test(sum));
  ok('…what was paid on last year’s invoice, what is missing, names made safe', /Paid this year on invoices from other years/.test(sum) && /INV-1/.test(sum) && /1 cost has no receipt/.test(sum) && /1 receipt isn’t on this device/.test(sum) && !/<b>Lane/.test(sum));
  fs.rmSync(dir, { recursive: true, force: true });
  ok('the button is back, and the sheet still open', (await page.locator('#tp-make').innerText()) === 'Download' && await page.locator('#tp-make').isEnabled());

  await page.locator(S + ' .due-line', { hasText: 'no receipt' }).click(); await page.waitForSelector('.sheet[aria-label="Costs & receipts"]');
  ok('a missing line opens the place to put it right', true); await page.keyboard.press('Escape'); await sleep(200);
  await page.click('#tp-prev'); await sleep(200);
  ok('the tax year before', (await page.locator(S + ' .mn-year-now').innerText()) === '2025/26' && /1 cost has no receipt/.test(await text()));
  await page.keyboard.press('Escape'); await sleep(200);

  // The commission (js/commission.js): both calendar years' rows that fall in the tax year, and none from before it.
  await page.clock.setFixedTime(new Date('2027-02-01T12:00:00')); await licenceAt(page);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.billing = { ...d.billing, commission: { name: '=x', rate: 10, on: 'gross' } };
    d.bookings.push({ id: 'b-jan', kind: 'show', status: 'done', date: '2027-01-10', title: 'January', updatedAt: 1, deal: { type: 'guarantee', fee: 200 } }); })));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await go(page, 'money'); await moreTool(page, 'Tax pack'); await page.waitForSelector(S + ' .tp-in'); await sleep(300);
  const [d2] = await Promise.all([page.waitForEvent('download'), page.click('#tp-make')]), com = fs.readFileSync(await d2.path(), 'latin1');
  ok('the commission goes in, for the tax year, text guarded and amounts as they are', /commission\.csv/.test(com) && /2026-05-02,[^\n]*,'=x,10,[^\n]*,50\.00,GBP/.test(com) && /2027-01-10,January,[^\n]*,'=x,10,[^\n]*,20\.00,GBP/.test(com) && !/2026-03-20,Before April,[^\n]*,'=x/.test(com), (com.match(/Date,Show,Act,Who[\s\S]{0,500}/) || [''])[0]);
  await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.bookings.length = 0; d.trips.length = 0; d.merchlog.length = 0; }); return import('./js/tax-pack.js').then(m => m.openTaxPack({ year: 2026 })); }));
  await page.waitForSelector(S);
  ok('with nothing yet: one sentence, one button', (await page.locator(S + ' .empty').count()) === 1 && (await page.locator(S + ' .btn.primary').count()) === 1 && !(await page.locator('#tp-make').count()));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
