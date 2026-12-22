// Mix notes (item 24 of the thirty; js/mixnotes.js): Notes on a deliverable's row, a note typed with its time and Enter,
// the order, ticking fixed, versions, the text for the engineer, the closed box's line, edit and delete, a deleted
// deliverable and a copied booking, odd stored data, the licence's gate, 320 px with extra-large text, no errors.
const { open, ok, sleep, topSheet, moreTool } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const shot = n => (shots ? page.screenshot({ path: `${shots}/i24-${n}.png` }) : null);
  const db = l => page.evaluate(x => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db[x]))), l);
  const notes = () => db('mixnotes');
  const openSession = async (id = 's-sess1') => {
    await page.evaluate(x => import('./js/pages/bookings.js').then(m => m.openBooking(x)), id); await page.waitForSelector('.bk-page'); await sleep(300);
    const box = page.locator('#blk-deliverables'); await box.scrollIntoViewIfNeeded();
    if (!(await box.locator('.sd-deliver').isVisible())) await box.locator('summary').first().click();
    await box.locator('.sd-deliver').waitFor(); await sleep(150);
  };
  const noteBtn = i => page.locator('#blk-deliverables .mx-open').nth(i);
  const openNotes = async (i = 0) => { await noteBtn(i).click(); await page.waitForSelector('.sheet[aria-label="Mix notes"]'); await sleep(200); };
  const shut = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const words = () => page.$$eval('.mx-list .checklist .mx-note', e => e.map(x => `${x.querySelector('.mx-at').textContent} ${x.querySelector('.mx-words').textContent}`));
  const add = async (t, w) => { await page.fill('#mx-time', t); await page.fill('#mx-text', w); await page.press('#mx-text', 'Enter'); await sleep(200); };
  const focus = () => page.evaluate(() => document.activeElement.id);

  /* ---------------- the row ---------------- */
  await openSession();
  ok('each deliverable has one Notes button, with no count yet', (await page.$$eval('#blk-deliverables .mx-open', e => e.map(x => x.textContent).join())) === 'Notes,Notes');
  ok('nothing about notes on the closed line', !/to fix/.test(await page.locator('#blk-deliverables summary').first().innerText()));
  await openNotes();
  ok('an empty sheet: one sentence, one filled button, no More', (await page.locator('.mx-list > *').count()) === 1 && (await page.locator('.sheet .btn.primary').count()) === 1 && !(await page.locator('.sheet .more-btn').count()));
  await shot('empty');

  /* ---------------- adding ---------------- */
  await page.fill('#mx-time', '123'); await page.press('#mx-time', 'Enter');
  ok('Enter in the time goes on to the note, and 123 reads 1:23', (await focus()) === 'mx-text' && (await page.inputValue('#mx-time')) === '1:23');
  await page.press('#mx-text', 'Enter'); await sleep(150);
  ok('a note with no words is not added', !(await notes()).length);
  await page.fill('#mx-text', 'Vocal up a touch'); await page.press('#mx-text', 'Enter'); await sleep(200);
  let n = (await notes())[0];
  ok('Enter saves the note on its deliverable, version 1', n && n.bookingId === 's-sess1' && n.itemId === 'd1' && n.version === 1 && n.sec === 83 && n.text === 'Vocal up a touch' && n.done === false, JSON.stringify(n));
  ok('…and the boxes are ready for the next', (await focus()) === 'mx-time' && !(await page.inputValue('#mx-time')) && !(await page.inputValue('#mx-text')));
  await add('0:45', 'Snare too loud'); await add('', 'A little brighter'); await add('1:02:03', 'Fade');
  ok('in order of time, the whole mix first', (await words()).join('|') === 'All A little brighter|0:45 Snare too loud|1:23 Vocal up a touch|1:02:03 Fade', (await words()).join('|'));
  await add('soon', 'Nope');
  ok('a time that is not one is said, and what was typed stays', (await notes()).length === 4 && (await focus()) === 'mx-time' && (await page.inputValue('#mx-text')) === 'Nope');
  await page.fill('#mx-time', ''); await page.fill('#mx-text', '');

  /* ---------------- fixed ---------------- */
  await page.locator('.mx-note input').nth(1).focus(); await page.keyboard.press('Space'); await sleep(250);
  ok('a ticked note is fixed and folds away', (await notes()).find(x => x.sec === 45).done === true && (await words()).length === 3 && /Fixed \(1\)/.test(await page.locator('#mx-fold').innerText()) && !(await page.locator('.mx-fixed').evaluate(d => d.open)));
  ok('…and the focus goes to the note in its place', (await focus()) === `mx-${(await notes()).find(x => x.sec === 83).id}`);
  ok('the sheet says how many are left', (await page.locator('.mx-sum').innerText()) === '3 to fix in v1');
  await page.click('#mx-fold'); await page.locator('.mx-fixed input').click(); await sleep(200);
  ok('unticked, it is back in its place', (await words())[1] === '0:45 Snare too loud');
  await page.locator('.mx-note input').nth(1).click(); await sleep(200);

  /* ---------------- versions ---------------- */
  await page.click('#mx-new'); await sleep(200);
  ok('+ New version: v2, with nothing in it yet; v1 says what it still has', (await page.locator('.mx-versions .on').innerText()) === 'v2' && !(await words()).length && (await page.locator('#mx-v1').innerText()) === 'v1 · 3');
  await add('30', 'Bass still muddy');
  ok('a note goes to the version in view', (await notes()).find(x => x.sec === 30).version === 2);
  await shut(); await openNotes();
  ok('it opens on the newest version', (await page.locator('.mx-versions .on').innerText()) === 'v2' && (await words()).join() === '0:30 Bass still muddy');
  await page.click('#mx-v1'); await sleep(200);
  ok('v1 keeps its own notes', (await words()).length === 3);
  await shot('list');
  if (shots) { await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await sleep(400); await shot('list-dark'); await page.evaluate(() => { document.documentElement.dataset.scheme = 'light'; }); }

  /* ---------------- the engineer's text ---------------- */
  await moreTool(page, 'Copy for the engineer', '.sheet'); await sleep(250);
  const text = await page.evaluate(() => navigator.clipboard.readText()), lines = text.replace(/\r/g, '').split('\n');
  ok('the text names the mix, its version and session, then what is left', lines[0] === 'Rough mix of Undertow, v1' && /Sable/.test(lines[1]) && lines.slice(3).join('|') === 'All  A little brighter|1:23  Vocal up a touch|1:02:03  Fade', text);

  /* ---------------- the row again ---------------- */
  await shut();
  ok('the row counts what is left to fix, whatever the version', (await noteBtn(0).innerText()) === 'Notes (4)' && (await noteBtn(1).innerText()) === 'Notes');
  ok('…and the focus is back on it', await noteBtn(0).evaluate(e => e === document.activeElement));
  ok('the box’s line says so', /· 4 to fix/.test(await page.locator('#blk-deliverables summary').first().innerText()), await page.locator('#blk-deliverables summary').first().innerText());
  await page.locator('#blk-deliverables').evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(200); await shot('box');

  /* ---------------- edit and delete a note ---------------- */
  await openNotes(); await page.click('#mx-v1'); await sleep(150);
  await page.locator('.mx-note .icon-btn').nth(1).click(); await page.waitForSelector('.sheet[aria-label="Edit mix note"]');
  let f = topSheet(page);
  ok('Edit: time, note, version', (await f.locator('.field').count()) === 3 && (await f.locator('[data-key=at]').inputValue()) === '1:23');
  await sleep(300); await shot('edit');
  await f.locator('[data-key=at]').fill('x'); await f.locator('button[type=submit]').click(); await sleep(150);
  ok('a wrong time is not saved', (await page.locator('.sheet[aria-label="Edit mix note"]').count()) === 1);
  await f.locator('[data-key=at]').fill('0:10'); await f.locator('[data-key=version]').selectOption('2'); await f.locator('button[type=submit]').click(); await sleep(300);
  n = (await notes()).find(x => x.text === 'Vocal up a touch');
  ok('saved: moved in time and to v2', n.sec === 10 && n.version === 2 && (await words()).length === 2);
  await page.locator('.mx-note .icon-btn').first().click(); await page.waitForSelector('.sheet[aria-label="Edit mix note"]');
  await topSheet(page).locator('button.danger').click(); await sleep(300);
  ok('a note can be deleted, and the focus stays in the sheet', (await notes()).length === 4 && (await page.evaluate(() => !!document.activeElement.closest('.sheet'))));

  /* ---------------- many ---------------- */
  for (let i = 1; i <= 9; i++) await add(`2:${String(i).padStart(2, '0')}`, `Note ${i}`);
  ok('a note added is never out of sight', (await words()).some(x => x === '2:09 Note 9') && (await words()).length === 10);
  await shut(); await openNotes(); await page.click('#mx-v1'); await sleep(200);
  ok('a long list is short, with Show all', (await words()).length === 8 && (await page.locator('#mx-all').innerText()) === 'Show all (10)');
  await page.click('#mx-all'); await sleep(150);
  ok('Show all shows them', (await words()).length === 10);
  await shut();

  /* ---------------- a copy, a deleted deliverable ---------------- */
  const copy = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/pages/bookings.js')]).then(([s, m]) => s.upsert('bookings', m.copyOf(s.byId('bookings', 's-sess1'), '2031-05-05')).id));
  await openSession(copy);
  ok('a copied session starts with no notes', (await page.$$eval('#blk-deliverables .mx-open', e => e.map(x => x.textContent).join())) === 'Notes,Notes');
  const all = await notes();
  await page.locator('#blk-deliverables .sd-dl .icon-btn').first().click(); await topSheet(page).locator('button.danger').click(); await sleep(300);
  ok('…and deleting its deliverable leaves the first one’s notes', (await notes()).length === all.length);
  await openSession();
  await page.locator('#blk-deliverables .sd-dl .icon-btn').first().click(); await topSheet(page).locator('button.danger').click(); await sleep(400);
  const dead = await db('deleted');
  ok('a deleted deliverable takes its notes, each with a tombstone', !(await notes()).length && all.every(x => dead[x.id] > 0));

  /* ---------------- odd stored data ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.mixnotes = [
    { id: 'o1', bookingId: 's-sess1', itemId: 'd2', version: 'x', sec: 'soon', text: null },
    { id: 'o2', bookingId: 's-sess1', itemId: 'd2', version: -4, sec: -9, text: { a: 1 }, done: 'yes' },
    { id: 'o3', bookingId: 's-sess1', itemId: 'd2', version: 3, sec: '61', text: '<b>Loud</b>' }, { id: 'o4', sec: 1 }]; })));
  await sleep(300); await openNotes();
  ok('odd stored notes still read, and markup is text', (await words()).join() === '1:01 <b>Loud</b>');
  await page.click('#mx-v1'); await sleep(200);
  ok('…and one with nothing in it says so', (await words()).join() === 'All Empty note' && /Fixed \(1\)/.test(await page.locator('#mx-fold').innerText()));

  /* ---------------- free days over: read-only ---------------- */
  await shut(); await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); const before = JSON.stringify(await notes());
  await openNotes(); await page.click('#mx-v3'); await sleep(150); await add('5', 'Refused'); await page.locator('.mx-list .checklist input').first().click(); await sleep(200);
  ok('a refused change keeps what was typed and stores nothing', JSON.stringify(await notes()) === before && (await page.inputValue('#mx-text')) === 'Refused' && !(await page.locator('.mx-list .checklist input').first().isChecked()));
  await page.evaluate(() => { document.querySelector('.sheet [aria-label=Close]').click(); }); await sleep(200);
  await page.locator('#blk-deliverables .sd-dl .icon-btn').first().click(); await sleep(200);
  if (await page.locator('.sheet button.danger').count()) await topSheet(page).locator('button.danger').click(); await sleep(200);
  ok('…and a refused delete of the deliverable keeps its notes', JSON.stringify(await notes()) === before);
  await shut(); await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/licence-state.js')]).then(([s]) => s.setGate(null))); await openNotes(); await page.click('#mx-v1');

  /* ---------------- 320 px, extra-large text ---------------- */
  await add('1:23', 'The backing vocals in the second chorus are louder than the lead');
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })); document.documentElement.dataset.text = 'xlarge'; }); await sleep(300);
  const wide = () => page.evaluate(() => { const s = document.querySelector('.sheet'); return [document.documentElement.scrollWidth - innerWidth, s ? s.scrollWidth - s.clientWidth : 0, s ? s.querySelector('.sheet-body').scrollWidth - s.querySelector('.sheet-body').clientWidth : 0]; });
  ok('no sideways scroll in the sheet at 320 px', (await wide()).every(x => x <= 0), (await wide()).join());
  await shot('320'); await shut();
  await page.locator('#blk-deliverables .sd-dl').first().evaluate(e => e.scrollIntoView({ block: 'center' })); await sleep(200);
  ok('…nor on the booking', (await wide()).every(x => x <= 0), (await wide()).join());
  ok('…and nothing on a row lies over anything else', await page.locator('#blk-deliverables .sd-dl').first().evaluate(e => { const r = [...e.children].map(x => x.getBoundingClientRect()); return r.every((a, i) => r.every((b, j) => i >= j || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)); }));
  await shot('320-box');
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
