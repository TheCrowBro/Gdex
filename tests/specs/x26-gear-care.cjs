// Gear care (js/gear-care.js; docs/developers.md, The thirty): Backline's More, + Care and its few fields, the next date
// suggested from the last interval, due now / due soon / recent / later, Done, the item's sheet (one line, Log care under
// its More), the page's one line when something is due, deleting an item, broken data, roles, a refused write, and 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return ymd(d); };
const months = (day, n) => { const [y, m, d] = day.split('-').map(Number), last = new Date(y, m - 1 + n + 1, 0).getDate(); return ymd(new Date(y, m - 1 + n, Math.min(d, last))); };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i26-${n}.png` }); };
  const seed = list => page.evaluate(l => import('./js/store.js').then(s => s.update(d => { d.care = l; })), list).then(() => sleep(300));
  const rows = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.care))));
  const role = id => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(300));
  const span = d => page.evaluate(x => import('./js/away.js').then(m => m.fmtSpan(x)), d);
  const text = () => topSheet(page).innerText();
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const openIt = async () => { await closeAll(); await go(page, 'backline'); await moreTool(page, 'Gear care'); await page.waitForSelector('.sheet .gc'); await sleep(200); };
  const item = async (id = 's-tele') => { await closeAll(); await go(page, 'backline'); await page.evaluate(i => import('./js/pages/backline.js').then(m => m.openGear(i)), id); await page.waitForSelector('.bl-sheet'); await sleep(200); };
  const save = async () => { await topSheet(page).locator('button[type=submit]').click(); await sleep(350); };
  const val = k => topSheet(page).locator(`[data-key=${k}]`).inputValue();

  // Nothing yet: nothing on the page or the item's sheet, one sentence and one button in the tool
  await go(page, 'backline');
  ok('Backline’s More has Gear care', (await moreNames(page)).join() === 'Case list,CSV,Gear care,Inventory,Loan log', (await moreNames(page)).join());
  ok('no care: no line on the page', (await page.locator('.due-line').count()) === 0);
  await item();
  ok('no care: no line on the item’s sheet', !/\bCare\b/.test(await topSheet(page).locator('.bl-kv').innerText()));
  await openIt();
  ok('empty: one sentence and one button', (await topSheet(page).locator('.sheet-body button').count()) === 1 && (await topSheet(page).locator('.empty').count()) === 1, await text());

  // + Care
  await page.click('#gc-add'); await sleep(300);
  let f = topSheet(page);
  ok('the form shows at most five fields, note and cost folded', (await f.locator('.field:visible').count()) === 4 && !(await f.locator('.gc-fold').evaluate(d => d.open)), String(await f.locator('.field:visible').count()));
  ok('done today, no next date until it is picked', (await val('date')) === iso(0) && (await val('nextDue')) === '');
  await f.locator('[data-key=gearId]').selectOption('s-tele');
  ok('a guitar suggests strings', (await val('kind')) === 'strings');
  await f.locator('[data-key=gearId]').selectOption('s-sm58');
  ok('a microphone suggests a service', (await val('kind')) === 'service');
  await f.locator('[data-key=gearId]').selectOption('s-tele');
  await f.getByRole('button', { name: 'In 3 months' }).click();
  ok('In 3 months fills the date in', (await val('nextDue')) === months(iso(0), 3) && (await f.getByRole('button', { name: 'In 3 months' }).getAttribute('aria-pressed')) === 'true', await val('nextDue'));
  await f.locator('[data-key=date]').fill(iso(-10));
  ok('another day done moves the next date with it', (await val('nextDue')) === months(iso(-10), 3), await val('nextDue'));
  await f.getByRole('button', { name: 'In 3 months' }).click();
  ok('tapped again: no next date', (await val('nextDue')) === '');
  await f.locator('[data-key=nextDue]').fill(iso(-20)); await save();
  ok('a next date before the work is refused', (await rows()).length === 0 && (await f.locator('form').count()) === 1);
  await f.getByRole('button', { name: 'In 3 months' }).click();
  await f.locator('.gc-fold > summary').click(); await f.locator('[data-key=note]').fill('10s <b>x</b>'); await f.locator('[data-key=cost]').fill('12.5');
  await shot('form');
  await save();
  let r = await rows();
  ok('saved in the shape other devices read', r.length === 1 && r[0].gearId === 's-tele' && r[0].kind === 'strings' && r[0].date === iso(-10) && r[0].nextDue === months(iso(-10), 3) && r[0].note === '10s <b>x</b>' && r[0].cost === 12.5 && !!r[0].id, JSON.stringify(r));
  let t = await text();
  ok('the answer first: what is next, then the row with its note as typed and its cost', t.includes(`Nothing due now. Next: Telecaster strings, ${await span(months(iso(-10), 3))}.`) && t.includes('10s <b>x</b>') && t.includes('$12.50') && /10 days ago/.test(t), t);
  ok('the focus is back on + Care', await page.evaluate(() => document.activeElement.id === 'gc-add'));

  // Due now, due soon, recent, later; junk left out
  await seed([
    { id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-112), nextDue: iso(-21) },
    { id: 'c0', gearId: 's-tele', kind: 'strings', date: iso(-200), nextDue: iso(-110) },
    { id: 'c2', gearId: 's-hotrod', kind: 'service', date: iso(-300), nextDue: iso(5) },
    { id: 'c3', gearId: 's-sm58', kind: 'repair', date: iso(-42), note: 'New grille' },
    { id: 'c4', gearId: 's-sm58', kind: 'service', date: iso(-3), nextDue: iso(200) },
    { id: 'c5', gearId: 's-hotrod', kind: 'other', note: 'New valves', date: iso(-60), nextDue: iso(9) },
    { id: 'c6', gearId: 's-hotrod', kind: 'other', note: 'Cleaned the pots', date: iso(-30) },
    { id: 'x1', gearId: 'gone', kind: 'strings', date: iso(-1), nextDue: iso(-1) }, { id: 'x2', gearId: 's-tele', kind: 'strings', date: 'soon', nextDue: 5 },
    { id: 'x3', gearId: 's-tele', kind: { a: 1 }, date: iso(-400), note: { b: 2 }, cost: 'lots', nextDue: 'later' }]);
  t = await text();
  ok('one due now, by its latest record only; the answer says so', /1 thing due now\./.test(t) && (await page.locator('.gc-now .gc-row').count()) === 1 && /Strings · 3 weeks late/.test(await page.locator('.gc-now').innerText()), t);
  ok('due soon: soonest first, and another job never hides it', (await page.locator('.gc-soon .gc-row').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')).join('|') === `Hot Rod Deluxe Service · due ${await span(iso(5))} Done|Hot Rod Deluxe New valves · due ${await span(iso(9))} Done`, (await page.locator('.gc-soon .gc-row').allInnerTexts()).join('|'));
  ok('recent: three, then Show all, newest first', (await page.locator('.gc-recent .gc-row').count()) === 3 && /3 days ago/.test(await page.locator('.gc-recent .gc-row').first().innerText()) && (await page.locator('#gc-all-recent').innerText()) === 'Show all (8)', t);
  ok('what is due much later is folded, with its count', !(await page.locator('.gc-later').evaluate(d => d.open)) && (await page.locator('.gc-later .tag').innerText()) === '1');
  ok('…on one row, its arrow beside it', await page.locator('.gc-later > summary').evaluate(e => e.getBoundingClientRect().height < 70));
  ok('nothing unreadable shows', !/undefined|Invalid|NaN|object/.test(t), t);
  ok('one main button', (await topSheet(page).locator('.btn.primary').count()) === 1);
  await shot('sheet');
  await page.click('#gc-all-recent'); ok('Show all shows them', (await page.locator('.gc-recent .gc-row').count()) === 8);

  // Done: the item and the work filled in, the last interval suggested
  await page.locator('.gc-now').getByRole('button', { name: 'Done' }).click(); await sleep(300);
  f = topSheet(page);
  ok('Done opens the form filled in, today', (await val('gearId')) === 's-tele' && (await val('kind')) === 'strings' && (await val('date')) === iso(0));
  ok('the next date is suggested from the last interval (91 days: 3 months)', (await val('nextDue')) === months(iso(0), 3) && /Same as last time/.test(await f.innerText()), await val('nextDue'));
  await save();
  ok('done: no longer due', (await page.locator('.gc-now').count()) === 0 && /Nothing due now\. Next: Hot Rod Deluxe service/.test(await text()), await text());
  await page.locator('.gc-soon').getByRole('button', { name: 'Done' }).nth(1).click(); await sleep(300);
  ok('Done on other work keeps its name, in sight', (await val('note')) === 'New valves' && await topSheet(page).locator('[data-key=note]').isVisible() && (await val('nextDue')) === iso(69), await val('nextDue'));
  ok('an interval of its own gets a chip', (await topSheet(page).getByRole('button', { name: 'In 69 days' }).getAttribute('aria-pressed')) === 'true');
  await page.keyboard.press('Escape'); await sleep(200);
  // No date planned, but done twice: the interval is offered, never filled in
  await seed([{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-40) }, { id: 'c2', gearId: 's-tele', kind: 'strings', date: iso(-85) }]);
  await page.click('#gc-add'); await sleep(300); await topSheet(page).locator('[data-key=gearId]').selectOption('s-tele');
  ok('two changes 45 days apart offer In 45 days', (await val('nextDue')) === '' && (await topSheet(page).getByRole('button', { name: 'In 45 days' }).count()) === 1);
  await page.keyboard.press('Escape'); await sleep(200);

  // Edit and delete from Recent
  await page.locator('.gc-recent .pt-open').first().click(); await sleep(300);
  ok('a tap on one edits it', (await val('date')) === iso(-40) && (await topSheet(page).locator('h2').first().innerText()) === 'Edit care');
  await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('Delete removes it, with a tombstone', (await rows()).length === 1 && await page.evaluate(() => import('./js/store.js').then(s => s.db.deleted.c1 > 0)));

  // The item's sheet
  await seed([{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-42) }]);
  await item();
  const care = async () => (await topSheet(page).locator('#bl-care').innerText()).replace(/\u00a0/g, ' ');
  ok('one line: when it was last done', (await care()) === 'Strings: 6 weeks ago ›', await care());
  await seed([{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-42) }, { id: 'c2', gearId: 's-tele', kind: 'service', date: iso(-90), nextDue: iso(20) }]);
  ok('and what is due, by its name', (await care()) === `Strings: 6 weeks ago · Service due ${await span(iso(20))} ›`, await care());
  ok('Edit and Move stay the two buttons; Log care is under More', (await topSheet(page).locator('.bl-sheet-actions > .btn:not(.more-btn)').count()) === 2 && (await moreNames(page, '.bl-sheet')).includes('Log care'));
  await topSheet(page).locator('.bl-sheet-actions').scrollIntoViewIfNeeded(); await shot('item');
  await moreTool(page, 'Log care', '.bl-sheet'); await sleep(300);
  ok('Log care knows the item', (await val('gearId')) === 's-tele' && (await val('kind')) === 'strings');
  await page.locator('.sheet').last().locator('[data-key=nextDue]').fill(iso(3)); await save();
  ok('the line follows', (await care()) === `Strings: today · due ${await span(iso(3))} ›`, await care());
  await topSheet(page).locator('#bl-care').click(); await sleep(300);
  t = await text();
  ok('a tap on it opens that item’s care only', (await page.locator('.sheet .gc').count()) === 1 && t.includes('Telecaster') && (await page.locator('.gc-recent .gc-row').count()) === 3, t);
  await page.click('#gc-add'); await sleep(300);
  ok('its + Care is for that item', (await val('gearId')) === 's-tele');

  // The page's one line
  const line = async list => { await seed(list); await closeAll(); await go(page, 'backline'); return (await page.locator('#page .due-line').count()) ? (await page.locator('#page .due-line').innerText()).replace(/\s*›$/, '') : ''; };
  const one = d => [{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-60), nextDue: iso(d) }];
  ok('due in 8 days: nothing on the page', (await line(one(8))) === '');
  ok('due in 7 days: one line', (await line(one(7))) === `Telecaster strings: due ${await span(iso(7))}`, await line(one(7)));
  ok('late: one line', (await line(one(-1))) === 'Telecaster strings: 1 day late', await line(one(-1)));
  ok('two: counted', (await line([...one(0), { id: 'c2', gearId: 's-hotrod', kind: 'service', date: iso(-300), nextDue: iso(-30) }])) === '2 things due on your gear', await line(await rows()));
  await shot('page');
  await page.click('#page .due-line'); await sleep(400);
  ok('a tap on it opens Gear care', (await page.locator('.sheet .gc-now .gc-row').count()) === 2);
  await closeAll();
  await page.click('#bl-tab-packs'); await sleep(200);
  ok('Stage packs has no such line', (await page.locator('#page .due-line').count()) === 0);
  await page.click('#bl-tab-items');

  // Many: lists stay short
  await seed([...Array(9)].map((_, i) => ({ id: 'm' + i, gearId: 's-hotrod', kind: 'other', note: 'Job ' + i, date: iso(-100 - i), nextDue: iso(-i) })));
  await openIt();
  ok('nine due: the first five, then Show all (9), latest first', (await page.locator('.gc-now .gc-row').count()) === 5 && (await page.locator('#gc-all-now').innerText()) === 'Show all (9)' && /Job 8/.test(await page.locator('.gc-now .gc-row').first().innerText()));

  // Deleting an item takes its care with it; the walkthrough points at what is there
  await closeAll();
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('gear', 's-hotrod'))); await sleep(300);
  ok('its care goes with a deleted item', (await rows()).length === 0 && (await page.locator('#page .due-line').count()) === 0);

  // Every role that has Backline
  for (const id of ['producer', 'manager', 'band', 'solo']) { await role(id); await go(page, 'backline'); ok(`${id}: Gear care is there`, (await moreNames(page)).includes('Gear care')); }
  await role('all');

  // A refused write keeps the form
  await openIt(); await page.click('#gc-add'); await sleep(300); await topSheet(page).locator('[data-key=gearId]').selectOption('s-tele');
  const undo = await page.evaluate(() => import('./js/store.js').then(s => { if (typeof s.setGate !== 'function') return false; window.__no = true; s.setGate(() => !window.__no); return true; }));
  if (undo) { await topSheet(page).locator('button[type=submit]').click(); await sleep(250); ok('read-only: nothing stored, the form stays', (await rows()).length === 0 && (await topSheet(page).locator('form').count()) === 1); await page.evaluate(() => { window.__no = false; }); }
  await closeAll();

  // 320 px with Extra large text, and dark
  await seed([{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-112), nextDue: iso(-21), note: 'Averyveryverylongunbrokenwordabouttheguitarstringsused' }, { id: 'c2', gearId: 's-sm58', kind: 'other', note: 'Averyveryverylongunbrokenwordaboutthemicrophone', date: iso(-60), nextDue: iso(5) }]);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  const wide = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.scrollWidth > e.clientWidth + 1).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0), sel);
  await openIt(); ok('320 px, large text: the sheet does not scroll sideways', (await wide('.sheet, .sheet-body, .gc')) === 0); await shot('320');
  await page.click('#gc-add'); await sleep(300); ok('nor the form', (await wide('.sheet, .sheet-body')) === 0); await shot('320-form');
  await item(); ok('nor the item’s sheet', (await wide('.sheet, .sheet-body')) === 0); await shot('320-item');

  if (shots) {
    await page.setViewportSize({ width: 420, height: 900 });
    await page.evaluate(() => { delete document.documentElement.dataset.text; localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' })); }); await page.reload(); await page.waitForSelector('#deck .dk-next');
    await seed([{ id: 'c1', gearId: 's-tele', kind: 'strings', date: iso(-112), nextDue: iso(-21), note: '10s' }, { id: 'c2', gearId: 's-sm58', kind: 'service', date: iso(-60), nextDue: iso(5) }, { id: 'c3', gearId: 's-tele', kind: 'service', date: iso(-90), nextDue: iso(200) }]);
    await go(page, 'backline'); await sleep(3000); await shot('dark-page'); await openIt(); await shot('dark-sheet');
    await page.locator('.gc-now').getByRole('button', { name: 'Done' }).click(); await sleep(300); await shot('dark-form'); await page.keyboard.press('Escape'); await item(); await shot('dark-item');
  }
  ok(`no errors in the console (${LEG})`, !errors.length, errors.join(' | '));
  await browser.close();
})();
