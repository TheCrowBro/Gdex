// A booking's page in Vdex's tidied shape (phase 2, rd-booking): the head ‹ date · ⋯ More · ✎ Edit with the page's
// less-used tools under More (Duplicate, Add to calendar, the maps, the act, the venue, Delete…, in alphabetical order), no floating row of
// buttons; one 🧭 Directions in the header; the house rules as a one-line fold; the boxes under quiet headings in the
// role's group order (none for a scout or an Audiophile); open folds remembered on this device per kind
// (tourbook-bk-open), the role's first-open boxes only while nothing is saved, and Erase removing it; the delete sheet
// naming a gig's tickets; the walkthrough pointing at More.
const { open, ok, sleep, moreNames, moreTool } = require('../helpers.cjs');

const setRole = async (page, id) => { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id); await sleep(300); };
const openB = async (page, id) => { await page.evaluate(x => import('./js/pages/bookings.js').then(m => m.openBooking(x)), id); await page.waitForSelector('.bk-page'); await sleep(350); };
const heads = page => page.$$eval('.bk-blocks .bk-group-head', els => els.map(e => e.textContent));
const saved = page => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('tourbook-bk-open')); } catch { return 'bad'; } });
const steps = page => page.evaluate(() => import('./js/pages/bookings.js').then(m => m.bookings.tutorial()));

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  await page.waitForSelector('.bk-monthview');

  /* ---------------- the head and More ---------------- */
  await openB(page, 's-show1');
  const head = await page.evaluate(() => [...document.querySelectorAll('.bk-page > .page-head button')].map(b => b.classList.contains('more-btn') ? 'More' : b.classList.contains('bk-edit') ? 'Edit' : b.classList.contains('back-btn') ? 'Back' : b.textContent));
  ok('the head is ‹ date · More · ✎ Edit', JSON.stringify(head) === '["Back","More","Edit"]', JSON.stringify(head));
  ok('no floating row of buttons under the header', (await page.locator('.bk-actions, .bk-delete').count()) === 0);
  ok('More is named for a show', (await page.getAttribute('.bk-page .more-btn', 'aria-label')) === 'More show tools' && (await page.getAttribute('.bk-page .more-btn', 'data-fk')) === 'bk-page-more');
  const names = await moreNames(page, '.bk-page > .page-head');
  ok('More holds the show’s tools, in alphabetical order', JSON.stringify(names) === JSON.stringify(['Add to calendar', 'Call sheets', 'Delete…', 'Duplicate', 'Load-out', 'Open in maps', 'Repeat…', 'Show poster']), names.join(', '));
  ok('one 🧭 Directions in the header, and no other map buttons on the page', (await page.locator('.bk-hero a', { hasText: 'Directions' }).count()) === 1
    && (await page.locator('.bk-page a', { hasText: /Google Maps|Apple Maps/ }).count()) === 0);
  await moreTool(page, 'Duplicate', '.bk-page > .page-head');
  ok('Duplicate opens its sheet', await page.locator('.sheet[aria-label="Duplicate booking"]').isVisible());
  await page.keyboard.press('Escape'); await sleep(400);
  ok('…and the focus is back on More', await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('more-btn')));
  await moreTool(page, 'Open in maps', '.bk-page > .page-head');
  ok('Open in maps offers Google Maps and Apple Maps', JSON.stringify(await page.$$eval('.sheet .bk-maps a', els => els.map(e => e.textContent))) === JSON.stringify(['Google Maps', 'Apple Maps']));
  await page.keyboard.press('Escape'); await sleep(400);
  await page.click('[data-fk="bk-venue-details"]'); await sleep(400);
  ok('Details in the header opens the venue (More does not repeat it)', await page.locator('.vn-sheet').isVisible());
  await page.keyboard.press('Escape'); await sleep(400);

  /* ---------------- the house rules fold ---------------- */
  ok('the house rules are a closed one-line fold', (await page.locator('.bk-hero details#bk-rules:not([open])').count()) === 1
    && (await page.$eval('#bk-rules > summary', el => [...el.querySelectorAll('[aria-hidden="true"]')].filter(x => !x.parentElement.closest('[aria-hidden="true"]')).map(x => x.textContent).join(' '))) === 'House rules: 📷 Pro cameras ✗ · 1 more'
    && /^House rules: /.test(await page.$eval('#bk-rules .vn-chip .sr-only', e => e.textContent)));
  await page.click('#bk-rules > summary'); await sleep(250);
  ok('…that opens onto the full rules', await page.locator('#bk-rules .vn-rules').isVisible());
  ok('…and is remembered', ((await saved(page)) || {}).show.includes('rules'), JSON.stringify(await saved(page)));

  /* ---------------- the groups ---------------- */
  ok('Jack of Trades: the default order, empty groups dropped', JSON.stringify(await heads(page)) === JSON.stringify(['The day', 'Music', 'People & gear', 'Money', 'Notes & tickets']), (await heads(page)).join(', '));
  ok('every box keeps its id inside .bk-blocks', (await page.locator('.bk-blocks #blk-deal, .bk-blocks #blk-notes, .bk-blocks #blk-advance').count()) === 3);
  ok('each group is a section named by its heading', await page.evaluate(() => [...document.querySelectorAll('.bk-group')].every(s => s.tagName === 'SECTION' && document.getElementById(s.getAttribute('aria-labelledby')) === s.querySelector('h3.bk-group-head'))));
  for (const [role, kind, id, first] of [['manager', 'show', 's-show1', ['Money']], ['solo', 'show', 's-show1', ['Money']], ['band', 'show', 's-show1', ['Music', 'The day']], ['producer', 'session', 's-sess1', ['Music']]]) {
    await setRole(page, role); await openB(page, id);
    const hs = await heads(page);
    ok(`${role}, ${kind}: ${first.join(' then ')} first`, JSON.stringify(hs.slice(0, first.length)) === JSON.stringify(first), hs.join(', '));
  }
  await setRole(page, 'producer'); await openB(page, 's-sess1');
  ok('producer, session: More named for a session, More boxes still last', (await page.getAttribute('.bk-page .more-btn', 'aria-label')) === 'More session tools'
    && await page.evaluate(() => { const m = document.getElementById('bk-more'); return !m || (m.previousElementSibling && m.previousElementSibling.classList.contains('bk-blocks')); }));
  for (const role of ['scout', 'audiophile']) {
    await setRole(page, role); await openB(page, 's-show1');
    ok(`${role}: no headings`, (await page.locator('.bk-group-head').count()) === 0 && (await page.locator('.bk-blocks > details.blk').count()) > 0);
  }
  ok('audiophile: More is named for a gig', (await page.getAttribute('.bk-page .more-btn', 'aria-label')) === 'More gig tools');

  /* ---------------- open folds remembered per kind, on this device ---------------- */
  await setRole(page, 'all');
  await page.evaluate(() => localStorage.removeItem('tourbook-bk-open'));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(400);
  await setRole(page, 'manager'); await openB(page, 's-show1');
  ok('nothing saved: the role’s boxes open at first (deal, advance)', (await page.locator('#blk-deal[open]').count()) === 1 && (await page.locator('#blk-advance[open]').count()) === 1 && (await saved(page)) === null);
  await page.click('#blk-deal > summary'); await page.click('#blk-notes > summary'); await sleep(300);
  ok('a fold opened or closed is saved for the kind', JSON.stringify(((await saved(page)) || {}).show) === JSON.stringify(['advance', 'notes']), JSON.stringify(await saved(page)));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(400);
  await page.evaluate(() => import('./js/store.js').then(s => s.upsert('bookings', { id: 'x-other', kind: 'show', status: 'confirmed', date: s.db.bookings[0].date, title: 'Another show', people: [], gear: [], checks: {} })));
  await openB(page, 'x-other');
  ok('…and holds on another show after a reload, the role’s defaults no longer', (await page.locator('#blk-deal[open]').count()) === 0 && (await page.locator('#blk-notes[open]').count()) === 1 && (await page.locator('#blk-advance[open]').count()) === 1);
  await openB(page, 's-reh');
  ok('…but not on another kind', (await page.locator('#blk-notes[open]').count()) === 0);
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1', { box: 'running' })));
  await sleep(400);
  ok('a jump opens the box it needs', (await page.locator('#blk-running[open]').count()) === 1);
  const inBackup = await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify(s.db).includes('bk-open')));
  ok('not in the database (so not in backups)', !inBackup);

  /* ---------------- the walkthrough ---------------- */
  const st = await steps(page);
  const more = st.find(s => /Under More/.test(s.text || ''));
  ok('the walkthrough says what is under More, and lights More', !!more && more.target.includes('.bk-page .more-btn') && !st.some(s => (s.target || []).includes('.bk-actions')), JSON.stringify(more));
  ok('the house rules step points at the fold', st.some(s => s.title === 'House rules' && s.target.includes('#bk-rules')));

  /* ---------------- Delete… names a gig's tickets ---------------- */
  await setRole(page, 'audiophile');
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { const x = d.bookings.find(r => r.id === 's-show1'); x.tickets = [{ id: 'tk-a', name: 'a.jpg', type: 'image/jpeg', size: 10, at: 1 }, { id: 'tk-b', name: 'b.pdf', type: 'application/pdf', size: 10, at: 1 }]; })));
  await openB(page, 's-show1');
  await moreTool(page, 'Delete…', '.bk-page > .page-head');
  const del = await page.locator('.sheet[aria-label="Delete this booking?"]').innerText();
  ok('Delete… says the gig’s 2 tickets go with it', /2 tickets/.test(del), del.replace(/\n/g, ' / '));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { const x = d.bookings.find(r => r.id === 's-show1'); x.tickets = []; })));
  await openB(page, 's-show1');
  await moreTool(page, 'Delete…', '.bk-page > .page-head');
  ok('…and nothing about tickets when it has none', !/ticket/i.test(await page.locator('.sheet[aria-label="Delete this booking?"]').innerText()));
  await page.keyboard.press('Escape'); await sleep(300);

  /* ---------------- Erase ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.eraseAll()));
  ok('Erase this device removes tourbook-bk-open', (await page.evaluate(() => localStorage.getItem('tourbook-bk-open'))) === null);

  ok('no errors in the console', errors.length === 0, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL spec crashed — ' + (e && e.stack || e)); process.exit(1); });
