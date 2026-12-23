// Gig buddies (item 29): from Acts → More for a scout, the Audiophile and Jack of Trades, and one line in the Audiophile's
// Tickets box. Adding by picking or typing, the even split and typed amounts, Paid, two currencies kept apart, who a time
// seen was with, the most frequent buddy, a damaged backup, read-only, dark, 320 px with extra large text, no errors.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, typePick } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const role = r => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r).then(() => sleep(300));
  const iso = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const put = (list, items) => page.evaluate(([l, xs]) => import('./js/store.js').then(s => { for (const x of xs) s.upsert(l, x); }), [list, items]);
  const buds = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i).buddies || []))), id);
  const shot = n => SHOTS && page.screenshot({ path: `${SHOTS}/b29-${n}.png` });
  const closeAll = async () => { await page.evaluate(() => import('./js/util.js').then(m => m.closeSheets())); await sleep(250); };
  const openIt = async () => { await go(page, 'acts'); await moreTool(page, 'Gig buddies'); await page.waitForSelector('.sheet .bd'); await sleep(200); };
  const answer = () => page.locator('.sheet .bd .aw-answer').last().textContent();
  const title = () => topSheet(page).getAttribute('aria-label');
  const add = async (name, pick = null) => { await typePick(topSheet(page), 'buddy', name, pick); await page.click('#bd-add .btn.primary'); await sleep(250); };
  const gig = async id => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(350); if (!(await page.locator('#blk-tickets[open]').count())) await page.click('#blk-tickets > summary'); await sleep(200); };
  const line = () => page.textContent('#bd-line');

  for (const [r, on] of [['producer', 0], ['manager', 0], ['band', 0], ['solo', 0], ['scout', 1], ['audiophile', 1], ['all', 1]]) { await role(r); await go(page, 'acts'); ok(`${r}: ${on ? 'has' : 'no'} Gig buddies under More`, (await moreNames(page)).includes('Gig buddies') === !!on); }
  await role('scout'); await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(350);
  ok('a scout’s gig has no line', (await page.locator('#bd-line').count()) === 0);

  // A clean calendar of gigs, in pounds
  await role('audiophile');
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings = []; d.people = []; d.profile = { ...d.profile, currency: '£', currencyCode: 'GBP', currencyCountry: 'GB' }; })));
  await openIt();
  ok('empty: one sentence, one button', (await page.locator('.bd .empty p').count()) === 1 && (await page.locator('.bd button').count()) === 1); await shot('empty');
  await page.click('#bd-pick'); await sleep(250); ok('no gigs yet: a way to add one', (await page.textContent('#bd-new')) === '+ Add a gig'); await closeAll();
  await put('venues', [{ id: 'v1', name: 'The Lantern Rooms' }]);
  await put('people', [{ id: 'p1', name: 'Sam Ortiz', group: 'contact' }]);
  await put('acts', [{ id: 'a1', name: 'The Moths', seen: [{ id: 'sn', date: await iso(-10), rating: 80, venueId: 'v1', bookingId: 'g1' }, { id: 'so', date: await iso(-400), rating: 70 }] }]);
  await put('bookings', [{ id: 'g1', kind: 'show', status: 'done', actId: 'a1', venueId: 'v1', date: await iso(-10) }, { id: 'g2', kind: 'show', status: 'confirmed', title: 'Harbour Lights', date: await iso(12) }, { id: 'g3', kind: 'show', status: 'cancelled', title: 'Off', date: await iso(3) }, { id: 'g4', kind: 'show', status: 'confirmed', title: 'Stayed home', went: 'no', date: await iso(-2) }]);

  // From the gig
  await gig('g2'); ok('a gig to come asks who’s coming', (await line()) === 'Who’s coming?', await line());
  await gig('g1'); ok('one gone by asks who went', (await line()) === 'Who went with you?', await line());
  await page.click('#bd-line'); await sleep(300);
  ok('it opens for that gig, with no link back to it', (await title()) === 'Who’s with you' && /The Moths/.test(await topSheet(page).innerText()) && !(await page.locator('#bd-open').count()));
  ok('one main button, nothing to split yet', (await topSheet(page).locator('.btn.primary').count()) === 1 && !(await page.locator('#bd-split').count())); await shot('gig-empty');
  await page.click('#bd-add .btn.primary'); await sleep(150); ok('no name: nothing added', !(await buds('g1')).length);
  await add('Sam', 'Sam Ortiz'); await add('Jo');
  let B = await buds('g1');
  ok('one picked, one typed', B.length === 2 && B[0].personId === 'p1' && B[0].name === 'Sam Ortiz' && B[1].personId === '' && B[1].name === 'Jo' && B.every(x => x.id), JSON.stringify(B));
  ok('…and the box is ready for the next', (await page.inputValue('#bd-name')) === '' && await page.evaluate(() => document.activeElement.id === 'bd-name'));
  await add('jo'); ok('nobody twice', (await buds('g1')).length === 2); await page.fill('#bd-name', ''); await page.keyboard.press('Tab');

  // The split
  await page.click('#bd-split'); await sleep(300);
  await topSheet(page).locator('[data-key=total]').fill('75');
  ok('evenly, you included', (await page.textContent('#bd-each')) === '£25 each for you, Sam Ortiz and Jo', await page.textContent('#bd-each'));
  ok('different amounts wait in a fold', !(await page.locator('.bd-amounts').evaluate(d => d.open)) && (await topSheet(page).locator('.field:visible').count()) === 2); await shot('split');
  await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  ok('each owes a third', (await buds('g1')).every(x => x.owes === 25 && !x.paid) && (await answer()) === 'You’re owed £50', await answer());
  await topSheet(page).locator('.bd-list input').first().check(); await sleep(250);
  ok('Paid is ticked, the rest is still owed', (await buds('g1'))[0].paid === true && (await answer()) === 'Jo owes you £25' && /^£25$/m.test(await topSheet(page).locator('.bd-list li').first().innerText()), await answer()); await shot('gig');
  await page.click('#bd-split'); await sleep(300);
  ok('again: the amounts are in view', await page.locator('.bd-amounts').evaluate(d => d.open));
  await page.locator('.bd-amounts input').nth(1).fill('30.50'); ok('typed: what they owe in all', (await page.textContent('#bd-each')) === 'They pay £55.50 in all', await page.textContent('#bd-each'));
  await topSheet(page).locator('button[type=submit]').click(); await sleep(300); B = await buds('g1');
  ok('a typed amount; one that did not change stays paid', B[0].paid && B[0].owes === 25 && B[1].owes === 30.5 && !B[1].paid, JSON.stringify(B));
  await page.click('#bd-split'); await sleep(300); await topSheet(page).locator('[data-key=total]').fill('75'); await topSheet(page).locator('button[type=submit]').click(); await sleep(250);
  await closeAll();
  ok('the gig’s one line', (await line()) === 'With Sam Ortiz and Jo · Jo owes £25', await line()); await page.locator('#bd-line').scrollIntoViewIfNeeded(); await shot('line');

  // The act's log
  await page.evaluate(() => import('./js/pages/acts.js').then(m => m.openAct('a1'))); await sleep(350);
  const log = await page.$$eval('.ac-seen', els => els.map(e => e.innerText));
  ok('a time seen says who it was with, and no money', /With Sam Ortiz and Jo/.test(log[0]) && !/£/.test(log[0]) && !/With/.test(log[1]), log.join(' | ')); await shot('seen');
  await page.evaluate(() => document.querySelector('.ac-view .back-btn')?.click()); await sleep(250);

  // All of them: another currency, the most frequent, picking a gig
  await openIt(); await page.click('#bd-pick'); await sleep(250);
  ok('only gigs with nobody yet that were gone to', (await topSheet(page).locator('.ws-row').allInnerTexts()).join('|').split('\n')[0] === 'Harbour Lights' && (await topSheet(page).locator('.ws-row').count()) === 1);
  await topSheet(page).locator('.ws-row').click(); await sleep(300); ok('it goes on to who’s with you, with the way to the gig', (await title()) === 'Who’s with you' && (await page.locator('#bd-open').count()) === 1);
  await add('Jo', 'Jo'); ok('a name typed before is offered, and kept as a name', (await buds('g2'))[0].personId === '' && (await buds('g2'))[0].name === 'Jo');
  await page.click('#bd-split'); await sleep(300); await topSheet(page).locator('[data-key=total]').fill('1001'); await topSheet(page).locator('[data-key=currency]').selectOption('JP'); await sleep(100);
  ok('yen are whole', /^¥501 each/.test(await page.textContent('#bd-each')), await page.textContent('#bd-each'));
  await topSheet(page).locator('[data-key=currency]').selectOption('DE'); await topSheet(page).locator('[data-key=total]').fill('40'); await topSheet(page).locator('button[type=submit]').click(); await sleep(250);
  ok('kept in its own currency', (await buds('g2'))[0].code === 'EUR' && (await buds('g2'))[0].owes === 20, JSON.stringify(await buds('g2')));
  await topSheet(page).locator('.sheet-head .icon-btn').last().click(); await sleep(250);
  ok('two currencies side by side, never added', (await title()) === 'Gig buddies' && (await answer()) === 'Jo owes you £25 GBP and €20 EUR', await answer());
  ok('one main button, no more to say yet', (await page.locator('.bd .btn.primary').count()) === 1 && !(await page.locator('#bd-most').count()));
  await page.evaluate(d => import('./js/store.js').then(s => { for (let i = 1; i <= 6; i++) s.upsert('bookings', { id: 'o' + i, kind: 'show', status: 'done', title: `Night ${i}`, venueId: 'v1', date: d.slice(0, 8) + String(i < 6 ? i : 5).padStart(2, '0'), buddies: [{ id: 'z', personId: 'p1', name: 'Sam Ortiz' }] }); }), await iso(-70)); await sleep(300);
  ok('the most frequent: two bands on one night are one gig', (await page.textContent('#bd-most')) === 'Seen 6 gigs with Sam Ortiz', await page.textContent('#bd-most'));
  ok('five gigs, then Show all', (await page.locator('.bd-gigs .ws-row').count()) === 5 && (await page.textContent('#bd-all-gigs')) === 'Show all (8)'); await shot('all');
  await page.locator('.bd-owed summary').click(); await sleep(200); ok('open: each gig to tick', (await page.locator('.bd-owed input').count()) === 2); await shot('owed');
  await page.locator('.bd-owed input').last().click(); await sleep(250); ok('ticked: it leaves, the rest stays open', (await page.locator('.bd-owed input').count()) === 1 && /€20/.test(await answer()) && !/£/.test(await answer()), await answer());
  await page.locator('.bd-owed input').click(); await sleep(250); ok('all paid', (await answer()) === 'Everyone has paid you back' && !(await page.locator('.bd-owed').count()), await answer());

  // A person deleted, a gig deleted while open, taking someone off
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('people', 'p1'))); await sleep(250); ok('a person deleted: the name stays', /Seen 6 gigs with Sam Ortiz/.test(await page.textContent('#bd-most')), await page.textContent('.bd'));
  await page.click('.bd-gigs .ws-row[data-id=g2]'); await sleep(250); await topSheet(page).locator('.bd-list .icon-btn').click(); await sleep(250); ok('taken off', !(await buds('g2')).length && (await page.locator('#bd-split').count()) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'g2'))); await sleep(250); ok('the gig deleted: its sheet closes', (await title()) === 'Gig buddies'); await closeAll();

  // A damaged backup
  await put('bookings', [{ id: 'x1', kind: 'show', status: 'done', date: await iso(-1), buddies: 'x' }, { id: 'x2', kind: 'show', status: 'done', title: 'Odd', date: await iso(-1), buddies: [null, 4, { name: 7 }, { name: 'Ann', owes: 'lots' }, { name: 'Bea', owes: '12', id: 'q' }, { name: 'Cy', owes: -5, id: 'q' }] }, { id: 'x3', kind: 'show', status: 'done', title: 'No day', date: 'soon', buddies: [{ name: 'Di', owes: 9 }] }]);
  await openIt(); ok('broken data: what can be read, no more', (await answer()) === 'Bea owes you £12' && /With Ann, Bea and Cy/.test(await page.textContent('.bd-gigs [data-id=x2]')), await answer());
  await page.locator('.bd-owed summary').click(); await page.locator('.bd-owed input').click(); await sleep(250); B = await buds('x2'); ok('…and a write tidies it', B.length === 3 && new Set(B.map(x => x.id)).size === 3 && B[1].paid, JSON.stringify(B)); await closeAll();

  // Dark, then 320 px with extra large text
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings = d.bookings.filter(b => !/^x/.test(b.id)); const b = d.bookings.find(x => x.id === 'g1'); b.buddies = b.buddies.map(x => ({ ...x, paid: false })); })));
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await openIt(); await shot('dark'); await page.click('.bd-gigs [data-id=g1]'); await sleep(250); await shot('dark-gig'); await closeAll();
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || (s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });
  await openIt(); ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320');
  await page.click('.bd-gigs [data-id=g1]'); await sleep(250); ok('…nor one gig', !(await wide())); await shot('320-gig');
  await page.click('#bd-split'); await sleep(300); ok('…nor the split', !(await wide())); await shot('320-split'); await closeAll();
  await gig('g1'); ok('…nor the gig’s page', !(await wide())); await page.locator('#bd-line').scrollIntoViewIfNeeded(); await shot('320-line');

  if (LEG === 'on') {
    // The free days over: the free Audiophile keeps the whole of it.
    await page.evaluate(() => { const t = { first: Date.now() - 90 * 864e5, seen: Date.now() }; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), ...t })); return import('./js/kv.js').then(k => k.kvSet('licence-days', t)); });
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await gig('g1'); await page.click('#bd-line'); await sleep(300); await add('Kit'); ok('days over, the Audiophile adds a buddy', (await buds('g1')).some(x => x.name === 'Kit')); await closeAll();
  }
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); await gig('g1'); await page.click('#bd-line'); await sleep(250);
  const was = JSON.stringify(await buds('g1')); await topSheet(page).locator('.bd-list input').first().click(); await sleep(250);
  ok('read-only: nothing changes, and the tick goes back', JSON.stringify(await buds('g1')) === was && !(await topSheet(page).locator('.bd-list input').first().isChecked()));
  await typePick(topSheet(page), 'buddy', 'Lee', null); await page.click('#bd-add .btn.primary'); await sleep(200); ok('…and a name typed is kept in its box', JSON.stringify(await buds('g1')) === was && (await page.inputValue('#bd-name')) === 'Lee');
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
