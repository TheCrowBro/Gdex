// Tour budget (item 17 of the next thirty; js/tour-budget.js): a tour's ⋯ More → Budget. None yet, the form (five boxes in view,
// the rest folded), over and under in words, the costs, the night and mileage with fuel counted once, cancelled shows, fees,
// another currency apart, the one line in the tour's totals, odd records, the roles, read-only, 320 px, no console errors.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const TOUR = '.sheet[aria-label="Tour"]', T = page.locator(TOUR), B = page.locator('.sheet[aria-label="Tour budget"]'), F = page.locator('.sheet[aria-label="Budget"]');
  const flat = async l => (await l.innerText()).replace(/\s+/g, ' ');
  const db = f => page.evaluate(`import('./js/store.js').then(s => JSON.parse(JSON.stringify((${f})(s) ?? null)))`);
  const row = c => B.locator('.tbg-row').filter({ has: page.locator('.twirl-name', { hasText: new RegExp(`^${c}$`) }) });
  const field = l => F.locator('.field').filter({ has: page.locator('label', { hasText: new RegExp(`^${l}$`) }) }).locator('input');
  const save = async () => { await F.locator('button[type=submit]').click(); await sleep(300); };
  const openTour = async (id = 't1') => { await page.evaluate(i => import('./js/tours.js').then(m => m.openTour(i)), id); await T.waitFor(); await sleep(200); };
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b17-${n}.png` }); };
  // A: $1,000, fuel 40 and a van 160, 50 on the night, 100 of mileage (60 beyond its fuel). B: $500, crew 150. C: an offer.
  // D: cancelled, its room paid. E: on no tour.
  await page.evaluate(() => import('./js/store.js').then(s => {
    const y = new Date().getFullYear() + 1, flat = fee => ({ type: 'guarantee', fee });
    s.update(d => { d.bookings = []; d.trips = []; d.merchlog = []; d.tours = [{ id: 't1', name: 'Spring run' }]; });
    const add = (id, day, more) => s.upsert('bookings', { id, kind: 'show', status: 'confirmed', date: `${y}-03-0${day}`, title: id, people: [], tourId: 't1', ...more });
    add('A', 1, { deal: flat(1000), budget: [{ id: 'a1', cat: 'Fuel', desc: '', amount: 40 }, { id: 'a2', cat: 'Van hire', desc: '', amount: 160 }], settlement: { costs: [{ desc: 'Strings', amount: 50 }] } });
    add('B', 2, { deal: flat(500), budget: [{ id: 'b1', cat: 'Crew', desc: '', amount: 150 }] });
    add('C', 3, { status: 'offer', deal: flat(700) });
    add('D', 4, { status: 'cancelled', deal: flat(900), budget: [{ id: 'd1', cat: 'Accommodation', desc: '', amount: 90 }] });
    add('E', 5, { tourId: '', deal: flat(900), budget: [{ id: 'e1', cat: 'Crew', desc: '', amount: 999 }] });
    s.upsert('trips', { id: 'tr1', bookingId: 'A', date: `${y}-03-01`, from: 'Home', to: 'A', distance: 100, back: true, unit: 'mi', rate: 0.5, currency: '$', code: 'USD' });
  }));

  /* ---------------- none yet ---------------- */
  await openTour();
  ok('no budget: the tour’s page says nothing about one', (await T.locator('#tr-budget').count()) === 0);
  ok('Budget is under the tour’s More, once', (await moreNames(page, TOUR)).filter(n => n === 'Budget').length === 1);
  await moreTool(page, 'Budget', TOUR); await B.waitFor();
  ok('none yet: one sentence and one button', (await B.locator('.empty p').count()) === 1 && (await B.locator('.sheet-body button').count()) === 1);
  await B.locator('#tbg-edit').click(); await F.waitFor();
  const seen = await F.locator('.field').evaluateAll(e => e.filter(x => x.checkVisibility()).length);
  ok('the form shows five boxes, and folds the rest', seen === 5 && (await F.locator('.field').count()) === 15 && (await F.locator('details[open]').count()) === 0, String(seen));
  await sleep(350); await shot('form'); await F.locator('button[type=submit]').click(); await sleep(150);
  ok('an empty form is not a budget', (await F.count()) === 1 && (await db(s => !s.byId('tours', 't1').budget)));

  /* ---------------- under ---------------- */
  await field('Fees expected').fill('2000'); await field('Fuel').fill('150'); await field('Accommodation').fill('300'); await field('Crew').fill('100');
  await F.locator('details > summary').click(); await field('Van hire').fill('200'); await save();
  const kept = await db(s => s.byId('tours', 't1').budget);
  ok('kept on the tour: the fees, the currency and a line a category', kept.income === 2000 && kept.currency === '$' && kept.lines.length === 4 && kept.lines.every(l => l.id && l.amount > 0) && kept.lines.map(l => l.cat).join() === 'Fuel,Van hire,Accommodation,Crew', JSON.stringify(kept));
  // Spent: fuel 40 + 60 of mileage, van 160, night 50, crew 150, room 90 = 550 of 750.
  const head = await flat(B.locator('.tbg-head'));
  ok('the answer first, in words: $200 under budget', /Spring run \$200 under budget \$550 in costs so far, \$750 planned/.test(head), head);
  ok('fuel in the costs and the mileage that covers it count once', /\$100 of \$150 planned \$50 under/.test(await flat(row('Fuel'))), await flat(row('Fuel')));
  ok('a cost over its plan says so', /\$150 of \$100 planned \$50 over/.test(await flat(row('Crew'))), await flat(row('Crew')));
  ok('one with no plan says so', /\$50, not planned \$50 over/.test(await flat(row('On the night'))), await flat(row('On the night')));
  ok('what a cancelled show cost still counts', /\$90 of \$300 planned \$210 under/.test(await flat(row('Accommodation'))), await flat(row('Accommodation')));
  const order = await B.locator('.tbg-row .twirl-name').allInnerTexts();
  ok('those over budget come first', order.join() === 'Crew,On the night,Fuel,Van hire,Accommodation', order.join());
  ok('the same costs Profit by show takes off', await page.evaluate(() => Promise.all([import('./js/tour-budget.js'), import('./js/profit.js'), import('./js/store.js')]).then(([b, p, s]) => { const x = b.tourBudget(s.byId('tours', 't1')), sum = ['A', 'B', 'C', 'D'].map(i => p.figures(s.byId('bookings', i))).reduce((n, f) => n + f.costs.mine + f.miles.mine, 0); return Math.abs(x.spent - sum) < 0.005; })));
  ok('one filled button, and the fees folded with a line', (await B.locator('.btn.primary').count()) === 1 && (await B.locator('details[open]').count()) === 0 && /\$500 short in fees/.test(await flat(B.locator('.tbg-fees summary'))), await flat(B.locator('.tbg-fees summary')));
  await shot('under');
  await B.locator('.tbg-fees summary').click();
  const fees = await flat(B.locator('.tbg-fees .twirl-body'));
  ok('fees agreed, not offered, and what is left', /Fees planned \$2,000 Fees agreed \$1,500 Left after costs, planned \$1,250 Left after costs, so far \$950 1 show not agreed yet/.test(fees), fees);
  await page.keyboard.press('Escape'); await sleep(200);
  ok('the tour’s totals have one line', (await flat(T.locator('#tr-budget'))) === 'Budget: $200 under', await flat(T.locator('#tr-budget')));
  await shot('tour');

  /* ---------------- over, live, another currency ---------------- */
  await moreTool(page, 'Budget', TOUR); await B.waitFor();
  await page.evaluate(() => import('./js/store.js').then(s => { const b = s.byId('bookings', 'B'); s.patch('bookings', 'B', { budget: [...b.budget, { id: 'b2', cat: 'Marketing', desc: '', amount: 500 }], invoice: { number: '9', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Show', qty: 1, price: 800 }], payments: [] } }); }));
  await sleep(300);
  const over = await flat(B);
  ok('a cost added to a show is there at once: $300 over budget', /\$300 over budget/.test(over) && (await B.locator('.tbg-head .mn-late').count()) === 1, over);
  ok('fees in another currency are listed apart, never added', /not counted: €800( EUR)? in fees/.test(over) && /\$1,000 short in fees/.test(over), over);
  ok('six costs: five, then Show all', (await B.locator('.tbg-row').count()) === 5 && /Show all \(6\)/.test(over)); await B.locator('#tbg-all').click();
  ok('Show all shows them', (await B.locator('.tbg-row').count()) === 6); await shot('over');
  await B.locator('#tbg-edit').click(); await F.waitFor();
  ok('editing keeps what was typed, four planned costs in view', (await field('Van hire').inputValue()) === '200' && (await field('Van hire').isVisible()) && (await F.locator('.field').evaluateAll(e => e.filter(x => x.checkVisibility()).length)) === 5);
  await field('Crew').fill('400'); await save();
  ok('on the plan exactly: on budget', /On budget/.test(await flat(B.locator('.tbg-head'))), await flat(B.locator('.tbg-head')));
  ok('a line keeps its id when it is changed', await db(s => s.byId('tours', 't1').budget.lines.find(l => l.cat === 'Crew').id) === kept.lines[3].id);
  await page.evaluate(() => import('./js/store.js').then(s => { const { budget, ...t } = s.byId('tours', 't1'); s.upsert('tours', { ...t, budget: { ...budget, currency: '£', code: 'GBP' } }); })); await sleep(250);
  const abroad = await flat(B);
  ok('a budget in another currency is not compared, and says why', /£1,050( GBP)? planned/.test(abroad) && /can’t be compared/.test(abroad) && (await B.locator('.tbg-row').count()) === 0 && !/over|under/.test(abroad), abroad);

  /* ---------------- only fees, deleting, odd records ---------------- */
  await db(s => { s.patch('tours', 't1', { budget: { income: 900, currency: '$', lines: [] } }); }); await sleep(250);
  ok('fees alone: how they compare, and no cost called over a plan it never had', /\$100 more in fees \$1,050 in costs so far\./.test(await flat(B.locator('.tbg-head'))) && (await B.locator('.tbg-row').count()) === 0, await flat(B.locator('.tbg-head')));
  ok('…and in the tour’s line', await page.evaluate(() => Promise.all([import('./js/tour-budget.js'), import('./js/store.js')]).then(([b, s]) => b.budgetLine(s.byId('tours', 't1')).textContent)) === 'Budget: fees $100 more');
  await B.locator('#tbg-edit').click(); await F.locator('.btn.danger').click(); await sleep(300);
  ok('deleted: the budget goes, the tour stays', (await B.locator('.empty').count()) === 1 && await db(s => { const t = s.byId('tours', 't1'); return t && !('budget' in t); }));
  await page.keyboard.press('Escape'); await sleep(200);
  ok('…and so does its line', (await T.locator('#tr-budget').count()) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => {
    d.tours.push({ id: 't2', name: 7, budget: { income: 'lots', currency: 4, lines: [null, 3, { cat: 'Rockets', amount: '20' }, { cat: 'Rockets', amount: 5 }, { cat: 'Crew', amount: -9 }] } }, { id: 't3', name: 'Bad', budget: 'x' });
    d.bookings.push({ id: 'odd', kind: 'show', status: 'done', date: 'soon', tourId: 't2', deal: 'y', budget: [null, 'x', { cat: 7, amount: 'lots' }], settlement: 5 });
  })));
  await page.evaluate(() => import('./js/tour-budget.js').then(m => m.openTourBudget('t2'))); await B.waitFor();
  ok('odd records in a backup break nothing', /\$25 under budget/.test(await flat(B)) && /Other/.test(await flat(B)), await flat(B));
  await page.keyboard.press('Escape'); await sleep(150);
  await page.evaluate(() => import('./js/tour-budget.js').then(m => m.openTourBudget('t3'))); await B.waitFor();
  ok('a budget that is no budget reads as none', (await B.locator('.empty').count()) === 1);

  /* ---------------- 320 px, dark ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('tours', 't1', { budget: { income: 200000, currency: '$', lines: [['Fuel', 15000], ['Accommodation', 123456.78], ['Session players', 99999.99], ['Crew', 20]].map(([cat, amount], i) => ({ id: 'l' + i, cat, amount })) } })));
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"scheme":"dark"}')); await page.reload(); await sleep(800);
  await openTour(); await shot('tour-dark'); await moreTool(page, 'Budget', TOUR); await B.waitFor(); await sleep(200); await shot('dark');
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"text":"xlarge"}')); await page.reload(); await sleep(800);
  const fits = l => l.locator('.sheet-body').evaluate(e => e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth);
  await openTour(); const wide = [await fits(T)]; await shot('tour-320');
  await moreTool(page, 'Budget', TOUR); await B.waitFor(); await B.locator('.tbg-fees summary').click(); wide.push(await fits(B)); await shot('320');
  await B.locator('#tbg-edit').click(); await F.waitFor(); await F.locator('details > summary').click(); wide.push(await fits(F)); await shot('form-320');
  ok('320 px with extra-large text: nothing runs off the side', wide.every(Boolean), wide.join());

  /* ---------------- read-only ---------------- */
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/kv.js').then(k => { const at = Date.now() - 40 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: at, seen: Date.now() })); return k.kvSet('licence-days', { first: at, seen: Date.now() }); }));
    await page.reload(); await sleep(900); await page.evaluate(() => import('./js/util.js').then(u => u.closeSheets())); await sleep(200);
    await openTour(); await moreTool(page, 'Budget', TOUR); await B.waitFor();
    const was = JSON.stringify(await db(s => s.byId('tours', 't1').budget));
    await B.locator('#tbg-edit').click(); await F.waitFor(); await field('Crew').fill('77'); await F.locator('button[type=submit]').click(); await sleep(400);
    ok('read-only: it can be read, and a change is refused with what was typed kept', (await F.count()) === 1 && (await field('Crew').inputValue()) === '77' && JSON.stringify(await db(s => s.byId('tours', 't1').budget)) === was);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
