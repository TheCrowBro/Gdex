// Rehearsal planner (item 05 of the next thirty; js/rehearsal-plan.js): Bookings → ⋯ More. The next rehearsal and another, one
// booked from an empty sheet, Suggest (least ready first, new songs, what fits), lines added, changed, moved and taken off,
// the total against the length, copy and print, the closed line on the rehearsal's page, a backup edited by hand, 320 px.
const { open, ok, sleep, go, topSheet, typePick, moreTool, moreNames, toMonth } = require('../helpers.cjs');
const S = '.sheet[aria-label="Rehearsal planner"]';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const sh = page.locator(S), flat = async l => (await l.innerText()).replace(/\s+/g, ' ').trim();
  const put = (id, fields) => page.evaluate(([i, f]) => import('./js/store.js').then(s => { s.update(d => Object.assign(d.bookings.find(b => b.id === i), f)); }), [id, fields]).then(() => sleep(200));
  const plan = id => page.evaluate(i => import('./js/store.js').then(s => (s.byId('bookings', i).plan || []).map(x => ({ ...x, t: x.songId ? s.byId('songs', x.songId).title : x.title }))), id);
  const calendar = async () => { await go(page, 'bookings'); await toMonth(page); };
  const rows = () => sh.locator('.rp-row').evaluateAll(els => els.map(e => e.querySelector('strong').textContent));
  const shut = async () => { await page.keyboard.press('Escape'); await sleep(200); };

  /* ---------------- where it is; no rehearsal yet ---------------- */
  for (const [r, has] of [['band', 1], ['producer', 1], ['audiophile', 0], ['scout', 0], ['all', 1]]) {
    await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r); await sleep(300); await calendar();
    ok(`${r}: Rehearsal planner is ${has ? '' : 'not '}under More on Bookings`, (await moreNames(page)).filter(n => n === 'Rehearsal planner').length === has);
  }
  await put('s-reh', { status: 'cancelled' });
  await calendar(); await moreTool(page, 'Rehearsal planner'); await page.waitForSelector(S);
  ok('no rehearsal: one sentence and one button to book one', (await sh.locator('.btn').count()) === 1 && /Book a rehearsal/.test(await flat(sh.locator('.empty'))));
  await sh.locator('#rp-book').click(); await page.waitForSelector('.sheet[aria-label="New rehearsal"]');
  await topSheet(page).locator('[data-key=start]').fill('18:00'); await topSheet(page).locator('[data-key=end]').fill('20:00'); await typePick(topSheet(page), 'actId', 'Night', 'The Night Owls');
  await topSheet(page).locator('button[type=submit]').click(); await sleep(500);
  const made = await page.evaluate(() => import('./js/store.js').then(s => s.db.bookings.find(b => b.kind === 'rehearsal' && b.id !== 's-reh').id));
  ok('the one just booked is the one in the sheet', /The Night Owls/.test(await flat(sh.locator('.rp-head'))) && (await sh.locator('#rp-suggest').count()) === 1, await flat(sh));
  await page.evaluate(id => import('./js/store.js').then(s => s.remove('bookings', id)), made); await put('s-reh', { status: 'confirmed' });
  ok('…and when it is deleted, the sheet moves to the next one', (await sh.locator('.empty #rp-suggest').count()) === 1, await flat(sh));

  /* ---------------- Suggest ---------------- */
  // The club set (8 songs) of the show in five days. Song 5: nobody. Song 7: half. Song 4: everyone. A new song on no setlist.
  await page.evaluate(() => import('./js/store.js').then(s => {
    const all = n => Object.fromEntries(['s-maya', 's-leo', 's-priya', 's-jonah'].map(p => [p, n])), g = i => s.byId('songs', i);
    s.update(d => { d.songs.push({ id: 'n1', title: 'Brand New', actId: 's-owls', status: 'demo', duration: 200, createdAt: Date.now() + 9e5, updatedAt: 1 }, { id: 'n2', title: 'Old Single', actId: 's-owls', status: 'released', updatedAt: 1 });
      g('s-song5').ready = { 's-maya': 0 }; g('s-song7').ready = all(1); g('s-song4').ready = { ...all(2), gone: 0 };
      for (const i of ['s-song1', 's-song2', 's-song3', 's-song6', 's-song8']) g(i).ready = { ...all(2), 's-leo': 1 }; });
  })); await sleep(200);
  ok('it says where the songs come from', /your set for The Night Owls @ The Lantern Rooms on .*least ready songs first/.test(await flat(sh.locator('.empty p'))), await flat(sh.locator('.empty p')));
  ok('empty: one filled button', (await sh.locator('.btn.primary').count()) === 1);
  await sh.locator('#rp-suggest').click(); await sleep(300);
  let p = await plan('s-reh');
  const T = await page.evaluate(() => import('./js/store.js').then(s => Object.fromEntries(s.db.songs.map(x => [x.id, x.title]))));
  ok('least ready first, the rest in the set’s order, then the new song, then the one everyone knows', p[0].songId === 's-song5' && p[1].songId === 's-song7' && p[2].songId === 's-song1' && p.at(-2).songId === 'n1' && p.at(-1).songId === 's-song4' && !p.some(x => x.songId === 'n2'), p.map(x => x.t).join());
  ok('longer for a song nobody knows or a new one', p[0].minutes === 20 && p[1].minutes === 10 && p.at(-2).minutes === 20 && p.at(-1).minutes < 10, JSON.stringify(p.map(x => x.minutes)));
  const sum = p.reduce((n, x) => n + x.minutes, 0), len = m => `${m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') + 'm' : '') : m + 'm'}`;
  ok('the answer first: planned of the length, and what is free', (await flat(sh.locator('.rl-sum'))) === `${len(sum)} of 3h ${len(180 - sum)} free`, await flat(sh.locator('.rl-sum')));
  ok('each line: when it starts, what, who knows it, how long', /^19:00 .* 0 of 4 know it 20m$/.test(await flat(sh.locator('.rp-row').first())) && /^19:20 /.test(await flat(sh.locator('.rp-row').nth(1))), await flat(sh.locator('.rp-row').first()));
  ok('eight lines, then Show all', (await rows()).length === 8); await sh.locator('#rp-all').click(); await sleep(200); ok('…all of them', (await rows()).length === p.length);
  ok('nothing left to suggest: not under More', !(await moreNames(page, S)).includes('Suggest more'), (await moreNames(page, S)).join());
  await put('s-reh', { end: '19:45', plan: [] });
  await sh.locator('#rp-suggest').click(); await sleep(200);
  ok('a short rehearsal gets what fits', (await plan('s-reh')).reduce((n, x) => n + x.minutes, 0) <= 45 && (await plan('s-reh')).length >= 3);
  await put('s-reh', { end: '22:00', plan: [] });

  /* ---------------- lines ---------------- */
  await sh.locator('#rp-add').click(); let f = page.locator('.sheet[aria-label="Add to the plan"]'); await f.waitFor();
  await f.locator('button[type=submit]').click(); ok('an empty line is not taken', await f.isVisible());
  await typePick(f, 'songId', 'Warm-up', null); await f.locator('[data-key=minutes]').fill('15'); await f.locator('[data-key=note]').fill('Slowly'); await f.locator('button[type=submit]').click(); await sleep(300);
  await sh.locator('#rp-add').click(); f = page.locator('.sheet[aria-label="Add to the plan"]'); await f.waitFor(); await typePick(f, 'songId', 'Brand', 'Brand New');
  ok('a song picked brings its minutes', Number(await f.locator('[data-key=minutes]').inputValue()) === 20); await f.locator('button[type=submit]').click(); await sleep(300);
  p = await plan('s-reh');
  ok('a typed line and a song', p.length === 2 && p[0].title === 'Warm-up' && !p[0].songId && p[0].minutes === 15 && p[1].songId === 'n1' && p[1].minutes === 20, JSON.stringify(p));
  await sh.locator('.rp-row').nth(1).click(); f = page.locator('.sheet[aria-label="Edit this line"]'); await f.waitFor();
  await f.locator('[data-key=minutes]').fill('200'); await f.locator('[data-key=place]').selectOption('0'); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('changed and moved first; over the length says so', (await rows()).join() === 'Brand New,Warm-up' && /3h 35m of 3h 35m too long/.test(await flat(sh.locator('.rl-sum'))), await flat(sh.locator('.rl-sum')));
  await sh.locator('.rp-row').first().click(); await page.locator('.sheet[aria-label="Edit this line"] .btn.danger').click(); await sleep(300);
  ok('taken off', (await rows()).join() === 'Warm-up');
  await put('s-reh', { end: '' });
  ok('no finish time: the total, and how to see if it fits', /^15m planned Give the rehearsal a finish time/.test(await flat(sh.locator('.rl-sum'))), await flat(sh.locator('.rl-sum'))); await put('s-reh', { end: '22:00' });

  /* ---------------- copy, print, another rehearsal ---------------- */
  await moreTool(page, 'Copy', S); await sleep(300);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  ok('Copy: the plan as text', /^Rehearsal plan: .*\n.* 19:00–22:00 · Basement Rehearsal Rooms\n\n19:00 Warm-up \(15m\): Slowly\n\nTotal: 15m\n$/.test(text), text);
  await page.evaluate(() => { window.print = () => { window.printed = document.getElementById('print-root').innerText; window.dispatchEvent(new Event('afterprint')); }; });
  await moreTool(page, 'Print', S); await sleep(400);
  ok('Print: the plan', /Warm-up/.test(await page.evaluate(() => document.querySelector('#print-root')?.textContent || window.printed || '')) || /Warm-up/.test(await page.evaluate(() => window.printed || '')));
  await page.evaluate(() => import('./js/store.js').then(s => { const r = s.byId('bookings', 's-reh'), d = new Date(r.date + 'T12:00'); d.setDate(d.getDate() + 90); s.upsert('bookings', { id: 'r2', kind: 'rehearsal', status: 'confirmed', title: 'Second one', actId: 's-sablea', date: d.toISOString().slice(0, 10), plan: ['x', null, { title: 5 }, { songId: 'nope' }, { id: 'a', title: 'Jam', minutes: 'lots' }, { id: 'a', title: 'Intro', minutes: -4, note: {} }] }); })); await sleep(300);
  await sh.locator('#rp-pick').selectOption('r2'); await sleep(300);
  ok('another rehearsal; a plan edited by hand shows what can be read', (await rows()).join() === 'Jam,Intro' && /^No minutes yet/.test(await flat(sh.locator('.rl-sum'))), await flat(sh));
  await moreTool(page, 'Clear the plan', S); await sleep(300); ok('cleared', !(await plan('r2')).length && (await rows()).length === 0);
  await put('r2', { plan: 'junk', start: 7, end: {} }); ok('junk for a plan is no plan', (await sh.locator('.empty').count()) === 1); await shut();

  /* ---------------- on the rehearsal's page ---------------- */
  const openB = async id => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(400); };
  await openB('r2'); ok('no plan: nothing about it on the page', (await page.locator('#blk-worksongs').count()) === 0);
  await put('s-reh', { plan: [{ id: 'q1', songId: 's-song1', minutes: 70 }, { id: 'q2', songId: 's-song2', minutes: 60 }] }); await openB('s-reh');
  ok('a plan: one closed line', (await flat(page.locator('#blk-worksongs summary .blk-sum'))) === 'Plan · 2 songs · 2h 10m' && !(await page.locator('#blk-worksongs[open]').count()), await flat(page.locator('#blk-worksongs summary')));
  await page.click('#blk-worksongs summary'); await sleep(250);
  ok('open: the lines, read only, and the way in', (await page.locator('#blk-worksongs .sg-mini li').count()) === 2 && (await page.locator('#blk-worksongs button').count()) === 1);
  await page.click('#rp-open'); await page.waitForSelector(S); ok('it opens that rehearsal’s plan', (await rows()).join() === [T['s-song1'], T['s-song2']].join());
  await page.setViewportSize({ width: 320, height: 800 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  await put('s-reh', { plan: [{ id: 'q1', title: 'A'.repeat(60), minutes: 70, note: 'The ending' }] });
  ok('320 px, Extra large, a very long name: nothing off the side', await page.evaluate(s => { const e = document.querySelector(s); return e.scrollWidth <= e.clientWidth + 1 && [...e.querySelectorAll('button, strong, select')].every(x => x.getBoundingClientRect().right <= innerWidth + 1); }, S));
  await shut(); await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 's-reh')));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
