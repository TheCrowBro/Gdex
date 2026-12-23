// Personal call sheets (js/call-sheets.js, item 09 of the next thirty): under a booking's More when it has people; each
// person's call time (their own, else the load-in or start), their sheet with the day's times, place, contacts, travel and
// their own room; copy, share, print and print all; never any money, nor anyone else's note, room or care details.
const { open, ok, sleep, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const B = 's-show1';
(async () => {
  const init = "window.__copied=''; window.__shared=null; window.__printed=[]; Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t}}}); Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{window.__shared=d}}); window.print=()=>{ window.__printed.push([...document.querySelectorAll('#print-root .cs-doc')].map(e=>e.textContent)); dispatchEvent(new Event('afterprint')); };";
  const { browser, page, errors } = await open({ sample: true, init });
  const S = process.env.SHOTS, shot = n => (S ? page.screenshot({ path: `${S}/b09-${n}.png` }) : null);
  const patch = (f, id = B, c = 'bookings') => page.evaluate(([c1, i, x]) => import('./js/store.js').then(s => { s.patch(c1, i, x); }), [c, id, f]).then(() => sleep(250));
  const rec = () => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i)))), B);
  const openB = (id = B) => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(300));
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const list = page.locator('.sheet[aria-label="Call sheets"]'), one = page.locator('.sheet[aria-label="Call sheet"]'), form = page.locator('.sheet[aria-label="Change the call"]');
  const openIt = async () => { await closeAll(); await openB(); await moreTool(page, 'Call sheets'); await list.waitFor(); await sleep(150); };
  const answer = () => list.locator('.cl-answer').innerText();

  /* ---- a show with secrets everywhere they could leak from ---- */
  const ids = await page.evaluate(i => import('./js/store.js').then(s => {
    const now = Date.now(), mk = (id, name, x) => s.upsert('people', { id, name, group: 'band', ...x });
    mk('cl-a', 'Ada Reyes', { instrument: 'Bass', phone: '555-0101', rate: 7101, notes: 'ADA PRIVATE', care: { diet: 'ADA DIET', allergies: 'ADA NUTS', contactName: 'ADA MUM' } });
    mk('cl-b', 'Ben Osei', { instrument: 'Drums', phone: '555-0102', rate: 7102, notes: 'BEN PRIVATE', care: { diet: 'BEN DIET', access: 'BEN ACCESS' } });
    mk('cl-c', 'Cy Lund', { role: 'Sound', group: 'crew' });
    s.patch('bookings', i, { people: ['cl-a', 'cl-b', 'cl-c', 'cl-a', 'gone'], loadIn: '16:00', soundcheck: '17:00', setTime: '21:00', notes: 'BOOKING NOTE', hospitality: 'RIDER', parking: 'Behind the bins', calls: undefined,
      guestList: [{ id: 'g', name: 'GUEST NAME' }], accommodation: '',
      travel: [{ id: 't1', kind: 'van', from: 'Home', to: 'The venue', date: '', depart: '13:10', arrive: '', ref: 'REF-T', notes: 'van costs 7103' }],
      stay: [{ id: 'h1', name: 'Hotel Uno', address: '1 High Street', checkIn: '2030-01-01', checkOut: '2030-01-02', ref: 'REF-H', rooms: '2 twins', notes: 'paid 7104' }, { id: 'h2', name: 'Hotel Due', checkIn: '2030-01-01', checkOut: '2030-01-02' }],
      rooms: [{ id: 'r1', stayId: 'h1', name: '214', type: 'twin', people: ['cl-a', 'cl-b'], note: 'ROOM NOTE' }, { id: 'r2', stayId: 'h2', name: '9', type: 'single', people: ['cl-c'] }] });
    return s.byId('bookings', i).kind + now;
  }), B);
  ok('the show is seeded', /^show/.test(ids));

  /* ---- the list ---- */
  await openB();
  ok('under More of a booking with people', (await moreNames(page)).includes('Call sheets'));
  await openIt();
  ok('each person once, called at the load-in until they have their own', (await list.locator('.cl-row').count()) === 3 && (await list.locator('.cl-row .aw-dates').allInnerTexts()).every(t => t === '16:00') && (await answer()) === 'Everyone is called at 16:00.', await answer());
  await list.locator('.cl-row', { hasText: 'Ben Osei' }).click(); await one.waitFor(); await sleep(150);
  ok('one main button on the sheet', (await one.locator('.btn.primary:visible').count()) === 1);
  await one.locator('#cl-change').click(); await form.waitFor(); await sleep(150);
  ok('three boxes, and the time says what a blank means', (await form.locator('.field').count()) === 3 && /Blank: the load-in, 16:00/.test(await form.innerText()));
  await form.locator('[data-key=at]').fill('14:30'); await form.locator('[data-key=place]').fill('Stage door'); await form.locator('[data-key=note]').fill('Bring the BEN SNARE'); await form.locator('[type=submit]').click(); await sleep(300);
  ok('saved on the booking under the person', JSON.stringify((await rec()).calls) === JSON.stringify({ 'cl-b': { at: '14:30', place: 'Stage door', note: 'Bring the BEN SNARE' } }), JSON.stringify((await rec()).calls));
  const ben = await one.locator('.cs-doc').innerText();
  ok('the preview: their name, role, time, place and note', ['Ben Osei', 'Drums', '14:30', 'Stage door', 'BEN SNARE'].every(t => ben.includes(t)) && /call sheet/i.test(ben) && !/day sheet/i.test(ben), ben.slice(0, 300));
  await shot('person');
  await page.keyboard.press('Escape'); await sleep(200);
  ok('the first one in is the answer, and at the top', (await answer()) === 'First in: Ben Osei, 14:30.' && /Ben Osei/.test(await list.locator('.cl-row').first().innerText()), await answer());
  await shot('list');

  /* ---- what is on it, and what never is ---- */
  await list.locator('.cl-row', { hasText: 'Ada Reyes' }).click(); await one.waitFor(); await sleep(150);
  await one.locator('#cl-copy').click(); await sleep(150);
  const text = await page.evaluate(() => window.__copied), doc = await one.locator('.cs-doc').innerText(), low = t => t.toLowerCase();
  const venue = await page.evaluate(i => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => m.venueOf(s.byId('bookings', i)).name), B);
  for (const [w, t] of [['the text', text], ['the preview', doc]]) {
    ok(`${w}: call, times, venue, parking, contacts, travel, hotel and their room`, ['Ada Reyes', '16:00', '17:00', '21:00', venue, 'Behind the bins', '13:10', 'Hotel Uno', '1 High Street', '214', 'twin', 'sharing with Ben Osei', 'contacts'].every(x => low(t).includes(low(x))), t);
    const leak = ['7101', '7102', '7103', '7104', 'PRIVATE', 'DIET', 'NUTS', 'MUM', 'ACCESS', 'SNARE', 'Stage door', 'BOOKING NOTE', 'ROOM NOTE', 'GUEST NAME', 'REF-', 'Hotel Due', '2 twins', '$', '£', '€'].filter(x => t.includes(x));
    ok(`${w}: no money, no private or care details, nothing of anyone else’s`, !leak.length, leak.join(', '));
  }
  ok('the whole deal, fees and settlement stay off it', !/\b(fee|deal|guarantee|deposit|settlement|budget)\b/i.test(text + doc));
  await one.locator('#cl-share').click(); await sleep(150);
  ok('Share hands over the same words', await page.evaluate(() => window.__shared.text === window.__copied && /Ada Reyes/.test(window.__shared.title)));
  await one.locator('#cl-print').click(); await sleep(300);
  ok('Print: this person only', await page.evaluate(() => window.__printed.length === 1 && window.__printed[0].length === 1 && window.__printed[0][0].includes('Ada Reyes')));
  await page.keyboard.press('Escape'); await sleep(150);
  await moreTool(page, 'Print all', '.sheet[aria-label="Call sheets"]'); await sleep(300);
  ok('Print all: everyone, a sheet each, first call first', await page.evaluate(() => { const p = window.__printed[1]; return p.length === 3 && p[0].includes('Ben Osei') && p.filter(t => t.includes('SNARE')).length === 1; }));

  /* ---- other cases ---- */
  await list.locator('.cl-row', { hasText: 'Ben Osei' }).click(); await one.locator('#cl-change').click(); await form.waitFor();
  for (const k of ['at', 'place', 'note']) await form.locator(`[data-key=${k}]`).fill('');
  await form.locator('[type=submit]').click(); await sleep(300);
  ok('cleared: nothing is left on the record', !('calls' in await rec()));
  await patch({ people: ['cl-b'] });
  ok('the line-up changes: one person, in words, and nothing to print all of', (await one.count()) === 1 && (await page.evaluate(() => document.querySelector('.cl-answer').textContent)) === 'Ben Osei is called at 16:00.' && (await list.locator('.more-btn').count()) === 0);
  await patch({ people: ['cl-a'] });
  ok('taken off the booking: their sheet closes', (await one.count()) === 0 && (await list.count()) === 1);
  await patch({ loadIn: '', soundcheck: '', doors: '', setTime: '', curfew: '' });
  ok('no times at all says so', /No times yet/.test(await answer()) && /No time yet/.test(await list.locator('.cl-row').innerText()));
  await patch({ setTime: '23:00', people: ['cl-a', 'cl-b'], calls: { 'cl-a': { at: '00:30' } } });
  ok('a call after midnight comes last', (await answer()) === 'First in: Ben Osei, 23:00.', await answer());
  let bad = '';
  for (const x of [{ calls: 'x' }, { calls: [1] }, { calls: { 'cl-a': 7, 'cl-b': { at: '99:99', place: {}, note: [] } } }, { rooms: 'x', stay: { a: 1 }, travel: 3 }, { rooms: [null, { stayId: 'h1', people: 'cl-a' }, 4], stay: [{ id: 'h1', name: 'Uno' }] }, { people: 'cl-a' }]) {
    await openIt().catch(() => {}); await patch(x); const r = list.locator('.cl-row').first(); if (await r.count()) { await r.click(); await sleep(150); if (!(await one.locator('.cs-doc').count())) bad += JSON.stringify(x); }
  }
  ok('hand-edited data breaks nothing', !bad && !errors.length, bad + errors.join(' | '));
  await patch({ people: ['cl-a'], status: 'cancelled' }); await closeAll(); await openB();
  ok('a cancelled booking has no call sheets', !(await moreNames(page)).includes('Call sheets'));
  await patch({ status: 'confirmed' });
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('audiophile'))); await openB();
  ok('an Audiophile has none', !(await moreNames(page)).includes('Call sheets'));
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all')));
  ok('its walkthroughs are there', await page.evaluate(() => import('./js/tour.js').then(t => t.sheetSteps('Call sheets').length > 1 && t.sheetSteps('Call sheet').length > 1)));
  await openIt(); await page.evaluate(i => import('./js/store.js').then(s => s.remove('bookings', i)), B); await sleep(250);
  ok('the booking deleted elsewhere: the sheet closes', (await page.locator('.sheet').count()) === 0);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();

  /* ---- narrow with the largest text; dark; a computer without a share sheet ---- */
  for (const [scheme, w, big] of [['light', 320, 'xlarge'], ['dark', 420, '']]) {
    const n = await open({ sample: true, viewport: { width: w, height: 900 }, init: `Object.defineProperty(navigator,'share',{value:undefined}); try { localStorage.setItem('tourbook-prefs', '${JSON.stringify({ scheme, ...(big && { text: big }) })}'); } catch (e) {}` });
    await n.page.evaluate(i => Promise.all([import('./js/store.js'), import('./js/call-sheets.js')]).then(([s, m]) => { const b = s.byId('bookings', i), p = b.people[0]; s.patch('people', p, { name: 'Bartholomew Featherstonehaugh-Cholmondeley' }); s.patch('bookings', i, { calls: { [p]: { at: '14:30', place: 'Stage door on Lower Wharf Street', note: 'Come in by the side door and ask for Sam.' } } }); m.openCallSheets(s.byId('bookings', i)); }), B); await sleep(300);
    const fits = () => n.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet-body, .cl-row, .cs-paper')].every(e => e.scrollWidth <= e.clientWidth + 1));
    const r = [await fits()]; if (S) await n.page.screenshot({ path: `${S}/b09-${w}-${scheme}-list.png` });
    await n.page.locator('.cl-row').first().click(); await sleep(300); r.push(await fits(), (await n.page.locator('#cl-share').count()) === 0 && await n.page.locator('#cl-copy.primary').count() === 1);
    if (S) await n.page.screenshot({ path: `${S}/b09-${w}-${scheme}-person.png` });
    ok(`${w} px, ${scheme}: nothing runs off the side; without a share sheet Copy text is the main button`, r.every(Boolean) && !n.errors.length, JSON.stringify(r) + n.errors.join(' | '));
    if (LEG === 'on' && w === 420) {
      await n.page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
      await n.page.click('#cl-change'); await sleep(200); await n.page.fill('.sheet [data-key=at]', '10:00'); await n.page.locator('.sheet [type=submit]').last().click(); await sleep(250);
      ok('refused: nothing is stored', !(await n.page.evaluate(i => import('./js/store.js').then(s => JSON.stringify(s.byId('bookings', i).calls)), B)).includes('10:00') && !n.errors.length);
    }
    await n.browser.close();
  }
})().catch(e => { console.log('FAIL call-sheets spec crashed — ' + e.message); process.exit(1); });
