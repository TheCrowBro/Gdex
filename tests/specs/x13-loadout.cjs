// Load-out (js/loadout.js, item 13 of the thirty): under a booking's More only when it has gear and only for the working
// roles; big ticks by category with quantities, load in then load out (what was ticked in, or everything); All loaded
// asks first; the day after, one line under the page's head; hand-edited data; read-only; 320 px with extra-large text.
const { open, ok, sleep, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const pad = n => String(n).padStart(2, '0');
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const B = 's-show1';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const S = process.env.SHOTS, shot = n => (S ? page.screenshot({ path: `${S}/i13-${n}.png` }) : null);
  const rec = () => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i)))), B);
  const patch = f => page.evaluate(([i, x]) => import('./js/store.js').then(s => { s.patch('bookings', i, x); }), [B, f]).then(() => sleep(250));
  const openB = (id = B) => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(300));
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(200); } };
  const sheet = page.locator('.sheet[aria-label="Load-out"]'), count = () => sheet.locator('.lo-count').innerText();
  const names = () => sheet.locator('.lo-item span').allInnerTexts();
  const on = () => sheet.locator('.seg .on').innerText();
  const openIt = async () => { await closeAll(); await openB(); await moreTool(page, 'Load-out'); await sheet.waitFor(); await sleep(150); };
  const tick = async id => { await sheet.locator(`.lo-item:has([data-gear="${id}"])`).click(); await sleep(150); };
  let asked = '', yes = true;
  page.removeAllListeners('dialog'); page.on('dialog', d => { asked = d.message(); return yes ? d.accept() : d.dismiss(); });

  /* ---- where it is ---- */
  await openB();
  ok('under More of a booking with gear', (await moreNames(page)).includes('Load-out'));
  await openB('s-fest');
  ok('not under More of one without', !(await moreNames(page)).includes('Load-out'));

  /* ---- load in ---- */
  await openIt();
  ok('before the show it opens on Load in, the count first', (await on()) === 'Load in' && (await count()) === '6 still to load', await count());
  ok('grouped by category in the usual order, with quantities', same(await sheet.locator('h3').evaluateAll(e => e.map(x => x.textContent)), ['Guitars', 'Basses', 'Amps & cabs', 'Keys & synths', 'Microphones', 'DI & interfaces']) && (await names()).filter(x => /×2$/.test(x)).length === 1 && (await names()).filter(x => /×3$/.test(x)).length === 1, JSON.stringify(await names()));
  ok('one main button, and every row is a big target', (await sheet.locator('.btn.primary:visible').count()) === 1 && await sheet.locator('.lo-item').evaluateAll(e => e.every(x => x.getBoundingClientRect().height >= 56 && x.getBoundingClientRect().width > 300)));
  ok('All loaded is in reach without scrolling', await page.evaluate(() => { const r = document.getElementById('lo-all').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > innerHeight / 2; }));
  await shot('in');
  await tick('s-tele'); await tick('s-sm58');
  ok('a tick is stored, counted, and keeps the focus', (await count()) === '4 still to load' && same((await rec()).loadout, { out: { 's-tele': true, 's-sm58': true }, back: {} }) && await page.evaluate(() => document.activeElement.dataset.gear === 's-sm58'), JSON.stringify((await rec()).loadout));
  await shot('in-some');
  await tick('s-sm58'); await tick('s-tele');
  ok('unticked: nothing is left on the record', !('loadout' in await rec()));
  await sheet.locator('[data-side=back]').click(); await sleep(150);
  ok('nothing ticked in: Load out lists everything', (await names()).length === 6 && (await sheet.locator('#lo-skipped').count()) === 0);
  await sheet.locator('[data-side=out]').click(); await tick('s-tele'); await tick('s-pbass'); await tick('s-nord'); await tick('s-sm58');

  /* ---- load out ---- */
  await sheet.locator('[data-side=back]').click(); await sleep(150);
  ok('Load out lists what was ticked in, and names the rest', (await names()).length === 4 && (await count()) === '4 still to load' && /^Not ticked at load in: .+, .+$/.test(await sheet.locator('#lo-skipped').innerText()));
  await tick('s-tele'); await shot('out');
  await openIt();
  ok('once load out has begun it opens there', (await on()) === 'Load out' && (await count()) === '3 still to load');
  yes = false; await sheet.locator('#lo-all').click(); await sleep(200);
  ok('All loaded asks first; No changes nothing', asked === 'Tick the other 3 as loaded?' && (await count()) === '3 still to load', asked);
  yes = true; await sheet.locator('#lo-all').click(); await sleep(250);
  ok('Yes ticks the rest, the answer says so, and the button goes', (await count()) === '✓ Everything is back in the van' && Object.keys((await rec()).loadout.back).length === 4 && !(await sheet.locator('#lo-all').isVisible()) && await page.evaluate(() => document.activeElement.dataset.side === 'back'));
  await shot('done'); await closeAll();
  ok('closed: the focus is back on More', await page.evaluate(() => document.activeElement.dataset.fk === 'bk-page-more'));

  /* ---- the day after ---- */
  const T = { 's-tele': true, 's-pbass': true, 's-nord': true }, line = page.locator('#bk-loadout-due');
  const said = async f => { await patch({ status: 'done', endDate: '', ...f }); await openB(); return (await line.count()) ? (await line.locator('span').first().innerText()) : ''; };
  const got = {
    next: await said({ date: iso(-1), loadout: { out: T, back: { 's-tele': true } } }), one: await said({ loadout: { out: T, back: { 's-tele': true, 's-nord': true } } }),
    inOnly: await said({ loadout: { out: T, back: {} } }), outOnly: await said({ loadout: { out: {}, back: { 's-tele': true } } }),
    all: await said({ loadout: { out: T, back: T } }), unused: await said({ loadout: undefined }),
    today: await said({ date: iso(0), loadout: { out: T, back: {} } }), later: await said({ date: iso(-2) }), festival: await said({ date: iso(-3), endDate: iso(-1) }), off: await said({ date: iso(-1), status: 'cancelled' }),
  };
  ok('one line, the day after only, and only when something was left', same(got, { next: '2 items not ticked back in', one: '1 item not ticked back in', inOnly: '3 items not ticked back in', outOnly: '5 items not ticked back in', all: '', unused: '', today: '', later: '', festival: '3 items not ticked back in', off: '' }), JSON.stringify(got));
  await said({ date: iso(-1), loadout: { out: T, back: { 's-tele': true } } });
  ok('it is right under the page’s head, in view', await page.evaluate(() => document.querySelector('.bk-page .page-head').nextElementSibling.id === 'bk-loadout-due') && await line.evaluate(e => e.getBoundingClientRect().bottom < innerHeight));
  const step = () => page.evaluate(() => import('./js/pages/bookings.js').then(m => m.bookings.tutorial().some(x => x.title === 'Not ticked back in')));
  const withLine = await step();
  await shot('line');
  await line.click(); await sheet.waitFor(); await sleep(150);
  ok('it opens Load out, with what is left', (await on()) === 'Load out' && (await count()) === '2 still to load');
  await sheet.locator('#lo-all').click(); await sleep(200); await closeAll();
  ok('ticked back in: the line goes, and its step in the walkthrough', (await line.count()) === 0 && withLine && !(await step()));

  /* ---- junk, roles, a deleted booking ---- */
  let bad = '';
  for (const x of [{ loadout: 'x' }, { loadout: [] }, { loadout: { out: 'yes', back: 7 } }, { loadout: { out: { gone: true, 's-tele': 'no' }, back: null } }, { gear: 's-tele', loadout: { out: T } }]) {
    await patch({ date: iso(-1), gear: ['s-tele', 'gone', 's-tele'], ...x }); await openB(); if (await line.count()) bad += JSON.stringify(x);
    await page.evaluate(i => Promise.all([import('./js/loadout.js'), import('./js/store.js')]).then(([m, s]) => m.openLoadout(s.byId('bookings', i))), B); await sleep(150);
    const n = await sheet.locator('.lo-item').count(); if (n !== (Array.isArray((await rec()).gear) ? 1 : 0)) bad += ` ${n} rows for ${JSON.stringify(x)}`;
    await closeAll();
  }
  ok('hand-edited junk reads as not ticked, and nothing breaks', !bad, bad);
  await said({ gear: ['s-tele', 's-pbass'], loadout: { out: { 's-tele': true }, back: {} } });
  const quiet = [];
  for (const r of ['scout', 'audiophile']) { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r); await openB(); quiet.push((await line.count()) === 0 && !(await moreNames(page)).includes('Load-out')); }
  ok('a scout and an Audiophile have neither the tool nor the line', quiet.every(Boolean));
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all'))); await openIt();
  ok('its walkthrough is there', await page.evaluate(() => import('./js/tour.js').then(t => t.sheetSteps('Load-out').length === 3)));
  await page.evaluate(i => import('./js/store.js').then(s => s.remove('bookings', i)), B); await sleep(250);
  ok('the booking deleted elsewhere: the sheet closes', (await page.locator('.sheet').count()) === 0);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();

  /* ---- narrow, extra-large text; and at 420 in the dark ---- */
  for (const [scheme, w, text] of [['light', 320, 'xlarge'], ['dark', 320, 'xlarge'], ['dark', 420, '']]) {
    const n = await open({ sample: true, viewport: { width: w, height: w === 320 ? 700 : 900 }, init: `try { localStorage.setItem('tourbook-prefs', '${JSON.stringify({ ...(text && { text }), scheme })}'); } catch (e) {}` });
    await n.page.evaluate(([i, d]) => Promise.all([import('./js/store.js'), import('./js/pages/bookings.js')]).then(([s, m]) => { s.patch('gear', 's-tele', { name: 'Telecaster with Lollar pickups and Schallerstraplocksfitted' }); s.patch('bookings', i, { date: d, loadout: { out: { 's-tele': true, 's-pbass': true, 's-sm58': true, 's-di': true }, back: { 's-pbass': true } } }); m.openBooking(i); }), [B, iso(-1)]); await sleep(350);
    const fits = () => n.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.due-line, .sheet, .sheet-body, .lo-item, .lo .seg button')].every(e => e.scrollWidth <= e.clientWidth + 1));
    const r = [await fits()]; if (S) await n.page.screenshot({ path: `${S}/i13-${w}-${scheme}-line.png` });
    await n.page.click('#bk-loadout-due'); await sleep(350); r.push(await fits()); if (S) await n.page.screenshot({ path: `${S}/i13-${w}-${scheme}-sheet.png` });
    await n.page.evaluate(() => { const e = document.querySelector('.sheet-body'); e.scrollTop = e.scrollHeight; }); await sleep(150);
    r.push(await n.page.evaluate(() => { const c = document.querySelector('.lo-count').getBoundingClientRect(), s = document.querySelector('.sheet-body').getBoundingClientRect(); return c.top >= s.top - 1 && c.bottom < s.bottom; })); // the count stays in view
    if (S) await n.page.screenshot({ path: `${S}/i13-${w}-${scheme}-end.png` });
    ok(`${w} px, ${text || 'usual'} text, ${scheme}: nothing runs off the side, and the count stays in view`, r.every(Boolean) && !n.errors.length, JSON.stringify(r) + n.errors.join(' | '));
    await n.browser.close();
  }

  /* ---- read-only ---- */
  if (LEG === 'on') {
    const ro = await open({ sample: true });
    await ro.page.evaluate(i => Promise.all([import('./js/store.js'), import('./js/loadout.js')]).then(([s, m]) => { s.setGate(() => false); m.openLoadout(s.byId('bookings', i)); }), B); await sleep(250);
    await ro.page.locator('.lo-item').first().click(); await sleep(200);
    ok('refused: the tick goes back and nothing is stored', (await ro.page.locator('.lo-item input:checked').count()) === 0 && (await ro.page.locator('.lo-count').innerText()) === '6 still to load' && !('loadout' in await ro.page.evaluate(i => import('./js/store.js').then(s => ({ ...s.byId('bookings', i) })), B)) && !ro.errors.length, ro.errors.join(' | '));
    await ro.browser.close();
  }
})().catch(e => { console.log('FAIL load-out spec crashed — ' + e.message); process.exit(1); });
