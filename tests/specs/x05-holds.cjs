// Hold order (js/holds.js, item 05 of the thirty): 1st, 2nd or 3rd hold and a decide-by date under Hold in the Booking
// status sheet (shows only, and only while on hold); the header's pill and line; a change of status clears it; the
// calendar page's one line, only when a decide-by date is within 7 days or past, and its sheet with Confirm and Release;
// hand-edited data; roles without money; read-only; 320 px with extra-large text.
const { open, ok, sleep, go, topSheet } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const rec = (page, id) => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i)))), id);
const patch = (page, id, f) => page.evaluate(([i, x]) => import('./js/store.js').then(s => { s.patch('bookings', i, x); }), [id, f]).then(() => sleep(250));
const openB = (page, id) => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(300));
const cal = async page => { await go(page, 'bookings'); await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.showCalendar())); await sleep(300); };
const text = (page, sel) => page.locator(sel).innerText();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const opt = s => `.bk-status-opt[data-status="${s}"]`;
const short = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
const F = 's-fest', O = 's-show2';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const S = process.env.SHOTS, shot = n => (S ? page.screenshot({ path: `${S}/i05-${n}.png` }) : null);

  /* ---- the status sheet ---- */
  await cal(page);
  ok('nothing due: no line on the calendar page', (await page.locator('#bk-holds-due').count()) === 0);
  await openB(page, F);
  ok('a hold with no order reads Hold, with no decide-by line', /^Hold/.test(await text(page, '#bk-status')) && (await page.locator('#bk-decide').count()) === 0);
  await page.click('#bk-status'); await sleep(250);
  ok('under Hold: the 1st, 2nd or 3rd hold and a decide-by date', same(await page.$$eval('.hd-fields .seg button', b => b.map(x => x.textContent)), ['1st hold', '2nd hold', '3rd hold']) && (await page.locator('.hd-fields #hd-by').count()) === 1
    && await page.evaluate(() => document.querySelector('.bk-status-opt[data-status="hold"]').nextElementSibling.className === 'hd-fields'));
  await page.click('.hd-fields [data-rank="2"]'); await sleep(200);
  ok('2nd is stored, pressed, and the header says 2nd hold', same((await rec(page, F)).hold, { rank: 2 }) && (await page.getAttribute('.hd-fields [data-rank="2"]', 'aria-pressed')) === 'true' && /^2nd hold/.test(await text(page, '#bk-status')) && /^Status: 2nd hold\. Change it$/.test(await page.getAttribute('#bk-status', 'aria-label')));
  await page.fill('#hd-by', iso(20)); await sleep(200);
  await shot('status');
  ok('the decide-by date is stored with it', same((await rec(page, F)).hold, { rank: 2, by: iso(20) }));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('closing gives the focus back to the status button', await page.evaluate(() => document.activeElement.id === 'bk-status'));
  ok('the header has one line: Decide by, with the date', (await text(page, '#bk-decide')) === `Decide by ${short(iso(20))}`, await text(page, '#bk-decide'));
  await page.click('#bk-status'); await page.click('.hd-fields [data-rank="2"]'); await page.fill('#hd-by', ''); await sleep(200);
  ok('tapped again, and the date emptied: both are gone from the record', !('hold' in await rec(page, F)));
  await page.click('.hd-fields [data-rank="1"]'); await page.click(opt('offer')); await sleep(300);
  ok('another status closes the sheet and clears the hold', (await page.locator('.sheet').count()) === 0 && !('hold' in await rec(page, F)) && /^Offer in/.test(await text(page, '#bk-status')));
  await page.click('#bk-status'); await sleep(200);
  ok('no hold fields under any other status', (await page.locator('.hd-fields').count()) === 0);
  await page.click(opt('hold')); await sleep(300);
  ok('picking Hold keeps the sheet open on its fields, nothing chosen, the focus on Hold', (await rec(page, F)).status === 'hold' && (await page.locator('.hd-fields').count()) === 1 && (await page.locator('.hd-fields .on').count()) === 0 && await page.evaluate(() => document.activeElement.dataset.status === 'hold'), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 120)));
  await page.click(opt('hold')); await sleep(250);
  ok('Hold again closes it', (await page.locator('.sheet').count()) === 0);
  await patch(page, F, { hold: { rank: 3, by: iso(30) } });
  await page.click('.bk-edit'); await sleep(300);
  await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(300);
  ok('an edit that leaves the status alone keeps the hold', same((await rec(page, F)).hold, { rank: 3, by: iso(30) }));
  await page.click('.bk-edit'); await sleep(300);
  await topSheet(page).locator('select[id$="-status"]').selectOption('confirmed'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(300);
  ok('…and one that changes it clears the hold', !('hold' in await rec(page, F)));
  await patch(page, 's-sess1', { status: 'hold' }); await openB(page, 's-sess1'); await page.click('#bk-status'); await sleep(200);
  ok('a studio session on hold has no hold order', (await page.locator('.hd-fields').count()) === 0);
  await page.keyboard.press('Escape'); await patch(page, 's-sess1', { status: 'confirmed' });

  /* ---- the line on the calendar page ---- */
  const line = async (...holds) => { // [status hold on F, on O]
    for (const [id, by] of [[F, holds[0]], [O, holds[1]]]) await patch(page, id, by === undefined ? { status: 'confirmed', hold: undefined } : { status: 'hold', hold: { rank: 2, by: iso(by) } });
    return (await page.locator('#bk-holds-due').count()) ? (await text(page, '#bk-holds-due span:first-child')) : '';
  };
  await cal(page);
  const wd = n => new Date(iso(n) + 'T12:00').toLocaleDateString('en-US', { weekday: 'long' });
  const said = { far: await line(8), week: await line(7), three: await line(3), one: await line(1), today: await line(0), past: await line(-1), two: await line(3, 5), sameDay: await line(3, 3), mixed: await line(-2, 4) };
  ok('the line shows only within 7 days or past, and says how many and when', same(said, { far: '', week: `1 hold to decide by ${short(iso(7))}`, three: `1 hold to decide by ${wd(3)}`, one: '1 hold to decide by tomorrow', today: '1 hold to decide today', past: '1 hold to decide, overdue',
    two: `2 holds to decide, the first by ${wd(3)}`, sameDay: `2 holds to decide by ${wd(3)}`, mixed: '2 holds to decide, 1 overdue' }), JSON.stringify(said));
  const step = () => page.evaluate(() => import('./js/pages/bookings.js').then(m => m.bookings.tutorial().some(x => x.title === 'Holds to decide')));
  const withLine = await step(); await line(9); const without = await step(); await line(-2, 4);
  ok('the walkthrough names the line only while it shows', withLine && !without);
  ok('there is one line', (await page.locator('.due-line#bk-holds-due').count()) === 1);
  await shot('line');
  await page.click('#bk-holds-due'); await sleep(300);
  const sh = page.locator('.sheet[aria-label="Holds to decide"]');
  ok('it opens the holds, the most pressing first, each with Confirm and Release', same(await sh.locator('.card').evaluateAll(c => c.map(x => x.dataset.id)), [F, O]) && (await sh.locator('.hd-yes').count()) === 2 && (await sh.locator('.hd-no').count()) === 2 && /2nd hold/.test(await sh.innerText()) && /overdue/.test(await sh.innerText()) && (await sh.locator('.btn.primary').count()) === 0);
  await shot('sheet');
  page.removeAllListeners('dialog'); let asked = ''; page.once('dialog', d => { asked = d.message(); d.dismiss(); });
  await sh.locator('.hd-no').first().click(); await sleep(250);
  ok('Release asks first; No changes nothing', /Release this hold\?/.test(asked) && (await rec(page, F)).status === 'hold');
  page.once('dialog', d => d.accept());
  await sh.locator('.hd-no').first().click(); await sleep(250);
  let f = await rec(page, F);
  ok('Release cancels the show and clears its hold; the other stays', f.status === 'cancelled' && !('hold' in f) && same(await sh.locator('.card').evaluateAll(c => c.map(x => x.dataset.id)), [O]));
  ok('…with the focus still in the list', await page.evaluate(() => !!document.activeElement.closest('.hd-list')));
  await sh.locator('.hd-yes').click(); await sleep(300);
  f = await rec(page, O);
  ok('Confirm books it, and with none left the sheet and the line go', f.status === 'confirmed' && !('hold' in f) && (await page.locator('.sheet').count()) === 0 && (await page.locator('#bk-holds-due').count()) === 0);
  await line(2); await page.click('#bk-holds-due'); await sleep(250); await page.click('.hd-open'); await sleep(350);
  ok('a name opens the show', (await page.locator('.sheet').count()) === 0 && (await page.locator('#bk-decide').count()) === 1);
  await shot('header');
  await cal(page); await patch(page, 's-past', { status: 'hold', hold: { rank: 1, by: iso(-12) } }); await line(undefined);
  ok('a hold on a day gone by has nothing left to decide', (await page.locator('#bk-holds-due').count()) === 0);

  /* ---- junk, and roles ---- */
  for (const hold of ['x', 7, [], { rank: 9, by: 'soon' }, { rank: '2', by: '2026-99-99' }, { by: 20260101 }]) { await patch(page, F, { status: 'hold', hold }); await openB(page, F); const good = /^Hold/.test(await text(page, '#bk-status')) && (await page.locator('#bk-decide').count()) === 0; await cal(page); if (!good || await page.locator('#bk-holds-due').count()) ok('junk reads as no hold order', false, JSON.stringify(hold)); }
  ok('hand-edited junk reads as no hold order, and nothing breaks', (await page.locator('.bk-cal').count()) === 1);
  await line(2);
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('scout'))); await cal(page);
  const quiet = (await page.locator('#bk-holds-due').count()) === 0; await openB(page, F); await page.click('#bk-status'); await sleep(200);
  ok('a role without money is not asked about holds', quiet && (await page.locator('.hd-fields').count()) === 0);
  await page.keyboard.press('Escape'); await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all'))); await sleep(200);
  ok('both sheets have their walkthrough', await page.evaluate(() => import('./js/tour.js').then(t => t.sheetSteps('Holds to decide')().length === 2 && t.sheetSteps('Booking status')().length === 2)));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();

  /* ---- narrow, extra-large text, light and dark ---- */
  for (const scheme of ['light', 'dark']) {
    const n = await open({ sample: true, viewport: { width: 320, height: 800 }, init: `try { localStorage.setItem('tourbook-prefs', '${JSON.stringify({ text: 'xlarge', scheme })}'); } catch (e) {}` });
    await patch(n.page, F, { hold: { rank: 2, by: iso(3) } }); await cal(n.page);
    const fits = () => n.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet, .sheet-body, .hd-fields, .hd-fields .seg button, .hd-list .btn, .due-line')].every(e => e.scrollWidth <= e.clientWidth + 1));
    const r = [await fits()]; if (S) await n.page.screenshot({ path: `${S}/i05-320-${scheme}-line.png` });
    await n.page.click('#bk-holds-due'); await sleep(300); r.push(await fits()); if (S) await n.page.screenshot({ path: `${S}/i05-320-${scheme}-sheet.png` });
    await n.page.click('.hd-open'); await sleep(300); r.push(await fits());
    await n.page.click('#bk-status'); await sleep(300); r.push(await fits()); if (S) await n.page.screenshot({ path: `${S}/i05-320-${scheme}-status.png` });
    ok(`320 px, extra-large text, ${scheme}: nothing runs off the side`, r.every(Boolean) && !n.errors.length, JSON.stringify(r) + n.errors.join(' | '));
    await n.browser.close();
  }

  /* ---- read-only: refused, and the sheet says what is stored ---- */
  if (LEG === 'on') {
    const ended = { on: true, statusAt: Date.now(), first: Date.now() - 31 * DAY, seen: Date.now() - 36e5 };
    const ro = await open({ init: `try { localStorage.setItem('tourbook-licence', ${JSON.stringify(JSON.stringify(ended))}); } catch (e) {}` });
    await ro.page.waitForSelector('.sheet.licence-over', { timeout: 8000 }).catch(() => {});
    await ro.page.evaluate(b => import('./js/store.js').then(s => s.adopt({ ...JSON.parse(s.exportJSON()), bookings: [b] })), { id: 'ro1', kind: 'show', status: 'hold', title: 'Held', date: iso(20), hold: { rank: 1, by: iso(2) } });
    await ro.page.keyboard.press('Escape'); await sleep(300); await cal(ro.page);
    await ro.page.click('#bk-holds-due'); await sleep(250); await ro.page.click('.hd-yes'); await sleep(400);
    ok('read-only: Confirm is refused, nothing changes and no toast says it did', (await rec(ro.page, 'ro1')).status === 'hold' && !/Status: Confirmed/.test(await ro.page.evaluate(() => document.body.innerText)) && (await ro.page.locator('.sheet').count()) > 1);
    ok('no errors in the console (read-only)', !ro.errors.length, ro.errors.join(' | '));
    await ro.browser.close();
  }
})().catch(e => { console.log('FAIL holds spec crashed — ' + e.message); process.exit(1); });
