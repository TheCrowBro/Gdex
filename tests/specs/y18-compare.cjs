// Compare offers (item 18 of the next thirty; js/compare.js): Bookings → ⋯ More → Compare offers. Two holds or offers side
// by side at a number of tickets sold: the answer first, where one overtakes the other, costs, capacity, a third show, how
// far, a deal or a ticket price missing, currencies apart, a backup edited by hand, the roles and 320 px with extra-large text.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Compare offers"]';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const sh = page.locator(S), flat = async l => (await l.innerText()).replace(/\s+/g, ' ').trim();
  const answer = () => flat(sh.locator('#cp-answer')), even = () => flat(sh.locator('#cp-even')), card = i => sh.locator('.cp-card').nth(i);
  const line = (i, name) => flat(card(i).locator('.sh-line', { has: page.locator('span', { hasText: new RegExp('^' + name) }) }).locator('b'));
  const sold = async n => { await sh.locator('#cp-sold').fill(String(n)); await sleep(80); };
  const tool = async () => { await go(page, 'bookings'); await page.evaluate(() => { const b = document.getElementById('bk-view-month'); if (b) b.click(); }); await sleep(200); await moreTool(page, 'Compare offers'); await page.waitForSelector(S); };
  const shut = async () => { await page.keyboard.press('Escape'); await sleep(200); };
  // The Anchor: 300 vs 70% of the door at 10, holds 300, costs 100. The Fox: 800 flat, holds 500, no costs.
  // The Anchor leaves 7n − 100: ahead of The Fox from 129 (803), behind it up to 128 (796).
  await page.evaluate(() => import('./js/store.js').then(s => {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    s.update(d => { d.bookings = []; d.pitches = []; });
    s.upsert('venues', { id: 'vA', name: 'The Anchor', kind: 'venue', capacity: 300, geo: { lat: 51.5, lon: 0 } });
    s.upsert('venues', { id: 'vF', name: 'The Fox', kind: 'venue', capacity: 500, geo: { lat: 52.5, lon: 0 } });
    s.upsert('venues', { id: 'vG', name: 'The Gate', kind: 'venue', capacity: 100 });
    const add = (id, n, venueId, status, more) => s.upsert('bookings', { id, kind: 'show', status, date: n == null ? '' : day(n), venueId, actId: 's-owls', people: [], ...more });
    add('conf', 20, 'vG', 'confirmed', { deal: { type: 'guarantee', fee: 5000 } });
    add('oF', 41, 'vF', 'offer', { deal: { type: 'guarantee', fee: 800 } });
    add('oA', 40, 'vA', 'hold', { setLength: 45, deal: { type: 'versus', fee: 300, pct: 70, ticketPrice: 10 }, budget: [{ id: 'c1', cat: 'Fuel', desc: '', amount: 100 }] });
    add('gone', -30, 'vG', 'offer', { deal: { type: 'guarantee', fee: 9 } }); add('no', 42, 'vG', 'cancelled', { deal: { type: 'guarantee', fee: 9 } });
  }));

  /* ---------------- where it is ---------------- */
  for (const [r, n] of [['producer', 1], ['manager', 1], ['band', 1], ['solo', 1], ['all', 1], ['scout', 0], ['audiophile', 0]]) {
    await role(page, r); await go(page, 'bookings'); await page.evaluate(() => { const b = document.getElementById('bk-view-month'); if (b) b.click(); }); await sleep(200);
    const got = (await moreNames(page)).filter(x => x === 'Compare offers').length;
    ok(`${r}: Compare offers is ${n ? 'under More on Bookings, once' : 'not there'}`, got === n, String(got));
  }
  await role(page, 'all');

  /* ---------------- the answer ---------------- */
  await tool();
  ok('it opens on the hold and the offer, soonest first, not the confirmed show', (await sh.locator('.cp-card').count()) === 2 && (await card(0).locator('select').inputValue()) === 'oA' && (await card(1).locator('select').inputValue()) === 'oF');
  ok('a first guess of half the smaller room', (await sh.locator('#cp-sold').inputValue()) === '150' && (await sh.locator('#cp-slide').getAttribute('max')) === '500', await sh.locator('#cp-sold').inputValue());
  await sold(200);
  ok('the answer first: who leaves more, and how much, at that many sold', (await answer()) === 'At 200 sold, The Anchor leaves you $500 more', await answer());
  ok('where one overtakes the other', (await even()) === 'The Fox is ahead up to 128 sold, The Anchor from 129.', await even());
  ok('it is the first thing in the sheet', await sh.locator('.cp').evaluate(e => e.firstElementChild.contains(document.getElementById('cp-answer'))));
  ok('each deal in words, the fee, the costs, what is left', (await line(0, 'Deal')) === '$300 vs 70%' && (await line(0, 'Fee')) === '$1,400' && (await line(0, 'Costs')) === '−$100' && (await line(0, 'Left')) === '$1,300' && (await line(1, 'Deal')) === '$800 guarantee' && (await line(1, 'Costs')) === 'none entered' && (await line(1, 'Left')) === '$800', await flat(card(0)));
  const same = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => m.settle({ ...s.byId('bookings', 'oA'), settlement: { tickets: 200 } }).profit));
  ok('…the same as its settlement would say', same === 1300, String(same));
  ok('the set length, and a dash for the show with none', (await line(0, 'Set')) === '45m' && (await line(1, 'Set')) === '—');
  await sh.locator('#cp-slide').fill('100'); await sleep(80);
  ok('the slider and the box are one number', (await sh.locator('#cp-sold').inputValue()) === '100' && (await answer()) === 'At 100 sold, The Fox leaves you $200 more', await answer());
  await sold(450);
  ok('no more than the room holds, and it says so', (await line(0, 'Fee')) === '$2,100 Full at 300', await flat(card(0)));
  await sold(''); ok('an empty box is none sold', /^With none sold, The Fox leaves you \$600 more$/.test(await answer()), await answer());
  await sold(200); await page.keyboard.press('Tab');

  /* ---------------- how far ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => { const [y, m, n] = s.byId('bookings', 'oA').date.split('-').map(Number), x = new Date(y, m - 1, n - 1), p = v => String(v).padStart(2, '0');
    s.patch('bookings', 'conf', { venueId: 'vF', date: `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` }); s.update(d => { d.billing = { ...d.billing, mileage: { unit: 'km', geo: { lat: 51.5, lon: 1 } } }; }); })); await sleep(300);
  ok('about how far, from the agreed show just before it', /^≈ 140 km · about 1½ h from The Fox/.test(await line(0, 'How far')), await line(0, 'How far'));
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'conf'))); await sleep(300);
  ok('else from where you set off for Mileage', /^≈ 85 km · about 1 h from home/.test(await line(0, 'How far')), await line(0, 'How far'));

  /* ---------------- other deals, a third ---------------- */
  ok('with only two shows ahead there is no third to add', (await sh.locator('#cp-third').count()) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => { const d = s.byId('bookings', 'oF').date; s.upsert('bookings', { id: 'oG', kind: 'show', status: 'offer', date: d, venueId: 'vG', actId: 's-owls', people: [], deal: { type: 'door', pct: 80 } }); })); await sleep(300);
  await sh.locator('#cp-third').click(); await sleep(150);
  ok('a door deal with no ticket price cannot be compared, and says what is missing', (await answer()) === 'Add a ticket price for The Gate to compare them' && (await sh.locator('.cp-card').count()) === 3, await answer());
  await card(2).getByRole('button', { name: 'Edit the deal' }).click(); await page.waitForSelector('.sheet[aria-label="Deal & fee"]');
  await topSheet(page).locator('[data-key=ticketPrice]').fill('20'); await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  await sold(90);
  ok('three: the best against the next best', (await answer()) === 'At 90 sold, The Gate leaves you $640 more than The Fox, the next best', await answer());
  ok('…and who is ahead at each crowd', /^The Fox is ahead up to 49 sold, level at 50, The Gate from 51 to 242, The Anchor from 243\.$/.test(await even()), await even());
  await sh.locator('#cp-third').click(); await sleep(150); ok('back to two', (await sh.locator('.cp-card').count()) === 2);
  await card(0).locator('select').focus(); await card(0).locator('select').selectOption('oG'); await sleep(150);
  ok('another show is picked in its place, and the focus stays', /^At 90 sold, The Gate/.test(await answer()) && await card(0).locator('select').evaluate(e => e === document.activeElement), await answer());
  ok('a show is never against itself', await card(1).locator('option[value=oG]').isDisabled());

  /* ---------------- flat fees, no deal, currencies ---------------- */
  const put = (id, x) => page.evaluate(([id, x]) => import('./js/store.js').then(s => s.patch('bookings', id, x)), [id, x]).then(() => sleep(300));
  await put('oG', { deal: { type: 'guarantee', fee: 700 } });
  ok('two flat fees: no crowd to guess', (await answer()) === 'The Fox pays $100 more, however many come' && !(await sh.locator('#cp-sold').isVisible()) && (await sh.locator('#cp-even').count()) === 0, await answer());
  await put('oG', { deal: { type: 'guarantee', fee: 800 } }); ok('the same is said as the same', (await answer()) === 'The Gate and The Fox pay the same, however many come', await answer());
  await put('oG', { deal: null });
  ok('no deal yet', (await answer()) === 'Add a deal for The Gate to compare them' && (await line(0, 'Left')) === '—', await answer());
  await put('oG', { quote: { number: '1', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Show', qty: 1, price: 900 }] } });
  ok('two currencies: said, never subtracted', /^They’re in different currencies \(EUR and USD\), so there’s no single answer$/.test(await answer()) && (await line(0, 'Left')) === '€900' && (await line(0, 'Deal')) === '€900 quoted', `${await answer()} | ${await line(0, 'Left')}`);
  await put('oF', { quote: { number: '2', status: 'sent', currency: '€', code: 'EUR', lines: [{ desc: 'Show', qty: 1, price: 1000 }] } });
  ok('both in the same foreign currency can be', (await answer()) === 'The Fox pays €100 more, however many come', await answer());
  await card(0).getByRole('button', { name: 'Open the show' }).click(); await page.waitForSelector('#blk-deal[open]');
  ok('Open the show goes to its deal', !(await page.locator(S).count()));

  /* ---------------- odd data, small screens, nothing to compare ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => { s.patch('bookings', 'oF', { quote: null });
    s.update(d => { d.bookings = d.bookings.filter(b => b.id !== 'oG'); d.bookings.push({ id: 'odd', kind: 'show', status: 'hold', date: 'soon', deal: 'x', budget: 'y', settlement: 4, people: 7, quote: [], title: '' }, { id: 'odd2', kind: 'show', status: 'offer', title: 'The Remarkably Long Named Festival of Everything', deal: { type: 'plus', fee: 'lots', pct: '50', ticketPrice: '12', capacity: 1e12, expenses: null }, budget: [null, 3, { amount: 'x' }] }); }); }));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"text":"xlarge"}')); await page.reload(); await sleep(900);
  await page.evaluate(() => import('./js/compare.js').then(m => m.openCompare())); await page.waitForSelector(S);
  await card(1).locator('select').selectOption('odd2'); await sleep(200);
  const wide = await page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'), c = [...document.querySelectorAll('.cp-card')].map(e => e.getBoundingClientRect()); return { ok: b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth, stacked: c[1].top >= c[0].bottom - 1 }; });
  ok('320 px with extra-large text: one under the other, no sideways scroll', wide.ok && wide.stacked, JSON.stringify(wide));
  await card(1).locator('select').selectOption('odd'); await sleep(200);
  ok('odd records in a backup break nothing', /^Add a deal for /.test(await answer()), await answer());
  await shut();
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings = d.bookings.filter(b => b.id === 'oF'); })));
  await page.evaluate(() => import('./js/compare.js').then(m => m.openCompare())); await page.waitForSelector(S);
  ok('with one show ahead: one sentence and one button', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.btn.primary').count()) === 1 && (await sh.locator('.cp-card').count()) === 0);
  await sh.locator('.btn.primary').click(); await sleep(500);
  ok('…which starts a show', (await page.locator('.sheet[aria-label="New show"]').count()) === 1 || /show/i.test(await topSheet(page).getAttribute('aria-label')));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
