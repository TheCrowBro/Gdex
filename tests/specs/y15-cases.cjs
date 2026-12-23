// Case list (js/cases.js; docs/developers.md, The next thirty: 15): Backline's More, the answer, a case's form, the limit,
// kg and lb, what isn't weighed, an item in two cases, gear in none, printing and copying, junk data, a refused write, 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b15-${n}.png` }); };
  const country = (cc, code, sym) => page.evaluate(([c, k, s]) => import('./js/store.js').then(m => m.update(d => { Object.assign(d.profile, { currencyCountry: c, currencyCode: k, currency: s }); })), [cc, code, sym]).then(() => sleep(250));
  // weights: { gearId: kg }; everything else unweighed
  const seed = (cases, weights = {}) => page.evaluate(([c, w]) => import('./js/store.js').then(s => s.update(d => { d.cases = c; d.gear.forEach(g => { delete g.weight; if (g.id in w) g.weight = w[g.id]; }); })), [cases, weights]).then(() => sleep(250));
  const read = list => page.evaluate(l => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db[l]))), list);
  const text = async () => (await topSheet(page).innerText()).replace(/\u00a0/g, ' ');
  const answer = () => page.locator('.cl .aw-answer').innerText().then(t => t.replace(/\u00a0/g, ' '));
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const openIt = async () => { await closeAll(); await go(page, 'backline'); await moreTool(page, 'Case list'); await page.waitForSelector('.sheet .cl'); await sleep(200); };
  const save = async () => { await topSheet(page).locator('button[type=submit]').click(); await sleep(350); };
  const field = k => topSheet(page).locator(`[data-key=${k}]`);
  const tick = name => topSheet(page).locator('.checks .check', { hasText: name }).first().locator('input').check();
  await country('DE', 'EUR', '€');

  await go(page, 'backline');
  ok('Backline’s More has Case list', (await moreNames(page)).includes('Case list'), (await moreNames(page)).join());
  await openIt();
  ok('no cases: one sentence and one button', (await topSheet(page).locator('.sheet-body button').count()) === 1 && (await topSheet(page).locator('.empty').count()) === 1, await text());
  await shot('empty');

  // A new case, weighed as it is packed
  await page.click('#cl-add'); await sleep(300);
  ok('the form asks four things', (await topSheet(page).locator('.form > .field:visible').count()) === 4);
  await field('name').fill('Amp <b>rack</b>'); await field('empty').fill('8'); await tick('Hot Rod Deluxe');
  ok('its weight as it is packed says what is not weighed', (await topSheet(page).locator('.cl-sum').innerText()) === '8 kg so far (1 item not weighed)', await topSheet(page).locator('.cl-sum').innerText());
  await shot('form');
  await save();
  let c = await read('cases');
  ok('stored in the shape other devices read', c.length === 1 && c[0].name === 'Amp <b>rack</b>' && c[0].empty === 8 && c[0].gearIds.join() === 's-hotrod' && !!c[0].id, JSON.stringify(c));
  ok('the answer is one case, so far', (await answer()) === '1 case · 8 kg so far', await answer());
  ok('its name shows as typed', (await text()).includes('Amp <b>rack</b>'));

  // The weights missing
  ok('one line asks for the weight', /Add weights for 1 item/.test(await page.locator('#cl-weights').innerText()));
  await page.click('#cl-weights'); await sleep(300); await field('w0').fill('20.4'); await save();
  ok('added: stored in kg on the item, the line gone', (await read('gear')).find(g => g.id === 's-hotrod').weight === 20.4 && !(await page.locator('#cl-weights').count()));
  ok('over the limit in words', (await answer()) === '1 case · 28.4 kg · 1 over 23 kg' && (await text()).includes('28.4 kg · 5.4 kg over 23 kg'), await text());
  ok('one main button', (await topSheet(page).locator('.btn.primary').count()) === 1);

  // The limit
  const lim = async name => { await page.locator('.cl .seg button', { hasText: name }).click(); await sleep(150); };
  await lim('32 kg'); ok('32 kg: under it', (await answer()) === '1 case · 28.4 kg', await answer());
  await openIt(); ok('the limit is remembered', (await page.locator('.cl .seg .on').innerText()) === '32 kg');
  await lim('No limit'); ok('no limit', (await answer()) === '1 case · 28.4 kg');
  await lim('23 kg');
  ok('the focus stays on the limit', await page.evaluate(() => document.activeElement.textContent === '23 kg'));

  // Two cases, one item in both, several of an item, exactly on the limit
  const W = { 's-hotrod': 15, 's-sm58': 0.3, 's-tele': 3.6 };
  await seed([{ id: 'k1', name: 'Case 10', gearIds: ['s-hotrod'], empty: 8 }, { id: 'k2', name: 'Case 2', gearIds: ['s-sm58', 's-tele', 's-sm58'], empty: 2 }, { id: 'k3', name: 'Case 3', gearIds: ['s-tele', 's-hotrod'], empty: 9 }], W);
  ok('four of an item weigh four times; exactly 23 is not over; over first, then by name', (await page.locator('.cl-row strong').allInnerTexts()).join() === 'Case 3,Case 2,Case 10' && (await answer()) === '3 cases · 57.4 kg · 1 over 23 kg', await text());
  ok('items in two cases are said', /2 items are in more than one case, and counted in each: (Hot Rod Deluxe and Telecaster|Telecaster and Hot Rod Deluxe)\./.test(await page.locator('#cl-twice').innerText()), await page.locator('#cl-twice').innerText());
  await page.locator('.cl-row', { hasText: 'Case 10' }).click(); await sleep(300);
  ok('the form says where else an item is', /in Case 2 and Case 3/.test(await topSheet(page).locator('.checks .check', { hasText: 'Telecaster' }).innerText()));
  await page.keyboard.press('Escape'); await sleep(200);
  await seed([{ id: 'k1', name: 'Rack', gearIds: ['s-tele'] }, { id: 'k2', name: 'Trunk', gearIds: ['s-tele'], empty: 0 }], W);
  ok('one: by its name and its cases', (await page.locator('#cl-twice').innerText()) === '⚠ Telecaster is in Rack and Trunk, and counted in each.', await page.locator('#cl-twice').innerText());
  ok('a case not weighed is said; 0 counts as weighed', (await page.locator('.cl-row').first().innerText()).includes('3.6 kg so far (the case not weighed)') && !(await page.locator('.cl-row').nth(1).innerText()).includes('not weighed'));

  // In no case
  ok('gear in no case is folded, with its count', !(await page.locator('#cl-loose').evaluate(d => d.open)) && /\d+ pieces/.test(await page.locator('#cl-loose summary').innerText()));
  await page.locator('#cl-loose summary').click();
  ok('it opens, and leaves out what is packed', /SM58 ×4/.test(await page.locator('#cl-loose').innerText()) && !/Telecaster/.test(await page.locator('#cl-loose').innerText()));

  // Edit and delete keep the rest of the record
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.cases[0].later = 'kept'; }))); await sleep(200);
  await page.locator('.cl-row').first().click(); await sleep(300); await field('notes').fill('Code 123'); await save();
  c = (await read('cases'))[0]; ok('editing keeps what this form does not know', c.later === 'kept' && c.notes === 'Code 123' && c.empty === '', JSON.stringify(c));
  await page.locator('.cl-row').nth(1).click(); await sleep(300); await topSheet(page).locator('.btn.danger').click(); await sleep(350);
  ok('Delete removes the case and keeps the gear', (await read('cases')).length === 1 && (await read('gear')).some(g => g.id === 's-tele'));

  // The gear form and the item's sheet
  await closeAll(); await go(page, 'backline'); await page.evaluate(() => import('./js/pages/backline.js').then(m => m.openGear('s-sm58'))); await sleep(300);
  ok('the item’s sheet has its weight', /Weight\s+0\.3 kg each · 1\.2 kg in all/.test(await text()) && !/In case/.test(await text()), await text());
  await page.click('#bl-edit'); await sleep(300);
  ok('the form keeps weight and notes folded, saying the weight', !(await field('weight').isVisible()) && /0\.3 kg each/.test(await topSheet(page).locator('.tv-fold summary').innerText()));
  await topSheet(page).locator('.tv-fold > summary').click(); await field('weight').scrollIntoViewIfNeeded(); await shot('gear-form'); await field('weight').fill('0.35'); await save();
  ok('stored in kg', (await read('gear')).find(g => g.id === 's-sm58').weight === 0.35);
  await closeAll(); await page.evaluate(() => import('./js/pages/backline.js').then(m => m.openGear('s-tele'))); await sleep(300);
  ok('and the case it is in', /In case\s+Rack/.test(await text()), await text());

  // Pounds in the United States, kilograms in Britain
  await seed([{ id: 'k1', name: 'Rack', gearIds: ['s-hotrod'], empty: 2.68 }], { 's-hotrod': 20 });
  await country('US', 'USD', '$'); await openIt();
  ok('lb: 50 lb is the limit, and 50 lb is not over it', (await answer()) === '1 case · 50 lb' && (await page.locator('.cl .seg').innerText()).replace(/\s+/g, ' ').includes('50 lb 70 lb No limit'), await text());
  await page.locator('.cl-row').click(); await sleep(300); await save();
  ok('saved untouched in lb: the kg stay as they were', (await read('cases'))[0].empty === 2.68, JSON.stringify(await read('cases')));
  await page.locator('.cl-row').click(); await sleep(300); await field('empty').fill('10'); await save();
  ok('typed in lb, kept in kg', (await read('cases'))[0].empty === 4.536 && /over 50 lb/.test(await answer()), await answer());
  await country('GB', 'GBP', '£'); ok('Britain weighs in kg', / kg/.test(await answer()), await answer());

  // Print and copy
  await seed([{ id: 'k1', name: 'Rack', gearIds: ['s-hotrod'], empty: 8 }, { id: 'k2', name: 'Bag', gearIds: ['s-tele', 's-hotrod'], empty: 1 }], W);
  await page.evaluate(() => { window.__p = []; window.print = () => { window.__p.push(document.getElementById('print-root').innerText); dispatchEvent(new Event('afterprint')); }; });
  await moreTool(page, 'Print or copy', '.cl'); await sleep(300);
  await page.click('#cl-print'); await sleep(300); let p = (await page.evaluate(() => window.__p))[0] || '';
  ok('printed: case, contents, serials, weights, and no values', /Rack · 23 kg/.test(p) && /MX21000001/.test(p) && /3\.6 kg/.test(p) && /The case, empty/.test(p) && !/£/.test(p), p);
  await page.click('#cl-copy'); await sleep(200); let t = await page.evaluate(() => navigator.clipboard.readText());
  ok('copied the same, with no values', /- Telecaster, Fender Player Telecaster, S\/N MX21000001, 3\.6 kg/.test(t) && !/£/.test(t), t);
  await page.check('#cl-values'); await page.click('#cl-copy'); await sleep(200); t = await page.evaluate(() => navigator.clipboard.readText());
  ok('With values: each, and an item in two cases counted once in the total', /3\.6 kg, £800/.test(t) && /value £1,550/.test(t), t);
  await shot('paper'); await closeAll();

  // Junk, and many
  await seed([{ id: 'j1', name: { a: 1 }, gearIds: 'x', empty: 'heavy', notes: [1] }, { id: 'j2', gearIds: [null, 'gone', 's-tele', 7], empty: -4 }], { 's-tele': 'lots', 's-hotrod': -1 }).catch(e => ok('junk seeds', false, String(e)));
  await openIt(); t = await text();
  ok('unreadable data breaks nothing', /2 cases/.test(t) && !/undefined|NaN|object|Infinity/.test(t), t);
  await page.locator('.cl-row').first().click(); await sleep(300); ok('and its form opens', (await topSheet(page).locator('form').count()) === 1); await page.keyboard.press('Escape'); await sleep(200);
  await seed([...Array(12)].map((_, i) => ({ id: 'm' + i, name: 'Case ' + (i + 1), gearIds: [], empty: i === 11 ? 40 : 5 })));
  ok('eight, then Show all; the one over the limit is never hidden', (await page.locator('.cl-row').count()) === 8 && /Case 12/.test(await page.locator('.cl-row').first().innerText()));
  await page.locator('.cl .gc-all').click(); ok('Show all', (await page.locator('.cl-row').count()) === 12);

  // A refused write
  await page.click('#cl-add'); await sleep(300); await field('name').fill('No');
  await page.evaluate(() => import('./js/store.js').then(s => { window.__no = true; s.setGate(() => !window.__no); })); await save();
  ok('read-only: nothing stored, the form stays', (await read('cases')).length === 12 && (await topSheet(page).locator('form').count()) === 1); await page.evaluate(() => { window.__no = false; }); await closeAll();

  for (const id of ['producer', 'manager', 'band', 'solo']) { await page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id); await sleep(300); await go(page, 'backline'); ok(`${id}: Case list is there`, (await moreNames(page)).includes('Case list')); }
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all'))); await sleep(300);

  const real = [{ id: 'k1', name: 'Amp case', gearIds: ['s-hotrod'], empty: 9.5 }, { id: 'k2', name: 'Guitar case', gearIds: ['s-tele'], empty: 4 }, { id: 'k3', name: 'Mics and boxes', gearIds: ['s-sm58', 's-di', 's-tele'], empty: 3.2 }, { id: 'k4', name: 'Averyveryverylongunbrokencasenamefortheoldflightcase', gearIds: ['s-nord'], empty: 11 }];
  await seed(real, { ...W, 's-hotrod': 20.4, 's-nord': 18.5 });
  if (shots) { await openIt(); await shot('light'); }
  await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  const wide = () => page.evaluate(() => [...document.querySelectorAll('.sheet, .sheet-body, .cl')].filter(e => e.scrollWidth > e.clientWidth + 1).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0));
  await openIt(); ok('320 px, large text: the sheet does not scroll sideways', (await wide()) === 0); await shot('320');
  await page.locator('.cl-row').first().click(); await sleep(300); ok('nor the form, where an item’s cases read in full', (await wide()) === 0 && await topSheet(page).locator('.checks').evaluate(e => e.scrollWidth <= e.clientWidth + 1)); await shot('320-form'); await page.keyboard.press('Escape');
  await moreTool(page, 'Print or copy', '.cl'); await sleep(300); ok('nor the paper’s sheet', (await wide()) === 0); await shot('320-paper');
  if (shots) {
    await page.setViewportSize({ width: 420, height: 900 });
    await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
    await openIt(); await shot('dark'); await page.locator('.cl-row').first().click(); await sleep(300); await shot('dark-form');
  }
  ok(`no errors in the console (${LEG})`, !errors.length, errors.join(' | '));
  await browser.close();
})();
