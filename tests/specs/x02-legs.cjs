// Drive time between shows (js/legs.js): the estimate from two map positions, its unit, when it is too tight, the quiet line
// in a tour, a missing map position asked for once, the one warning on a show's header, hand-edited data, the roles, the
// licence's read-only role, no network, and 320 px with extra-large text.
const { open, ok, sleep } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i02-${n}.png` }); };
  const db = (f, a) => page.evaluate(`import('./js/store.js').then(s => JSON.parse(JSON.stringify((${f})(s, ${JSON.stringify(a ?? null)}) ?? null)))`);
  const day = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const leg = (a, b) => page.evaluate(([x, y]) => Promise.all([import('./js/legs.js'), import('./js/store.js')]).then(([l, s]) => { const r = l.leg(s.byId('bookings', x), s.byId('bookings', y)); const n = l.legLine(s.byId('bookings', x), s.byId('bookings', y)); return { ...r, none: r === null, line: n ? n.textContent : '' }; }), [a, b]);
  const show = async id => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(350); };
  const warn = async id => { await show(id); const l = page.locator('#bk-leg'); return (await l.count()) ? l.innerText() : ''; };
  const geo = (id, g) => db((s, [i, x]) => { s.patch('venues', i, { geo: x }); }, [id, g]);
  const next = (id, x) => db((s, [i, y]) => { s.patch('bookings', i, y); }, [id, x]);
  const away = []; page.on('request', r => { if (!r.url().startsWith('http://localhost') && !/tile\.openstreetmap/.test(r.url()) && r.url().startsWith('http')) away.push(r.url()); });

  /* ---------------- the estimate ---------------- */
  const [d5, d6, d7] = [await day(5), await day(6), await day(7)];
  await geo('s-harbour', { lat: 53.7072, lon: -0.1276 }); // 2.2° north: 244.6 km in a line, 305.8 by road
  await next('s-show2', { date: d6, status: 'confirmed', loadIn: '12:00' });
  let l = await leg('s-show1', 's-show2');
  ok('the straight line × 1.25, at 80 km/h', Math.abs(l.km - 305.8) < 1 && Math.abs(l.hours - 3.82) < 0.02, JSON.stringify(l));
  ok('in miles for a dollar', l.unit === 'mi' && l.line === '≈ 190 mi · about 4 h', l.line);
  ok('off stage at 22:00, load-in at 12:00, 4 h of road: not tight', l.tight === false && Math.abs(l.rest - 611) < 3, String(l.rest));
  await db(s => s.update(d => { d.profile = { ...d.profile, currency: '€', currencyCode: 'EUR', currencyCountry: 'DE' }; }));
  ok('in km by the country', (await leg('s-show1', 's-show2')).line === '≈ 310 km · about 4 h', (await leg('s-show1', 's-show2')).line);
  await db(s => s.update(d => { d.billing = { ...d.billing, mileage: { unit: 'mi' } }; }));
  ok('…unless Mileage says miles', (await leg('s-show1', 's-show2')).unit === 'mi');
  await db(s => s.update(d => { d.billing = { ...d.billing, mileage: undefined }; d.profile = { ...d.profile, currency: '$', currencyCode: '', currencyCountry: '' }; }));
  ok('no warning on a header when there is time', !(await warn('s-show1')) && !(await warn('s-show2')));

  /* ---------------- too tight ---------------- */
  await geo('s-harbour', { lat: 56.5072, lon: -0.1276 }); // 695 km by road, 8.7 h: 5.3 h left of the 14
  l = await leg('s-show1', 's-show2');
  ok('under 8 hours’ rest on back-to-back days is tight, said in words', l.tight && l.line === '≈ 430 mi · about 9 h ⚠ under 8 h rest', l.line);
  const w1 = await warn('s-show1'); await shot('header'); const w2 = await warn('s-show2');
  ok('one line on both shows’ headers', w1 === '⚠ About 9 h to Harbour Hall, under 8 h rest' && w2 === '⚠ About 9 h from The Lantern Rooms, under 8 h rest', `${w1} | ${w2}`);
  await next('s-show2', { status: 'hold' });
  ok('a hold next door does not warn the agreed show, but its own page says so', !(await warn('s-show1')) && !!(await warn('s-show2')));
  await next('s-show2', { status: 'cancelled' });
  ok('a cancelled show warns nobody', !(await warn('s-show1')) && !(await warn('s-show2')));
  await next('s-show2', { status: 'confirmed', travel: [{ id: 't1', kind: 'flight', date: d6, depart: '08:00' }] });
  ok('with a flight booked between them there is no drive', !(await warn('s-show2')) && !(await leg('s-show1', 's-show2')).line);
  await next('s-show2', { travel: [{ id: 't1', kind: 'flight', date: d7, depart: '08:00' }] });
  ok('…but the flight home after the show is not one between them', !!(await warn('s-show2')));
  await next('s-show2', { travel: [], loadIn: '', soundcheck: '', doors: '', setTime: '' });
  l = await leg('s-show1', 's-show2');
  ok('with no times nothing is guessed', l.tight === false && l.rest === null && !(await warn('s-show2')));
  await next('s-show2', { date: d7, loadIn: '12:00' });
  ok('a day off between them is time enough', !(await leg('s-show1', 's-show2')).tight);
  await next('s-show1', { setTime: '12:00', curfew: '' }); await next('s-show2', { date: d5, loadIn: '18:00', setTime: '20:00' });
  l = await leg('s-show1', 's-show2');
  ok('one day: 9 h of road does not fit between 12:45 and 18:00', l.tight && /⚠ not enough time$/.test(l.line) && /, not enough time$/.test(await warn('s-show2')), l.line);
  await geo('s-harbour', { lat: 53.7072, lon: -0.1276 });
  ok('…and 4 h does', !(await leg('s-show1', 's-show2')).tight);
  await geo('s-harbour', { lat: 51.51, lon: -0.1276 }); await next('s-show2', { loadIn: '10:00' });
  l = await leg('s-show1', 's-show2');
  ok('the same town is no drive: no line and no warning', l.line === '' && !l.tight);
  await geo('s-harbour', { lat: 40.7, lon: -74 }); await next('s-show2', { date: d7 });
  ok('across an ocean: too far, not a number of hours', /too far to drive in a day$/.test((await leg('s-show1', 's-show2')).line), (await leg('s-show1', 's-show2')).line);

  /* ---------------- in a tour ---------------- */
  await geo('s-harbour', { lat: 56.5072, lon: -0.1276 });
  await next('s-show1', { setTime: '21:15', curfew: '23:00', tourId: 'tr1' }); await next('s-show2', { date: d6, loadIn: '12:00', setTime: '21:00', tourId: 'tr1' });
  await db((s, d) => { s.patch('bookings', 's-fest', { date: d[0], endDate: '', status: 'confirmed', tourId: 'tr1' }); s.upsert('bookings', { id: 'x4', kind: 'show', status: 'confirmed', actId: 's-owls', venueId: 's-greenfield', date: d[1], tourId: 'tr1' }); s.upsert('bookings', { id: 'x5', kind: 'show', status: 'confirmed', actId: 's-owls', venueName: 'Somewhere', date: d[2], tourId: 'tr1' }); s.upsert('bookings', { id: 'x6', kind: 'show', status: 'confirmed', actId: 's-owls', venueId: 's-basement', date: d[3], tourId: 'tr1' }); s.upsert('tours', { id: 'tr1', name: 'Harbour run', actId: 's-owls' }); }, [await day(9), await day(10), await day(11), await day(40)]);
  const openT = async () => { await page.evaluate(() => import('./js/tours.js').then(m => m.openTour('tr1'))); await sleep(400); };
  const T = page.locator('.sheet[aria-label="Tour"]'); await openT();
  const gaps = await T.locator('.tr-gap').allInnerTexts();
  ok('the drive is between the two shows, with the warning in words', /^≈ 430 mi · about 9 h\s+⚠ under 8 h rest$/.test(gaps[0]), JSON.stringify(gaps));
  ok('a missing map position is asked for once, only for a saved venue on nearby dates', (await T.locator('.lg-ask').allInnerTexts()).join('|') === 'No map position for Greenfield Festival' && /2 days off/.test(gaps[1]), JSON.stringify(gaps));
  await shot('tour');
  await T.locator('.lg-ask').click(); await sleep(400);
  ok('it opens the venue', await page.locator('.sheet[aria-label="Greenfield Festival"]').isVisible());
  await geo('s-greenfield', { lat: 57.5, lon: -0.1276 }); await sleep(200); await page.keyboard.press('Escape'); await sleep(300);
  ok('once the venue has one, the line takes its place', (await T.locator('.lg-ask').count()) === 0 && /2 days off\s+≈ 85 mi · about 1½ h/.test((await T.locator('.tr-gap').allInnerTexts())[1]), JSON.stringify(await T.locator('.tr-gap').allInnerTexts()));

  /* ---------------- edited by hand ---------------- */
  await db(s => { s.patch('bookings', 's-show2', { travel: 'van', loadIn: 5, soundcheck: null, setTime: '99:99' }); s.patch('venues', 's-harbour', { geo: { lat: null, lon: null }, curfew: 7 }); s.update(d => { d.billing = { ...d.billing, mileage: 'far' }; }); });
  l = await leg('s-show1', 's-show2');
  ok('odd data gives no line rather than an error', l.none === true && !(await warn('s-show2')) && await page.locator('.bk-hero').isVisible());

  /* ---------------- 320 px, extra-large text; dark ---------------- */
  await db(s => { s.patch('bookings', 's-show2', { travel: [], loadIn: '12:00', setTime: '21:00' }); s.patch('venues', 's-harbour', { geo: { lat: 56.5072, lon: -0.1276 } }); s.patch('venues', 's-greenfield', { geo: null }); });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await show('s-show2'); await shot('header-dark'); await openT(); await shot('tour-dark');
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })));
  await page.setViewportSize({ width: 320, height: 720 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet, .sheet-body, .bk-hero')].every(e => e.scrollWidth <= e.clientWidth + 1));
  await show('s-show2'); const f1 = await fits(); await shot('header-320'); await openT(); const f2 = await fits(); await shot('tour-320');
  ok('320 px with extra-large text: nothing runs off the side', f1 && f2, `${f1} ${f2}`);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- roles, and read-only ---------------- */
  const has = {};
  for (const r of ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile']) { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r); await sleep(300); has[r] = !!(await warn('s-show2')); }
  ok('the warning is for the roles that play or work the show', has.all && has.producer && has.manager && has.band && has.solo && !has.scout && !has.audiophile, JSON.stringify(has));
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all'))); await sleep(200);
    await page.evaluate(() => import('./js/kv.js').then(k => { const t = Date.now(), first = t - 400 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: t, first, seen: t })); return k.kvSet('licence-days', { first, seen: t }).catch(() => {}); }));
    await page.reload(); await page.waitForSelector('#deck .dk-next');
    ok('read-only: the warning still shows', !!(await warn('s-show2')));
  }
  ok('nothing is asked of the network', !away.length, away.join(' '));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
