// Profit by show and tour (item 19 of the thirty; js/profit.js): Money → ⋯ More → Profit by show. The year's total and how it
// adds up, best to worst, no cost counted twice (the Costs box, the night's costs, fuel and mileage, shares), the same
// figures as the Settlement box and Money, shows with no costs, currencies apart, tours, a year at a time, the spreadsheet,
// a backup edited by hand, the roles and 320 px with extra-large text.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Profit by show"]';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const Y = new Date().getFullYear();
  // Only these shows. A: 1,000 in, merch 100, costs 200 (40 of it fuel) + 50 on the night, 100 of mileage: 60 of it counted.
  // B: no costs. C: a loss. D: an invoice in euros. E: a tour with G still to come. F: last year. Then what is not counted.
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => { d.bookings = []; d.trips = []; d.tours = [{ id: 't1', name: 'Spring run' }, { id: 't2', name: 'Not yet' }]; d.merchlog = []; });
    const ppl = s.db.people.slice(0, 2).map(p => p.id), add = (id, date, title, more) => s.upsert('bookings', { id, kind: 'show', status: 'done', date, title, people: [], ...more });
    const flat = fee => ({ type: 'guarantee', fee });
    add('pA', `${Y}-01-01`, 'Alpha', { status: 'settled', deal: flat(1000), people: ppl, budget: [{ id: 'b1', cat: 'Fuel', desc: 'Diesel', amount: 40 }, { id: 'b2', cat: 'Van hire', desc: 'Van', amount: 160 }], settlement: { tickets: 10, merchTotal: 100, costs: [{ desc: 'Strings', amount: 50 }], paid: { [ppl[0]]: { at: `${Y}-01-02`, how: 'cash', amount: 425 } } } });
    add('pB', `${Y}-01-02`, 'Bravo', { deal: flat(500) });
    add('pC', `${Y}-01-03`, 'Charlie', { deal: flat(100), budget: [{ id: 'b3', cat: 'Crew', desc: 'FOH', amount: 150 }], tourId: 't1' });
    add('pD', `${Y}-01-04`, 'Delta', { deal: flat(700), budget: [{ id: 'b4', cat: 'Travel', desc: 'Train', amount: 80 }], invoice: { number: '9', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Show', qty: 1, price: 800 }], payments: [] } });
    add('pE', `${Y}-01-05`, 'Echo', { deal: flat(400), budget: [{ id: 'b5', cat: 'Crew', desc: 'FOH', amount: 100 }], tourId: 't1' });
    add('pF', `${Y - 1}-06-01`, 'Foxtrot', { deal: flat(300), budget: [{ id: 'b6', cat: 'Crew', desc: 'FOH', amount: 30 }] });
    add('pG', `${Y + 1}-01-08`, 'Golf', { status: 'confirmed', deal: flat(999), tourId: 't1' });
    add('pH', `${Y}-01-01`, 'Hotel', { status: 'cancelled', deal: flat(999), budget: [{ id: 'b7', cat: 'Accommodation', desc: 'Room', amount: 90 }] });
    if (new Date().getMonth() || new Date().getDate() > 1) add('pI', `${Y}-01-01`, 'India', { status: 'confirmed', deal: flat(999) });
    s.upsert('trips', { id: 'tr1', bookingId: 'pA', date: `${Y}-01-01`, from: 'Home', to: 'Alpha', distance: 100, back: true, unit: 'mi', rate: 0.5, currency: '$', code: 'USD' });
  }), Y);
  const sh = page.locator(S), text = () => sh.innerText(), row = name => sh.locator('details', { hasText: name });
  const flat = async l => (await l.innerText()).replace(/\s+/g, ' ');

  /* ---------------- where it is ---------------- */
  for (const r of ['producer', 'manager', 'band', 'solo', 'all']) { await role(page, r); await go(page, 'money'); ok(`${r}: Profit by show is under Money’s More, once`, (await moreNames(page)).filter(n => n === 'Profit by show').length === 1); }

  /* ---------------- the year ---------------- */
  // A: 1100 − 250 − 60 = 790. B 500, C −50, D €800 − 80, E 300. Yours: 790 + 500 − 50 − 80 + 300 = 1460.
  await moreTool(page, 'Profit by show'); await page.waitForSelector(S);
  const head = await flat(sh.locator('.cr-total'));
  ok('what was kept comes first, one sum per currency, never added together', /\$1,460 USD ?€800 EUR kept in/.test(head), head);
  const sum = await flat(sh.locator('#pf-sum'));
  ok('how it adds up: what came in, the costs, the mileage beyond the fuel already in them', /\$2,100 USD \+ €800 EUR came in/.test(sum) && /\$580/.test(sum) && /\$60 on mileage/.test(sum) && /5 shows, 1 with no costs entered/.test(sum), sum);
  const left = await flat(sh.locator('#pf-left'));
  ok('what is left out is said once: a played show not marked done, and what cancelled ones cost', /\$90/.test(left) && (/1 played show/.test(left) || (new Date().getMonth() === 0 && new Date().getDate() === 1)), left);
  const names = await sh.locator('details .twirl-name').allInnerTexts();
  ok('best to worst; one in another currency is not ranked against yours', names.join() === 'Alpha,Bravo,Echo,Charlie,Delta', names.join());
  ok('all folded, one short line each', (await sh.locator('details[open]').count()) === 0 && /Alpha .*kept 72% \$790/.test(await flat(row('Alpha').locator('summary'))), await flat(row('Alpha').locator('summary')));
  const bravo = await flat(row('Bravo'));
  ok('a show without costs says so, and claims no percentage', /no costs entered/.test(bravo) && !/%|kept/.test(bravo), bravo);
  ok('a loss is called one', /lost/.test(await flat(row('Charlie'))) && /−\$50/.test(await flat(row('Charlie'))) && !/%/.test(await flat(row('Charlie'))), await flat(row('Charlie')));

  /* ---------------- one show ---------------- */
  await row('Alpha').locator('summary').click();
  const a = await flat(row('Alpha').locator('.twirl-body'));
  ok('tapped: fee, merch, costs, mileage, kept', /Fee \$1,000 Merch \$100 Costs −\$250 Mileage −\$60 Kept \$790/.test(a), a);
  ok('fuel is not taken off twice, and it says why', /fuel/.test(a) && /\$40/.test(a), a);
  ok('the shares are how it is split, not a cost; the difference from the settlement in one line', /settlement shares \$850 between 2 people/.test(a) && /leaves out mileage/.test(a) && /\$425 paid/.test(a), a);
  const settled = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => m.settle(s.byId('bookings', 'pA')).profit));
  ok('…and it is the Settlement box’s own profit', settled === 850, String(settled));
  await row('Delta').locator('summary').click();
  const d = await flat(row('Delta').locator('.twirl-body'));
  ok('an invoice abroad: billed in its own currency, the costs in yours', /Invoiced €800 .*Costs −\$80/.test(d) && /−\$80 USD ?€800 EUR/.test(d), d);
  await row('Bravo').locator('summary').click(); await row('Bravo').getByRole('button', { name: '+ Cost' }).click();
  await page.waitForSelector('.sheet[aria-label="Add a cost"]'); await topSheet(page).locator('[data-key=amount]').fill('100'); await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  ok('a cost added from there counts at once, with the show still open', /kept 80% \$400/.test(await flat(row('Bravo').locator('summary'))) && (await row('Bravo').getAttribute('open')) != null && !/no costs/.test(await text()), await flat(row('Bravo')));

  /* ---------------- tours ---------------- */
  await sh.locator('#pf-tours').click();
  const tour = await flat(sh.locator('.pf-list'));
  ok('Tours: only one with shows done, and how many of its shows', (await sh.locator('.pf-list details').count()) === 1 && /Spring run 2 of 3 shows · kept 50% \$250/.test(tour), tour);
  await row('Spring run').locator('summary').click();
  ok('its lines are its shows’ added up', /Fees \$500 Costs −\$250 Kept \$250/.test(await flat(row('Spring run').locator('.twirl-body'))), await flat(row('Spring run').locator('.twirl-body')));
  await row('Spring run').getByRole('button', { name: 'Open the tour' }).click(); await page.waitForSelector('.sheet[aria-label="Tour"]');
  ok('it opens the tour', /Spring run/.test(await topSheet(page).innerText()));
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- the spreadsheet, another year ---------------- */
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, `Profit ${Y} (CSV)`, S)]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('the spreadsheet: a row a show, one more for a second currency', /Alpha,,,1000\.00,100\.00,250\.00,60\.00,790\.00,yes,USD/.test(csv) && /Echo,,Spring run,400\.00/.test(csv) && /Delta,,,800\.00,0\.00,0\.00,0\.00,800\.00,yes,EUR/.test(csv) && /Delta,,,0\.00,0\.00,80\.00,0\.00,-80\.00,yes,USD/.test(csv) && csv.trim().split('\n').length === 7, csv);
  await sh.locator('#pf-prev').click();
  ok('last year has its own, with no Tours to pick', /\$270\s*kept in/.test(await text()) && /Foxtrot/.test(await text()) && (await sh.locator('#pf-tours').count()) === 0, await text());
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- the same as Money ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => { s.remove('trips', 'tr1'); s.remove('bookings', 'pD'); }));
  await go(page, 'money');
  const money = await flat(page.locator('.mn-act').first());
  await moreTool(page, 'Profit by show'); await page.waitForSelector(S);
  ok('with no mileage it is the profit Money gives', /profit \$1,500/.test(money) && /\$1,500 kept in/.test(await flat(sh.locator('.cr-total'))), money + ' | ' + await flat(sh.locator('.cr-total')));
  await row('Alpha').locator('summary').click();
  await row('Alpha').getByRole('button', { name: 'Open the show' }).click(); await page.waitForSelector('#blk-settlement[open]');
  ok('Open the show goes to its settlement, which says the same', !(await page.locator(S).count()) && /\$850/.test(await page.locator('#blk-settlement .sh-st-totals').innerText()));

  /* ---------------- odd data, long lists, small screens ---------------- */
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => { d.bookings.push({ id: 'odd', kind: 'show', status: 'done', date: `${Y}-01-06`, title: 'Odd', people: 'x', deal: 'y', budget: [null, 'x', { cat: 7, amount: 'lots' }], settlement: { costs: [null, 3], merch: [null], paid: 7, shares: 4 } }, { id: 'odd2', kind: 'show', status: 'done', date: 'soon' }); d.trips.push({ id: 'to', bookingId: 'odd', distance: 'far', rate: null }); });
    for (let i = 0; i < 6; i++) s.upsert('bookings', { id: 'l' + i, kind: 'show', status: 'done', date: `${Y}-01-07`, title: 'The Remarkably Long Named Orchestra ' + i, people: [], deal: { type: 'guarantee', fee: 100000 + i }, budget: [{ id: 'bb' + i, cat: 'Fuel', desc: '', amount: 1 }] });
  }), Y);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"text":"xlarge"}')); await page.reload(); await sleep(900);
  await page.evaluate(() => import('./js/profit.js').then(m => m.openProfit())); await page.waitForSelector(S);
  ok('a long year shows the first few, then Show all', (await sh.locator('.pf-list details').count()) === 5 && /Show all \(11\)/.test(await text()), await text());
  await sh.locator('#pf-all').click(); await row('Odd').locator('summary').click();
  ok('odd records in a backup break nothing', (await sh.locator('.pf-list details').count()) === 11 && /Kept \$0/.test(await flat(row('Odd'))), await flat(row('Odd')));
  ok('no sideways scroll at 320 px with extra-large text', await page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }));
  await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.bookings = d.bookings.filter(b => b.id === 'pG'); }); })); await go(page, 'money');
  await moreTool(page, 'Profit by show'); await page.waitForSelector(S);
  ok('with no show done: one sentence, one button, no More', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.btn.primary').count()) === 1 && (await sh.locator('.more-btn').count()) === 0);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
