// Show poster (js/poster.js): under a show's ⋯ More; what it says and never says; four styles in three shapes with no text
// outside the picture; the ticket code only with a link; a picture of the person's own, kept only when they say so; what was
// chosen stays with the show and never follows a copy; saved, shared; a hand-edited backup; 320 px with extra-large text.
const fs = require('fs');
const { open, ok, sleep, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Show poster"]', PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GAP5pYlcAAAAAElFTkSuQmCC', 'base64');
(async () => {
  const { browser, page, errors } = await open({ init: () => {
    // Every text drawn, with where it lands on its canvas.
    window.__out = []; window.__said = []; const P = CanvasRenderingContext2D.prototype, f = P.fillText;
    P.fillText = function (t, x, y) {
      const m = this.measureText(t), k = this.getTransform(), a = k.transformPoint({ x: x - m.actualBoundingBoxLeft, y: y - m.actualBoundingBoxAscent }), z = k.transformPoint({ x: x + m.actualBoundingBoxRight, y: y + m.actualBoundingBoxDescent });
      window.__said.push(String(t)); if (a.x < -1 || a.y < -1 || z.x > this.canvas.width + 1 || z.y > this.canvas.height + 1) window.__out.push(t);
      return f.call(this, t, x, y);
    };
  } });
  const show = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(300));
  const said = async () => { await page.evaluate(() => { window.__said = []; }); await page.locator(`${S} [data-style=type]`).click(); await sleep(250); return page.evaluate(() => window.__said.join(' | ')); };
  const poster = id => page.evaluate(i => import('./js/store.js').then(s => s.byId('bookings', i).poster), id);
  const openIt = async id => { await show(id); await moreTool(page, 'Show poster'); await page.waitForSelector(`${S} .ps-shot canvas`); await sleep(200); };
  await page.evaluate(() => import('./js/store.js').then(s => {
    s.upsert('acts', { id: 'a1', name: 'The Night Owls', color: '#2d7ff9' }); s.upsert('venues', { id: 'v1', name: 'The Lantern Rooms', address: '12 Secret Street, Harbourtown, HT1 2AB, UK', phone: '555 0100' });
    const b = x => s.upsert('bookings', { kind: 'show', status: 'confirmed', actId: 'a1', venueId: 'v1', date: '2031-03-14', doors: '19:30', ...x });
    b({ id: 'b1', deal: { type: 'guarantee', fee: 7654 }, contactName: 'Priv Promoter', notes: 'private words', runningOrder: [{ id: 'r1', act: 'Doors', time: '19:30' }, { id: 'r2', act: 'Moth & Flame', time: '20:00', length: 30 }, { id: 'r3', act: 'Paper Kites (support)', time: '20:45', length: 30 }, { id: 'r4', act: 'The Night Owls', time: '21:30', length: 60, ours: true }] });
    b({ id: 'b2', status: 'hold' }); b({ id: 'b3', kind: 'rehearsal' }); b({ id: 'b4', status: 'cancelled' });
    b({ id: 'b5', actId: 7, client: 'Q'.repeat(90), venueId: '', venueName: 'W'.repeat(120), address: {}, endDate: 'soon', doors: 9, runningOrder: 'lots', poster: { of: 'b5', style: 4, hue: 'red', pic: 3, acts: ['x'], town: {}, line: 5 }, ticketLink: 'javascript:alert(1)' });
  }));

  /* ---------------- where it is ---------------- */
  for (const [id, has] of [['b1', true], ['b3', false], ['b4', false]]) { await show(id); ok(`${id}: ${has ? 'under' : 'not under'} its More`, (await moreNames(page)).includes('Show poster') === has); }
  for (const [r, has] of [['band', true], ['scout', false]]) { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r); await show('b1'); ok(`${r}: ${has ? 'has' : 'does not have'} it`, (await moreNames(page)).includes('Show poster') === has); }
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all')));

  /* ---------------- what it says ---------------- */
  await openIt('b1');
  let t = await said();
  ok('the act, day, doors, venue, town and the other acts, the nearest to the top of the bill first', ['NIGHT', '14', 'DOORS 19:30', 'LANTERN', 'Harbourtown', '+ Paper Kites + Moth & Flame'].every(x => t.includes(x)), t);
  ok('never the fee, street, postcode, contact or notes', !/7654|7,654|Secret|HT1|Promoter|private|555/.test(t), t);
  ok('confirmed: no warning', await page.locator('.ps-warn').isHidden());
  ok('one filled button, and it saves', (await page.locator(`${S} .btn.primary`).allInnerTexts()).join() === 'Save picture');
  ok('the act’s colour comes first and is chosen, in place of one like it', await page.locator('.ps-hues button').first().evaluate(e => e.dataset.hue === '#2d7ff9' && e.getAttribute('aria-pressed') === 'true') && (await page.locator('.ps-hues button').count()) === 7);
  ok('its own walkthrough', await page.evaluate(() => import('./js/tour.js').then(m => m.sheetSteps('Show poster').length === 3)));
  ok('looking changes nothing on the booking', (await poster('b1')) === undefined);

  /* ---------------- styles and shapes ---------------- */
  const pictures = new Set();
  for (const shape of ['square', 'story', 'print']) for (const style of ['type', 'spotlight', 'record', 'playbill']) {
    await page.click(`${S} [data-shape=${shape}]`); await page.click(`${S} [data-style=${style}]`); await sleep(120);
    const g = await page.locator('.ps-shot canvas').evaluate(c => [c.width, c.height, c.toDataURL('image/jpeg', .3)]); pictures.add(g[2]);
    if (style === 'type') ok(`${shape}: its size`, g[0] === 1080 && g[1] === { square: 1080, story: 1920, print: 1527 }[shape], g.slice(0, 2).join('×'));
  }
  ok('twelve different pictures', pictures.size === 12);
  ok('Print shows for A4 only', await page.locator('#ps-print').isVisible() && (await page.click(`${S} [data-shape=square]`), await sleep(150), await page.locator('#ps-print').isHidden()));

  /* ---------------- words and the ticket code ---------------- */
  const code = () => page.locator('.ps-shot canvas').getAttribute('aria-label').then(x => /ticket code/.test(x));
  ok('no link: no code', !(await code()));
  await page.click('.ps-more > summary'); await page.fill('#ps-link', 'tickets.example.com/owls?ref=1'); await page.fill('#ps-acts', 'DJ Moon\nThe Tides'); await page.fill('#ps-line', 'Album launch'); await page.press('#ps-line', 'Tab'); await sleep(500);
  t = await said();
  ok('what is typed is drawn, with the ticket code and its site', (await code()) && ['+ DJ Moon + The Tides', 'Album launch', 'Tickets: tickets.example.com/owls'].every(x => t.includes(x)), t);
  // The code itself scans: its modules match the link's own, read back off the picture.
  ok('the code is the link’s', await page.evaluate(async () => {
    const m = await import('./js/poster.js'), mk = await (await import('./js/qr.js')).loadQR(), qr = mk(0, 'M'); qr.addData('https://tickets.example.com/owls?ref=1', 'Byte'); qr.make();
    const cv = document.querySelector('.ps-shot canvas'), c = cv.getContext('2d'), n = qr.getModuleCount(), k = Math.floor(224 / (n + 8)), off = Math.floor((224 - k * n) / 2), at = 1080 - 72 - 224;
    for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) { const p = c.getImageData(at + off + q * k + (k >> 1), at + off + r * k + (k >> 1), 1, 1).data[0]; if ((p < 128) !== qr.isDark(r, q)) return false; } return !!m;
  }));
  await page.click(`${S} [data-style=playbill]`); await page.click(`${S} [data-hue="#ffc62e"]`); await sleep(150);

  /* ---------------- a picture ---------------- */
  await page.setInputFiles('#ps-file', { name: 'band.png', mimeType: 'image/png', buffer: PNG }); await page.waitForSelector('#ps-keep');
  ok('a picture from the device is only on the poster', (await page.evaluate(() => import('./js/store.js').then(s => s.db.files.length))) === 0);
  await page.click('#ps-keep'); await page.waitForSelector('#ps-keep', { state: 'detached' });
  const kept = await page.evaluate(() => import('./js/store.js').then(s => s.db.files.map(f => [f.id, f.of, f.ownerId])));
  ok('Keep with this show puts it with the show’s files', kept.length === 1 && kept[0][1] === 'booking' && kept[0][2] === 'b1' && (await poster('b1')).pic === kept[0][0], JSON.stringify(kept));
  await page.setInputFiles('#ps-file', { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('nope') }); await sleep(300);
  ok('a broken picture is refused in words', /couldn’t be opened/.test((await page.locator('.toast').allInnerTexts()).join()));

  /* ---------------- save, and next time ---------------- */
  await page.click(`${S} [data-shape=print]`); await sleep(150);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ps-save')]), png = fs.readFileSync(await dl.path());
  ok('Save picture: a PNG, A4 at twice the size', png.subarray(1, 4).toString() === 'PNG' && png.readUInt32BE(16) === 2160 && png.readUInt32BE(20) === 3054 && /^The Night Owls .*poster\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.keyboard.press('Escape'); await openIt('b1');
  ok('the look, words and picture are there next time', await page.evaluate(() => document.querySelector('.ps-styles .on').dataset.style === 'playbill' && document.querySelector('.ps-hues [aria-pressed=true]').dataset.hue === '#ffc62e' && document.querySelector('#ps-line').value === 'Album launch') && !!(await page.locator('#ps-none').count()));
  await page.keyboard.press('Escape');
  ok('the ticket link is the show’s own (booking.ticketLink)', (await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 'b1').ticketLink))) === 'https://tickets.example.com/owls?ref=1');
  const copy = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/pages/bookings.js')]).then(([s, m]) => s.upsert('bookings', m.copyOf(s.byId('bookings', 'b1'), '2031-04-01')).id));
  await openIt(copy); ok('a copy on another date starts afresh', (await page.locator('#ps-line').inputValue()) === '' && (await page.locator('.ps-styles .on').getAttribute('data-style')) === 'type'); await page.keyboard.press('Escape');
  const towns = await page.evaluate(() => import('./js/poster.js').then(m => ['1 High St, Leeds LS1 4AB', '5 Main St, Nashville, TN 37203, USA', '9 Dock Road\nHull', '4 Only Street', '', null].map(m.townOf)));
  ok('the town out of an address, never the street', JSON.stringify(towns) === JSON.stringify(['Leeds', 'Nashville, TN', 'Hull', '', '', '']), JSON.stringify(towns));

  /* ---------------- not confirmed; a hand-edited backup ---------------- */
  await openIt('b2'); ok('on hold: it says so', (await page.locator('.ps-warn').innerText()) === 'This show isn’t confirmed yet.');
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 'b2', { status: 'confirmed' }))); await sleep(200); ok('confirmed meanwhile: the warning goes', await page.locator('.ps-warn').isHidden());
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'b2'))); await sleep(200); ok('deleted meanwhile: it closes', !(await page.locator(S).count()));
  await page.evaluate(() => import('./js/poster.js').then(m => m.openPoster({ id: 'b5' }))); await page.waitForSelector(`${S} .ps-shot canvas`); for (const shape of ['story', 'print', 'square']) { await page.click(`${S} [data-shape=${shape}]`); await sleep(120); for (const st of ['spotlight', 'record', 'playbill', 'type']) { await page.click(`${S} [data-style=${st}]`); await sleep(100); } }
  ok('a broken record and names with no spaces still make a poster', (await page.locator('.ps-shot canvas').count()) === 1 && !(await code()));
  ok('no text ever left the picture', (await page.evaluate(() => window.__out)).length === 0, (await page.evaluate(() => window.__out)).slice(0, 3).join('|'));
  await page.keyboard.press('Escape');

  /* ---------------- a phone ---------------- */
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__shared = d.files[0].type; }; const mm = window.matchMedia.bind(window); window.matchMedia = q => (/coarse/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q)); document.documentElement.dataset.text = 'xlarge'; });
  await page.setViewportSize({ width: 320, height: 720 }); await openIt('b1');
  ok('a phone: Share is the main button, Save picture beside it', (await page.locator(`${S} .btn.primary`).innerText()) === 'Share' && await page.locator('#ps-save').isVisible());
  await page.click('#ps-share'); await page.waitForFunction(() => window.__shared === 'image/png'); ok('it shares a picture', true);
  await page.click('.ps-more > summary');
  ok('320 px, Extra large: nothing off the side', await page.locator(`${S} .sheet-body`).evaluate(e => e.scrollWidth <= e.clientWidth + 1));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
