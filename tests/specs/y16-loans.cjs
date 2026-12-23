// Loan log (js/loans.js; docs/developers.md, The next thirty, 16): Backline's More, + Loan (lent and borrowed, picked and
// typed), late first, Back with Undo, past folded, the item's card and sheet, the page's one line, a booking's gear box,
// several of an item, deleting, broken data, a refused write, and 320 px.
const { open, ok, sleep, go, topSheet, moreTool, typePick } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b16-${n}.png` }); };
  const seed = list => page.evaluate(l => import('./js/store.js').then(s => s.update(d => { d.loans = l; })), list).then(() => sleep(300));
  const loans = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.loans))));
  const span = d => page.evaluate(x => import('./js/away.js').then(m => m.fmtSpan(x)), d);
  const text = async () => (await topSheet(page).innerText()).replace(/\s+/g, ' ');
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const openIt = async () => { await closeAll(); await go(page, 'backline'); await moreTool(page, 'Loan log'); await page.waitForSelector('.sheet .ln'); await sleep(200); };
  const save = async () => { await topSheet(page).locator('button[type=submit]').click(); await sleep(350); };
  const box = k => topSheet(page).locator(`[data-key=${k}]`);
  const card = async id => { await go(page, 'backline'); const c = page.locator(`#bl-item-${id} .ln-with`); return (await c.count()) ? c.innerText() : ''; };

  // Nothing yet
  await go(page, 'backline');
  ok('no loans: nothing on the page', (await page.locator('.due-line, .ln-with').count()) === 0);
  await openIt();
  ok('empty: one sentence and one button', (await topSheet(page).locator('.sheet-body button').count()) === 1 && (await topSheet(page).locator('.empty').count()) === 1, await text());

  // + Loan: an item of ours to someone in People
  await page.click('#ln-add'); await sleep(300);
  ok('four fields in view, the rest folded', (await topSheet(page).locator('.field:visible').count()) === 4 && !(await topSheet(page).locator('.ml-fold').evaluate(d => d.open)), String(await topSheet(page).locator('.field:visible').count()));
  await save(); ok('an item and a name are needed', (await loans()).length === 0 && (await topSheet(page).locator('form').count()) === 1);
  await typePick(topSheet(page), 'gearId', 'Telec', 'Telecaster'); await typePick(topSheet(page), 'personId', 'Leo', await page.evaluate(() => import('./js/store.js').then(s => s.byId('people', 's-leo').name)));
  await box('due').fill(iso(10)); await shot('form'); await save();
  let l = (await loans())[0];
  ok('stored in the agreed shape', l && l.dir === 'out' && l.gearId === 's-tele' && l.personId === 's-leo' && l.who === '' && l.what === '' && l.from === iso(0) && l.due === iso(10) && l.back === '' && l.notes === '', JSON.stringify(l));
  const leo = await page.evaluate(() => import('./js/store.js').then(s => s.byId('people', 's-leo').name));
  ok('the answer first, then the row', (await text()).includes('1 lent out.') && (await text()).includes(`Telecaster With ${leo} · due back ${await span(iso(10))}`), await text());

  // Borrowed, both typed
  await page.click('#ln-add'); await sleep(300); await box('dir').selectOption('in');
  ok('borrowed: the item is typed', await box('taken').isVisible() && !(await box('gearId').isVisible()));
  await box('taken').fill('<b>Ampeg</b> cab'); await box('personId').fill('Jo’s Hire'); await box('personId').press('Tab'); await save();
  l = (await loans())[1];
  ok('typed names are kept as typed', l.dir === 'in' && l.gearId === '' && l.what === '<b>Ampeg</b> cab' && l.personId === '' && l.who === 'Jo’s Hire' && l.due === '', JSON.stringify(l));
  ok('both are counted', (await text()).includes('1 lent out, 1 borrowed.') && (await text()).includes('<b>Ampeg</b> cab From Jo’s Hire'), await text());

  // Several owned: how many
  await page.click('#ln-add'); await sleep(300); ok('How many is not asked at first', !(await box('qty').isVisible()));
  await typePick(topSheet(page), 'gearId', 'SM58'); ok('…only of an item owned more than once, up to that many', await box('qty').isVisible() && (await box('qty').getAttribute('max')) === '4');
  await closeAll();

  // The card and the item's sheet
  ok('the card says who has it and until when', (await card('s-tele')) === `With ${leo} until ${await span(iso(10))}`, await card('s-tele'));
  ok('no other card says a thing, and nothing is due yet', (await page.locator('.ln-with').count()) === 1 && (await page.locator('.due-line').count()) === 0);
  await page.click('#bl-item-s-tele'); await sleep(300);
  ok('so does the item’s sheet', (await topSheet(page).locator('#bl-loan').innerText()).startsWith(`With ${leo} until`));
  await page.click('#bl-loan'); await sleep(300); ok('…and a tap opens the log', (await page.locator('.sheet .ln').count()) === 1);

  // Late first, Back, Undo, past
  await seed([
    { id: 'a', dir: 'out', gearId: 's-hotrod', who: 'Ana', from: iso(-5), due: iso(4), back: '' },
    { id: 'b', dir: 'out', gearId: 's-tele', who: 'Jo', from: iso(-9), due: iso(-3) },
    { id: 'c', dir: 'in', what: 'Snare', who: 'Bo', from: iso(-5) },
    { id: 'd', dir: 'out', gearId: 's-nord', who: 'Cy', from: iso(6), due: iso(9) },
    { id: 'e', dir: 'out', gearId: 's-tele', who: 'Di', from: iso(-60), due: iso(-50), back: iso(-49) },
    'junk', { id: 'x1', gearId: 'gone' }, { id: 'x2', what: { a: 1 }, who: 5 }, { id: 'x3', what: 'Odd', who: ['x'], from: 'soon', due: 5, back: 'later', qty: 'lots' }]);
  await openIt(); let t = await text();
  ok('late first, and the answer counts it', t.includes('3 lent out, 1 borrowed. 1 is late.') && /Telecaster With Jo · 3 days late/.test(await page.locator('.ln-row').first().innerText().then(x => x.replace(/\s+/g, ' '))), t);
  ok('a loan that has not started has no Back', !/Back/.test(await page.locator('.ln-row', { hasText: 'Cy' }).innerText()) && /starts/.test(await page.locator('.ln-row', { hasText: 'Cy' }).innerText()));
  ok('past is folded, with its count', !(await page.locator('.ln-past').evaluate(d => d.open)) && (await page.locator('.ln-past .tag').innerText()) === '1');
  ok('nothing unreadable shows, and one main button', !/undefined|Invalid|NaN|object/.test(t) && (await topSheet(page).locator('.btn.primary').count()) === 1, t);
  await shot('sheet');
  await page.getByRole('button', { name: 'Back: Telecaster with Jo' }).click(); await sleep(300);
  ok('Back: one tap, today', (await loans()).find(x => x && x.id === 'b').back === iso(0) && (await page.locator('.ln-past .tag').innerText()) === '2' && (await text()).includes('Telecaster is back.'), await text());
  ok('the focus is on Undo', await page.evaluate(() => document.activeElement.id === 'ln-undo')); await shot('undo');
  await page.click('#ln-undo'); await sleep(300);
  ok('Undo puts it out again', (await loans()).find(x => x && x.id === 'b').back === '' && (await page.locator('#ln-undo').count()) === 0 && /3 days late/.test(await text()));
  await page.locator('.ln-row .pt-open').first().click(); await sleep(300);
  ok('a tap on a row edits it', (await topSheet(page).locator('h2').first().innerText()) === 'Edit loan' && (await box('gearId').inputValue()) === 'Telecaster' && (await box('personId').inputValue()) === 'Jo');
  await box('due').fill(iso(1)); await save();
  ok('saved in place', (await loans()).find(x => x && x.id === 'b').due === iso(1));
  await page.locator('.ln-row .pt-open').first().click(); await sleep(300); page.once('dialog', d => d.accept().catch(() => {})); await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('Delete leaves a tombstone', await page.evaluate(() => import('./js/store.js').then(s => !s.byId('loans', 'b') && s.db.deleted.b > 0)));
  await seed([...Array(7)].map((_, i) => ({ id: 'm' + i, dir: 'in', what: 'Mic ' + i, who: 'Bo', from: iso(-9), due: iso(i + 5) })));
  ok('seven: five, then Show all (7)', (await page.locator('.ln-row').count()) === 5 && (await page.locator('#ln-all').innerText()) === 'Show all (7)');
  await page.click('#ln-all'); ok('Show all shows them', (await page.locator('.ln-row').count()) === 7);

  // The page's one line
  const line = async list => { await seed(list); await closeAll(); await go(page, 'backline'); return (await page.locator('#page .due-line').count()) ? (await page.locator('#page .due-line').innerText()).replace(/\s*›$/, '') : ''; };
  const out = (due, more = {}) => ({ id: 'o' + due, dir: 'out', gearId: 's-tele', who: 'Jo', from: iso(-9), due: iso(due), ...more });
  ok('due in 3 days: nothing', (await line([out(3)])) === '');
  ok('due tomorrow: one line', (await line([out(1)])) === 'Telecaster with Jo: due back tomorrow', await line([out(1)]));
  ok('borrowed and late', (await line([{ id: 'i', dir: 'in', what: 'Snare', who: 'Bo', from: iso(-9), due: iso(-1) }])) === 'Snare from Bo: 1 day late');
  ok('two: counted', (await line([out(1), out(-2)])) === '2 loans due back');
  await page.click('#page .due-line'); await sleep(400); ok('a tap opens the log', (await page.locator('.sheet .ln-row').count()) === 2); await closeAll();
  ok('back: nothing, on the card neither', (await line([out(-2, { back: iso(0) })])) === '' && (await card('s-tele')) === '');
  ok('late: the card says so', await seed([out(-2)]).then(() => card('s-tele')) === 'With Jo, 2 days late');

  // A booking's gear box
  const bk = async (loan, b = {}) => {
    await seed(loan); await page.evaluate(x => import('./js/store.js').then(s => s.upsert('bookings', { id: 'lb', kind: 'show', status: 'confirmed', gear: ['s-tele', 's-sm58'], gearQty: { 's-sm58': 3 }, people: [], ...x })), { date: iso(400), ...b });
    await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('lb'))); await sleep(400);
    await page.locator('#blk-lineup').evaluate(e => { e.open = true; }); await sleep(200);
    return page.locator('#blk-lineup').evaluate(e => ({ sum: (e.querySelector('.blk-sum') || {}).textContent || '', rows: [...e.querySelectorAll('.bk-gear .bk-clash')].map(x => x.textContent) }));
  };
  let g = await bk([out(401)]);
  ok('lent out that day: the row and the closed box warn', g.rows.join() === `⚠ Lent to Jo until ${await span(iso(401))}` && /⚠ 1 clash/.test(g.sum), JSON.stringify(g));
  g = await bk([out(400)]); ok('the day it is due back counts', g.rows.length === 1, JSON.stringify(g));
  g = await bk([out(399)]); ok('back the day before: no warning', g.rows.length === 0 && !/clash/.test(g.sum), JSON.stringify(g));
  g = await bk([out(-2)]); ok('late: not counted on until it is back', g.rows.join() === '⚠ Lent to Jo, 2 days late', JSON.stringify(g));
  g = await bk([out(401, { from: iso(401) })]); ok('lent from a later day: no warning', g.rows.length === 0, JSON.stringify(g));
  g = await bk([out(401)], { status: 'cancelled' }); ok('a cancelled booking needs nothing', g.rows.length === 0, JSON.stringify(g));
  g = await bk([{ id: 's', dir: 'out', gearId: 's-sm58', who: 'Jo', from: iso(-1), qty: 1 }]); ok('enough of them left: no warning', g.rows.length === 0, JSON.stringify(g));
  g = await bk([{ id: 's', dir: 'out', gearId: 's-sm58', who: 'Jo', from: iso(-1), qty: 2 }]); ok('too few left: how many', g.rows.join() === '⚠ 3 needed, 2 not lent out: lent to Jo', JSON.stringify(g));
  g = await bk([{ id: 's', dir: 'in', gearId: 's-tele', what: 'x', who: 'Jo', from: iso(-1) }]); ok('a borrowed item is no clash', g.rows.length === 0, JSON.stringify(g));

  // A refused write
  await seed([]); await openIt(); await page.click('#ln-add'); await sleep(300); await typePick(topSheet(page), 'gearId', 'Telecaster'); await box('personId').fill('Jo'); await box('personId').press('Tab');
  await page.evaluate(() => import('./js/store.js').then(s => { window.__no = true; s.setGate(() => !window.__no); }));
  await save(); ok('read-only: nothing stored, the form stays', (await loans()).length === 0 && (await topSheet(page).locator('form').count()) === 1);
  await page.evaluate(() => { window.__no = false; }); await closeAll();

  // 320 px with Extra large text, then dark
  await seed([out(-21, { who: 'Averyveryverylongunbrokennameofahirecompany' }), { id: 'p', dir: 'out', gearId: 's-sm58', qty: 2, who: 'Ana', from: iso(-3), due: iso(30) }, { id: 'q', dir: 'in', what: 'Averyveryverylongunbrokenwordaboutanamplifier', who: 'Bo', from: iso(-9), back: iso(-2) }]);
  await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  const wide = () => page.evaluate(() => [...document.querySelectorAll('.sheet, .sheet-body, .ln')].filter(e => e.scrollWidth > e.clientWidth + 1).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0));
  await go(page, 'backline'); await page.locator('#bl-item-s-tele').scrollIntoViewIfNeeded(); ok('320 px, large text: the page does not scroll sideways', (await wide()) === 0); await shot('320-page');
  await openIt(); ok('nor the sheet', (await wide()) === 0); await shot('320');
  await page.click('#ln-add'); await sleep(300); ok('nor the form', (await wide()) === 0); await shot('320-form'); await closeAll();
  if (shots) {
    await page.setViewportSize({ width: 420, height: 900 });
    await seed([out(-3), { id: 'p', dir: 'out', gearId: 's-sm58', qty: 2, who: 'Ana', from: iso(-3), due: iso(30) }, { id: 'q', dir: 'in', what: 'Snare', who: 'Bo', from: iso(-9), back: iso(-2) }]);
    for (const scheme of ['light', 'dark']) {
      await page.evaluate(s => { delete document.documentElement.dataset.text; localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: s })); }, scheme); await page.reload(); await page.waitForSelector('#deck .dk-next');
      await go(page, 'backline'); await sleep(2500); await shot(scheme + '-page'); await page.locator('#bl-item-s-tele').evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(200); await shot(scheme + '-card'); await openIt(); await shot(scheme + '-sheet'); await page.click('#ln-add'); await sleep(300); await shot(scheme + '-form');
      await closeAll(); await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('lb'))); await sleep(400); await page.locator('#blk-lineup').evaluate(e => { e.open = true; }); await sleep(200); await page.locator('#blk-lineup .bk-gear').scrollIntoViewIfNeeded().catch(() => {}); await shot(scheme + '-booking');
    }
  }
  ok(`no errors in the console (${LEG})`, !errors.length, errors.join(' | '));
  await browser.close();
})();
