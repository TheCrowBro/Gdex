// Mileage (item 17 of the thirty; js/mileage.js): Money → ⋯ More → Mileage. The sums (there and back, a rate kept on each
// trip, units, currencies apart), the empty start, a trip from a show with a suggested distance marked "about", the rate
// set once, the folds, a year at a time, the spreadsheet, editing and deleting, a backup edited by hand, the roles, the
// licence leg (read-only: refused), and 320 px with extra-large text.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
const trips = page => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.trips))));
const txt = (page, sel) => page.locator(sel).innerText();
const put = (page, list) => page.evaluate(l => import('./js/store.js').then(s => { s.update(d => { d.trips = l; }); }), list).then(() => sleep(200));
const save = async page => { await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(350); };
const shot = (page, n) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/i17-${n}.png` }) : null);

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const Y = String(new Date().getFullYear());
  // A show today, already done, at The Lantern Rooms (it has a map location in the sample).
  await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/util.js')]).then(([s, u]) => { s.upsert('bookings', { id: 'm1', kind: 'show', status: 'done', actId: 's-owls', venueId: 's-lantern', date: u.todayISO(), deal: {} }); s.update(d => { d.profile = { ...d.profile, currency: '$', currencyCode: 'USD', currencyCountry: 'US' }; }); }));

  /* ---------------- where it is ---------------- */
  for (const r of ['producer', 'manager', 'band', 'solo', 'all']) { await role(page, r); await go(page, 'money'); ok(`${r}: Mileage is under Money’s More, once`, (await moreNames(page)).filter(n => n === 'Mileage').length === 1); }

  /* ---------------- the empty start ---------------- */
  await moreTool(page, 'Mileage'); await sleep(400);
  const sh = page.locator('.sheet[aria-label="Mileage"]');
  ok('it opens in a sheet: one sentence and one main button', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.btn.primary').count()) === 1 && (await sh.locator('.stat').count()) === 0);
  ok('dates with no trip yet are folded, with a count', /Dates with no trip yet\s*\d+ dates?/.test(await sh.locator('[data-fold=open]').innerText()) && (await sh.locator('[data-fold=open]').getAttribute('open')) == null);
  await shot(page, 'empty');

  /* ---------------- a trip by hand, before a rate ---------------- */
  await page.click('#ml-add'); await sleep(300);
  const f = () => topSheet(page), F = k => f().locator(`[data-key="${k}"]`);
  ok('the form shows five fields; the booking, purpose and rate are folded', (await f().locator('.field').evaluateAll(els => els.filter(e => !e.closest('details')).length)) === 5 && (await f().locator('details.ml-fold .field').count()) === 3 && (await f().locator('details.ml-fold').getAttribute('open')) == null);
  await F('from').fill('Home'); await F('to').fill('Guitar shop'); await F('distance').fill('12.5');
  ok('the form says the whole distance', /25 mi there and back/.test(await f().locator('.ml-note').innerText()), await f().locator('.ml-note').innerText());
  await save(page);
  let t = (await trips(page))[0];
  ok('the trip is kept: one way, there and back, its unit and currency', t && t.distance === 12.5 && t.back === true && t.unit === 'mi' && t.currency === '$' && t.code === 'USD' && !t.about, JSON.stringify(t));
  ok('with no rate: the distance, no amount, and one line to set the rate', (await txt(page, '#ml-far b')) === '25 mi' && (await page.locator('#ml-worth').count()) === 0 && (await page.locator('#ml-set-rate').count()) === 1);

  /* ---------------- the rate, set once ---------------- */
  await page.click('#ml-set-rate'); await sleep(300);
  await F('rate').fill('0.7'); await F('address').fill('Home');
  await shot(page, 'rate');
  await f().locator('details.ml-fold > summary').click();
  await f().locator('input[aria-label=Latitude]').fill('51.9'); await f().locator('input[aria-label=Longitude]').fill('-0.1276');
  await save(page);
  const bill = await page.evaluate(() => import('./js/store.js').then(s => s.db.billing.mileage));
  ok('the rate, the unit and the start are in db.billing.mileage', bill.rate === 0.7 && bill.unit === 'mi' && bill.start === 'Home' && bill.geo.lat === 51.9, JSON.stringify(bill));
  ok('a trip with no rate takes the first one: $17.50', (await txt(page, '#ml-worth b')) === '$17.50' && (await page.locator('#ml-set-rate').count()) === 0, await txt(page, '#ml-worth'));

  /* ---------------- from a show ---------------- */
  await sh.locator('[data-fold=open] > summary').click(); await sleep(150);
  await sh.locator('.ml-open[data-id=m1]').click(); await sleep(300);
  // 0.3928° of latitude is 43.68 km; × 1.25 is 54.6 km, 33.9 miles.
  ok('from a show: its date, from home to its venue, about 34 miles', (await F('to').inputValue()) === 'The Lantern Rooms' && (await F('from').inputValue()) === 'Home' && (await F('distance').inputValue()) === '34' && /^About/.test(await f().locator('.ml-note').innerText()), `${await F('distance').inputValue()} · ${await f().locator('.ml-note').innerText()}`);
  await shot(page, 'trip');
  await save(page);
  t = (await trips(page)).find(x => x.bookingId === 'm1');
  ok('it is joined to the show and its act, and marked about', t && t.about === true && t.actId === 's-owls' && t.rate === 0.7, JSON.stringify(t));
  ok('the list says about; the show has left the dates with no trip', /about 68 mi/.test(await txt(page, `.ml-trip[data-id="${t.id}"]`)) && (await sh.locator('.ml-open[data-id=m1]').count()) === 0, await txt(page, `.ml-trip[data-id="${t.id}"]`));
  ok('the year: 93 miles, $65.10', (await txt(page, '#ml-far b')) === '93 mi' && (await txt(page, '#ml-worth b')) === '$65.10', await txt(page, '#ml-worth b'));
  ok('one main button in the sheet', (await sh.locator('.btn.primary').count()) === 1);
  const P = await page.evaluate(() => import('./js/mileage.js').then(m => ({ n: m.tripsOf('m1').length, v: m.tripValue(m.tripsOf('m1')[0]), none: m.tripsOf('').length, zero: m.tripValue(null) })));
  ok('for Profit: tripsOf and tripValue', P.n === 1 && P.v === 47.6 && P.none === 0 && P.zero === 0, JSON.stringify(P));

  // The booking picked in the form fills in its place; corrected, a distance is no longer about; the next trip takes it.
  await page.click('#ml-add'); await sleep(250); await f().locator('details.ml-fold > summary').click(); await F('bookingId').selectOption('m1');
  ok('a booking picked in the form fills in its place and the distance', (await F('to').inputValue()) === 'The Lantern Rooms' && (await F('distance').inputValue()) === '34');
  await f().locator('button', { hasText: 'Cancel' }).click(); await sleep(200);
  await page.click(`.ml-trip[data-id="${t.id}"]`); await sleep(300);
  await F('distance').fill('31'); await save(page);
  t = (await trips(page)).find(x => x.bookingId === 'm1');
  ok('a corrected distance is no longer about', t.distance === 31 && !t.about);
  await page.click('#ml-add'); await sleep(250); await F('from').fill('The Lantern Rooms'); await F('to').fill('Home'); await F('to').press('Tab');
  ok('the same places again: the distance of last time', (await F('distance').inputValue()) === '31' && /same as last time/.test(await f().locator('.ml-note').innerText()));
  await F('distance').fill('40'); await F('from').fill('Guitar shop'); await F('from').press('Tab');
  ok('a distance typed is never written over', (await F('distance').inputValue()) === '40');
  await f().locator('button', { hasText: 'Cancel' }).click(); await sleep(200);
  await shot(page, 'light'); await page.emulateMedia({ colorScheme: 'dark' }); await sleep(200); await shot(page, 'dark'); await page.emulateMedia({ colorScheme: 'light' });

  /* ---------------- a rate changed later ---------------- */
  const more = '.sheet[aria-label="Mileage"]';
  await moreTool(page, 'Your rate', more); await sleep(300);
  await F('rate').fill('1'); await F('unit').selectOption('km'); await save(page);
  const later = await trips(page);
  ok('a later rate and unit never rewrite the past', later.every(x => x.rate === 0.7 && x.unit === 'mi') && (await txt(page, '#ml-worth b')) === '$60.90', await txt(page, '#ml-worth'));
  ok('the year’s distance reads in the unit now chosen', (await txt(page, '#ml-far b')) === '140 km', await txt(page, '#ml-far b'));

  /* ---------------- the spreadsheet ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('trips', s.db.trips[0].id, { purpose: '=1+1' }))); await sleep(200);
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, `Trips ${Y} (CSV)`, more)]);
  const rows = fs.readFileSync(await dl.path(), 'utf8').replace(/^\ufeff/, '').split('\n');
  ok('the spreadsheet: a row a trip, whole distance, rate, value and currency', dl.suggestedFilename() === `tourbook-mileage-${Y}.csv` && rows.length === 3 && rows.some(r => /Home,The Lantern Rooms,yes,.*,62,mi,entered,0\.7,43\.40,USD$/.test(r)), rows.join(' / '));
  ok('text that looks like a formula is made safe', rows.some(r => r.includes("'=1+1")));

  /* ---------------- years, months, two currencies, a hand-edited backup ---------------- */
  const base = { from: 'Home', to: 'X', distance: 10, unit: 'mi', back: false, rate: 1, currency: '$', code: 'USD', country: 'US' };
  await put(page, [...Array(7)].map((_, i) => ({ ...base, id: 'a' + i, date: `${Y}-01-0${i + 1}` })).concat([{ ...base, id: 'e', date: `${Y}-01-09`, currency: '€', code: 'EUR', country: 'IE' }, { ...base, id: 'old', date: `${Y - 1}-06-01` }]));
  const worth = await txt(page, '#ml-worth b');
  ok('two currencies are never added together', /\$70 USD/.test(worth) && /€10 EUR/.test(worth), worth);
  ok('a month shows five trips, then Show all', (await sh.locator('.ml-trip').count()) === 5 && (await sh.locator('button', { hasText: 'Show all (8)' }).count()) === 1);
  await sh.locator('button', { hasText: 'Show all (8)' }).click(); await sleep(150);
  ok('Show all shows them', (await sh.locator('.ml-trip').count()) === 8);
  await sh.locator('[aria-label="Earlier year"]').click(); await sleep(150);
  ok('the year before has its own trip', (await sh.locator('.ml-trip').count()) === 1 && /June\s*1 trip/.test(await sh.innerText()));
  await sh.locator('[aria-label="Later year"]').click();
  await put(page, [{ id: 'b1', date: 5, from: {}, to: 9, distance: 'far', rate: 'x', unit: 7, back: 'yes', bookingId: 'gone' }, { id: 'b2', date: `${Y}-02-31x`, distance: -4 }, { ...base, id: 'b3', date: `${Y}-02-02` }]);
  ok('a backup edited by hand does not break it: the odd ones are kept in sight under No date', (await sh.locator('[data-fold=""]').count()) === 1 && (await txt(page, '#ml-worth b')) === '$10', await sh.innerText());
  await sh.locator('[data-fold=""] > summary').click(); await sh.locator('.ml-trip[data-id=b1]').click(); await sleep(250);
  ok('and can be opened', (await F('distance').inputValue()) === '');
  await f().locator('button', { hasText: 'Delete' }).click(); await sleep(300);
  ok('Delete takes a trip away', !(await trips(page)).some(x => x.id === 'b1'));
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.billing = { ...d.billing, mileage: 'x' }; }))); await sleep(150);
  ok('odd settings read as none', (await page.locator('#ml-set-rate').count()) === 1);

  /* ---------------- large text on a small phone ---------------- */
  await put(page, [...Array(4)].map((_, i) => ({ ...base, id: 'w' + i, to: 'The Lantern Rooms and Assembly Hall', distance: 1234.5, back: true, about: true, date: `${Y}-0${i + 1}-03` })));
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  const over = () => page.evaluate(() => [...document.querySelectorAll('.sheet-body, .sheet-body .card')].some(e => e.scrollWidth > e.clientWidth + 1) || document.documentElement.scrollWidth > innerWidth + 1);
  ok('320 px with extra-large text: no sideways scroll', !(await over())); await shot(page, 'narrow');
  await page.locator('.ml-trip').first().click(); await sleep(250); await f().locator('details.ml-fold > summary').click(); await sleep(100); ok('nor in the form', !(await over())); await shot(page, 'narrow-form');
  await f().locator('button', { hasText: 'Cancel' }).click(); await sleep(200);
  await page.evaluate(() => { delete document.documentElement.dataset.text; }); await page.setViewportSize({ width: 420, height: 900 });

  /* ---------------- the walkthrough; read-only ---------------- */
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => m.sheetSteps('Mileage').map(s => s.title)));
  ok('the sheet has a walkthrough', steps.length === 4);
  const units = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/legs.js')]).then(([s, l]) => {
    const was = structuredClone([s.db.billing, s.db.profile]), as = (country, mileage) => { s.update(d => { d.billing = { ...d.billing, mileage }; d.profile = { ...d.profile, ...(country === 'DE' ? { currency: '€', currencyCode: 'EUR', currencyCountry: 'DE' } : { currency: '$', currencyCode: 'USD', currencyCountry: 'US' }) }; }); return l.unit(); };
    const r = [as('DE', {}), as('US', {}), as('DE', { unit: 'mi' })]; s.update(d => { [d.billing, d.profile] = was; }); return r;
  }));
  ok('before a unit is picked, trips are counted as the person’s country counts them, as drive times are', JSON.stringify(units) === '["km","mi","mi"]', JSON.stringify(units));
  if (LEG === 'on') {
    const before = (await trips(page)).length;
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
    await page.click('#ml-add'); await sleep(250); await F('from').fill('A'); await F('to').fill('B'); await F('distance').fill('3'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(250);
    ok('read-only: the trip is refused and the form keeps what was typed', (await trips(page)).length === before && (await page.locator('.sheet[aria-label="New trip"]').count()) === 1);
  }
  const joined = await page.evaluate(() => import('./js/store.js').then(s => {
    const old = { billing: { updatedAt: 5, bank: 'IBAN 1', nextInvoice: 12, mileage: { rate: 0.4, unit: 'km', at: 5 } } }, fresh = { billing: { updatedAt: 0, mileage: { rate: 0.7, unit: 'mi', at: 9 } } };
    return [s.mergeDb(old, fresh).billing, s.mergeDb(fresh, old).billing, s.mergeDb(old, { billing: { updatedAt: 9, bank: 'IBAN 2' } }).billing];
  }));
  ok('two devices joined: the newer rate, and the bank details and numbering of the device that has them', joined.slice(0, 2).every(b => b.bank === 'IBAN 1' && b.nextInvoice === 12 && b.mileage.rate === 0.7 && b.updatedAt === 5), JSON.stringify(joined));
  ok('…and newer bank details keep the rate set before them', joined[2].bank === 'IBAN 2' && joined[2].mileage.rate === 0.4, JSON.stringify(joined[2]));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
