// Travel & hotels (item 03): the box on every booking. How it reads when closed (nothing, the next journey, hotels, the
// older accommodation line), adding, changing and deleting a journey and a hotel, the forms' five fields in view with the
// rest folded, one tap to copy a reference, the map link, broken data from a backup, the day sheet's part (references only
// when ticked, never the notes, a sheet sent before stays "sent"), the link and the text, who has the box, 320 px with
// extra-large text, the read-only licence, and no errors in the console.
const { open, ok, sleep, topSheet } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  await page.evaluate(() => { try { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); } catch (e) { /* not there */ } });
  const show = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(400));
  const openBox = () => page.evaluate(() => { const d = document.getElementById('blk-travel'); if (!d.open) d.querySelector('summary').click(); }).then(() => sleep(250));
  const rec = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i)))), id);
  const set = (id, v) => page.evaluate(([i, x]) => import('./js/store.js').then(s => s.patch('bookings', i, x)), [id, v]).then(() => sleep(300));
  const sum = () => page.evaluate(() => (document.querySelector('#blk-travel .blk-sum') || {}).textContent || '');
  const box = page.locator('#blk-travel .blk-body');
  const inView = () => topSheet(page).evaluate(el => [...el.querySelectorAll('.field')].filter(f => f.offsetParent && !f.closest('details:not([open])')).map(f => f.querySelector('label').textContent.replace(' *', '')));
  const save = () => topSheet(page).locator('button[type=submit]').click().then(() => sleep(350));
  const fill = (k, v) => topSheet(page).locator(`[data-key="${k}"]`).fill(v);
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/i03-${n}.png` }); };
  const day = await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 's-show1').date));
  const next = await page.evaluate(d => import('./js/bookings-kit.js').then(m => m.addDays(d, 1)), day);

  /* ---------------- closed and empty ---------------- */
  await show('s-show1');
  ok('a show has the box, closed, in The day', (await page.locator('#blk-travel:not([open])').count()) === 1 && await page.evaluate(() => import('./js/blocks/index.js').then(m => m.BLOCKS.find(x => x.id === 'travel').group === 'day')));
  ok('the older accommodation words count: the box does not say nothing is booked', (await sum()) === 'Accommodation noted', await sum());
  await openBox();
  ok('…and it shows them as a line, with + Travel and + Hotel', /Seaview Inn, 2 rooms/.test(await box.innerText()) && (await box.locator('.actions .btn').allInnerTexts()).join('|') === '+ Travel|+ Hotel', await box.innerText());
  await set('s-show1', { accommodation: '' });
  ok('nothing yet: the closed line says so, and one sentence says what it is for', (await sum()) === 'Nothing booked yet' && (await box.locator('p').count()) === 1 && (await box.locator('.tv-row').count()) === 0, await sum());

  /* ---------------- a journey ---------------- */
  await page.click('#tv-add-travel'); await sleep(300);
  ok('+ Travel asks five things first: how, from, to, day, leaves', (await inView()).join('|') === 'How|From|To|Day|Leaves', (await inView()).join('|'));
  const pre = await topSheet(page).evaluate(el => ['kind', 'from', 'to', 'date', 'depart'].map(k => el.querySelector(`[data-key=${k}]`).value));
  ok('…with a van, the show’s venue and its day filled in', pre[0] === 'van' && pre[1] === '' && pre[2] === 'The Lantern Rooms' && pre[3] === day, pre.join('|'));
  await shot('form');
  await fill('from', 'Home <b>base</b>'); await fill('depart', '09:00');
  await topSheet(page).locator('details.twirl > summary').click(); await sleep(150);
  await fill('arrive', '13:30'); await fill('ref', 'VAN 77'); await fill('notes', 'Paid $120, Leo drives');
  await save();
  const j = (await rec('s-show1')).travel;
  ok('it is kept on the booking in its shape', j.length === 1 && !!j[0].id && j[0].kind === 'van' && j[0].to === 'The Lantern Rooms' && j[0].date === day && j[0].depart === '09:00' && j[0].arrive === '13:30' && j[0].ref === 'VAN 77', JSON.stringify(j));
  ok('the closed line: Van 09:00', (await sum()) === 'Van 09:00', await sum());
  const row = box.locator('.tv-row').first();
  ok('its row: from → to as typed, times and the reference', /Home <b>base<\/b> → The Lantern Rooms/.test(await row.innerText()) && /09:00–13:30/.test(await row.innerText()) && /VAN 77/.test(await row.innerText()), await row.innerText());
  await row.locator('.tv-copy').click(); await sleep(150);
  ok('one tap copies the reference', (await page.evaluate(() => navigator.clipboard.readText())) === 'VAN 77' && (await page.locator('.sheet').count()) === 0);
  await page.click('#tv-add-travel'); await sleep(300);
  ok('the next journey starts where the last one ended', (await topSheet(page).locator('[data-key=from]').inputValue()) === 'The Lantern Rooms' && (await topSheet(page).locator('[data-key=to]').inputValue()) === '');
  await topSheet(page).locator('[data-key=kind]').selectOption('train'); await fill('to', 'Home'); await fill('date', next); await fill('depart', '');
  await save();
  ok('two journeys: the first one, and how many more', (await sum()) === 'Van 09:00 + 1 more', await sum());

  /* ---------------- a hotel ---------------- */
  await page.click('#tv-add-stay'); await sleep(300);
  ok('+ Hotel asks five things first', (await inView()).join('|') === 'Name|Address|Check in|Check out|Reference', (await inView()).join('|'));
  ok('…for the night of the show', (await topSheet(page).locator('[data-key=checkIn]').inputValue()) === day && (await topSheet(page).locator('[data-key=checkOut]').inputValue()) === next);
  await fill('name', 'Seaview Inn'); await fill('address', '4 Pier Road, Harbourtown'); await fill('ref', 'SEA-9');
  await fill('checkOut', day.slice(0, 4) - 1 + day.slice(4)); await topSheet(page).locator('button[type=submit]').click(); await sleep(250);
  ok('a check-out before the check-in is not saved', (await page.locator('.sheet').count()) === 1 && !(await rec('s-show1')).stay);
  await fill('checkOut', next);
  await topSheet(page).locator('details.twirl > summary').click(); await sleep(150);
  await fill('phone', '+1 555 0199'); await fill('rooms', '2 twins'); await fill('notes', 'Deposit $60');
  await save();
  ok('the closed line: Van 09:00 + 1 more · 1 hotel', (await sum()) === 'Van 09:00 + 1 more · 1 hotel', await sum());
  const hotel = box.locator('.tv-row').last();
  ok('the hotel comes after the journeys; its address opens the map', /Seaview Inn/.test(await hotel.innerText()) && /^https:\/\/www\.google\.com\/maps\/.*4%20Pier/.test(await hotel.locator('a').first().getAttribute('href')), await hotel.innerText());
  await shot('box');
  await hotel.locator('.tv-main').click(); await sleep(300);
  ok('a tap opens it, the folded fields said in the fold’s own line', (await inView()).length === 5 && /2 twins/.test(await topSheet(page).locator('details.twirl .twirl-sub').innerText()));
  await fill('name', 'Seaview Hotel'); await save();
  ok('…and a change is kept, with nothing else lost', await rec('s-show1').then(b => b.stay.length === 1 && b.stay[0].name === 'Seaview Hotel' && b.stay[0].rooms === '2 twins' && b.stay[0].notes === 'Deposit $60'));

  /* ---------------- the day sheet ---------------- */
  const text = inc => page.evaluate(i => Promise.all([import('./js/store.js'), import('./js/daysheet.js')]).then(([s, d]) => d.daySheetText(s.byId('bookings', 's-show1'), i || d.choices())), inc);
  const T = await text();
  ok('the text for the band has the journeys and the hotel', /TRAVEL & HOTELS\nVan: Home <b>base<\/b> → The Lantern Rooms, 09:00–13:30\nTrain: The Lantern Rooms → Home, /.test(T) && /Hotel: Seaview Hotel, 4 Pier Road, Harbourtown, .*2 twins, \+1 555 0199/.test(T), (T.match(/TRAVEL[\s\S]*?\n\n/) || [T])[0]);
  ok('…no reference and no notes (nor a price typed in them)', !/VAN 77|SEA-9|Leo drives|\$\s?120|\$\s?60|Deposit/.test(T));
  await page.evaluate(() => import('./js/daysheet.js').then(d => d.openDaySheet('s-show1'))); await sleep(500);
  const sh = topSheet(page), part = sh.locator('.ds-travel');
  ok('the sheet has Travel & hotels after the venue', (await part.locator('h4').innerText()).toLowerCase() === 'travel & hotels' && await part.evaluate(e => e.previousElementSibling.classList.contains('ds-place')) && !/VAN 77/.test(await part.innerText()), await part.innerText());
  ok('…the hotel’s address opens the map and its phone rings', (await part.locator('a[href^="https://www.google.com/maps/"]').count()) === 1 && (await part.locator('a[href^="tel:"]').count()) === 1);
  await sh.locator('.ds-parts > summary').click(); await sleep(150);
  const tick = sh.locator('input[aria-label="Travel & hotel references"]');
  ok('What goes on it: references, not ticked', (await tick.count()) === 1 && !(await tick.isChecked()));
  await tick.check(); await sleep(400);
  ok('ticked, the references are on it, and it is remembered', /VAN 77/.test(await part.innerText()) && /SEA-9/.test(await part.innerText()) && await page.evaluate(() => JSON.parse(localStorage.getItem('tourbook-daysheet')).travelRefs === true));
  if (SHOTS) { await part.scrollIntoViewIfNeeded(); await shot('daysheet'); }
  const back = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/daysheet.js'), import('./js/link-pack.js'), import('./js/daysheet-doc.js')]).then(async ([s, d, l, x]) => {
    const b = s.byId('bookings', 's-show1'), url = await d.daySheetLink(b), got = x.cleanDaySheet(x.fromLink(await l.unpack(url.split('#')[1])));
    return { same: JSON.stringify(got) === JSON.stringify({ ...d.daySheetData(b), made: got.made }), n: got.travel.length + got.stays.length, url };
  }));
  ok('the link carries the same', back.same && back.n === 3, JSON.stringify(back.same));
  await tick.uncheck(); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(200);
  const old = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/daysheet.js')]).then(([s, d]) => Object.keys(d.daySheetData(s.byId('bookings', 's-reh')))));
  ok('a booking without any has nothing new on its sheet, so one sent before still reads as sent', !old.includes('travel') && !old.includes('stays'), old.join());
  await page.evaluate(() => import('./js/daysheet.js').then(d => d.openDaySheet('s-reh'))); await sleep(400);
  ok('…and no tick about references', (await topSheet(page).locator('.ds-parts input').count()) === 2);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- delete ---------------- */
  await box.locator('.tv-main').nth(1).click(); await sleep(300);
  await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('deleting a journey leaves the other', await rec('s-show1').then(b => b.travel.length === 1 && b.travel[0].ref === 'VAN 77') && (await sum()) === 'Van 09:00 · 1 hotel', await sum());

  /* ---------------- broken data ---------------- */
  await set('s-show1', { travel: ['x', null, { kind: 'rocket', from: 7, date: 'soon', depart: '99:00' }, { id: 'ok', kind: 'flight', depart: '07:15', date: '2026-02-30' }], stay: { name: 'not a list' }, accommodation: { a: 1 } });
  ok('odd entries from a backup do not break the page', (await box.locator('.tv-row').count()) === 2 && !/could not be shown|undefined|Invalid|NaN|\[object/.test(await box.innerText()), await box.innerText());
  ok('…nor the day sheet', !/undefined|Invalid|NaN|\[object/.test(await text()));
  await box.locator('.tv-row', { hasText: 'From 7' }).locator('.tv-main').click(); await sleep(300); await fill('to', 'The Moon'); await save();
  ok('…and one without an id can be changed', await rec('s-show1').then(b => b.travel.some(t => t.to === 'The Moon' && t.id) && b.travel.length === 2));

  /* ---------------- who has it ---------------- */
  const who = await page.evaluate(() => Promise.all([import('./js/roles.js'), import('./js/blocks/index.js')]).then(([r, b]) => {
    const has = k => b.blocksFor(k).some(x => x.id === 'travel'), out = {};
    for (const id of ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile']) { r.setRole(id); out[id] = ['show', 'session', 'rehearsal', 'other'].map(has).join(); }
    r.setRole('all'); return out;
  }));
  ok('on every kind of booking for the working roles; under More boxes for a scout and an Audiophile', ['all', 'producer', 'manager', 'band', 'solo'].every(r => who[r] === 'true,true,true,true') && ['scout', 'audiophile'].every(r => who[r] === 'false,false,false,false'), JSON.stringify(who));

  /* ---------------- 320 px, extra large, dark ---------------- */
  await set('s-show1', { travel: [{ id: 'a', kind: 'flight', from: 'London Heathrow', to: 'Berlin Brandenburg', date: day, depart: '07:15', arrive: '10:05', ref: 'X7KQ2P' }], stay: [{ id: 'b', name: 'Hotel Am Schlesischen Tor', address: 'Köpenicker Straße 174, 10997 Berlin', checkIn: day, checkOut: next, ref: '4417203998', phone: '+49 30 555 0100', rooms: '3 doubles' }] });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark', text: 'xlarge' })));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await show('s-show1'); await openBox();
  if (SHOTS) { await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { document.documentElement.scrollIntoView(); document.getElementById('blk-travel').scrollIntoView(); }); await sleep(300); await shot('dark'); await page.setViewportSize({ width: 320, height: 800 }); }
  await page.evaluate(() => document.getElementById('blk-travel').scrollIntoView()); await sleep(200);
  const w = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, small: [...document.querySelectorAll('#blk-travel .blk-body button')].filter(b => b.getBoundingClientRect().height < 40).length, size: getComputedStyle(document.documentElement).fontSize }));
  ok('320 px, extra-large text: no sideways scroll, buttons big enough', w.page <= 320 && w.small === 0, JSON.stringify(w));
  await shot('320');

  /* ---------------- the licence: to look at, not to change ---------------- */
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/store.js').then(s => { window.__b = JSON.stringify(s.byId('bookings', 's-show1').travel); s.setGate(() => false); }));
    await page.click('#tv-add-travel'); await sleep(300);
    if (await page.locator('.sheet button[type=submit]').count()) { await topSheet(page).locator('button[type=submit]').click(); await sleep(200); }
    ok('read-only: nothing is added', await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify(s.byId('bookings', 's-show1').travel) === window.__b)));
  }

  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
