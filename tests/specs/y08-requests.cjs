// Song requests (js/requests.js; docs/developers.md, The next thirty): Requests under the Setlist box's More on a show, the
// quick add and its match with a song in Songs, the three lists, adding one to the setlist, the do-not-play warning, the
// closed line, editing and deleting, the text copy, broken data, a read-only role, and 320 px.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const shot = async n => { if (shots) { await sleep(200); await page.screenshot({ path: `${shots}/b08-${n}.png` }); } };
  await page.evaluate(() => import('./js/store.js').then(s => { window.__s = s; }));
  const reqs = (id = 's-show1') => page.evaluate(i => JSON.parse(JSON.stringify(window.__s.byId('bookings', i).requests || [])), id);
  const setItems = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__s.byId('setlists', 's-clubset').items)));
  const change = (fields, id = 's-show1') => page.evaluate(([i, f]) => { window.__s.patch('bookings', i, f); }, [id, fields]).then(() => sleep(300));
  const box = async (id = 's-show1') => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(500); const b = page.locator('#blk-setlist'); if (!(await b.evaluate(d => d.open))) { await b.locator('summary').first().click(); await sleep(250); } return b; };
  const closed = async () => (await page.locator('#blk-setlist .blk-sum').innerText()).trim();
  const openIt = async () => { await moreTool(page, 'Requests', '#blk-setlist'); await page.waitForSelector('.sheet .rq'); await sleep(250); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const kind = async k => { await page.click(`.rq [data-kind=${k}]`); await sleep(80); };
  const add = async (song, moment) => { if (moment != null) await page.fill('#rq-moment', moment); await page.fill('#rq-song', song); await page.locator('#rq-song').press('Tab'); await page.click('#rq-add'); await sleep(300); };
  const text = () => topSheet(page).innerText();

  // The way in
  let b = await box();
  ok('nothing about requests on the box until there are some', !/request/i.test(await b.innerText()));
  ok('Requests is under the Setlist box’s More on a show', (await moreNames(page, '#blk-setlist')).includes('Requests'));
  await box('s-reh');
  ok('a rehearsal has no Requests', !(await moreNames(page, '#blk-setlist')).includes('Requests'));
  await box(); await openIt();
  ok('empty: one sentence, one filled button, nothing to copy', (await page.locator('.rq .rq-answer').count()) === 1 && (await page.locator('.rq .btn.primary:visible').count()) === 1 && !(await page.locator('#rq-copy').count()) && !(await page.locator('.rq h3').count()), await text());
  await page.click('#rq-add'); await sleep(150);
  ok('nothing typed: nothing added', (await reqs()).length === 0);
  ok('the moment box shows only for a moment', !(await page.locator('#rq-moment').isVisible()));

  // Must play: a match with Songs, in capitals or not; already in the set
  await add('harbour lights');
  let r = await reqs();
  ok('a typed title is matched to the song in Songs', r.length === 1 && r[0].kind === 'must' && r[0].songId === 's-song1' && r[0].title === 'Harbour Lights' && !!r[0].id, JSON.stringify(r));
  ok('it says the song is in the set already', /In the set/.test(await page.locator('.rq-row').innerText()) && /Every song they asked for is in the set/.test(await text()), await text());
  ok('the box is empty again and has the focus', (await page.inputValue('#rq-song')) === '' && await page.evaluate(() => document.activeElement.id === 'rq-song'));
  await add('Harbour Lights');
  ok('the same song is not added twice', (await reqs()).length === 1);

  // A song in Songs but not in the set: one tap adds it at the end
  await add('Undertow');
  ok('one of two is in the set', /1 of 2 songs they asked for is in the set/.test(await text()), await text());
  const before = (await setItems()).length;
  await page.locator('.rq-row', { hasText: 'Undertow' }).locator('.rq-toset').click(); await sleep(300);
  let its = await setItems();
  ok('Add to set puts it at the end of the show’s setlist', its.length === before + 1 && its[its.length - 1].songId === 's-sable2' && !!its[its.length - 1].id, JSON.stringify(its.slice(-1)));
  ok('the row then says it is in the set', /In the set/.test(await page.locator('.rq-row', { hasText: 'Undertow' }).innerText()) && !(await page.locator('.rq-toset').count()));

  // A song that is not in Songs
  await add('Mr Brightside');
  r = await reqs();
  ok('a song not in Songs is kept as typed, with no offer to add it', r[2].songId === '' && r[2].title === 'Mr Brightside' && !(await page.locator('.rq-toset').count()) && /Not in Songs/.test(await page.locator('.rq-row', { hasText: 'Brightside' }).innerText()));

  // Moments, and do not play
  await kind('moment');
  ok('a moment asks which one', await page.locator('#rq-moment').isVisible());
  await add('Paper Moon', 'First dance'); await add('', 'Cake cutting');
  r = await reqs();
  ok('moments keep their name, with or without a song', r[3].kind === 'moment' && r[3].moment === 'First dance' && r[3].songId === 's-song2' && r[4].moment === 'Cake cutting' && r[4].title === '', JSON.stringify(r.slice(3)));
  await kind('dont');
  await add('Harbour Lights');
  ok('a song they asked for cannot also be one not to play', (await reqs()).length === 5);
  await add('Last Ferry Home');
  ok('the sheet warns: a do-not-play song is in the set', /⚠ “Last Ferry Home” is on the do-not-play list and in the set/.test(await text()), await text());
  ok('three short lists, moments first', JSON.stringify(await page.$$eval('.rq h3', e => e.map(x => x.textContent))) === JSON.stringify(['Moments', 'Must play', 'Do not play']));
  await shot('sheet');

  // The text
  await page.click('#rq-copy'); await sleep(200);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  ok('copy as text: the three lists', /MOMENTS\n- First dance: Paper Moon\n- Cake cutting: song to choose\n\nMUST PLAY\n- Harbour Lights\n- Undertow\n- Mr Brightside\n\nDO NOT PLAY\n- Last Ferry Home/.test(copied), copied);

  // The box
  await page.locator('.rq .actions').last().scrollIntoViewIfNeeded(); await shot('lists');
  await closeAll();
  ok('the closed line counts them', / · 6 requests$/.test(await closed()), await closed());
  ok('the box warns', /⚠ “Last Ferry Home” is on the do-not-play list and in the set/.test(await page.locator('#blk-setlist .rq-warn').innerText()));
  await shot('box');
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', '{"scheme":"dark"}')); if (shots) { await page.reload(); await page.waitForSelector('#deck .dk-next'); await page.evaluate(() => import('./js/store.js').then(s => { window.__s = s; })); await box(); await shot('box-dark'); await openIt(); await shot('sheet-dark'); await closeAll(); }
  const day = await page.evaluate(() => import('./js/daysheet.js').then(m => JSON.stringify(m.daySheetData(window.__s.byId('bookings', 's-show1'))) + m.daySheetText(window.__s.byId('bookings', 's-show1'))));
  ok('the day sheet has none of it', /Night Owls/.test(day) && !/request|Brightside|do-not-play|Cake/i.test(day));

  // Edit and delete
  await openIt();
  await page.locator('.rq-row', { hasText: 'Brightside' }).locator('.rq-open').click(); await sleep(300);
  let f = topSheet(page);
  ok('the form: list, song and note; no moment box', (await f.locator('.field:visible').count()) === 3);
  await f.locator('[data-key=note]').fill('Late, <b>please</b>'); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('a note is kept and shown as typed', (await reqs())[2].note === 'Late, <b>please</b>' && (await text()).includes('Late, <b>please</b>'));
  await page.locator('.rq-row', { hasText: 'Last Ferry' }).locator('.rq-open').click(); await sleep(300);
  f = topSheet(page);
  await f.locator('[data-key=kind]').selectOption('moment'); await f.locator('[data-key=moment]').fill('Last song'); await f.locator('button[type=submit]').click(); await sleep(300);
  r = (await reqs())[5];
  ok('moved to another list, the warning goes', r.kind === 'moment' && r.moment === 'Last song' && r.songId === 's-song8' && !/⚠/.test(await text()), JSON.stringify(r));
  await page.locator('.rq-row', { hasText: 'Cake' }).locator('.rq-open').click(); await sleep(300);
  await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('deleted', (await reqs()).length === 5 && !/Cake/.test(await text()));

  // Long lists stay short
  await change({ requests: [...Array(8)].map((_, i) => ({ id: 'q' + i, title: 'Song ' + i, kind: 'must' })) });
  ok('five, then Show all (8)', (await page.locator('.rq-row').count()) === 5 && (await page.locator('.rq-all').innerText()) === 'Show all (8)');
  await page.click('.rq-all'); await sleep(150);
  ok('Show all shows them', (await page.locator('.rq-row').count()) === 8);

  // A do-not-play song only typed, against a title in the set; a song added to Songs later; broken data
  await change({ requests: [{ id: 'd1', kind: 'dont', title: 'LAST FERRY HOME!' }, 'junk', null, { a: 1 }, { kind: 'weird', title: 'Odd one' }, { id: 'm1', kind: 'must', songId: 'gone', title: 'Low Tide' }, { kind: 'moment', moment: { x: 1 }, title: 7 }] });
  let t = await text();
  ok('titles match whatever the capitals and punctuation', /⚠ “Last Ferry Home” is on the do-not-play list and in the set/.test(t), t);
  ok('a request whose song is gone finds it again by title; broken rows do no harm', !/undefined|NaN|object/.test(t) && /Odd one/.test(t) && /In the set/.test(await page.locator('.rq-row', { hasText: 'Low Tide' }).innerText()), t);
  await closeAll(); await change({ requests: { a: 1 } }); await box();
  ok('requests that are not a list: the box still draws', /Club set/.test(await closed()) && !/request/.test(await closed()), await closed());

  // Before there is a setlist
  await change({ requests: [{ id: 'x', kind: 'must', title: 'Undertow', songId: 's-sable2' }], setlistId: '' }); await box();
  ok('no setlist yet: the closed line still counts, in the singular', (await closed()) === '1 request', await closed());
  await openIt();
  ok('no setlist: no Add to set, and the sheet says so', !(await page.locator('.rq-toset').count()) && /No setlist on this show yet/.test(await text()), await text());

  // The booking deleted under the open sheet
  await closeAll(); await change({ setlistId: 's-clubset', requests: [{ id: 'x', kind: 'dont', title: 'Lanterns' }, { id: 'y', kind: 'moment', moment: 'Father–daughter dance', title: 'A very long song title that goes on and on (acoustic version)', note: 'After the speeches' }] });
  // 320 px with the largest text
  await page.setViewportSize({ width: 320, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await box(); await openIt(); await kind('moment');
  const wide = await page.evaluate(() => { const s = document.querySelector('.sheet-body'); return [s.scrollWidth - s.clientWidth, document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('.rq button, .rq input')].filter(e => e.offsetWidth && !e.closest('.cb-list')).filter(e => { const q = e.getBoundingClientRect(); return q.right > innerWidth || q.height < 40; }).map(e => e.id || e.className)]; });
  ok('320 px, Extra large: nothing off the side, everything big enough to tap', wide[0] <= 0 && wide[1] <= 0 && !wide[2].length, JSON.stringify(wide));
  ok('320 px: no list’s name is cut in the middle of a word', await page.evaluate(() => { const b = document.querySelector('.rq [data-kind=moment]'), r = document.createRange(); r.selectNodeContents(b); return r.getClientRects().length === 1 && b.scrollWidth <= b.clientWidth; }));
  ok('none in the set yet', /Nothing they asked for is in the set yet/.test(await text()));
  await shot('320');
  await page.locator('.rq-open').first().click(); await sleep(300); await shot('320-edit'); await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => window.__s.remove('bookings', 's-show1')); await sleep(400);
  ok('the show deleted: its open sheet closes', !(await page.locator('.rq').count()));

  // The licence: a read-only role changes nothing
  if (LEG === 'on') {
    await page.evaluate(() => { window.__s.upsert('bookings', { id: 'ro', kind: 'show', date: '2030-01-05', status: 'confirmed', requests: [{ id: 'k', kind: 'must', title: 'Kept' }] }); window.__s.setGate(() => false); });
    await page.evaluate(() => import('./js/requests.js').then(m => m.openRequestsNow('ro'))); await sleep(300);
    await add('Refused');
    ok('refused by the licence: nothing is stored, and what was typed stays', (await reqs('ro')).length === 1 && (await page.inputValue('#rq-song')) === 'Refused');
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
