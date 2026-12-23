// Setlist filler (the next thirty, 02): "Fill the time" under the setlist editor's More. The length from the show, a mix
// within the time and never over, why a song is left out, untick, another mix, ticking one of the others, Add (what is
// there stays in its place, the encore stays last), no length known, a full set, no songs left, broken data, 320 px with
// extra-large text, the read-only licence, and no errors in the console.
const { open, ok, sleep, topSheet } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (SHOTS) { await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 8000 }).catch(() => {}); await page.screenshot({ path: `${SHOTS}/b02-${n}.png` }); } };
  const put = (list, recs) => page.evaluate(([l, x]) => import('./js/store.js').then(s => x.forEach(r => s.upsert(l, r))), [list, recs]).then(() => sleep(200));
  const set = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('setlists', i)))), id);
  const closeAll = async () => { for (let i = 0; i < 5 && await page.locator('.sheet').count(); i++) { await page.keyboard.press('Escape'); await sleep(150); } };
  const edit = async (id, opts = {}) => { await closeAll(); await page.evaluate(([i, o]) => import('./js/setlist.js').then(m => { m.openSetlist(i, o); }), [id, opts]); await sleep(300); };
  const fill = async () => { const m = page.locator('[data-fk="sl-more"]'); await m.scrollIntoViewIfNeeded(); await sleep(250); await m.click(); await sleep(150); await page.click('#sl-fill'); await page.waitForSelector('.sf'); await sleep(250); };
  const answer = () => page.locator('.sf-answer').innerText();
  const picks = () => page.$$eval('.sf-list [data-song]', e => e.map(x => x.dataset.song));
  const total = (id, ids) => page.evaluate(([i, x]) => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => { const l = s.byId('setlists', i); return m.setlistLength({ ...l, items: [...l.items, ...x.map(songId => ({ songId }))] }).sec; }), [id, ids]);
  const say = () => page.locator('.sf-say').innerText();

  // Thirty songs of 2:30 to 5:00 for the Owls, a few that should not be picked, and a set of 2 with an encore.
  const KEYS = ['A minor', 'C major', 'D major', 'E minor', 'G major'], person = (await page.evaluate(() => import('./js/store.js').then(s => s.byId('acts', 's-owls').members[0])));
  await put('songs', Array.from({ length: 24 }, (_, i) => ({ id: `f${i}`, title: `Filler ${i}`, actId: 's-owls', key: KEYS[i % 5], bpm: 80 + (i * 17) % 70, duration: 150 + (i * 37) % 150, status: 'released' })));
  await put('songs', [{ id: 'x-none', title: 'No clock', actId: 's-owls' }, { id: 'x-new', title: 'Half learnt', actId: 's-owls', duration: 200, ready: { [person]: 0 } }, { id: 'x-idea', title: 'Hum', actId: 's-owls', duration: 200, status: 'idea' }, { id: 'x-dont', title: 'That one', actId: 's-owls', duration: 200 }, { id: 'x-far', title: 'Someone else’s', actId: 's-sablea', duration: 200 }]);
  await put('setlists', [{ id: 'l1', name: 'Friday', actId: 's-owls', gap: 20, items: [{ id: 'a', songId: 's-song1', note: 'slow' }, { id: 'b', songId: 's-song2' }, { id: 'c', songId: 's-song8', encore: true }] }]);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-show1', { setlistId: 'l1', requests: [{ id: 'r', kind: 'dont', songId: 'x-dont' }] })));

  /* ---------------- from a show ---------------- */
  await edit('l1', { target: 45, bookingId: 's-show1' }); await fill();
  ok('the length comes from the show', (await page.inputValue('#sf-min')) === '45');
  let p = await picks(), t = await total('l1', p);
  ok('the first mix fills the 45 minutes to within two, and not over', p.length > 3 && t <= 2700 && t >= 2580, `${p.length} songs, ${t} s`);
  ok('the answer says so', (await answer()) === `${Math.round(t / 60)} of 45 min`, await answer());
  const BAD = ['x-none', 'x-new', 'x-idea', 'x-dont', 'x-far', 's-song1', 's-song2', 's-song8'];
  ok('only songs of the act, timed, known, finished and not in the set', !p.some(x => BAD.includes(x)), p.join());
  ok('all ticked, one main button', (await page.locator('.sf-list input:checked').count()) === p.length && (await topSheet(page).locator('.btn.primary').allInnerTexts()).join('|') === `Add ${p.length} songs`);
  const same = await page.evaluate(ids => import('./js/store.js').then(s => ids.filter((x, i) => i && s.byId('songs', x).key === s.byId('songs', ids[i - 1]).key).length), p);
  ok('the key changes from song to song nearly all the way', same <= 2, String(same));
  await shot('mix');

  /* ---------------- untick, another mix, the others ---------------- */
  await page.locator('.sf-list input').first().click(); await sleep(100);
  ok('unticked: it stays in the list, the answer and the button follow', (await picks()).length === p.length && (await page.innerText('#sf-add')) === `Add ${p.length - 1} song${p.length === 2 ? '' : 's'}` && (await answer()) === `${Math.round((await total('l1', p.slice(1))) / 60)} of 45 min`);
  ok('the focus stays on the tick', await page.evaluate(id => document.activeElement.dataset.fk === 'sf-' + id, p[0]));
  const mixes = new Set([[...p].sort().join()]); let bad = '';
  for (let i = 0; i < 12; i++) { await page.click('#sf-again'); await sleep(40); const q = await picks(), s = await total('l1', q); mixes.add([...q].sort().join()); if (s > 2700 || s < 2520 || q.includes(p[0]) || q.some(x => BAD.includes(x))) bad += `${s} ${q.join()}; `; }
  ok('twelve more mixes: all different, all within the time, the unticked song left out', mixes.size === 13 && !bad, `${mixes.size} ${bad}`);
  await page.locator('.sf-more > summary').click(); await sleep(150);
  const others = (await page.locator('.sf-more .twirl-body').innerText()).replace(/\s+/g, ' ');
  ok('the others say why they were not picked', /doesn’t know it yet/.test(others) && /No clock no length/.test(others) && /Hum .*not finished yet/.test(others) && /That one .*asked not to play it/.test(others) && !/Someone else/.test(others), others.slice(0, 160));
  await page.locator('.sf-more [data-song="x-new"] input').scrollIntoViewIfNeeded(); await shot('others');
  await page.locator('.sf-more [data-song="x-new"] input').click(); await page.locator('.sf-more [data-song="x-idea"] input').click(); await sleep(150);
  ok('one ticked there joins the list; too much is said plainly', (await picks()).slice(-2).join() === 'x-new,x-idea' && /over/.test(await page.locator('.sf').innerText()) && (await page.locator('.sf-answer.warn').count()) === 1, await answer());
  await page.locator('.sf-list [data-song="x-new"] input').click(); await page.locator('.sf-list [data-song="x-idea"] input').click(); await sleep(100);

  /* ---------------- add ---------------- */
  const take = await page.$$eval('.sf-list [data-song]', e => e.filter(x => x.querySelector('input').checked).map(x => x.dataset.song));
  await page.click('#sf-add'); await sleep(400);
  const l1 = await set('l1');
  ok('added before the encore; what was there is untouched and in its order', l1.items.map(x => x.songId).join() === ['s-song1', 's-song2', ...take, 's-song8'].join() && l1.items[0].note === 'slow' && l1.items[0].id === 'a' && l1.items.at(-1).id === 'c' && l1.items.every(x => x.id), JSON.stringify(l1.items.map(x => x.songId)));
  ok('back in the editor, within the slot', (await page.locator('.sheet').count()) === 1 && /Fits the 45m slot|Exactly/.test(await page.locator('.sg-fit').innerText()), await page.locator('.sg-ed').innerText().then(x => x.slice(0, 120)));
  await fill();
  ok('a full set: nothing picked, and it says why', !(await picks()).length && /No other song fits the \d:\d\d left|The set fills the time already/.test(await say()) && !(await page.locator('#sf-add').count()), await say());

  /* ---------------- no length known, an empty set, a small library ---------------- */
  await put('setlists', [{ id: 'l2', name: 'New', actId: 's-sablea', gap: 20, items: [] }]);
  await put('songs', [{ id: 'g1', title: 'One', actId: 's-sablea', duration: 219, key: 5, bpm: 'x', ready: 'broken' }]);
  await edit('l2'); await fill();
  ok('no length known: it asks, with the box ready to type in', /how long the set is/.test(await say()) && await page.evaluate(() => document.activeElement.id === 'sf-min') && !(await page.locator('#sf-add').count()));
  await page.fill('#sf-min', '10'); await sleep(150);
  ok('an empty set, 10 minutes: two of the three songs', (await picks()).length === 2 && (await total('l2', await picks())) <= 600, await answer());
  await page.fill('#sf-min', '11'); await sleep(150);
  ok('exact to the second: 3 songs and 2 gaps land in the time', (await picks()).length === 3 && (await total('l2', await picks())) === 660, String(await total('l2', await picks())));
  await page.fill('#sf-min', '60'); await sleep(150);
  ok('everything fits: no other mix is offered', (await picks()).length === 3 && !(await page.locator('#sf-again').count()));
  await page.click('#sf-add'); await sleep(350);
  ok('the length typed is the editor’s slot now', (await page.inputValue('#sl-target')) === '60');
  await fill();
  await page.locator('.sf-more > summary').click(); await sleep(100);
  ok('only a song with no length is left: it says to look below', /ready to pick/.test(await say()) && /no length/.test(await page.locator('.sf-more').innerText()), await say());
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('songs', 's-sable2', { duration: 180 }))); await sleep(200);
  ok('given a length, it is picked', (await picks()).join() === 's-sable2');
  await page.click('#sf-add'); await sleep(300); await fill();
  ok('none left: one sentence and + New song', /^Every song by .+ is in this set already\.$/.test(await say()) && (await page.locator('.sf .btn').allInnerTexts()).join() === '+ New song', await say());

  /* ---------------- broken data ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.setlists.push({ id: 'l3', name: 'Odd', actId: 'gone', gap: 'x', items: [null, { songId: 'nope' }, { isBreak: true, title: 7 }] }); d.songs.push({ id: 'odd', title: null, duration: '-4', ready: { nobody: 0, [d.people[0].id]: '0' }, tuning: 4 }); })));
  await edit('l3'); await fill(); await page.fill('#sf-min', '30'); await sleep(200);
  ok('broken data: it still picks, from every song when the set has no act', (await picks()).length > 3, await answer());
  await closeAll();

  /* ---------------- 320 px, extra large, dark ---------------- */
  await put('setlists', [{ id: 'l4', name: 'Late', actId: 's-owls', gap: 20, items: [{ id: 'z', songId: 's-song1' }] }]);
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
  if (SHOTS) { await edit('l4', { target: 30 }); await fill(); await shot('dark'); }
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark', text: 'xlarge' })));
  await page.setViewportSize({ width: 320, height: 800 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await edit('l4', { target: 30 }); await fill(); await shot('320');
  const w = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, sheet: [...document.querySelectorAll('.sheet, .sheet-body')].every(e => e.scrollWidth <= e.clientWidth + 1), small: [...document.querySelectorAll('.sf button, .sf label.check, .sf summary')].filter(b => b.getBoundingClientRect().height < 40).length }));
  ok('320 px, extra-large text: no sideways scroll, everything big enough to tap', w.page <= 320 && w.sheet && !w.small, JSON.stringify(w));

  /* ---------------- the licence: to look at, not to change ---------------- */
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
    await page.click('#sf-add'); await sleep(250);
    ok('read-only: nothing is added, and the mix stays', (await set('l4')).items.length === 1 && (await picks()).length > 0);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
