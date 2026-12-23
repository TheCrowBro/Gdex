// Sunset time (item 14, js/sun.js): the sums against published times (PyEphem's, which agree with the almanacs, within
// two minutes) with the midnight sun and the polar night, the line on a booking outdoors and nowhere else, whose clock it
// is on, the venue form's tick, the booking form's own answer, the day sheet (its line, link, text and "sent"), broken
// data, 320 px with extra-large text, the read-only licence, and no errors in the console.
const { open, ok, sleep, topSheet } = require('../helpers.cjs');
const SHOTS = process.env.SHOTS || '';
// place, lat, lon, day, sunrise, sunset, golden hour (UTC; '' = none)
const TIMES = [
  ['London', 51.5074, -0.1278, '2026-06-21', '2026-06-21T03:43', '2026-06-21T20:22', '2026-06-21T19:27'],
  ['London', 51.5074, -0.1278, '2026-12-21', '2026-12-21T08:04', '2026-12-21T15:53', '2026-12-21T14:52'],
  ['Sydney', -33.8688, 151.2093, '2026-06-21', '2026-06-20T21:00', '2026-06-21T06:54', '2026-06-21T06:16'],
  ['Sydney', -33.8688, 151.2093, '2026-12-21', '2026-12-20T18:41', '2026-12-21T09:05', '2026-12-21T08:29'],
  ['Los Angeles', 34.0522, -118.2437, '2026-06-21', '2026-06-21T12:42', '2026-06-22T03:08', '2026-06-22T02:31'],
  ['Los Angeles', 34.0522, -118.2437, '2026-09-05', '2026-09-05T13:29', '2026-09-06T02:13', '2026-09-06T01:40'],
  ['Reykjavik', 64.1466, -21.9426, '2026-06-21', '2026-06-21T02:55', '2026-06-22T00:04', '2026-06-21T22:07'],
  ['Reykjavik', 64.1466, -21.9426, '2026-12-21', '2026-12-21T11:22', '2026-12-21T15:29', ''],
  ['Tromsø, midnight sun', 69.6492, 18.9553, '2026-06-21', '', '', '2026-06-21T20:35'],
  ['Tromsø, polar night', 69.6492, 18.9553, '2026-12-21', '', '', ''],
  ['Quito', -0.18, -78.47, '2026-09-05', '2026-09-05T11:09', '2026-09-05T23:16', '2026-09-05T22:48'],
  ['Auckland', -36.85, 174.76, '2026-06-21', '2026-06-20T19:34', '2026-06-21T05:12', '2026-06-21T04:31'],
];

