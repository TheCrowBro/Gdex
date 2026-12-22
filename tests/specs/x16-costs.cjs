// Costs & receipts (js/costs.js, js/blocks/budget.js): a cost's receipts from its row in the Costs box and from its form,
// gone with the cost; Money → More → Costs & receipts: the year's total, by category, each booking folded, the costs
// without a receipt, a cost added to a booking, the spreadsheet and the printed receipts; a copied booking's costs are its own.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const shot = (name = 'receipt.png') => ({ name, mimeType: 'image/png', buffer: png });
const pdf = { name: 'hotel.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') };
const S = '.sheet[aria-label="Costs & receipts"]', R = '.sheet[aria-label="Receipts"]';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const db = fn => page.evaluate(`import('./js/store.js').then(s => (${fn})(s))`);
  const Y = new Date().getFullYear();
  // Known costs and nothing else: a past show, a coming one, a cancelled one, one last year, one with the night's costs,
  // and what a backup edited by hand can hold.
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => { d.bookings.forEach(b => { b.budget = []; if (b.settlement) b.settlement.costs = []; }); });
    const t = new Date(), iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const add = (id, date, title, more) => s.upsert('bookings', { id, kind: 'show', status: 'confirmed', date, title, ...more });
    add('c-past', `${Y}-01-01`, 'New Year at the Hall', { status: 'done', budget: [{ id: 'k-van', cat: 'Van hire', desc: 'Splitter van', amount: 200 }, { id: 'k-fuel', cat: 'Fuel', desc: 'Diesel', amount: '40.50' }], settlement: { costs: [{ desc: 'Strings', amount: 9.5 }] } });
    add('c-next', iso(new Date(t.getFullYear() + 1, 0, 9)), 'Next year', { budget: [{ id: 'k-next', cat: 'Travel', desc: 'Train', amount: 70 }] });
    add('c-off', `${Y}-01-02`, 'Called off', { status: 'cancelled', budget: [{ id: 'k-off', cat: 'Accommodation', desc: 'Hotel, no refund', amount: 100 }] });
    add('c-old', `${Y - 1}-06-01`, 'Last summer', { status: 'done', budget: [{ id: 'k-old', cat: 'Crew', desc: 'FOH', amount: 150 }] });
    add('c-odd', `${Y}-01-03`, 'Odd one', { budget: [null, 'x', { cat: 7, desc: '=1+1', amount: 'lots' }, { desc: 'No id', amount: 5 }] });
  }), Y);

  /* ---------------- the Costs box ---------------- */
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('c-past', { box: 'budget' })));
  await page.waitForSelector('#blk-budget .mn-cost'); await sleep(300);
  ok('each cost has one way to its receipts, with no count while it has none', (await page.locator('#blk-budget .cr-clip').count()) === 2 && (await page.locator('#blk-budget .cr-clip').allInnerTexts()).every(t => !/\d/.test(t)) && /Add a receipt for Splitter van/.test(await page.locator('[data-fk="cr-k-van"]').getAttribute('aria-label')));
  await page.click('[data-fk="cr-k-van"]'); await page.waitForSelector(R);
  ok('its sheet says which cost it is', /Splitter van/.test(await page.locator(R).innerText()) && /\$200/.test(await page.locator(R).innerText()));
  await page.setInputFiles('#cr-file', [shot('van.png')]);
  await page.waitForSelector(R + ' .fl-thumb');
  ok('a receipt added shows in the sheet at once', (await db(`s => s.db.files.filter(f => f.of === 'receipt' && f.ownerId === 'k-van').length`)) === 1);
  await page.keyboard.press('Escape'); await sleep(300);
  ok('…and the row counts it; the focus is back on it', /1/.test(await page.locator('[data-fk="cr-k-van"]').innerText()) && await page.evaluate(() => (document.activeElement || {}).dataset?.fk === 'cr-k-van'), await page.locator('[data-fk="cr-k-van"]').innerText());
  await page.click('#mn-cost-add'); await page.waitForSelector('.sheet[aria-label="Add a cost"]');
  ok('the form keeps to five fields in view', (await topSheet(page).locator('.field').count()) <= 5);
  await topSheet(page).locator('[data-key=desc]').fill('Parking'); await topSheet(page).locator('[data-key=amount]').fill('12');
  await page.setInputFiles('#cr-new-file', [shot('parking.png')]);
  ok('the form names the receipt picked', /parking\.png/.test(await topSheet(page).innerText()));
  await topSheet(page).locator('button[type=submit]').click(); await sleep(900);
  const park = await db(`s => { const c = s.byId('bookings', 'c-past').budget.find(x => x.desc === 'Parking'); return c && { ...c, files: s.db.files.filter(f => f.ownerId === c.id).length }; }`);
  ok('a cost added with its receipt: the row, then the file, and nothing else on the row', park && park.amount === 12 && park.files === 1 && Object.keys(park).sort().join() === 'amount,cat,desc,files,id', JSON.stringify(park));
  await page.locator('#blk-budget .mn-cost', { hasText: 'Parking' }).click(); await page.waitForSelector('.sheet[aria-label="Edit cost"]');
  await topSheet(page).locator('.btn.danger').click(); await sleep(400);
  ok('a cost removed takes its receipt, with a tombstone', await db(`s => !s.db.files.some(f => f.ownerId === '${park && park.id}') && Object.keys(s.db.deleted).length > 0 && s.byId('bookings', 'c-past').budget.length === 2`));

  /* ---------------- the year ---------------- */
  await go(page, 'money');
  ok('Money’s More has Costs & receipts', (await moreNames(page)).includes('Costs & receipts'));
  await moreTool(page, 'Costs & receipts'); await page.waitForSelector(S);
  const text = () => page.locator(S).innerText();
  ok('the year’s total first (the night’s costs and a cancelled booking’s too, as each box counts them)', /\$355\s*in 20\d\d/.test(await text()), (await text()).slice(0, 300));
  ok('one main button', (await page.locator(S + ' .btn.primary').count()) === 1);
  const cats = await page.locator(S + ' .cr-cat').allInnerTexts();
  ok('then by category, the most first', /Van hire/.test(cats[0]) && /\$200/.test(cats[0]) && /Accommodation/.test(cats[1]), cats.join(' | '));
  ok('each booking folded, the newest first, with its total', (await page.locator(S + ' details.twirl').count()) === 3 && (await page.locator(S + ' details[open]').count()) === 0 && /New Year at the Hall/.test(await page.locator(S + ' details').last().innerText()) && /\$250/.test(await page.locator(S + ' details').last().innerText()));
  await page.locator(S + ' details').last().locator('summary').click();
  ok('its costs inside, the night’s own among them', /Strings/.test(await page.locator(S + ' details').last().innerText()) && (await page.locator(S + ' details').last().locator('.mn-cost').count()) === 3);
  const chip = page.locator(S + ' #cr-missing');
  ok('Without a receipt counts the costs that have none', /Without a receipt \(3\)/.test(await chip.innerText()), await chip.innerText());
  await chip.click();
  ok('…and shows only those, open', (await chip.getAttribute('aria-pressed')) === 'true' && !/Splitter van|Strings/.test(await page.locator(S + ' .cr-list').innerText()) && /Diesel/.test(await page.locator(S + ' .cr-list').innerText()));
  await page.locator(S + ' [data-fk="cr-k-fuel"]').click(); await page.waitForSelector(R);
  await page.setInputFiles('#cr-file', [pdf]); await page.waitForSelector(R + ' .fl-thumb'); await page.keyboard.press('Escape'); await sleep(300);
  ok('adding one there takes it off the list', /\(2\)/.test(await chip.innerText()) && !/Diesel/.test(await page.locator(S + ' .cr-list').innerText()));
  await chip.click();

  await page.click('#cr-add'); await page.waitForSelector('.sheet[aria-label="Add a cost"]');
  ok('+ Cost asks which booking, in five fields', (await topSheet(page).locator('.field').count()) === 5 && (await topSheet(page).locator('[data-key=bookingId] option').count()) > 2);
  await topSheet(page).locator('[data-key=bookingId]').selectOption('c-past'); await topSheet(page).locator('[data-key=cat]').selectOption('Marketing'); await topSheet(page).locator('[data-key=amount]').fill('45');
  await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  ok('it goes on that booking, and the total follows', (await db(`s => s.byId('bookings', 'c-past').budget.some(c => c.cat === 'Marketing' && c.amount === 45)`)) && /\$400/.test(await text()));

  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, `Costs ${Y} (CSV)`, S)]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('the spreadsheet: one row a cost, the currency, whether it has a receipt, no formulas', /Splitter van,200\.00,USD,yes/.test(csv) && /Hotel, no refund",100\.00,USD,no/.test(csv) && /'=1\+1/.test(csv) && !/Last summer/.test(csv) && csv.trim().split('\n').length === 8, csv);
  await page.evaluate(() => { window.print = () => { window.printed = true; }; });
  await moreTool(page, 'Save receipts', S); await page.waitForFunction(() => window.printed);
  const doc = await page.evaluate(() => { const r = document.getElementById('print-root'); return { text: r.textContent, imgs: [...r.querySelectorAll('img')].map(i => i.naturalWidth) }; });
  ok('the printed receipts: each picture with its date, booking and amount; a PDF is named', doc.imgs.length === 1 && doc.imgs[0] > 0 && /New Year at the Hall/.test(doc.text) && /\$200/.test(doc.text) && /hotel\.pdf/.test(doc.text), JSON.stringify(doc));
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

  await page.click(S + ' #cr-prev'); await sleep(200);
  ok('last year has its own', /\$150\s*in/.test(await text()) && /Last summer/.test(await text()));
  await page.click(S + ' #cr-prev').catch(() => {});
  await page.keyboard.press('Escape'); await sleep(200);
  await db(`s => { s.update(d => { d.bookings.forEach(b => { b.budget = []; if (b.settlement) b.settlement.costs = []; }); }); }`);
  await moreTool(page, 'Costs & receipts'); await page.waitForSelector(S);
  ok('with no costs: one sentence, one button, no More', (await page.locator(S + ' .empty').count()) === 1 && (await page.locator(S + ' .btn.primary').count()) === 1 && (await page.locator(S + ' .more-btn').count()) === 0);
  await page.keyboard.press('Escape');

  /* ---------------- a copy ---------------- */
  ok('a copied booking’s costs are its own, so deleting one never takes the other’s receipts', await page.evaluate(() => import('./js/pages/bookings.js').then(m => { const c = m.copyOf({ id: 'q', kind: 'show', date: '2026-01-01', budget: [{ id: 'k1', cat: 'Fuel', desc: 'x', amount: 1 }] }, '2026-02-01').budget; return c.length === 1 && c[0].id && c[0].id !== 'k1' && c[0].desc === 'x'; })));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
