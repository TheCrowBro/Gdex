// Rooming list (js/rooming.js): Rooms on a hotel's row, who has no room yet, rooms and who is in each, someone in two rooms
// the same night, the row's closed line, the text and the print for the hotel (names and room types only), a hotel deleted
// with its rooms, broken data, 320 px with extra-large text, the read-only licence, and no errors in the console.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';

(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const show = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(400));
  const openBox = () => page.evaluate(() => { const d = document.getElementById('blk-travel'); if (!d.open) d.querySelector('summary').click(); }).then(() => sleep(250));
  const rec = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', 's-show1')))));
  const set = v => page.evaluate(x => import('./js/store.js').then(s => s.patch('bookings', 's-show1', x)), v).then(() => sleep(300));
  const box = page.locator('#blk-travel .blk-body'), S = () => topSheet(page);
  const line = n => box.locator('.tv-rooms').nth(n).innerText();
  const answer = () => S().locator('.aw-answer').innerText();
  const save = () => S().locator('button[type=submit]').click().then(() => sleep(300));
  const tick = name => S().locator('.checks label', { hasText: name }).locator('input').click();
  const closeTop = () => page.keyboard.press('Escape').then(() => sleep(200));
  const day = (await rec()).date;
  const D = n => page.evaluate(([d, k]) => import('./js/bookings-kit.js').then(m => m.addDays(d, k)), [day, n]);
  const [d1, d2] = [await D(1), await D(2)];
  const names = await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 's-show1').people.map(i => s.byId('people', i).name)));
  const [A, B, C] = names;

  await set({ travel: [], stay: [] }); await show('s-show1'); await openBox();
  ok('no hotel: nothing about rooms', (await box.locator('.tv-rooms').count()) === 0);
  await set({ stay: [{ id: 'h1', name: 'Seaview Inn', checkIn: day, checkOut: d2, ref: 'SEA-9', notes: 'Deposit $60' }, { id: 'h2', name: 'Pier Hotel', checkIn: d1, checkOut: d2 }] });
  ok('a hotel’s row has Rooms, and says no more while there are none', (await box.locator('.tv-rooms').count()) === 2 && (await line(0)) === 'Rooms', await line(0));

  /* ---------------- empty, then a room ---------------- */
  await box.locator('.tv-rooms').first().click(); await sleep(300);
  ok('empty: one sentence and one button', (await S().locator('.empty p').count()) === 1 && (await S().locator('.btn.primary').innerText()) === '+ Room' && (await S().locator('.more-btn').count()) === 0);
  await S().locator('#rm-add').click(); await sleep(300);
  const seen = await S().evaluate(el => [...el.querySelectorAll('.field')].filter(f => f.offsetParent && !f.closest('details:not([open])')).map(f => f.querySelector('label').textContent));
  ok('the form asks for the type and who is in it; the rest is folded', seen.join('|') === 'Type|Who’s in it', seen.join('|'));
  ok('…everyone on the booking is there to tick, not in a room yet', (await S().locator('.checks input').count()) === names.length && /not in a room yet/i.test(await S().locator('.checks').innerText()));
  await tick(A); await tick(B);
  await S().locator('details.twirl > summary').click(); await sleep(150);
  await S().locator('[data-key=name]').fill('204'); await S().locator('[data-key=note]').fill('Quiet side, $90');
  await save();
  const r = (await rec()).rooms;
  ok('it is kept on the booking in its shape', r.length === 1 && r[0].id && r[0].stayId === 'h1' && r[0].type === 'twin' && r[0].people.length === 2 && r[0].name === '204' && r[0].note === 'Quiet side, $90', JSON.stringify(r));
  ok('the answer first: who has no room yet', (await answer()) === `Not in a room yet: ${names.slice(2).join(', ')}`, await answer());
  const row = S().locator('.rm-row').first();
  ok('its row: who, the type and the room', (await row.innerText()).includes(`${A}, ${B}`) && /Twin · 204/.test(await row.innerText()), await row.innerText());

  /* ---------------- everyone in ---------------- */
  await S().locator('#rm-add').click(); await sleep(300);
  ok('someone in a room is said in the form', /in a room already/i.test(await S().locator('.checks').innerText()) && /Twin 204/.test(await S().locator('.checks label', { hasText: A }).innerText()));
  await S().locator('[data-key=type]').selectOption('other'); for (const n of names.slice(2, -1)) await tick(n);
  ok('type Other opens the fold, to name the room', await S().locator('[data-key=name]').isVisible()); await S().locator('[data-key=name]').fill('Family suite'); await save();
  await closeTop();
  ok('the row’s closed line: rooms and who is without', (await line(0)) === '2 rooms · 1 person without', await line(0));
  await box.locator('.tv-rooms').first().click(); await sleep(300);
  await S().locator('#rm-add').click(); await sleep(300); await S().locator('[data-key=type]').selectOption('single'); await tick(names[names.length - 1]); await save();
  ok('everyone in: it says so', (await answer()) === 'Everyone has a room.' && (await S().locator('.warn').count()) === 0, await answer());

  /* ---------------- for the hotel ---------------- */
  ok('More: Copy as text and Print', (await moreNames(page, '.sheet')).join('|') === 'Copy as text|Print');
  await moreTool(page, 'Copy as text', '.sheet'); await sleep(200);
  const T = await page.evaluate(() => navigator.clipboard.readText());
  ok('the text: the hotel, the nights, each room’s type and names', /^Rooming list\n/.test(T) && T.includes('Seaview Inn') && T.includes(`Twin: ${A}, ${B}`) && T.includes(`Single: ${names[names.length - 1]}`) && T.includes('Family suite: ' + C), T);
  ok('…no price, note, room number or reference', !/\$|Quiet|204|SEA-9|Deposit/.test(T), T);
  await page.evaluate(() => { window.print = () => { window.__p = document.getElementById('print-root').innerText || document.getElementById('print-root').textContent; }; });
  await moreTool(page, 'Print', '.sheet'); await sleep(300);
  const P = await page.evaluate(() => { dispatchEvent(new Event('afterprint')); return window.__p; });
  ok('the print has the same', P.includes('Seaview Inn') && P.includes(`${A}, ${B}`) && !/\$|Quiet|204|SEA-9|Deposit/.test(P), P);
  await closeTop();

  /* ---------------- two rooms the same night ---------------- */
  await box.locator('.tv-rooms').nth(1).click(); await sleep(300);
  ok('another hotel for one of the same nights: nobody is without', (await S().locator('.empty').count()) === 1);
  await S().locator('#rm-add').click(); await sleep(300); await S().locator('[data-key=type]').selectOption('double'); await tick(A); await save();
  ok('someone in two rooms the same night is warned', /in two rooms the same night/.test(await S().locator('.warn').innerText()) && (await S().locator('.warn').innerText()).includes(A) && /Seaview Inn/.test(await S().locator('.warn').innerText()), await S().locator('.warn').innerText());
  await closeTop();
  ok('…and on both hotels’ rows', /1 in two rooms/.test(await line(0)) && /1 in two rooms/.test(await line(1)), `${await line(0)} / ${await line(1)}`);
  await set({ stay: (await rec()).stay.map(s => ({ ...s, ...(s.id === 'h1' ? { checkOut: d1 } : {}) })) });
  ok('one after the other: no warning', !/two/.test(await line(0)) && !/two/.test(await line(1)), `${await line(0)} / ${await line(1)}`);
  ok('…and the second hotel counts who has no room there', (await line(1)) === `1 room · ${names.length - 1} people without`, await line(1));

  /* ---------------- change, delete ---------------- */
  await box.locator('.tv-rooms').first().click(); await sleep(300);
  await S().locator('.rm-row .pt-open').last().click(); await sleep(300);
  await S().locator('.btn.danger').click(); await sleep(300);
  ok('a room deleted: its person is without again', (await answer()) === `Not in a room yet: ${names[names.length - 1]}` && (await rec()).rooms.length === 3, await answer());
  await closeTop();
  await box.locator('.tv-main').nth(1).click(); await sleep(300); await S().locator('.btn.danger').click(); await sleep(300);
  ok('a hotel deleted takes its rooms', await rec().then(b => b.stay.length === 1 && b.rooms.length === 2 && b.rooms.every(x => x.stayId === 'h1')));

  /* ---------------- broken data ---------------- */
  await set({ stay: [{ name: 'No id' }, { id: 'h9', name: 'Odd', checkIn: 'soon', checkOut: '9999-12-31' }], rooms: ['x', null, { stayId: 'row-0', type: 'igloo', people: 'nobody' }, { id: 7, stayId: 'row-0', people: ['ghost', { a: 1 }], name: { b: 2 } }] });
  ok('odd entries from a backup do not break the row', /^2 rooms/.test(await line(0)) && (await line(1)) === 'Rooms', `${await line(0)} / ${await line(1)}`);
  await box.locator('.tv-rooms').first().click(); await sleep(300);
  ok('…nor the sheet', (await S().locator('.rm-row').count()) === 2 && !/undefined|NaN|\[object/.test(await S().innerText()), await S().innerText());
  await S().locator('.rm-row .pt-open').first().click(); await sleep(300); await tick(A); await save();
  ok('…and one without an id can be changed', await rec().then(b => b.rooms.length === 2 && b.rooms[0].people.length === 1 && b.stay[0].id === 'row-0'), JSON.stringify((await rec()).rooms));
  await closeTop();
  await set({ rooms: { a: 1 }, stay: [{ id: 'h1', name: 'Hotel Am Schlesischen Tor', checkIn: day, checkOut: d1 }] });
  ok('rooms that are no list are none', (await line(0)) === 'Rooms');

  /* ---------------- 320 px, extra large ---------------- */
  const ids = (await rec()).people;
  await set({ rooms: [...Array(11)].map((_, i) => ({ id: 'r' + i, stayId: 'h1', type: 'double', name: 'Room ' + i, people: i < 2 ? [ids[0]] : [] })) });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await show('s-show1'); await openBox();
  ok('320 px: the row fits', await page.evaluate(() => { const b = document.querySelector('.tv-rooms').getBoundingClientRect(); return document.documentElement.scrollWidth <= 320 && b.right <= 320 && b.height >= 40; }));
  await box.locator('.tv-rooms').first().click(); await sleep(300);
  ok('…and the sheet', await S().evaluate(el => { const b = el.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth && el.getBoundingClientRect().right <= 320; }));
  ok('a long list is cut, with Show all', (await S().locator('.rm-row').count()) === 8 && (await S().locator('#rm-all').innerText()) === 'Show all (11)');
  await S().locator('#rm-all').click(); await sleep(150);
  ok('…which shows them', (await S().locator('.rm-row').count()) === 11);

  if (LEG === 'on') {
    await page.evaluate(() => import('./js/store.js').then(s => { window.__b = JSON.stringify(s.byId('bookings', 's-show1').rooms); s.setGate(() => false); }));
    await S().locator('#rm-add').click(); await sleep(300); await save();
    ok('read-only: nothing is added', await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify(s.byId('bookings', 's-show1').rooms) === window.__b)));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
