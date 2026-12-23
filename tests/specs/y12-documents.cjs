// Documents (js/documents.js; docs/developers.md, The next thirty): when passports, visas and permits run out. The way in,
// the empty sheet, the form (four fields, the rest folded, no document numbers), what is said first, the warning times
// (6 months for a passport, 60 days for the rest), People's one line and when there is none, old or broken data,
// deleting, a read-only role, and 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return ymd(d); };
// Today, `m` calendar months on (the month's last day when it is shorter), and `n` days after that.
const months = (m, n = 0) => { const t = new Date(), y = t.getFullYear(), k = t.getMonth() + m; return ymd(new Date(y, k, Math.min(t.getDate(), new Date(y, k + 1, 0).getDate()) + n, 12)); };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b12-${n}.png` }); };
  const seed = list => page.evaluate(l => import('./js/store.js').then(s => s.update(d => { d.docs = l; })), list).then(() => sleep(300));
  const rows = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.docs))));
  const role = id => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(300));
  const span = a => page.evaluate(x => import('./js/away.js').then(m => m.fmtSpan(x)), a);
  const sheetText = () => topSheet(page).innerText(), answer = () => page.locator('.dx .aw-answer').innerText();
  const openIt = async () => { await go(page, 'people'); await moreTool(page, 'Documents'); await page.waitForSelector('.sheet .dx'); await sleep(200); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const line = async () => { await closeAll(); await go(page, 'people'); const l = page.locator('#dx-due'); return (await l.count()) ? (await l.locator('span').first().innerText()) : ''; };

  // The way in, by role, and the empty sheet
  await go(page, 'people');
  ok('under People’s More for a working role', (await moreNames(page)).includes('Documents'));
  await role('scout'); await go(page, 'people');
  ok('a scout has no such tool', !(await moreNames(page)).includes('Documents'));
  await role('all');
  ok('no documents: no line on People', (await line()) === '');
  await openIt();
  ok('empty: one sentence and one button', /passports, visas and permits run out/.test(await sheetText()) && (await topSheet(page).locator('.sheet-body button').count()) === 1, await sheetText());

  // + Document
  await page.click('#dx-add'); await sleep(300);
  let f = topSheet(page);
  const inView = () => f.locator('.field').evaluateAll(els => els.filter(e => e.checkVisibility()).map(e => e.querySelector('[data-key]').dataset.key).join());
  ok('the form: person, kind, country and expiry in view, the rest folded', (await inView()) === 'personId,kind,country,expires', await inView());
  ok('it says not to type document numbers, and has no box for one', /Don’t type document numbers/.test(await f.innerText()) && !(await f.locator('[data-key*=umber]').count()), await f.innerText());
  await shot('form');
  await f.locator('button[type=submit]').click(); await sleep(200);
  ok('nobody chosen: it is not saved', (await f.locator('form').count()) === 1 && !(await rows()).length);
  await f.locator('[data-key=personId]').selectOption('s-jonah'); await f.locator('button[type=submit]').click(); await sleep(200);
  ok('no expiry date: it is not saved', (await f.locator('form').count()) === 1 && !(await rows()).length);
  await f.locator('[data-key=kind]').selectOption('other'); await sleep(100);
  ok('Other: the fold opens for its name', (await inView()).includes('name'));
  await f.locator('[data-key=kind]').selectOption('visa'); await f.locator('[data-key=country]').fill('United States');
  await f.locator('[data-key=expires]').fill(iso(200)); await f.locator('[data-key=name]').fill('P-1 <b>x</b>');
  await f.locator('button[type=submit]').click(); await sleep(400);
  let r = await rows();
  ok('saved in the shape other devices read', r.length === 1 && r[0].personId === 's-jonah' && r[0].kind === 'visa' && r[0].country === 'United States' && r[0].expires === iso(200) && r[0].name === 'P-1 <b>x</b>' && !!r[0].id, JSON.stringify(r));
  ok('the answer first: what runs out next', (await answer()) === `Next to run out: Jonah’s P-1 <b>x</b>, ${await span(iso(200))}.`, await answer());
  ok('the row: who, what, the country and the day', (await page.locator('.dx .aw-row').innerText()).includes('Jonah Reyes') && /P-1 <b>x<\/b> · United States/.test(await sheetText()), await sheetText());
  ok('the focus is back on + Document', await page.evaluate(() => document.activeElement.id === 'dx-add'));

  // When it warns
  ok('a visa 200 days off: no line on People', (await line()) === '');
  const one = async (kind, expires) => { await seed([{ id: 'd1', personId: 's-maya', kind, expires }]); return line(); };
  ok('a passport warns at 6 months, not a day before', (await one('passport', months(6))) === `Maya’s passport runs out ${await span(months(6))}` && (await one('passport', months(6, 1))) === '', await one('passport', months(6)));
  for (const k of ['visa', 'permit', 'licence', 'other']) ok(`${k}: warns at 60 days, not at 61`, (await one(k, iso(60))) !== '' && (await one(k, iso(61))) === '');
  ok('its last day still counts', (await one('visa', iso(0))) === 'Maya’s visa runs out today');
  ok('the day after, it has run out', (await one('visa', iso(-1))) === 'Maya’s visa has run out', await one('visa', iso(-1)));

  // Expired first, then the soonest; broken records
  await seed([
    { id: 'd3', personId: 's-leo', kind: 'permit', country: 'Norway', expires: iso(700) },
    { id: 'd2', personId: 's-maya', kind: 'passport', country: 'United Kingdom', expires: iso(100), notes: 'Renewal form sent' },
    { id: 'd1', personId: 's-jonah', kind: 'visa', country: 'United States', expires: iso(-20) },
    { id: 'x1', personId: 'gone', kind: 'visa', expires: iso(3) }, { id: 'x2', personId: 's-dee', expires: 'soon' }, { id: 'x3', personId: 's-dee', kind: 7, country: { a: 1 }, name: ['q'], notes: 4, expires: iso(900) }]);
  ok('People: two to see to, on one line', (await line()) === '1 document has run out, 1 runs out soon', await line());
  await shot('people');
  await page.click('#dx-due'); await page.waitForSelector('.sheet .dx'); await sleep(200);
  let t = await sheetText();
  ok('the line opens the sheet', t.includes('Documents'));
  ok('the answer: what has run out, then what is next', (await answer()) === `Jonah’s visa has run out. Next: Maya’s passport, ${await span(iso(100))}.`, await answer());
  const order = await page.locator('.dx .aw-row').evaluateAll(e => e.map(x => x.dataset.fk).join());
  ok('expired first, then the soonest', order === 'dx-d1,dx-d2,dx-d3,dx-x3', order);
  ok('only what has run out is in red', (await page.locator('.dx .gc-late').allInnerTexts()).join() === 'ran out 3 weeks ago', (await page.locator('.dx .gc-late').allInnerTexts()).join());
  ok('a broken record breaks nothing', !/undefined|Invalid|NaN|object/.test(t), t);
  await shot('sheet');

  // Renewing it: a tap, the new day, and the warning goes
  await page.locator('.dx .aw-row').first().click(); await sleep(300); f = topSheet(page);
  ok('a tap on one edits it', (await f.locator('[data-key=country]').inputValue()) === 'United States');
  await f.locator('[data-key=expires]').fill(iso(800)); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('renewed: it goes down the list, and keeps its id', (await answer()).startsWith('Next to run out: Maya’s passport') && (await rows()).filter(x => x && x.id === 'd1' && x.expires === iso(800)).length === 1, await answer());
  await page.locator('.dx .aw-row').first().click(); await sleep(300); f = topSheet(page);
  ok('the closed fold says what is in it', /Renewal form sent/.test(await f.locator('summary').innerText()));
  await f.locator('.btn.danger').click(); await sleep(300);
  ok('Delete removes it, with a tombstone', !(await rows()).some(x => x && x.id === 'd2') && await page.evaluate(() => import('./js/store.js').then(s => s.db.deleted.d2 > 0)));

  // Many
  await seed([...Array(7)].map((_, i) => ({ id: 'm' + i, personId: 's-leo', kind: 'visa', expires: iso(100 + i) })));
  ok('many: five, then Show all (7)', (await page.locator('.dx .aw-row').count()) === 5 && (await page.locator('#dx-all').innerText()) === 'Show all (7)');
  await page.click('#dx-all'); await sleep(200); ok('Show all shows them', (await page.locator('.dx .aw-row').count()) === 7);
  await seed([{ id: 'a', personId: 's-leo', kind: 'visa', expires: iso(-9) }, { id: 'b', personId: 's-maya', kind: 'visa', expires: iso(-3) }]);
  ok('two run out: counted', (await answer()) === '2 documents have run out.', await answer());
  ok('…and on People', (await line()) === '2 documents have run out');

  // Not for a role without the tool; a person deleted
  await role('scout'); ok('a scout sees no line', (await line()) === ''); await role('all');
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('people', 's-leo'))); await openIt();
  ok('a deleted person’s documents go with them', !(await sheetText()).includes('Leo') && (await rows()).map(x => x.id).join() === 'b');
  await closeAll();

  // Extra large text at 320 px, then dark, for the pictures
  const three = [{ id: 'd1', personId: 's-maya', kind: 'other', name: 'Averyveryverylongunbrokennameforthisdocument', country: 'Llanfairpwllgwyngyllgogerychwyrndrobwll', expires: iso(-20) }, { id: 'd2', personId: 's-dee', kind: 'passport', country: 'United Kingdom', expires: iso(100) }];
  await seed(three); await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await openIt();
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || !!(s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });
  ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320');
  await page.click('#dx-add'); await sleep(300); ok('…nor in the form', !(await wide())); await shot('320-form'); await closeAll();
  ok('…nor on People', !(await wide())); await shot('320-people');
  if (shots) {
    await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; document.documentElement.setAttribute('data-scheme', 'dark'); });
    await seed([{ id: 'd3', personId: 's-dee', kind: 'permit', country: 'Norway', expires: iso(700) }, { id: 'd2', personId: 's-maya', kind: 'passport', country: 'United Kingdom', expires: iso(100) }, { id: 'd1', personId: 's-jonah', kind: 'visa', country: 'United States', expires: iso(-20) }]);
    await go(page, 'people'); await sleep(2500); await shot('dark-people'); await openIt(); await shot('dark-sheet'); await page.click('#dx-add'); await sleep(300); await shot('dark-form'); await closeAll();
  }

  // A refused write keeps the form and stores nothing
  await seed([]); await openIt(); await page.click('#dx-add'); await sleep(300); f = topSheet(page);
  await f.locator('[data-key=personId]').selectOption('s-dee'); await f.locator('[data-key=expires]').fill(iso(9));
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('read-only: nothing is saved, the form stays', !(await rows()).length && (await page.locator('.sheet form [data-key=expires]').count()) === 1);
  ok(`no errors in the console (${LEG})`, !errors.length, errors.join(' | '));
  await browser.close();
})();
