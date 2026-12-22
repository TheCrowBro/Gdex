// Tours (js/tours.js): under More on Bookings. The list (the next first, past ones folded), a tour's totals before its shows
// (each currency apart, offers and holds not counted as agreed), the days off between shows, Add shows (the act's, nearest
// first, taken off again), its day sheets as one document with no money in it, the line on a show's header, the roles, the
// licence's read-only role, records edited by hand, 320 px with extra-large text, and no errors in the console.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const role = id => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(350));
  const day = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const sheet = name => page.locator(`.sheet[aria-label="${name}"]`);
  const db = f => page.evaluate(`import('./js/store.js').then(s => JSON.parse(JSON.stringify((${f})(s) ?? null)))`);
  const totals = id => page.evaluate(i => Promise.all([import('./js/tours.js'), import('./js/store.js')]).then(([t, s]) => t.tourTotals(s.byId('tours', i))), id);
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i01-${n}.png` }); };

  /* ---------------- none yet: one sentence, one button ---------------- */
  await go(page, 'bookings');
  ok('Tours is under More on the calendar', (await moreNames(page)).includes('Tours'));
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(350);
  ok('a show on no tour says nothing about tours', (await page.locator('#bk-tour').count()) === 0);
  await page.evaluate(() => document.querySelector('.bk-page .back-btn').click()); await sleep(250);
  await moreTool(page, 'Tours'); await sheet('Tours').waitFor(); await sleep(250);
  ok('no tours: one sentence and one button', (await sheet('Tours').locator('.empty').count()) === 1 && (await sheet('Tours').locator('.sheet-body button').count()) === 1);
  await shot('empty');

  /* ---------------- a new one, and its shows ---------------- */
  await sheet('Tours').locator('#tr-new').click(); await sleep(250);
  const form = sheet('New tour');
  ok('the form asks for five things at most', (await form.locator('.field').count()) <= 5);
  await form.locator('[data-key=name]').fill('Harbour run'); await form.locator('[data-key=actId]').selectOption('s-owls');
  await form.locator('button[type=submit]').click(); await sleep(350);
  const T = sheet('Tour'), tour = await db(s => s.db.tours[0]);
  ok('saved with its act, and opened', tour.name === 'Harbour run' && tour.actId === 's-owls' && (await T.locator('.tr-name').textContent()) === 'Harbour run');
  await T.locator('#tr-add').click(); await sleep(300);
  let P = sheet('Add shows');
  const offered = await P.locator('.check').allInnerTexts();
  ok('Add shows offers the act’s shows only, the nearest coming one first, the past one last', offered.length === 4 && /Lantern/.test(offered[0]) && /Harbour Hall/.test(offered[1]) && /Greenfield/.test(offered[2]) && /Lantern/.test(offered[3]), JSON.stringify(offered));
  ok('nothing ticked: nothing to add', await P.locator('#tr-save').isDisabled());
  for (const i of [0, 1, 2]) await P.locator('.check input').nth(i).check();
  ok('the button says how many', (await P.locator('#tr-save').innerText()) === 'Add 3 shows');
  await shot('add');
  await P.locator('#tr-save').click(); await sleep(400);
  ok('three shows join in one go', (await db(s => s.db.bookings.filter(b => b.tourId === s.db.tours[0].id).map(b => b.id))).length === 3);

  /* ---------------- the totals ---------------- */
  let t = await totals(tour.id);
  ok('totals: shows, days from the first to the last, days off, only what is agreed', t.shows === 3 && t.days === 37 && t.off === 33 && t.agreed.length === 1 && t.agreed[0].amount === 250 && t.open[0].amount === 2300 && t.openShows === 2, JSON.stringify(t));
  const stats = await T.locator('.stat').allInnerTexts();
  ok('the answer comes first: shows, days, fees agreed', stats.length === 3 && /^3\s+shows$/.test(stats[0]) && /^37\s+days$/.test(stats[1]) && /\$250\s+fees agreed/.test(stats[2]), JSON.stringify(stats));
  ok('…with what is not agreed yet in one line', /\$2,300/.test(await T.locator('.tr-open').innerText()), await T.locator('.tr-open').innerText());
  ok('the shows in order, each with its day, place, town and status', same(await T.locator('.tr-show').evaluateAll(e => e.map(x => x.dataset.id)), ['s-show1', 's-show2', 's-fest']) && /Lantern Rooms, Harbourtown/.test(await T.locator('.tr-show').first().innerText()) && /Confirmed/.test(await T.locator('.tr-show').first().innerText()));
  ok('the days off between them are quiet lines', same(await T.locator('.tr-gap').allInnerTexts(), ['13 days off', '20 days off']), JSON.stringify(await T.locator('.tr-gap').allInnerTexts()));
  await sleep(400); await shot('tour');

  // Another currency is never added in; a cancelled show does not count.
  await db(s => { s.patch('bookings', 's-show2', { status: 'confirmed', invoice: { number: '7', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Fee', qty: 1, price: 900 }] } }); s.patch('bookings', 's-fest', { status: 'cancelled' }); });
  await sleep(300); t = await totals(tour.id);
  ok('two currencies stay apart, and a cancelled show counts for nothing', t.shows === 2 && t.days === 15 && same(t.agreed.map(e => [e.code, e.amount]), [['USD', 250], ['EUR', 900]]) && !t.openShows, JSON.stringify(t));
  ok('the open sheet follows a change', /€900 EUR/.test(await T.locator('.stats').innerText()) && (await T.locator('.tr-open').count()) === 0 && (await T.locator('.tr-show').count()) === 3);

  /* ---------------- its day sheets as one document ---------------- */
  await page.evaluate(() => { window.__p = null; window.print = () => { const r = document.getElementById('print-root'); window.__p = { docs: r.querySelectorAll('.ds-doc').length, titles: [...r.querySelectorAll('.ds-doc h2')].map(e => e.textContent), text: r.textContent }; window.dispatchEvent(new Event('afterprint')); }; });
  await moreTool(page, 'Day sheets', '.sheet[aria-label="Tour"]'); await sleep(400);
  const p = await page.evaluate(() => window.__p);
  ok('Day sheets prints every show still on, in order, as one document', p && p.docs === 2 && /Lantern/.test(p.titles[0]) && /Harbour/.test(p.titles[1]), JSON.stringify(p && p.titles));
  ok('…with no money anywhere in it', p && !/[$€£]|\bfee\b|deposit|guarantee|settle/i.test(p.text));
  ok('…and the day sheets count as sent, as when one is printed', await db(s => !!s.byId('bookings', 's-show1').daySheet.sentAt && !s.byId('bookings', 's-fest').daySheet));

  /* ---------------- to a show, and back by its header ---------------- */
  await T.locator('.tr-show').nth(1).click(); await sleep(500);
  ok('a show opens its own page, the sheets gone', (await page.locator('.sheet').count()) === 0 && /Harbour Hall/.test(await page.locator('.bk-title').innerText()));
  ok('its header says which show of the tour it is', /Harbour run · show 2 of 2/.test(await page.locator('#bk-tour').innerText()), await page.locator('#bk-tour').innerText());
  await shot('booking');
  await page.click('#bk-tour'); await sleep(300);
  ok('…and opens the tour', (await T.count()) === 1);

  /* ---------------- taking one off, renaming, deleting ---------------- */
  await T.locator('#tr-add').click(); await sleep(300); P = sheet('Add shows');
  await P.locator('.tr-on > summary').click(); await sleep(150);
  await P.locator('.tr-on .check').filter({ hasText: 'Greenfield' }).locator('input').uncheck();
  await P.locator('#tr-save').click(); await sleep(350);
  ok('unticked under “On this tour”, a show comes off it and stays on the calendar', await db(s => s.byId('bookings', 's-fest').tourId === '' && s.db.bookings.filter(b => b.tourId).length === 2));
  await moreTool(page, 'Edit tour', '.sheet[aria-label="Tour"]'); await sleep(300);
  await sheet('Edit tour').locator('[data-key=name]').fill('Harbour run, spring'); await sheet('Edit tour').locator('button[type=submit]').click(); await sleep(350);
  ok('renamed in place', (await T.locator('.tr-name').textContent()) === 'Harbour run, spring');
  ok('the focus is still in the sheet', await page.evaluate(() => !!document.activeElement.closest('.sheet')));
  await page.keyboard.press('Escape'); await sleep(250);

  /* ---------------- the list: next first, past folded; odd records ---------------- */
  const [a, b, c] = [await day(60), await day(-40), await day(-38)];
  await page.evaluate(([a, b, c]) => import('./js/store.js').then(s => s.update(d => {
    const now = Date.now();
    d.tours.push({ id: 't-late', name: 'Later', actId: '', createdAt: now, updatedAt: now }, { id: 't-past', name: 'Old one', actId: 's-owls', createdAt: now, updatedAt: now }, { id: 't-odd', name: 42, actId: 'gone', notes: { x: 1 }, updatedAt: now });
    d.bookings.push({ id: 'b-l', kind: 'show', status: 'confirmed', date: a, tourId: 't-late', venueName: 'The <b>Barn</b>', updatedAt: now }, { id: 'b-p1', kind: 'show', status: 'settled', actId: 's-owls', date: b, tourId: 't-past', updatedAt: now }, { id: 'b-p2', kind: 'show', status: 'done', actId: 's-owls', date: c, tourId: 't-past', updatedAt: now },
      { id: 'b-odd', kind: 'show', status: 'confirmed', date: 'soon', endDate: 7, tourId: 't-odd', deal: 'x', updatedAt: now });
  })), [a, b, c]);
  await sleep(300);
  await page.evaluate(() => import('./js/tours.js').then(m => m.openTours())); await sleep(300);
  const L = sheet('Tours');
  ok('the list: the next tour first, one with no dates after, a past one folded with a count', same(await L.locator('.tr-list > .tr-tour .tr-t').allInnerTexts(), ['Harbour run, spring', 'Later', '42']) && /Past tours \(1\)/.test(await L.locator('.tr-past > summary').innerText()) && !(await L.locator('.tr-past .tr-tour').isVisible()), JSON.stringify(await L.locator('.tr-tour .tr-t').allInnerTexts()));
  const first = await L.locator('.tr-tour').first().innerText();
  ok('a tour in one line: its dates, its shows, what they pay together', /2 shows/.test(first) && /\$250 USD/.test(first) && /€900 EUR/.test(first), first);
  await shot('list');
  await L.locator('.tr-tour').nth(2).click(); await sleep(300);
  ok('a record edited by hand still opens', (await T.count()) === 1 && /No date/.test(await T.locator('.tr-show').innerText()));
  await page.keyboard.press('Escape'); await sleep(200);
  await L.locator('.tr-tour').nth(1).click(); await sleep(300);
  ok('a typed name is text, never markup', /<b>Barn<\/b>/.test(await T.locator('.tr-show').innerText()));
  await page.keyboard.press('Escape'); await sleep(200);

  // A long tour under way: the ones played are folded, and the first eight to come are shown.
  const days = []; for (let i = -3; i < 12; i += 1) days.push(await day(i));
  await page.evaluate(ds => import('./js/store.js').then(s => s.update(d => { d.tours.push({ id: 't-long', name: 'Long', updatedAt: Date.now() }); ds.forEach((x, i) => d.bookings.push({ id: 'lg' + i, kind: 'show', status: 'confirmed', date: x, tourId: 't-long', deal: { type: 'guarantee', fee: 100 }, updatedAt: Date.now() })); })), days);
  await page.evaluate(() => import('./js/tours.js').then(m => m.openTour('t-long'))); await sleep(350);
  ok('under way: the shows played are folded with a count, then the next eight', /^Played \(3\)/.test(await T.locator('.tr-played > summary').innerText()) && (await T.locator('.tr-shows .tr-show').count()) === 8 && (await T.locator('.tr-gap').count()) === 0 && /\$1,500/.test(await T.locator('.stats').innerText()));
  await shot('long');
  await T.locator('#tr-all').click(); await sleep(200);
  ok('Show all (12) shows the rest', (await T.locator('.tr-shows .tr-show').count()) === 12 && (await T.locator('#tr-all').count()) === 0);
  await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.tours = d.tours.filter(t => t.id !== 't-long'); d.bookings = d.bookings.filter(b => b.tourId !== 't-long'); })));

  /* ---------------- the walkthroughs ---------------- */
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => ['Tours', 'Tour', 'Add shows'].map(n => { const s = m.sheetSteps(n); return (typeof s === 'function' ? s() : s || []).length; })));
  ok('each sheet has a short walkthrough', steps.every(n => n >= 1 && n <= 4), JSON.stringify(steps));

  /* ---------------- 320 px, extra-large text; dark ---------------- */
  await page.keyboard.press('Escape'); await sleep(150);
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' })));
  await page.reload(); await page.waitForSelector('#deck .dk-next');
  const openT = () => page.evaluate(() => import('./js/store.js').then(s => import('./js/tours.js').then(m => m.openTour(s.db.tours[0].id)))).then(() => sleep(500));
  await openT(); await shot('tour-dark'); await page.keyboard.press('Escape'); await sleep(150);
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })));
  await page.setViewportSize({ width: 320, height: 720 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  const big = await page.evaluate(() => document.documentElement.dataset.text || getComputedStyle(document.documentElement).fontSize);
  const over = name => sheet(name).locator('.sheet-body').evaluate(e => e.scrollWidth > e.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1);
  const wide = [];
  await openT(); await shot('tour-320'); if (await over('Tour')) wide.push('Tour');
  await T.locator('#tr-add').click(); await sleep(300); await shot('add-320'); if (await over('Add shows')) wide.push('Add shows');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => import('./js/tours.js').then(m => m.openTours())); await sleep(300); await shot('list-320'); if (await over('Tours')) wide.push('Tours');
  await page.keyboard.press('Escape'); await sleep(150);
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(400); await shot('booking-320');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push('booking');
  ok('320 px with extra-large text: nothing runs off the side', !wide.length, `${wide.join(', ')} (${big})`);
  await page.setViewportSize({ width: 420, height: 900 });

  /* ---------------- deleting, the roles, the licence ---------------- */
  await openT(); await moreTool(page, 'Edit tour', '.sheet[aria-label="Tour"]'); await sleep(300);
  await sheet('Edit tour').locator('.btn.danger').click(); await sleep(350);
  ok('deleted: its sheet closes and its shows stay', (await page.locator('.sheet').count()) === 0 && await db(s => s.db.tours.length === 3 && s.byId('bookings', 's-show1').tourId === ''));
  const has = {};
  await db(s => { s.patch('bookings', 's-show1', { tourId: 't-late' }); });
  for (const r of ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile']) {
    await role(r); await go(page, 'bookings'); await page.evaluate(() => { const x = document.querySelector('.bk-page .back-btn'); if (x) x.click(); }); await sleep(200);
    const menu = (await moreNames(page)).includes('Tours');
    await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(300);
    has[r] = [menu, (await page.locator('#bk-tour').count()) === 1];
  }
  ok('the working roles have Tours and the line on a show; a scout and an Audiophile have neither', ['all', 'producer', 'manager', 'band', 'solo'].every(r => same(has[r], [true, true])) && ['scout', 'audiophile'].every(r => same(has[r], [false, false])), JSON.stringify(has));
  await role('all');
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/kv.js').then(k => { const at = Date.now() - 40 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: at, seen: Date.now() })); return k.kvSet('licence-days', { first: at, seen: Date.now() }); }));
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(500);
    await page.evaluate(() => import('./js/util.js').then(u => u.closeSheets())); await sleep(200);
    const n = await db(s => s.db.tours.length);
    await page.evaluate(() => import('./js/tours.js').then(m => m.openTour('t-late'))); await sleep(400);
    const T2 = sheet('Tour');
    ok('read-only: a tour can still be read', (await T2.locator('.tr-show').count()) === 2);
    await T2.locator('#tr-add').click(); await sleep(300);
    const box = sheet('Add shows').locator('.check input').first(); await box.check(); await sheet('Add shows').locator('#tr-save').click(); await sleep(400);
    ok('…and a change is refused, with the licence’s sheet over what was ticked', (await db(s => s.db.bookings.filter(b => b.tourId === 't-late').length)) === 2 && (await sheet('Add shows').count()) === 1 && (await page.locator('.sheet').count()) === 3 && n === await db(s => s.db.tours.length));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