(async () => {
  const { browser, ctx, page, errors } = await open({ sample: true });
  const cdp = await ctx.newCDPSession(page);
  const zone = tz => cdp.send('Emulation.setTimezoneOverride', { timezoneId: tz });
  await zone('Europe/London');
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/b14-${n}.png` }); };

  /* ---------------- the sums ---------------- */
  for (const [name, lat, lon, date, ...want] of TIMES) {
    const got = await page.evaluate(([d, la, lo]) => import('./js/sun.js').then(m => [m.sunrise, m.sunset, m.goldenHour].map(f => { const x = f(d, la, lo); return x ? x.toISOString().slice(0, 16) : ''; })), [date, lat, lon]);
    ok(`${name} ${date}: sunrise, sunset and golden hour within two minutes`, got.every((g, i) => (want[i] ? g && Math.abs(new Date(g + 'Z') - new Date(want[i] + 'Z')) <= 120000 : g === '')), got.join(' '));
  }

  /* ---------------- on a booking ---------------- */
  const YEAR = new Date().getFullYear() + 1, DAY = `${YEAR}-09-05`;
  const patch = (list, id, v) => page.evaluate(([l, i, x]) => import('./js/store.js').then(s => s.patch(l, i, x)), [list, id, v]).then(() => sleep(250));
  const rec = (list, id) => page.evaluate(([l, i]) => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId(l, i)))), [list, id]);
  const show = () => page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))).then(() => sleep(350));
  const line = () => page.evaluate(() => [...document.querySelectorAll('.bk-hero .bk-sun')].map(e => e.textContent.replace('🌅 ', '')).join('|'));
  const sun = (geo, address = '', date = DAY) => page.evaluate(([g, a, d]) => import('./js/sun.js').then(m => import('./js/store.js').then(s => { const v = s.byId('venues', 's-lantern'), k = { geo: v.geo, address: v.address, outdoor: v.outdoor }; Object.assign(v, { geo: g, address: a, outdoor: true }); const r = m.sunOf({ venueId: v.id, date: d }); Object.assign(v, k); return r; })), [geo, address, date]);
  const sig = () => page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/daysheet.js')]).then(([s, d]) => [d.sigOf(s.byId('bookings', 's-show1')), d.daySheetData(s.byId('bookings', 's-show1'))]));
  await patch('bookings', 's-show1', { date: DAY, endDate: '', status: 'confirmed' });
  await show();
  ok('indoors: no line on the booking', (await line()) === '');
  const [plain, data0] = await sig();
  ok('…and no key on the day sheet, so a sheet sent before stays as sent', !('sun' in data0) && plain === await page.evaluate(d => { const s = JSON.stringify({ ...d, made: 0 }); let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193); } return (x >>> 0).toString(36); }, await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/daysheet.js')]).then(([s, d]) => d.daySheetData(s.byId('bookings', 's-show1'), { guestNames: true, notes: true, travelRefs: true })))));

  /* ---------------- the venue's tick ---------------- */
  const editVenue = () => page.evaluate(() => import('./js/store.js').then(s => import('./js/pages/venues.js').then(m => m.editVenue(s.byId('venues', 's-lantern'))))).then(() => sleep(300));
  await editVenue();
  const fold = topSheet(page).locator('details.twirl').last();
  ok('the venue’s form: Outdoors, under a closed More details', (await fold.getAttribute('open')) === null && /More details\s+Indoors or outdoors/.test(await fold.innerText()));
  await fold.locator('summary').click(); await sleep(100);
  await fold.locator('[data-key=outdoor]').check(); await fold.scrollIntoViewIfNeeded(); await shot('venue-form');
  await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  ok('it is kept as venue.outdoor, with nothing else lost', await rec('venues', 's-lantern').then(v => v.outdoor === true && v.capacity === 350 && v.geo.lat === 51.5072));
  const words = await line(), m = /^Sunset (\d\d):(\d\d) · golden hour from (\d\d):(\d\d)$/.exec(words);
  ok('the booking there: one quiet line, on the venue’s clock', !!m && Math.abs(m[1] * 60 + +m[2] - (19 * 60 + 38)) <= 2 && Math.abs(m[3] * 60 + +m[4] - (18 * 60 + 54)) <= 2, words);
  await page.evaluate(() => scrollTo(0, 0)); await shot('light');

  /* ---------------- the booking's own answer ---------------- */
  const setOut = async v => {
    await page.evaluate(() => import('./js/store.js').then(s => import('./js/pages/bookings.js').then(b => b.editBooking(s.byId('bookings', 's-show1'))))); await sleep(300);
    const f = topSheet(page).locator('details.twirl').last(), was = await f.locator('.twirl-sub').innerText(), closed = !(await f.evaluate(e => e.open));
    await f.locator('summary').click(); await f.locator('[data-key=outdoor]').selectOption(v); await f.scrollIntoViewIfNeeded(); if (v === 'no') await shot('booking-form');
    await topSheet(page).locator('button[type=submit]').click(); await sleep(400); return { was, closed };
  };
  const a = await setOut('no');
  ok('the booking’s form: Indoors under a closed More details takes the line away', a.closed && (await rec('bookings', 's-show1')).outdoor === false && (await line()) === '', a.was);
  const b = await setOut('');
  ok('…its fold says so, and Same as the venue leaves nothing stored', b.was === 'Indoors' && !('outdoor' in await rec('bookings', 's-show1')) && (await line()) === words, b.was);
  await patch('venues', 's-lantern', { outdoor: undefined }); await setOut('yes');
  ok('Outdoors on the booking alone is enough', (await rec('bookings', 's-show1')).outdoor === true && (await line()) === words);
  await patch('bookings', 's-show1', { status: 'cancelled' }); ok('a cancelled booking has no line', (await line()) === '');
  await patch('bookings', 's-show1', { status: 'confirmed', date: `${YEAR - 2}-09-05` }); ok('nor has one that is over', (await line()) === '');
  await patch('bookings', 's-show1', { date: DAY });

  /* ---------------- whose clock ---------------- */
  const LA = { lat: 34.0522, lon: -118.2437 };
  ok('Paris from London is an hour out: your time', (await sun({ lat: 48.8566, lon: 2.3522 }, '12 Rue X, 75011 Paris')).yours === true);
  await zone('America/New_York'); await show();
  ok('London from New York: the line says your time', /^Sunset 14:3\d · golden hour from 13:5\d \(your time\)$/.test(await line()), await line());
  ok('…and it is left off the day sheet, whose readers are at the venue', !('sun' in (await sig())[1]));
  ok('Los Angeles and Chicago from New York: your time; Atlanta and Detroit: its own', (await sun(LA)).yours && (await sun({ lat: 41.88, lon: -87.63 })).yours && !(await sun({ lat: 33.75, lon: -84.39 })).yours && !(await sun({ lat: 42.33, lon: -83.05 })).yours);
  await zone('Australia/Sydney');
  ok('Sydney’s own; Brisbane is the same in winter and an hour out in summer', !(await sun({ lat: -33.8688, lon: 151.2093 })).yours && !(await sun({ lat: -27.47, lon: 153.02 }, '', `${YEAR}-06-21`)).yours && (await sun({ lat: -27.47, lon: 153.02 }, '', `${YEAR}-12-21`)).yours);
  await zone('Asia/Tokyo');
  ok('no box on the map: the country in the address decides, else how far away it is', !(await sun({ lat: 35.68, lon: 139.69 })).yours && !(await sun({ lat: 37.57, lon: 126.98 }, 'Seoul, South Korea')).yours && (await sun({ lat: 22.32, lon: 114.17 }, 'Kowloon, Hong Kong')).yours && (await sun({ lat: 1.35, lon: 103.8 })).yours);
  await zone('Atlantic/Reykjavik');
  const rk = await sun({ lat: 64.1466, lon: -21.9426 }, '', `${YEAR}-06-21`);
  ok('Reykjavik in June: after midnight', /^00:0\d$/.test(rk.set) && rk.n === 1 && !rk.yours, JSON.stringify(rk));
  await zone('Europe/London');
  ok('where the sun stays up, or down, it says so', (await sun({ lat: 69.65, lon: 18.96 }, '', `${YEAR}-06-21`)).stays === 'light' && (await sun({ lat: 69.65, lon: 18.96 }, '', `${YEAR}-12-21`)).stays === 'dark' && await page.evaluate(() => import('./js/daysheet-doc.js').then(d => d.sunWords({ stays: 'light' }) === 'No sunset: it stays light' && d.sunWords({ stays: 'dark' }) === 'No sunrise: it stays dark')));

  /* ---------------- the day sheet ---------------- */
  await show();
  const [out, d1] = await sig();
  ok('outdoors, the day sheet has it, and counts as changed since it was sent', d1.sun && /^19:3\d$/.test(d1.sun.set) && out !== plain, JSON.stringify(d1.sun));
  await zone('America/New_York'); ok('…but not because the phone is on another clock', (await sig())[0] === out); await zone('Europe/London');
  const doc = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/daysheet.js'), import('./js/daysheet-doc.js')]).then(([s, d, x]) => {
    const b = s.byId('bookings', 's-show1'), data = d.daySheetData(b), el = x.renderDaySheet(data), back = x.cleanDaySheet(x.fromLink(JSON.parse(JSON.stringify(x.toLink(data)))));
    return { after: el.querySelector('.cs-times').nextElementSibling.textContent, text: d.daySheetText(b), back: JSON.stringify(back.sun) === JSON.stringify(data.sun),
      junk: [{ set: '<b>', golden: 5 }, 'x', [], { stays: 'nope' }, { set: '25:00' }].every(q => !('sun' in x.cleanDaySheet({ ...data, sun: q }))) };
  }));
  ok('its line is under the times, in the text too, and through the link', doc.after === words && doc.text.split('\n\n')[1].endsWith(words) && doc.back, doc.after);
  ok('anything else a link carries there is dropped', doc.junk);
  await page.evaluate(() => import('./js/daysheet.js').then(m => (m.openDaySheet || m.daySheetSheet)('s-show1'))); await sleep(500);
  if (await page.locator('.ds-sun').count()) await page.locator('.ds-sun').first().scrollIntoViewIfNeeded();
  ok('the preview shows it', (await page.locator('.sheet .ds-sun').innerText()) === words); await shot('daysheet');
  await page.keyboard.press('Escape'); await sleep(300);

  /* ---------------- broken data, small screens, the licence ---------------- */
  let odd = [];
  for (const geo of [null, {}, 'x', { lat: null, lon: null }, { lat: '', lon: '' }, { lat: 'a', lon: 2 }, { lat: 200, lon: 0 }, [], { lat: true, lon: [] }]) { const r = await sun(geo).catch(e => e.message); if (r !== null) odd.push(JSON.stringify([geo, r])); }
  for (const date of ['', null, 5, 'soon', {}]) { const r = await sun({ lat: 51.5, lon: 0 }, '', date).catch(e => e.message); if (r !== null) odd.push(JSON.stringify([date, r])); }
  if (!(await sun({ lat: 90, lon: 0 }))) odd.push('the pole');
  if (!(await sun({ lat: 51.5, lon: 0 }, { a: 1 }))) odd.push('address');
  ok('no place on the map, or no day: no line, whatever a backup holds', !odd.length, odd.join(' '));
  await patch('venues', 's-lantern', { outdoor: 'yes' }); await patch('bookings', 's-show1', { outdoor: 'maybe' });
  ok('only a real yes counts as outdoors', (await line()) === ''); await patch('bookings', 's-show1', { outdoor: true });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; localStorage.setItem('tourbook-prefs', '{"scheme":"dark"}'); }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await zone('Europe/London'); await show(); await shot('dark');
  await page.setViewportSize({ width: 320, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(300);
  await page.locator('.bk-sun').scrollIntoViewIfNeeded(); await shot('320');
  ok('320 px, Extra large: the line fits', await page.evaluate(() => { const e = document.querySelector('.bk-sun'); return e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }));
  if (process.env.TOURBOOK_LICENCE === 'on') {
    await page.evaluate(() => import('./js/kv.js').then(k => { const t = Date.now() - 40 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: t, seen: Date.now() })); return k.kvSet('licence-days', { first: t, seen: Date.now() }).catch(() => {}); }));
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await zone('Europe/London'); await show();
    ok('read-only: the line still reads', (await line()) === words, await line());
    await page.evaluate(() => import('./js/store.js').then(s => import('./js/pages/venues.js').then(m => m.editVenue(s.byId('venues', 's-lantern'))))); await sleep(400);
    const forms = page.locator('.sheet form.form');
    if (await forms.count()) { const f = forms.last(); await f.locator('details.twirl summary').last().click(); await f.locator('[data-key=outdoor]').check(); await f.locator('button[type=submit]').click(); await sleep(400); }
    ok('…and a tick is not stored', (await rec('venues', 's-lantern')).outdoor === 'yes');
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
