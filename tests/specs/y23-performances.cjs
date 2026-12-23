// Performance list (item 23 of the next thirty; js/performances.js): Songs → ⋯ More → Performance list. What counts as
// played, the total, a show's songs, the act and the dates, marking a show as claimed, the shows missing from it, the copy,
// the printout and the guarded spreadsheet, a duplicated booking, a backup edited by hand, the roles, and 320 px.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Performance list"]';
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
(async () => {
  const { browser, page, errors } = await open({ sample: true, init: "window.print = () => {}; Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.copied = t; return Promise.resolve(); } } });" });
  const Y = new Date().getFullYear() - 1; // last year: every day of it is past, whatever today is
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => { d.bookings = []; d.setlists = []; d.songs = []; d.acts = []; d.venues = []; });
    s.upsert('acts', { id: 'a1', name: 'The Owls' }); s.upsert('acts', { id: 'a2', name: 'Moths' });
    s.upsert('venues', { id: 'v1', name: 'The Anchor', address: '1 Quay St, Hull' });
    s.upsert('songs', { id: 'g1', title: 'Harbour', actId: 'a1', duration: 200, isrc: 'GBAYE2400001', splits: [{ id: 'x', name: 'Ana Reid', role: 'Writer', share: 50 }, { id: 'y', name: 'Bo', role: '', share: 50 }, { id: 'z', name: 'Big Pub', role: 'Publisher', share: 0 }] });
    s.upsert('songs', { id: 'g2', title: '=Lights', actId: 'a1', duration: 100 });
    s.upsert('setlists', { id: 'l1', name: 'Long', actId: 'a1', gap: 0, items: [{ id: '1', songId: 'g1' }, { id: '2', isBreak: true, title: 'SET 2' }, { id: '3', title: 'Drum solo', duration: 60 }, { id: '4', songId: 'g2' }, { id: '5', songId: 'g1' }, { id: '6', fromSong: true, songId: '', title: 'Old one', duration: 100 }] });
    s.upsert('setlists', { id: 'l2', name: 'Short', actId: 'a2', gap: 0, items: [{ id: '1', songId: 'g2' }] });
    s.upsert('setlists', { id: 'l3', name: 'Empty', items: [] });
    const add = (id, date, title, more) => s.upsert('bookings', { id, kind: 'show', status: 'done', date, title, actId: 'a1', people: [], ...more });
    add('p1', `${Y}-03-01`, 'First', { setlistId: 'l1', venueId: 'v1', setLength: 45 });
    add('p2', `${Y}-03-02`, 'Second', { setlistId: 'l1', status: 'confirmed', venueName: 'Typed Hall', address: '9 Low Rd' });
    add('p3', `${Y}-03-03`, 'Third', { setlistId: 'l2', actId: 'a2', status: 'settled' });
    add('n1', `${Y}-04-01`, 'Bare'); add('n2', `${Y}-04-02`, 'Hollow', { setlistId: 'l3' }); add('n3', `${Y}-04-03`, 'Held', { setlistId: 'l1', status: 'hold' });
    add('c1', `${Y}-04-04`, 'Called off', { setlistId: 'l1', status: 'cancelled' });
    add('r1', `${Y}-04-05`, 'Practice', { setlistId: 'l1', kind: 'rehearsal' });
    add('f1', `${Y + 2}-04-06`, 'To come', { setlistId: 'l1', status: 'confirmed' });
    add('o1', `${Y - 1}-05-05`, 'Older', { setlistId: 'l2', actId: 'a2' });
  }), Y);
  const sh = page.locator(S), flat = async l => (await l.innerText()).replace(/\s+/g, ' ').trim();
  const row = name => sh.locator('.pm-list details', { hasText: name }), answer = () => flat(sh.locator('.pm-answer'));

  /* ---------------- where it is ---------------- */
  for (const r of ['scout', 'audiophile']) { await role(page, r); await go(page, 'songs').catch(() => {}); ok(`${r}: not on the menu`, !(await moreNames(page)).includes('Performance list')); }
  for (const r of ['producer', 'manager', 'band', 'solo', 'all']) { await role(page, r); await go(page, 'songs'); ok(`${r}: Performance list is under Songs’ More, once`, (await moreNames(page)).filter(n => n === 'Performance list').length === 1); }

  /* ---------------- the answer ---------------- */
  await moreTool(page, 'Performance list'); await page.waitForSelector(S);
  ok('it opens on the latest year with a show played', (await sh.locator('#pm-when').inputValue()) === String(Y), await sh.locator('#pm-when').inputValue());
  // First and Second: 4 songs each (Harbour twice); Third: 1. A break and a drum solo are no songs.
  ok('performances, songs and shows: past shows with a setlist, each time a song was played', (await answer()) === '9 performances of 3 songs at 3 shows', await answer());
  ok('newest first, folded, a line each', (await sh.locator('.pm-list .twirl-name').allInnerTexts()).join() === 'Third,Second,First' && !(await sh.locator('details[open]').count()) && /4 songs/.test(await flat(row('First').locator('summary'))));
  ok('nothing cancelled, to come, rehearsed or still on hold is counted', !/Called off|To come|Practice/.test(await sh.textContent()) && !(await row('Held').count()));
  ok('at most one filled button', (await sh.locator('.btn.primary').count()) <= 1);
  ok('it says to check your society’s rules, and names no deadline', /own society’s rules/.test(await sh.innerText()) && !/deadline|within \d|months? after/i.test(await sh.innerText()));
  await row('First').locator('summary').click();
  const f = await flat(row('First').locator('.twirl-body'));
  ok('a show: venue, address, set length, then each song with its writers and ISRC, and how many lack writers', /The Anchor, 1 Quay St, Hull/.test(f) && /45m set/.test(f) && /Harbour Ana Reid, Bo · GBAYE2400001/.test(f) && !/Big Pub/.test(f) && /2 songs with no writers added/.test(f) && /Old one/.test(f), f);
  await row('Second').locator('summary').click();
  const g = await flat(row('Second').locator('.twirl-body'));
  ok('with no set length booked, the setlist’s running time; a typed venue and address too', /11m set/.test(g) && /Typed Hall, 9 Low Rd/.test(g), g);

  /* ---------------- missing ---------------- */
  const miss = sh.locator('.pm-missing');
  ok('Missing: past shows with no songs or still on hold, folded with a count', /Missing 3/.test(await flat(miss.locator('summary'))), await flat(miss.locator('summary')));
  await miss.locator('summary').click(); const m = await flat(miss);
  ok('…and why', /Bare .*No setlist/.test(m) && /Hollow .*No songs in its setlist/.test(m) && /Held .*Still on hold/.test(m), m);
  await miss.getByRole('button', { name: /Bare/ }).click(); await page.waitForSelector('#blk-setlist[open]');
  ok('one tap opens the show at its setlist', !(await page.locator(S).count()));
  await go(page, 'songs'); await moreTool(page, 'Performance list'); await page.waitForSelector(S);

  /* ---------------- act and dates ---------------- */
  await sh.locator('#pm-act').selectOption('a2');
  ok('one act', (await answer()) === '1 performance of 1 song at 1 show', await answer());
  await sh.locator('#pm-when').selectOption('all');
  ok('all dates', (await answer()) === '2 performances of 1 song at 2 shows', await answer());
  await sh.locator('#pm-act').selectOption('');
  await sh.locator('#pm-when').selectOption('pick');
  await sh.locator('#pm-from').fill(`${Y}-03-02`); await sh.locator('#pm-from').press('Tab');
  await sh.locator('#pm-to').fill(`${Y}-03-02`); await sh.locator('#pm-to').press('Tab'); await sleep(200);
  ok('dates of your own, both days included', (await answer()) === '4 performances of 3 songs at 1 show', await answer());
  await sh.locator('#pm-from').fill(`${Y}-04-09`); await sh.locator('#pm-from').press('Tab'); await sleep(200);
  ok('dates the wrong way round say so', /The first date is after the last/.test(await sh.innerText()), await sh.innerText());
  await sh.locator('#pm-when').selectOption(String(Y));

  /* ---------------- claimed ---------------- */
  await row('Third').locator('summary').click(); await row('Third').getByRole('button', { name: 'Mark as claimed' }).click(); await sleep(300);
  ok('a claimed show leaves the total and folds away', (await answer()) === '8 performances of 3 songs at 2 shows' && /Claimed 1/.test(await flat(sh.locator('.pm-claimed > summary'))) && !(await row('Third').count()), await answer());
  ok('the day is kept on the booking', await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/util.js')]).then(([s, u]) => s.byId('bookings', 'p3').claimedAt === u.todayISO())));
  ok('the focus stays in the sheet', await page.evaluate(s => document.querySelector(s).contains(document.activeElement) && document.activeElement !== document.body, S));
  await sh.locator('.pm-claimed > summary').click(); await sh.locator('.pm-claimed details', { hasText: 'Third' }).locator('summary').click();
  await sh.locator('.pm-claimed').getByRole('button', { name: 'Not claimed' }).click(); await sleep(300);
  ok('and it can be taken back', (await answer()) === '9 performances of 3 songs at 3 shows' && !(await sh.locator('.pm-claimed').count()), await answer());
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 'p3', { claimedAt: '2020-01-05' }))); await sleep(200);
  const copy = await page.evaluate(() => Promise.all([import('./js/pages/bookings.js'), import('./js/store.js')]).then(([b, s]) => b.copyOf(s.byId('bookings', 'p3'), '2031-01-01')));
  ok('a duplicated booking is not claimed', copy.date === '2031-01-01' && !('claimedAt' in copy));

  /* ---------------- under More ---------------- */
  ok('Copy, Print and the spreadsheet are under More', (await moreNames(page, S)).length === 3, (await moreNames(page, S)).join());
  await moreTool(page, 'Copy', S); await sleep(200);
  const t = await page.evaluate(() => window.copied);
  ok('the copy: oldest first, only what is still to claim', t.indexOf('First') > 0 && t.indexOf('First') < t.indexOf('Second') && !/Third/.test(t) && /1\. Harbour \(Ana Reid, Bo; ISRC GBAYE2400001\)/.test(t) && /The Anchor, 1 Quay St, Hull/.test(t) && /8 performances of 3 songs at 2 shows/.test(t), t);
  await moreTool(page, 'Print', S); await sleep(200);
  const doc = await page.locator('#print-root').textContent();
  ok('the printout: the same shows and songs', /First/.test(doc) && /GBAYE2400001/.test(doc) && /9 Low Rd/.test(doc) && !/Third/.test(doc), doc.slice(0, 200));
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Spreadsheet (CSV)', S)]);
  const csv = fs.readFileSync(await dl.path(), 'utf8'), lines = csv.trim().split('\n');
  ok('the spreadsheet: a row a song, the claimed ones with their day', lines.length === 10 && lines[1] === `${Y}-03-01,First,The Owls,The Anchor,"1 Quay St, Hull",45,1,Harbour,"Ana Reid, Bo",GBAYE2400001,` && /Third,.*,2020-01-05$/.test(lines[9]), csv);
  ok('a title that starts like a formula cannot run', /,'=Lights,/.test(csv) && !/,=Lights/.test(csv));

  /* ---------------- odd data, small screens ---------------- */
  await page.keyboard.press('Escape');
  await page.evaluate(Y => import('./js/store.js').then(s => {
    s.update(d => {
      d.setlists.push({ id: 'l9', name: 7, items: [null, 'x', { songId: 'gone' }, { songId: 'g9' }] }, { id: 'l8', items: 'x' }); d.songs.push({ id: 'g9', title: 'Oddity', splits: 'x', isrc: 7 });
      d.bookings.push({ id: 'z1', kind: 'show', status: 'done', date: `${Y}-06-01`, title: 'Odd', setlistId: 'l9', claimedAt: { a: 1 }, setLength: 'x' }, { id: 'z2', kind: 'show', date: `${Y}-06-02`, title: 'Odder', setlistId: 'l8' }, { id: 'z3', kind: 'show', date: 'soon', title: 'Undated', setlistId: 'l1' });
      for (let i = 0; i < 5; i++) d.bookings.push({ id: 'w' + i, kind: 'show', status: 'done', date: `${Y}-07-0${i + 1}`, title: 'The Remarkably Long Named Orchestra at the Lantern Rooms ' + i, setlistId: 'l1', venueId: 'v1' });
    }, { important: false });
  }), Y);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  await page.evaluate(() => import('./js/performances.js').then(m => m.openPerformances())); await page.waitForSelector(S);
  ok('a long list shows the first few, then Show all', (await sh.locator('.pm-list details').count()) === 5 && /Show all \(8\)/.test(await sh.innerText()));
  await sh.getByRole('button', { name: /Show all/ }).click(); await row('Odd').first().locator('summary').click();
  ok('odd records in a backup break nothing', /Oddity/.test(await flat(row('Odd').first())) && !/Undated/.test(await sh.textContent()), await flat(row('Odd').first()));
  const wide = await page.evaluate(() => { const b = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; });
  ok('no sideways scroll at 320 px with extra-large text', wide);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- nothing yet ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings = []; })));
  await page.evaluate(() => import('./js/performances.js').then(m => m.openPerformances())); await page.waitForSelector(S);
  ok('with nothing played: one sentence, one button, no More', (await sh.locator('.empty p').count()) === 1 && (await sh.locator('.btn.primary').count()) === 1 && !(await sh.locator('.more-btn').count()) && !(await sh.locator('select').count()));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
