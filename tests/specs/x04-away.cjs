// Who's away (js/away.js; docs/developers.md, The thirty): the sheet under People's More (now, next, past folded, grouped
// only when long), + Time away and its four fields, the line-up's warning (closed line, box, pickers), the booking form's
// line that never stops a save, the person's card, deleting a person, old or broken data, a read-only role, and 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, typePick } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i04-${n}.png` }); };
  const seed = list => page.evaluate(l => import('./js/store.js').then(s => s.update(d => { d.away = l; })), list).then(() => sleep(300));
  const rows = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__db())));
  await page.evaluate(() => import('./js/store.js').then(s => { window.__db = () => s.db.away; }));
  const role = id => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(300));
  const span = (a, b) => page.evaluate(([x, y]) => import('./js/away.js').then(m => m.fmtSpan(x, y)), [a, b]);
  const sheetText = () => topSheet(page).innerText();
  const openIt = async () => { await go(page, 'people'); await moreTool(page, 'Who’s away'); await page.waitForSelector('.sheet .aw'); await sleep(200); };
  const box = async (id = 's-show1') => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(500); return page.locator('#blk-lineup'); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };

  // The way in, by role, and the empty sheet
  await go(page, 'people');
  ok('under People’s More for a working role', (await moreNames(page)).includes('Who’s away'));
  await role('scout'); await go(page, 'people');
  ok('a scout has no such tool', !(await moreNames(page)).includes('Who’s away'));
  await role('all');
  await openIt();
  ok('empty: one sentence and one button', /Note when someone can’t play or work/.test(await sheetText()) && (await topSheet(page).locator('.sheet-body button').count()) === 1, await sheetText());

  // + Time away
  await page.click('#aw-add'); await sleep(300);
  let f = topSheet(page);
  ok('the form has four fields', (await f.locator('.field').count()) === 4);
  await f.locator('button[type=submit]').click(); await sleep(200);
  ok('nobody chosen: it is not saved', (await f.locator('form').count()) === 1 && (await rows()).length === 0);
  await f.locator('[data-key=personId]').selectOption('s-jonah');
  await f.locator('[data-key=from]').fill(iso(4)); await f.locator('[data-key=to]').fill(iso(2));
  await f.locator('button[type=submit]').click(); await sleep(200);
  ok('a last day before the first is refused', (await rows()).length === 0 && (await f.locator('form').count()) === 1);
  await f.locator('[data-key=to]').fill(iso(6)); await f.locator('[data-key=reason]').fill('Holiday <b>x</b>');
  await f.locator('button[type=submit]').click(); await sleep(400);
  let r = await rows();
  ok('saved in the shape other devices read', r.length === 1 && r[0].personId === 's-jonah' && r[0].from === iso(4) && r[0].to === iso(6) && r[0].reason === 'Holiday <b>x</b>' && !!r[0].id, JSON.stringify(r));
  let t = await sheetText();
  ok('the answer first: nobody now, Jonah next with his dates', t.includes(`Nobody is away now. Next: Jonah, ${await span(iso(4), iso(6))}`), t);
  ok('the row has the reason as typed, and the booking it lands on', t.includes('Holiday <b>x</b>') && /⚠ On the line-up: The Lantern Rooms/.test(t), t);
  ok('the focus is back on + Time away', await page.evaluate(() => document.activeElement.id === 'aw-add'));

  // Now, past, one day, broken records
  await seed([
    { id: 'a1', personId: 's-jonah', from: iso(4), to: iso(6), reason: 'Holiday' },
    { id: 'a2', personId: 's-maya', from: iso(-1), to: iso(1), reason: '' },
    { id: 'a3', personId: 's-leo', from: iso(30) },
    { id: 'a4', personId: 's-leo', from: iso(-20), to: iso(-15), reason: 'Tour with others' },
    { id: 'x1', personId: 'gone', from: iso(0), to: iso(3) }, { id: 'x2', personId: 's-dee', from: 'soon', to: 7 }, { id: 'x3', personId: 's-dee', from: iso(2), to: iso(-9), reason: { a: 1 } }]);
  t = await sheetText();
  ok('it follows the data: Maya away now, with her last day', new RegExp('Maya is away now, until ').test(t), t);
  ok('a record with no person or no date is left out; a last day before the first reads as one day', !/undefined|Invalid|NaN|object/.test(t) && (await page.locator('.aw-list .aw-row').count()) === 4, String(await page.locator('.aw-row').count()));
  ok('past ones are folded, with a count', !(await page.locator('.aw-past').evaluate(d => d.open)) && (await page.locator('.aw-past .tag').innerText()) === '1');
  await shot('sheet');
  await page.click('.aw-past summary'); await page.locator('.aw-past .aw-row').click(); await sleep(300);
  f = topSheet(page);
  ok('a tap on one edits it', (await f.locator('[data-key=reason]').inputValue()) === 'Tour with others');
  await f.locator('.btn.danger').click(); await sleep(300);
  ok('Delete removes it, with a tombstone', !(await rows()).some(x => x.id === 'a4') && await page.evaluate(() => import('./js/store.js').then(s => s.db.deleted.a4 > 0)));

  // Many: short list, then grouped
  await seed([...Array(4)].flatMap((_, i) => [{ id: 'm' + i, personId: 's-leo', from: iso(20 + i * 7), to: iso(21 + i * 7) }, { id: 'n' + i, personId: ['s-maya', 's-priya', 's-dee', 's-tom'][i], from: iso(50 + i), to: iso(51 + i) }]));
  ok('many: grouped by person, one heading each', (await page.locator('.aw-group').count()) === 5 && (await page.locator('.aw-group h3').first().textContent()) === 'Leo Grant', String(await page.locator('.aw-group').count()));
  await seed([...Array(7)].map((_, i) => ({ id: 'q' + i, personId: ['s-maya', 's-priya', 's-dee', 's-tom', 's-leo', 's-jonah', 's-marcus'][i], from: iso(20 + i), to: iso(21 + i) })));
  ok('one each: the next five, then Show all (7)', (await page.locator('.aw-row').count()) === 5 && (await page.locator('#aw-all').innerText()) === 'Show all (7)');
  await page.click('#aw-all'); await sleep(200);
  ok('Show all shows them', (await page.locator('.aw-row').count()) === 7);
  await closeAll();

  // The line-up
  await seed([{ id: 'a1', personId: 's-jonah', from: iso(4), to: iso(6), reason: 'Holiday' }]);
  let b = await box();
  ok('the closed line-up says Jonah is away', /^⚠ Jonah is away · 5 people/.test((await b.locator('summary').innerText()).split('\n').find(l => l.includes('⚠')) || ''), await b.locator('summary').innerText());
  await shot('booking-closed');
  await b.locator('summary').first().click(); await sleep(300);
  ok('open: one warning, with the dates, and his row marked', (await b.locator('.bk-clashes').innerText()).replace(/\n+/g, ' | ') === `⚠ Jonah is away ${await span(iso(4), iso(6))} | Find a stand-in` && (await b.locator('.bk-person[data-person=s-jonah]').getAttribute('class')).includes('clash') && !/Holiday/.test(await b.innerText()));
  await b.locator('.bk-clashes').scrollIntoViewIfNeeded(); await shot('lineup');
  await b.getByRole('button', { name: '☑ Pick people' }).click(); await sleep(300);
  ok('Pick people says who is away then', /Jonah Reyes .*away then/.test(await topSheet(page).innerText()));
  await closeAll();
  await seed([{ id: 'a1', personId: 's-jonah', from: iso(5), to: iso(5) }, { id: 'a2', personId: 's-maya', from: iso(1), to: iso(9) }]);
  b = await box();
  ok('two: counted, not listed', /⚠ 2 people are away/.test(await b.locator('summary').innerText()), await b.locator('summary').innerText());
  const api = await page.evaluate(([d4, d5, d6, d40, d42]) => Promise.all([import('./js/away.js'), import('./js/store.js')]).then(([m, s]) => {
    const on = (p, x, y) => m.awayOn(p, x, y).length, bk = s.byId('bookings', 's-show1');
    return { edge: on('s-jonah', d5) === 1 && on('s-jonah', d4) === 0 && on('s-jonah', d6, d42) === 0 && on('s-maya', d4, d40) === 1, none: on('', d5) === 0 && on('s-jonah', '') === 0,
      off: m.awayFor({ ...bk, status: 'cancelled' }).length === 0 && m.awayFor({ ...bk, date: '' }).length === 0 && m.awayFor({}).length === 0, who: m.awayFor(bk).map(x => x.person.id).join() };
  }), [iso(4), iso(5), iso(6), iso(40), iso(42)]);
  ok('awayOn counts the first and last day in; a cancelled or undated booking warns of nobody', api.edge && api.none && api.off && api.who === 's-maya,s-jonah', JSON.stringify(api));
  ok('a past show warns of nobody', await page.evaluate(([x, y]) => Promise.all([import('./js/away.js'), import('./js/store.js')]).then(([m, s]) => { s.upsert('away', { id: 'pp', personId: 's-leo', from: x, to: y }); return m.awayFor(s.byId('bookings', 's-past')).length === 0; }), [iso(-12), iso(-8)]));

  // The booking form: the act's members, then the date, and it saves all the same
  await seed([{ id: 'a1', personId: 's-jonah', from: iso(70), to: iso(72) }]);
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.newBooking({ kind: 'show' }))); await sleep(400);
  if (await page.locator('.bk-kind[data-kind=show]').count()) { await page.click('.bk-kind[data-kind=show]'); await sleep(400); }
  f = topSheet(page); const line = f.locator('.aw-form');
  await f.locator('[data-key=date]').fill(iso(71));
  ok('a date alone warns of nothing', !(await line.isVisible()));
  await typePick(f, 'actId', 'Night', 'The Night Owls'); await sleep(200);
  ok('the act picked: its member’s time away shows', (await line.innerText()) === `⚠ Jonah is away ${await span(iso(70), iso(72))}`, await f.innerText());
  await shot('form');
  await f.locator('[data-key=date]').fill(iso(73)); ok('another date: the line goes', !(await line.isVisible()));
  await f.locator('[data-key=date]').fill(iso(69)); await f.locator('[data-key=endDate]').fill(iso(70));
  ok('the last day counts too', await line.isVisible());
  await f.locator('button[type=submit]').click(); await sleep(500);
  const made = await page.evaluate(d => import('./js/store.js').then(s => { const x = s.db.bookings.find(k => k.date === d); return x ? { id: x.id, people: x.people } : null; }), iso(69));
  ok('it never stops the save', !!made && made.people.includes('s-jonah'), JSON.stringify(made));

  // The person's card and sheet: only now or in the next 60 days
  await seed([{ id: 'a1', personId: 's-jonah', from: iso(59), to: iso(62) }, { id: 'a2', personId: 's-leo', from: iso(61), to: iso(62) }, { id: 'a3', personId: 's-maya', from: iso(-3), to: iso(-1) }]);
  await go(page, 'people');
  ok('one card says Away, with the dates', (await page.locator('.pp-away').allInnerTexts()).join() === `Away ${await span(iso(59), iso(62))}`, (await page.locator('.pp-away').allInnerTexts()).join());
  await page.locator('.pp-card[data-id=s-jonah]').scrollIntoViewIfNeeded(); await shot('people');
  await page.click('#pp-open-s-jonah'); await sleep(300);
  ok('and his sheet', (await topSheet(page).locator('.pp-away').count()) === 1);
  await page.click('#pp-ask'); await sleep(300); await closeAll();
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('people', 's-jonah')));
  ok('deleting a person removes their time away', !(await rows()).some(x => x.personId === 's-jonah'));

  // Dark, for the pictures
  if (shots) { await seed([{ id: 'a1', personId: 's-maya', from: iso(-1), to: iso(1) }, { id: 'a2', personId: 's-dee', from: iso(4), to: iso(6), reason: 'Family' }]);
    await page.evaluate(() => document.documentElement.setAttribute('data-scheme', 'dark')); await openIt(); await shot('dark-sheet'); await closeAll(); await shot('dark-people');
    b = await box(); await b.locator('summary').first().click(); await sleep(300); await b.scrollIntoViewIfNeeded(); await shot('dark-lineup'); await go(page, 'people'); }

  // Extra large text at 320 px
  await seed([{ id: 'a1', personId: 's-maya', from: iso(-2), to: iso(9), reason: 'Session work in Aberystwyth and Llanfairpwllgwyngyll' }, { id: 'a2', personId: 's-dee', from: iso(4), to: iso(6), reason: 'Family' }]);
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('tourbook-prefs') || '{}'), text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt();
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || (s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });
  ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320');
  await page.click('#aw-add'); await sleep(300); ok('…nor in the form', !(await wide())); await shot('320-form'); await closeAll();
  ok('…nor on People', !(await wide()));

  if (LEG === 'on') { // the free days over: read-only
    await page.evaluate(() => import('./js/store.js').then(s => { s.setGate(() => false); })); await openIt();
    await page.click('#aw-add'); await sleep(300); f = topSheet(page);
    await f.locator('[data-key=personId]').selectOption('s-leo'); await f.locator('[data-key=from]').fill(iso(1)); await f.locator('button[type=submit]').click(); await sleep(300);
    ok('refused: nothing is saved', !(await page.evaluate(() => import('./js/store.js').then(s => s.db.away.some(x => x.personId === 's-leo')))));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
