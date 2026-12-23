// Album board (the next thirty, 27; js/album-board.js): Songs ⋯ More and a release's own line. The answer first, songs by
// stage, one tap on, a menu to anywhere, Undo, one truth with the song's Status, a release's day and open mix notes,
// odd stored data, a refused change, the roles, 320 px, and no console errors.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = n => (shots ? page.screenshot({ path: `${shots}/b27-${n}.png` }) : null);
  const song = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('songs', i)))), id);
  const set = (list, rows) => page.evaluate(([l, x]) => import('./js/store.js').then(s => { s.update(d => { d[l] = x; }); }), [list, rows]).then(() => sleep(250));
  const role = id => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(350));
  const iso = n => page.evaluate(d => Promise.all([import('./js/util.js'), import('./js/bookings-kit.js')]).then(([u, k]) => k.addDays(u.todayISO(), d)), n);
  const openIt = async () => { await go(page, 'songs'); await moreTool(page, 'Album board'); await page.waitForSelector('.ab'); await sleep(250); };
  const shut = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(200); } };
  const answer = () => page.locator('.ab-answer').innerText();
  const groups = () => page.$$eval('.ab [data-stage]', els => els.map(e => `${e.dataset.stage}:${[...e.querySelectorAll('.ab-title')].map(x => x.textContent).join('+')}`).join(' '));
  const S = (id, title, status, more = {}) => ({ id, title, actId: 's-owls', status, ...more });

  /* ---------------- all songs: the sample ---------------- */
  await openIt();
  ok('the answer first, the nearest to finished next', (await answer()) === '8 of 10 mastered · next: 1 to mix', await answer());
  ok('by stage, only the stages with songs, the done ones folded with a count', (await groups()).startsWith('recording:Undertow mixing:Glasshouse done:') && !(await page.locator('details[data-stage=done]').evaluate(d => d.open)) && /Done \(8\)/.test(await page.locator('details[data-stage=done] summary').innerText()), await groups());
  ok('nothing to choose, no filled button, no mix notes', !(await page.locator('.ab-set, .ab .btn.primary, .ab [data-fold=notes]').count()));

  /* ---------------- a release ---------------- */
  await shut();
  const day = await iso(51);
  await set('songs', [S('a', 'Aerial', 'mastered'), S('b', 'Home', 'idea'), S('c', 'Home Again', 'mixing'), S('d', 'Delta', 'mixing', { stage: 'mastering' }), S('e', 'Echo', 'released'), S('f', 'Foxglove', 'recording'), S('g', 'Golden', 'mixing'), S('x', 'Not On It', 'writing', { album: 'Early Demos' })]);
  await set('releases', [{ id: 'r1', title: 'Harbour', type: 'album', actId: 's-owls', date: day, songIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], tasks: [] }, { id: 'r2', title: 'Old One', date: await iso(-90), songIds: ['a'] }, { id: 'r3', title: 'No Songs', date: day, songIds: [] }]);
  await set('bookings', [
    { id: 'k1', kind: 'session', status: 'confirmed', date: await iso(-3), songIds: ['b', 'c', 'x'], deliverables: [{ id: 'm1', t: 'Mix of Home Again' }, { id: 'm2', t: 'Not On It – rough mix' }] },
    { id: 'k2', kind: 'session', status: 'done', date: await iso(-9), songIds: ['g'], deliverables: [{ id: 'm1', t: 'Rough mix' }] },
    { id: 'k3', kind: 'session', status: 'cancelled', date: await iso(-8), songIds: ['g'], deliverables: [{ id: 'm9', t: 'Rough mix' }] }]);
  const N = (id, bookingId, itemId, done = false) => ({ id, bookingId, itemId, version: 1, sec: null, text: 'Louder', done });
  await set('mixnotes', [N('n1', 'k1', 'm1'), N('n2', 'k1', 'm1'), N('n3', 'k1', 'm1', true), N('n4', 'k1', 'm2'), N('n5', 'k2', 'm1'), N('n6', 'k3', 'm9')]);
  await openIt();
  ok('the next release is up first; mastering is not mastered', (await page.locator('.ab-set select').inputValue()) === 'r:r1' && (await answer()) === '2 of 7 mastered · next: 1 to master', await answer());
  ok('its day', /51 days/.test(await page.locator('.ab-day').innerText()));
  ok('stages in the order of the work', (await groups()) === 'demo:Home recording:Foxglove mixing:Golden+Home Again mastering:Delta done:Aerial+Echo', await groups());
  ok('what can be looked at: releases with songs, albums, all songs', (await page.$$eval('.ab-set option', e => e.map(x => x.textContent).join())) === 'Harbour,Early Demos,Old One,All songs');
  ok('open mix notes, folded: only the ones about its songs, not a cancelled session’s', /3 to fix/.test(await page.locator('[data-fold=notes] summary').innerText()) && (await page.locator('[data-fold=notes] .ab-note').count()) === 2, await page.locator('[data-fold=notes]').innerText());
  await shot('release');
  await page.click('[data-fold=notes] summary'); await page.locator('.ab-note', { hasText: 'Home Again' }).click(); await page.waitForSelector('.sheet[aria-label="Mix notes"]');
  await page.locator('.mx-note input').first().click(); await sleep(200); await page.keyboard.press('Escape'); await sleep(300);
  ok('…each opens its notes, and the count follows', /2 to fix/.test(await page.locator('[data-fold=notes] summary').innerText()));

  /* ---------------- moving ---------------- */
  await page.click('[data-fk=ab-next-g]'); await sleep(250);
  ok('one tap moves it on: mixed, and not said to be mastered', (await song('g')).stage === 'mastering' && (await song('g')).status === 'mixing' && /mastering:Delta\+Golden/.test(await groups()), await groups());
  ok('the focus stays on the list', (await page.evaluate(() => document.activeElement.dataset.fk)) === 'ab-next-c');
  await page.click('[data-fk=ab-next-g]'); await sleep(250);
  ok('again: done, and Songs says Mastered', (await song('g')).stage === 'done' && (await song('g')).status === 'mastered' && (await answer()) === '3 of 7 mastered · next: 1 to master');
  await shot('moved');
  if (shots) { await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await shot('dark'); await page.evaluate(() => { document.documentElement.dataset.scheme = 'light'; }); await shot('light'); await page.evaluate(() => { delete document.documentElement.dataset.scheme; }); }
  await page.click('[data-fk=ab-undo]'); await sleep(250);
  ok('Undo puts it back a step, and goes', (await song('g')).stage === 'mastering' && (await song('g')).status === 'mixing' && !(await page.locator('[data-fk=ab-undo]').count()));
  await page.locator('[data-fk=ab-to-b]').selectOption('recording'); await sleep(250);
  ok('the menu moves it anywhere', (await song('b')).stage === 'recording' && (await song('b')).status === 'recording' && /recording:Foxglove\+Home /.test(await groups()));
  await page.click('[data-fk=ab-undo]'); await sleep(250);
  ok('Undo brings back what was there, an idea', (await song('b')).status === 'idea' && !(await song('b')).stage && /demo:Home /.test(await groups()));
  await page.click('details[data-stage=done] summary'); await page.locator('[data-fk=ab-to-e]').selectOption('mixing'); await sleep(250);
  ok('a finished one can go back, the fold stays open', (await song('e')).status === 'mixing' && await page.locator('details[data-stage=done]').evaluate(d => d.open));
  await page.click('[data-fk=ab-undo]'); await sleep(250);
  ok('…and Undo says Released again', (await song('e')).status === 'released');
  await page.click('[data-fk=ab-next-f]'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => { s.patch('songs', 'f', { status: 'demo' }); })); await sleep(250);
  ok('its Status changed elsewhere since: the board follows it, and offers no Undo', /demo:Foxglove\+Home /.test(await groups()) && !(await page.locator('[data-fk=ab-undo]').count()), await groups());
  await page.evaluate(() => { const b = document.querySelector('[data-fk=ab-next-c]'); return import('./js/store.js').then(s => { s.setGate(() => false); b.click(); s.setGate(null); }); }); await sleep(250);
  ok('a refused change changes nothing', !(await song('c')).stage && !(await page.locator('[data-fk=ab-undo]').count()));
  await page.click('[data-fk=ab-song-c]'); await page.waitForSelector('.sg-hero'); await sleep(200); ok('a song’s name opens the song', /Home Again/.test(await topSheet(page).innerText())); await page.keyboard.press('Escape'); await sleep(250);
  await page.locator('.ab-set select').selectOption({ label: 'Early Demos' }); await sleep(250);
  ok('an album: its songs, no release day', (await answer()) === '0 of 1 mastered · next: 1 to write' && !(await page.locator('.ab-day').count()));
  await page.locator('.ab-set select').selectOption('r:r2'); await sleep(250);
  ok('all done, and out', (await answer()) === 'All mastered' && /Out already/.test(await page.locator('.ab-day').innerText()));
  await shut();

  /* ---------------- from the release's own sheet ---------------- */
  await page.evaluate(() => import('./js/releases.js').then(m => m.openReleases())); await sleep(300);
  await page.click('#rl-r1'); await sleep(300);
  ok('a release says where its songs stand, in one line', /^Album board: 2 of 7 mastered/.test(await page.locator('#rl-board').innerText()) && (await page.locator('#rl-board').count()) === 1, await page.locator('#rl-board').innerText());
  await shot('from-release');
  await page.click('#rl-board'); await page.waitForSelector('.ab'); await sleep(200);
  ok('…and opens the board on it', (await page.locator('.ab-set select').inputValue()) === 'r:r1');
  await page.keyboard.press('Escape'); await sleep(250); await page.keyboard.press('Escape'); await sleep(250);
  await page.locator('#rl-r3').click(); await sleep(300);
  ok('no songs on it: no line', !(await page.locator('#rl-board').count()));
  await shut();

  /* ---------------- odd data, a long list, the roles, small and large ---------------- */
  await set('releases', [{ id: 'q', songIds: 'x', date: {} }, { id: 'q2', title: 4, songIds: [null, 'z1', 'z1', 'gone'], date: 'soon' }]);
  await set('songs', [{ id: 'z1', title: {}, stage: 'nope', status: 9, album: [] }, { id: 'z2', stage: ['done'] }, ...Array.from({ length: 12 }, (_, i) => S('l' + i, `Song ${i + 1} With A Rather Long Name For Any Sleeve`, 'mixing'))]);
  await set('bookings', [{ id: 'k', kind: 'session', songIds: 'z1', deliverables: 'x' }, { id: 'k4', kind: 'session', songIds: ['z1'], deliverables: [null, { id: 'm' }] }]);
  await openIt();
  ok('odd stored data still reads', (await answer()) === '0 of 1 mastered · next: 1 to demo' && /Untitled song/.test(await topSheet(page).innerText()), await answer());
  await page.locator('.ab-set select').selectOption('all'); await sleep(250);
  ok('five of a stage, then Show all', (await page.locator('[data-stage=mixing] .ab-song').count()) === 5 && (await page.locator('[data-fk=ab-all-mixing]').innerText()) === 'Show all (12)');
  await page.click('[data-fk=ab-all-mixing]'); await sleep(200);
  ok('…', (await page.locator('[data-stage=mixing] .ab-song').count()) === 12 && await page.evaluate(() => !!document.activeElement.closest('.ab-song')));
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await page.click('[data-fk=ab-next-l0]'); await sleep(300);
  ok('320 px, extra-large text: it fits, and every control is big enough to tap', await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-body')].pop(); return document.documentElement.scrollWidth <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 1 && [...b.querySelectorAll('button, select')].every(x => { const r = x.getBoundingClientRect(); return !r.height || (r.height >= 43 && r.width >= 43); }); }));
  ok('…Undo on one line', await page.evaluate(() => document.querySelector('[data-fk=ab-undo]').getBoundingClientRect().height < 70));
  await shot('small'); await shut();
  await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; });
  for (const x of ['producer', 'band', 'scout']) { await role(x); await go(page, 'songs'); ok(`${x}: ${x === 'scout' ? 'not there' : 'under More'}`, (await moreNames(page)).includes('Album board') === (x !== 'scout')); }
  await role('all'); await set('songs', []); await go(page, 'songs');
  ok('no songs: not under More', !(await moreNames(page)).includes('Album board'));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
