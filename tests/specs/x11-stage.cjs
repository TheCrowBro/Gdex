// Stage view (js/stage.js): a setlist one song at a time on a black screen, from the Setlist box and the setlist's own
// sheet. What it shows (song x of y, key, tempo, length, note, the next song, breaks and the encore), every way to move,
// the show's countdown (shared with Tools), the screen kept on, closing and the focus, where it carries on, live changes,
// the More menus Print moved to, the licence, and that nothing scrolls or is cut at 320 px, on its side, or with long words.
const { open, ok, sleep } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true, init: () => {
    window.print = () => {}; window.__locks = 0;
    try { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__locks++; const t = new EventTarget(); t.release = async () => { window.__locks--; t.dispatchEvent(new Event('release')); }; return t; } } }); } catch (e) { /* ignore */ }
  } });
  const store = (fn, a) => page.evaluate(`import('./js/store.js').then(s => (${fn})(s, ${JSON.stringify(a) || 'null'}))`);
  const text = s => page.evaluate(q => (document.querySelector(q) || {}).textContent || '', s);
  const title = () => text('.sv-title');
  const isOpen = async () => (await page.locator('.sv').count()) === 1;
  const key = async k => { await page.keyboard.press(k); await sleep(60); };
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
  // (The next song's title alone may end in … when it is longer than its two lines.)
  const fits = () => page.evaluate(() => {
    const v = document.querySelector('.sv'), b = v.querySelector('.sv-now').getBoundingClientRect(), f = v.querySelector('.sv-fit').getBoundingClientRect(), bad = [];
    if (v.scrollHeight > v.clientHeight + 1 || v.scrollWidth > v.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push('scrolls');
    if (f.top < b.top - 1 || f.bottom > b.bottom + 1) bad.push('song cut');
    for (const e of v.querySelectorAll('.sv-title, .sv-facts > *, .sv-note, .sv-next-t, .sv-count, .sv-clock, .sv-x')) { if (e.hidden) continue; const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 || (e.scrollWidth > e.clientWidth + 1 && !e.matches('.sv-next-t'))) bad.push(e.className || e.tagName); }
    if (v.querySelector('.sv-next').getBoundingClientRect().top < b.bottom - 1) bad.push('next over the song');
    return bad.join(', ');
  });
  const names = await store(s => s.byId('setlists', 's-clubset').items.map(i => s.byId('songs', i.songId).title));

  /* ---------------- from the Setlist box ---------------- */
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(400);
  const unfold = async () => { await page.evaluate(() => { for (let p = document.getElementById('blk-setlist'); p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; }); await sleep(250); };
  await unfold();
  const acts = () => page.$$eval('#blk-setlist .sg-blk > .actions button', bs => bs.map(b => b.textContent.trim()));
  ok('the box has Edit, Stage view and More', (await acts()).join('|') === '✎ Edit|🎤 Stage view|⋯ More', (await acts()).join('|'));
  await page.locator('[data-fk="sg-blk-more-s-show1"]').scrollIntoViewIfNeeded(); await sleep(250); await shot('i11-box');
  if (shots) { await page.emulateMedia({ colorScheme: 'dark' }); await sleep(200); await shot('i11-box-dark'); await page.emulateMedia({ colorScheme: 'light' }); await sleep(100); }
  await page.click('[data-fk="sg-blk-more-s-show1"]'); await sleep(150);
  { const m = (await page.$$eval('.more-item .more-name', e => e.map(x => x.textContent))).join('|'); ok('…with Print and Remove under More', m === 'Print|Remove from this show|Requests', m); }
  await key('Escape');
  await page.click('[data-fk="sg-blk-stage-s-show1"]'); await page.waitForSelector('.sv'); await sleep(250);
  ok('Stage view opens on the first song, very large', (await title()) === names[0] && (await page.locator('.sv-title').evaluate(e => parseFloat(getComputedStyle(e).fontSize))) >= 56, await title());
  ok('it is black, over everything', await page.evaluate(() => getComputedStyle(document.querySelector('.sv')).backgroundColor === 'rgb(0, 0, 0)' && !!document.elementFromPoint(200, 5).closest('.sv')));
  ok('song x of y', (await text('.sv-count')) === '1 of 8', await text('.sv-count'));
  const song = await store(s => s.byId('songs', s.byId('setlists', 's-clubset').items[0].songId));
  ok('its key, tempo and length', (await text('.sv-facts')).includes(`${song.bpm} BPM`) && (await page.locator('.sv-facts .sv-key').count()) === 1 && /\d:\d\d/.test(await text('.sv-facts')), await text('.sv-facts'));
  ok('the next song is small under it', (await text('.sv-next-t')).startsWith(names[1]) && (await text('.sv-next-k')) === 'Next');
  ok('the screen is kept on', (await page.evaluate(() => window.__locks)) === 1);
  ok('everything fits', !(await fits()), await fits());
  await shot('i11-stage');

  /* ---------------- moving ---------------- */
  await page.mouse.click(330, 450); await sleep(80);
  ok('a tap on the right goes on', (await title()) === names[1]);
  await page.mouse.click(80, 450); await sleep(80);
  ok('a tap on the left goes back', (await title()) === names[0]);
  await page.mouse.click(80, 450); await sleep(80);
  ok('at the start, back stays', (await title()) === names[0] && (await page.getAttribute('#sv-back', 'aria-disabled')) === 'true');
  const way = [];
  for (const k of ['ArrowRight', 'PageDown', 'Space', 'ArrowDown', 'Enter']) { await key(k); way.push(await title()); }
  ok('→, Page Down, Space, ↓ and Enter each go on one (a foot pedal)', way.join() === names.slice(1, 6).join(), way.join());
  const ret = [];
  for (const k of ['ArrowLeft', 'PageUp', 'ArrowUp']) { await key(k); ret.push(await title()); }
  ok('←, Page Up and ↑ go back one', ret.join() === [names[4], names[3], names[2]].join(), ret.join());
  ok('a segue says straight into', (await text('.sv-next-k')) === 'Straight into');
  await page.evaluate(() => { for (let i = 0; i < 5; i++) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', repeat: true, bubbles: true })); });
  ok('a key held down does not run on', (await title()) === names[2]);
  await key('End');
  ok('the encore says so, and the end of the set', (await title()) === names[7] && (await text('.sv-kicker')) === 'Encore' && (await text('.sv-next')) === 'End of the set');
  await key('ArrowLeft');
  ok('the song before it says the encore is next', (await text('.sv-next-k')) === 'Encore');
  ok('the page under it did not move', (await page.locator('.bk-page').count()) === 1);

  /* ---------------- the countdown ---------------- */
  ok('the show’s set length waits, not running', (await text('#sv-clock')) === '▶ 45:00', await text('#sv-clock'));
  await page.click('#sv-clock'); await sleep(1300);
  ok('a tap starts it', /^44:5\d$/.test(await text('#sv-clock')), await text('#sv-clock'));
  ok('it is the set timer in Tools, for this show', await page.evaluate(() => { const t = JSON.parse(localStorage.getItem('tourbook-settimer')); return t.bookingId === 's-show1' && t.endsAt > Date.now() && t.total === 2700; }));
  await key('Space');
  ok('the pedal’s Space then goes on, and leaves the clock alone', (await title()) === names[7] && /^44:/.test(await text('#sv-clock')));
  await page.click('#sv-clock'); await sleep(100);
  ok('a tap on a running clock asks first', (await text('#sv-clock')) === 'Start again?');
  await sleep(4300);
  ok('…and left alone it goes on counting', /^44:/.test(await text('#sv-clock')), await text('#sv-clock'));

  /* ---------------- closing, and coming back ---------------- */
  await key('ArrowLeft');
  await key('Escape'); await sleep(300);
  ok('Escape closes it, and only it', !(await isOpen()) && (await page.locator('.bk-page').count()) === 1);
  ok('the focus is back on Stage view', (await page.evaluate(() => document.activeElement.dataset.fk)) === 'sg-blk-stage-s-show1');
  ok('the screen may sleep again, and the page is in reach', await page.evaluate(() => window.__locks === 0 && !document.getElementById('app').inert && !document.fullscreenElement));
  await page.click('[data-fk="sg-blk-stage-s-show1"]'); await sleep(400);
  ok('opened again soon, it carries on at the same song, the clock still running', (await title()) === names[6] && /^44:/.test(await text('#sv-clock')), await title());
  await page.evaluate(() => { const now = Date.now; window.__now = now; Date.now = () => now.call(Date) + 2700e3 + 65e3 - 10e3; }); await sleep(400);
  ok('past the end it counts up, in red', /^\+\d:\d\d$/.test(await text('#sv-clock')) && (await page.getAttribute('#sv-clock', 'data-zone')) === 'over', await text('#sv-clock'));
  await page.evaluate(() => { Date.now = window.__now; });
  await page.goBack(); await sleep(400);
  ok('Back closes it and stays on the page', !(await isOpen()) && (await page.locator('.bk-page').count()) === 1);
  await page.evaluate(() => localStorage.setItem('tourbook-stage', JSON.stringify({ id: 's-clubset', item: 'i7', at: Date.now() - 36e5 })));
  await page.click('[data-fk="sg-blk-stage-s-show1"]'); await sleep(400);
  ok('an hour later it starts at the top', (await title()) === names[0]);
  await page.click('#sv-close'); await sleep(300);
  ok('✕ closes it', !(await isOpen()));

  /* ---------------- breaks, notes, a live change; from the setlist's own sheet ---------------- */
  const id = await store(s => s.upsert('setlists', { name: 'Hard one', actId: 's-owls', gap: 20, items: [
    { id: 'a1', songId: 's-song4', note: 'Capo 2, slow count-in' }, { id: 'a2', isBreak: true, title: 'SET 2', note: 'Back on at 22:00' }, { id: 'a3', title: 'Drum solo', duration: 90 },
    { id: 'a4', isBreak: true, title: 'ENCORE' }, { id: 'a5', songId: 's-song1' }, null, { id: 'a6', songId: 'gone', title: 'Lost song' },
    { id: 'a7', title: 'The Extraordinarily Long Title of a Song That Someone Really Did Write and Insists on Playing Every Night (Reprise)', note: 'Maya on keys, Leo swaps to the baritone, wait for the lights, then four bars of hats before anyone else comes in, and nobody plays the second chorus until the singer nods. Then stop dead.' },
    { id: 'a8', title: 'Donaudampfschifffahrtsgesellschaft' } ] }).id);
  await page.evaluate(x => import('./js/setlist.js').then(m => { m.openSetlist(x); }), id); await sleep(500);
  const foot = await page.$$eval('.sg-ed-foot button', bs => bs.map(b => b.textContent.trim()));
  ok('the setlist’s foot: Stage view, More, Delete', foot.join('|') === '🎤 Stage view|⋯ More|Delete', foot.join('|'));
  await page.locator('[data-fk="sl-more"]').scrollIntoViewIfNeeded(); await sleep(250); await page.click('[data-fk="sl-more"]'); await sleep(250);
  ok('More opens over the sheet, with each of its tools by name', (await page.$$eval('.more-item .more-name', e => e.map(x => x.textContent))).join('|') === 'Check the flow|Copy as text|Duplicate|Fill the time|Print|Songbook' && await page.evaluate(() => { const r = document.getElementById('sl-print').getBoundingClientRect(); return !!document.elementFromPoint(r.x + 20, r.y + 10).closest('#sl-print'); }));
  await shot('i11-editor-more');
  await key('Escape');
  ok('Escape closes the menu, not the sheet', (await page.locator('.more-menu').count()) === 0 && (await page.locator('.sheet').count()) === 1);
  await page.click('[data-fk="sl-stage"]'); await sleep(450);
  ok('from the sheet: over it, with no clock (no show)', (await isOpen()) && !(await page.isVisible('#sv-clock')) && await page.evaluate(() => !!document.elementFromPoint(200, 5).closest('.sv')));
  ok('the note shows', (await text('.sv-note')) === 'Capo 2, slow count-in' && (await text('.sv-next-t')) === 'SET 2');
  await key('Space');
  ok('a break is a step of its own', (await title()) === 'SET 2' && (await text('.sv-count')) === 'Break' && (await text('.sv-next-t')) === 'Drum solo' && (await page.locator('.sv-facts').count()) === 0);
  await shot('i11-break');
  await key('Space'); await key('Space');
  ok('the encore’s heading is one too', (await title()) === 'ENCORE');
  await key('Space');
  ok('the songs after it are the encore, and numbered without the breaks', (await text('.sv-kicker')) === 'Encore' && (await text('.sv-count')) === '3 of 6', await text('.sv-count'));
  await store((s, x) => { const l = s.byId('setlists', x); s.patch('setlists', x, { items: l.items.filter(i => i && i.id !== 'a1') }); }, id); await sleep(200);
  ok('a song taken out elsewhere: it stays on the same song', (await text('.sv-count')) === '2 of 5' && (await title()) === names[1], (await text('.sv-count')) + ' ' + (await title()));

  /* ---------------- it always fits ---------------- */
  const everywhere = async (what, n) => {
    for (const [w, hgt] of [[320, 568], [568, 320], [420, 900], [900, 420], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: hgt });
      await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
      const bad = [];
      await key('Home');
      for (let i = 0; i < n; i++) { const f = await fits(); if (f) bad.push(`${i + 1}: ${f}`); if (i === n - 2 || i === 0) await shot(`i11-${what}-${w}-${i}`); await key('ArrowRight'); }
      ok(`${what}: nothing scrolls or is cut at ${w}×${hgt}, Extra large text`, !bad.length, bad.join('; '));
    }
    await page.evaluate(() => { document.documentElement.dataset.text = 'normal'; }); await page.setViewportSize({ width: 420, height: 900 }); await sleep(150);
  };
  // A browser without full screen (an iPhone) gets the same view; and a full-screen window cannot be resized from here.
  await key('Escape'); await sleep(300);
  await page.evaluate(() => { Element.prototype.requestFullscreen = undefined; });
  await page.click('[data-fk="sl-stage"]'); await sleep(300);
  await everywhere('long', 7);
  await key('Escape'); await sleep(300);
  ok('closed over a sheet: the focus goes back into the sheet', (await page.evaluate(() => document.activeElement.dataset.fk)) === 'sl-stage' && (await page.locator('.sheet').count()) === 1 && await page.evaluate(() => document.getElementById('app').inert));
  await page.click('[data-fk="sl-stage"]'); await sleep(400);
  await store((s, x) => s.remove('setlists', x), id); await sleep(400);
  ok('the setlist deleted elsewhere: it closes', !(await isOpen()));
  for (let i = 0; i < 4 && await page.locator('.sheet').count(); i++) { await key('Escape'); await sleep(150); }
  ok('…and the page is in reach again', await page.evaluate(() => !document.getElementById('app').inert));
  await page.click('[data-fk="sg-blk-stage-s-show1"]'); await sleep(400);
  await everywhere('show', 8);
  await key('Escape'); await sleep(300);

  /* ---------------- with nothing to show ---------------- */
  await store(s => { s.upsert('setlists', { id: 'x-none', name: 'Empty', items: [] }); s.patch('bookings', 's-show1', { setlistId: 'x-none' }); }); await sleep(300);
  ok('an empty setlist has no Stage view button', !(await acts()).some(t => /Stage/.test(t)) && (await acts()).length === 2, (await acts()).join('|'));

  /* ---------------- the licence ---------------- */
  if (process.env.TOURBOOK_LICENCE === 'on') {
    await page.evaluate(() => import('./js/kv.js').then(k => { const t = Date.now(), first = t - 40 * 864e5; localStorage.setItem('tourbook-role', 'audiophile'); localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: t, first, seen: t })); return k.kvSet('licence-days', { first, seen: t }).catch(() => {}); }));
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(500);
    for (let i = 0; i < 4 && await page.locator('.sheet').count(); i++) { await key('Escape'); await sleep(150); }
    await page.evaluate(() => import('./js/setlist.js').then(m => { m.stageView('s-clubset', {}); })); await sleep(700);
    const sheets = await page.$$eval('.sheet', e => e.map(x => x.getAttribute('aria-label') + ' ' + x.className));
    ok('a free role, its free days over: Stage view offers the licence instead', !(await isOpen()) && sheets.length === 1, `open ${await isOpen()}; ${sheets.join(' / ')}`);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
