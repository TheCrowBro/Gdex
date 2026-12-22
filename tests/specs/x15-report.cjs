// Show report (item 15 of the thirty; js/blocks/report.js): a box on a show once it is over, saved as each field is left, its one
// closed line; "Last time here" on the venue's sheet and "Last time: …" in the next show's advance checklist; the roles, a
// refused change, a backup edited by hand, and 320 px with extra-large text.
const { open, ok, sleep, go } = require('../helpers.cjs');
const role = (page, id) => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(250));
const openB = async (page, id) => { await page.evaluate(b => import('./js/pages/bookings.js').then(m => m.openBooking(b)), id); await page.waitForSelector('.bk-page .bk-hero'); await sleep(300); };
const openV = async page => { await page.evaluate(() => import('./js/pages/venues.js').then(m => m.openVenue('rv'))); await page.waitForSelector('.vn-sheet'); await sleep(200); };
const add = (page, r) => page.evaluate(x => import('./js/store.js').then(s => { s.upsert('bookings', x); }), r);
const rep = (page, id = 'r1') => page.evaluate(i => import('./js/store.js').then(s => { const r = s.byId('bookings', i).report; return r ? JSON.parse(JSON.stringify(r)) : null; }), id);
const line = page => page.locator('#blk-report > summary .blk-sum').innerText();
const flat = async l => (await l.innerText()).replace(/\s+/g, ' ').trim();
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  await page.evaluate(() => import('./js/store.js').then(s => { s.upsert('venues', { id: 'rv', name: 'Report Rooms', kind: 'venue' }); }));
  const show = (id, n, more) => add(page, { id, kind: 'show', status: 'done', date: day(n), title: id.toUpperCase(), venueId: 'rv', people: [], ...more });
  await show('r1', -10, { settlement: { tickets: 180 } }); await show('next', 10, { status: 'confirmed' });

  /* ---------------- when it shows ---------------- */
  await role(page, 'all'); await openB(page, 'next');
  ok('a show still to come has no report box', (await page.locator('#blk-report').count()) === 0);
  await page.click('#blk-advance > summary'); await sleep(200);
  ok('…and its checklist says nothing of a last time', (await page.locator('.rp-lasttime').count()) === 0);
  await openV(page); ok('a venue with no report says nothing of one', (await page.locator('.rp-last').count()) === 0); await page.keyboard.press('Escape'); await sleep(200);
  await openB(page, 'r1');
  ok('a show that is over has it, closed: “Not written yet”', (await line(page)) === 'Not written yet' && (await page.locator('#blk-report[open]').count()) === 0, await line(page));
  ok('under Notes & tickets', (await page.locator('.bk-group-notes #blk-report').count()) === 1);
  await show('off', -9, { status: 'cancelled' }); await show('held', -9, { status: 'hold' });
  for (const id of ['off', 'held']) { await openB(page, id); ok(`${id}: a show that never happened has none`, (await page.locator('#blk-report').count()) === 0); }
  const who = await page.evaluate(() => Promise.all([import('./js/roles.js'), import('./js/blocks/index.js'), import('./js/store.js')]).then(([r, b, s]) => ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile'].map(id => { r.setRole(id); const x = s.byId('bookings', 'r1'), has = l => l.some(k => k.id === 'report'); return has(b.blocksFor('show', x)) ? id : has(b.foldedFor('show', x)) ? 'folded' : ''; }).filter(Boolean).join()));
  ok('for the working roles; a scout and an Audiophile have none, folded or not', who === 'all,producer,manager,band,solo', who);

  /* ---------------- writing it ---------------- */
  await role(page, 'all'); await openB(page, 'r1'); await page.click('#blk-report > summary'); await sleep(250);
  const box = page.locator('#blk-report .blk-body');
  ok('how many came starts from the settlement’s tickets, and says so; nothing is stored yet', (await page.inputValue('#rp-came')) === '180' && /settlement/.test(await flat(box)) && (await rep(page)) === null, await flat(box));
  ok('four things to answer, no filled button', (await box.locator('input, textarea, [role=group]').count()) === 4 && (await box.locator('.btn.primary').count()) === 0);
  await page.click('#rp-star-4'); await sleep(250);
  ok('a tap on the fourth star stores 4, and only that', (await rep(page)).rating === 4 && !('attendance' in (await rep(page))) && (await rep(page)).at > 0, JSON.stringify(await rep(page)));
  ok('the closed line: “★★★★ · 180 came”', (await line(page)) === '★★★★ · 180 came', await line(page));
  ok('the focus stays on the star', (await page.evaluate(() => document.activeElement.id)) === 'rp-star-4');
  await page.fill('#rp-good', 'Loud crowd'); await page.click('#rp-star-5'); await sleep(300);
  ok('leaving a field by tapping a star saves both', (await rep(page)).good === 'Loud crowd' && (await rep(page)).rating === 5, JSON.stringify(await rep(page)));
  await page.click('#rp-star-5'); await sleep(250); ok('the same star again takes the score back', !(await rep(page)).rating && (await line(page)) === '180 came', await line(page));
  await page.click('#rp-star-4'); await sleep(200);
  await page.fill('#rp-came', '212.6'); await page.keyboard.press('Tab'); await sleep(250);
  ok('how many came is a whole number, and leaves the settlement alone', (await rep(page)).attendance === 213 && (await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 'r1').settlement.tickets))) === 180 && !/settlement/.test(await flat(box)));
  await page.fill('#rp-fix', 'Load-in was slow <b>x</b>\nBring a longer lead');
  await add(page, { id: 'other', kind: 'other', status: 'confirmed', date: day(3), title: 'Other' }); await sleep(300); // a redraw while typing
  ok('words not saved yet stay through a redraw', /^Load-in was slow/.test(await page.inputValue('#rp-fix')));
  await page.locator('#rp-fix').focus(); await page.keyboard.press('Shift+Tab'); await sleep(250);
  ok('…and are saved on leaving the box', /longer lead$/.test((await rep(page)).fix));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await openB(page, 'r1');
  ok('it is all there after a reload', (await line(page)) === '★★★★ · 213 came', await line(page));

  /* ---------------- next time ---------------- */
  await openB(page, 'next');
  const last = page.locator('#blk-advance .rp-lasttime');
  ok('the next show there: first in its checklist box, one line', (await flat(last)) === 'Last time: Load-in was slow <b>x</b>' && await page.evaluate(() => document.querySelector('.bk-advance').firstElementChild.classList.contains('rp-lasttime')), (await last.count()) ? await flat(last) : 'none');
  ok('the box’s closed line is unchanged', /^\d+ of \d+$/.test(await page.locator('#blk-advance > summary .blk-sum').innerText()));
  await openB(page, 'r1'); ok('not on the show itself', (await page.locator('.rp-lasttime').count()) === 0);
  await show('r2', -40, { report: { rating: 2, attendance: 60, fix: 'No parking' } }); await show('r3', -400, { report: { good: 'First time here' } });
  await openV(page);
  const sec = page.locator('.vn-sheet .rp-last'), first = await flat(sec.locator('.vn-row').first());
  ok('the venue’s sheet: Last time here, the newest report’s stars, how many came and what to fix', /^LAST TIME HERE|^Last time here/i.test(await flat(sec)) && /★★★★/.test(first) && /213 came/.test(first) && /Load-in was slow/.test(first) && /R1/.test(first), first);
  ok('older ones are folded, with a count', (await sec.locator('details:not([open]) > summary').count()) === 1 && /Before that \(2\)/.test(await flat(sec.locator('summary'))));
  await sec.locator('summary').click(); await sleep(150);
  ok('…newest first, one from another year with its year', /R2/.test(await flat(sec.locator('details .vn-row').nth(0))) && new RegExp(day(-400).slice(0, 4)).test(await flat(sec.locator('details .vn-row').nth(1))), await flat(sec.locator('details')));
  await sec.locator('details .vn-row').nth(0).click(); await page.waitForSelector('#blk-report[open]'); await sleep(200);
  ok('a tap opens that show at its report', (await page.locator('.sheet').count()) === 0 && (await page.inputValue('#rp-fix')) === 'No parking');
  await show('r4', -2, { report: { rating: 5 } }); await openB(page, 'next');
  ok('last time had nothing to fix: no line', (await page.locator('.rp-lasttime').count()) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'r4')));
  for (const r of ['scout', 'audiophile']) { await role(page, r); await openV(page); ok(`${r}: no Last time here`, (await page.locator('.rp-last').count()) === 0); await page.keyboard.press('Escape'); await sleep(200); }
  await role(page, 'all');

  /* ---------------- emptied, refused, odd data ---------------- */
  await openB(page, 'r2'); await page.fill('#rp-fix', ''); await page.keyboard.press('Shift+Tab'); await sleep(300); await page.fill('#rp-came', ''); await page.click('#rp-star-2'); await sleep(300);
  ok('emptied, there is no report again', (await rep(page, 'r2')) === null && (await line(page)) === 'Not written yet', JSON.stringify(await rep(page, 'r2')));
  await page.evaluate(() => import('./js/store.js').then(s => { window.__ok = false; s.setGate(() => window.__ok); }));
  await page.fill('#rp-good', 'Kept words'); await page.keyboard.press('Tab'); await sleep(200);
  ok('a refused change stores nothing and loses no words', (await rep(page, 'r2')) === null && (await page.inputValue('#rp-good')) === 'Kept words');
  await page.evaluate(() => import('./js/store.js').then(s => { s.setGate(null); })); await page.fill('#rp-good', ''); await page.keyboard.press('Tab');
  const odd = ['text', 7, [], { rating: '9', attendance: 'many', good: { a: 1 }, fix: null }, { rating: '3', attendance: '50', fix: 12 }]; const lines = [];
  for (const [i, r] of odd.entries()) { await show('odd' + i, -60 - i, { report: r, settlement: i === 3 ? 'x' : null }); await openB(page, 'odd' + i); lines.push(await line(page)); }
  ok('odd reports in a backup break nothing', lines.join('|') === 'Not written yet|Not written yet|Not written yet|Not written yet|★★★ · 50 came', lines.join('|'));
  await openV(page); ok('…nor the venue’s sheet', /R1/.test(await flat(page.locator('.rp-last .vn-row').first()))); await page.keyboard.press('Escape'); await sleep(200);
  const copied = await page.evaluate(() => import('./js/pages/bookings.js').then(m => (m.copyOf ? 'report' in m.copyOf({ id: 'x', kind: 'show', date: '2026-01-01', report: { rating: 3 } }, '2026-02-01') : false)));
  ok('a copy of a show has no report', copied === false);

  /* ---------------- narrow, extra large ---------------- */
  await page.evaluate(() => { localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge', targets: 'large' })); }); await page.setViewportSize({ width: 320, height: 800 });
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await openB(page, 'r1');
  const fits = () => page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); return document.documentElement.scrollWidth <= innerWidth && (!b || b.scrollWidth <= b.clientWidth + 1); });
  ok('no sideways scroll at 320 px with extra-large text', (await page.locator('#rp-star-5').isVisible()) && await fits() && await page.evaluate(() => { const r = document.getElementById('rp-star-5').getBoundingClientRect(); return r.right <= innerWidth && r.width >= 40; }));
  await openV(page); ok('…nor the venue’s sheet', await fits());
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
