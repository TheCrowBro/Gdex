// Repeat bookings (item 06, js/repeat.js): from a booking's ⋯ More. The dates of every rule, the days already booked, the
// copies (Duplicate's, sharing a repeatId, in one change), Undo, the list of the others ("2 of 5"), more dates, Delete the
// later ones, the licence's refusal, each role's More, 320 px with Extra large text, and no errors in the console.
const { open, ok, sleep, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HEAD = '.bk-page > .page-head', shots = process.env.SHOTS || '';
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const list = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.bookings))));
  const show = async id => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(400); };
  const repeat = async id => { await show(id); await moreTool(page, 'Repeat…', HEAD); await page.waitForSelector('.sheet[aria-label="Repeat"]'); await sleep(250); };
  const chips = () => page.$$eval('.rp-chip', els => els.map(e => [e.dataset.date, e.getAttribute('aria-pressed') === 'true', /booked/.test(e.textContent)]));
  const put = recs => page.evaluate(r => import('./js/store.js').then(s => { r.forEach(x => s.upsert('bookings', x)); }), recs).then(() => sleep(250));
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i06-${n}.png` }); };

  /* ---------------- the dates ---------------- */
  const D = await page.evaluate(() => import('./js/repeat.js').then(m => ({
    week: m.datesFor('2027-01-05', 'week', { count: 3 }), two: m.datesFor('2027-01-05', 'two', { count: 3 }),
    third: m.datesFor('2027-01-16', 'weekday', { count: 3 }), fifth: m.datesFor('2027-01-30', 'weekday', { count: 3 }), end: m.datesFor('2027-01-31', 'date', { count: 3 }),
    until: m.datesFor('2027-01-05', 'week', { until: '2027-01-26' }), long: m.datesFor('2027-01-05', 'week', { until: '2099-01-01' }).length, many: m.datesFor('2027-01-05', 'week', { count: 400 }).length, none: m.datesFor('2027-01-05', 'week', { count: '' }).length,
    after: m.datesFor('2027-01-31', 'date', { count: 2, after: '2027-02-28' }), names: m.rulesFor('2027-01-30').map(x => x[1]) })));
  ok('every week and every 2 weeks', same(D.week, ['2027-01-12', '2027-01-19', '2027-01-26']) && same(D.two, ['2027-01-19', '2027-02-02', '2027-02-16']), JSON.stringify(D));
  ok('every month on the third Saturday, and on the last one from a fifth', same(D.third, ['2027-02-20', '2027-03-20', '2027-04-17']) && same(D.fifth, ['2027-02-27', '2027-03-27', '2027-04-24']), JSON.stringify([D.third, D.fifth]));
  ok('every month on the 31st: a short month’s last day, and the 31st again after it', same(D.end, ['2027-02-28', '2027-03-31', '2027-04-30']) && same(D.after, ['2027-03-31', '2027-04-30']), JSON.stringify(D.end));
  ok('until a day takes that day in; 52 at most; none for an empty box', same(D.until, D.week) && D.long === 52 && D.many === 52 && D.none === 0);
  ok('the choices are in words', /on the last Saturday$/.test(D.names[2]) && /on the 30th$/.test(D.names[3]), D.names.join(' | '));

  /* ---------------- the sheet ---------------- */
  const names = await (async () => { await show('s-reh'); return moreNames(page, HEAD); })();
  ok('Repeat… is under the booking’s More', names.includes('Repeat…'), names.join(', '));
  await put([{ id: 't-act', kind: 'show', status: 'confirmed', actId: 's-owls', title: 'Festival slot', date: iso(17), people: [] }, { id: 't-ppl', kind: 'other', status: 'hold', title: 'Photo shoot', date: iso(24), people: ['s-maya'] }, { id: 't-off', kind: 'show', status: 'cancelled', actId: 's-owls', date: iso(10), people: [] },
    { id: 't-else', kind: 'other', status: 'confirmed', title: 'Someone else', date: iso(31), people: [] }]);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-reh', { budget: [{ id: 'cost1', cat: 'Hire', desc: 'Room', amount: 45 }] })));
  const before = await list();
  await repeat('s-reh');
  ok('one filled button and at most five boxes to fill in', (await page.locator('.sheet .btn.primary:visible').count()) === 1 && (await page.locator('.sheet .field input:visible, .sheet .field select:visible').count()) <= 5);
  const c1 = await chips();
  ok('four weeks ahead; a day booked for the act or for one of its people is marked and unticked, a cancelled or an unrelated one is not', same(c1, [[iso(10), true, false], [iso(17), false, true], [iso(24), false, true], [iso(31), true, false]]), JSON.stringify(c1));
  ok('…and the sheet says so, with how many it will make', /2 new rehearsals/.test(await page.innerText('#rp-sum')) && /2 days are already booked/.test(await page.innerText('#rp-note')) && (await page.innerText('#rp-save')) === 'Add 2 rehearsals', await page.innerText('#rp-note'));
  await shot('form');
  await page.selectOption('#rp-rule', 'weekday');
  ok('another rule draws its own dates', (await chips()).length === 4 && !same((await chips()).map(x => x[0]), c1.map(x => x[0])));
  await page.selectOption('#rp-rule', 'week'); await page.fill('#rp-count', '30');
  ok('a long list shows twelve, then Show all (30)', (await chips()).length === 12 && (await page.innerText('#rp-all')) === 'Show all (30)');
  await page.click('#rp-all'); ok('…which shows the rest and keeps the focus on the dates', (await chips()).length === 30 && await page.evaluate(() => document.activeElement.classList.contains('rp-chip')));
  await page.click('#rp-by-until'); await page.fill('#rp-until', iso(38));
  ok('until a date: five weeks', (await chips()).length === 5 && !(await page.locator('#rp-count').isVisible()));
  await page.fill('#rp-until', iso(-3)); ok('a date before the booking makes none and says what to do', (await chips()).length === 0 && /Pick a day after/.test(await page.innerText('#rp-sum')));
  await page.click('#rp-save'); await sleep(150); ok('…and nothing is saved', same(await list(), before) && (await page.locator('#rp-save').count()) === 1);
  await page.click('#rp-by-count'); await page.fill('#rp-count', '4');
  await page.click(`.rp-chip[data-date="${iso(17)}"]`); await page.click(`.rp-chip[data-date="${iso(31)}"]`);
  ok('a tap ticks a booked day, and unticks another', same((await chips()).map(x => x[1]), [true, true, false, false]) && await page.evaluate(d => document.activeElement.dataset.date === d, iso(31)));
  await page.click(`.rp-chip[data-date="${iso(31)}"]`);
  await page.selectOption('#rp-status', 'hold');

  /* ---------------- saving, Undo ---------------- */
  const count = () => page.evaluate(() => import('./js/store.js').then(s => { window.n6 = 0; window.off6 && window.off6(); window.off6 = s.subscribe(() => { window.n6++; }); }));
  await count(); await page.click('#rp-save'); await sleep(350);
  let after = await list(); let made = after.filter(b => !before.some(x => x.id === b.id)); const src = after.find(b => b.id === 's-reh');
  ok('three rehearsals in one change, on hold, sharing a repeatId with the first', made.length === 3 && (await page.evaluate(() => window.n6)) === 1 && made.every(b => b.status === 'hold' && b.repeatId && b.repeatId === src.repeatId) && src.status === 'confirmed', JSON.stringify({ n: await page.evaluate(() => window.n6), m: made.map(b => [b.date, b.status]) }));
  ok('…each a copy: act, place, times and people kept, its ticks empty and its costs its own', made.every(b => b.actId === 's-owls' && b.venueId === 's-basement' && b.start === '19:00' && b.people.length === 4 && same(b.checks, {}) && b.budget[0].amount === 45 && b.budget[0].id !== 'cost1') && new Set(made.map(b => b.budget[0].id)).size === 3);
  ok('the message says it, with Undo', /3 rehearsals added, on hold/.test(await page.innerText('.rp-toast')) && await page.evaluate(() => { const r = document.getElementById('rp-undo').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === document.getElementById('rp-undo'); }));
  await shot('undo');
  await page.click('#rp-undo'); await sleep(350); after = await list();
  ok('Undo takes that batch away and leaves the rest as it was', same(after.map(b => b.id), before.map(b => b.id)) && !after.find(b => b.id === 's-reh').repeatId && (await page.locator('.rp-toast').count()) === 0);
  ok('…with a tombstone each, so no other device brings them back', await page.evaluate(ids => import('./js/store.js').then(s => ids.every(i => s.db.deleted[i])), made.map(b => b.id)));

  /* ---------------- the others ---------------- */
  await repeat('s-reh'); await page.fill('#rp-count', '8'); await page.click('#rp-save'); await sleep(350);
  made = (await list()).filter(b => !before.some(x => x.id === b.id)).sort((a, b) => a.date.localeCompare(b.date));
  ok('eight weeks but the two booked days: six', made.length === 6 && made.every(b => b.status === 'confirmed'), made.map(b => b.date).join());
  await repeat(made[0].id);
  ok('one of them says where it stands, and lists the next five', (await page.innerText('#rp-at')) === '2 of 7' && (await page.locator('.rp-row').count()) === 5 && (await page.innerText('#rp-others')) === 'Show all (6)', await page.innerText('.rp-series'));
  ok('the Undo message is never over a sheet', !(await page.locator('.rp-toast').isVisible()));
  await shot('series');
  await page.click('#rp-others'); ok('…then all the others', (await page.locator('.rp-row').count()) === 6);
  await page.locator('.rp-row').nth(1).click(); await sleep(400);
  ok('a tap on one opens it', (await page.locator('.sheet').count()) === 0 && same(await page.evaluate(() => document.querySelector('.bk-page') && true), true) && (await page.locator('.bk-hero').innerText()).length > 0);
  await repeat(made[0].id); await page.click('#rp-more'); await sleep(250);
  const c2 = await chips();
  ok('Add more dates goes on after the last one, every week as before', (await page.inputValue('#rp-rule')) === 'week' && c2.length === 4 && c2.every(x => x[0] > made[5].date && x[1]), JSON.stringify(c2));
  await page.fill('#rp-count', '1'); await page.click('#rp-save'); await sleep(350);
  ok('…into the same group', (await list()).filter(b => b.repeatId === made[0].repeatId).length === 8);
  await page.click('#rp-undo'); await sleep(350);
  ok('Undo there takes only the new one', (await list()).filter(b => b.repeatId === made[0].repeatId).length === 7);

  /* ---------------- delete the later ones ---------------- */
  await page.evaluate(id => import('./js/store.js').then(s => s.upsert('files', { id: 'f6', of: 'booking', ownerId: id, name: 'x', type: 'image/png', size: 1, at: 1 })), made[4].id);
  await page.evaluate(id => import('./js/store.js').then(s => s.patch('bookings', id, { status: 'settled' })), made[5].id);
  await repeat(made[3].id); await page.click('#rp-later'); await sleep(250);
  ok('Delete the later ones… asks, says how many, and warns of a paid one', (await page.innerText('#rp-del-yes')) === 'Delete 2 rehearsals' && /invoice or is paid/.test(await page.innerText('.sheet >> nth=-1')));
  await page.locator('.sheet', { hasText: 'Keep them' }).last().getByText('Keep them').click(); await sleep(200);
  ok('Keep them keeps them', (await list()).filter(b => b.repeatId === made[0].repeatId).length === 7);
  await page.click('#rp-later'); await sleep(250); await page.click('#rp-del-yes'); await sleep(400);
  const left = (await list()).filter(b => b.repeatId === made[0].repeatId);
  ok('…Delete takes the two after it, with their files, and the sheet says 5 of 5 with no more to delete', left.length === 5 && (await page.evaluate(() => import('./js/store.js').then(s => s.db.files.length))) === 0 && (await page.innerText('#rp-at')) === '5 of 5' && (await page.locator('#rp-later').count()) === 0 && (await page.locator('.rp-head').textContent()) === 'Before this');
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- odd data ---------------- */
  await put([{ id: 't-odd', kind: 'show', status: 'done', client: 'The Typed', date: iso(40), endDate: iso(41), people: 'x', budget: [null, 'a'], repeatId: 'alone' }, { id: 't-same', kind: 'show', status: 'offer', client: ' the typed ', date: iso(48) }, { id: 't-none', kind: 'other', title: 'No day', date: '' }]);
  await repeat('t-odd');
  ok('a booking alone in its group, with odd fields, gets the form; a band typed the same is booked on the second day too', same((await chips()).map(x => x[2]), [true, false, false, false]) && (await page.inputValue('#rp-status')) === 'hold');
  await page.keyboard.press('Escape'); await sleep(200);
  await show('t-none'); ok('a booking with no date has no Repeat', !(await moreNames(page, HEAD)).includes('Repeat…'));

  /* ---------------- roles, small screens, read-only ---------------- */
  await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('audiophile'))); await sleep(350);
  await repeat('s-show1');
  ok('an Audiophile repeats a gig, in its own words', /new gigs/.test(await page.innerText('#rp-sum')) && !/deal|invoice/i.test(await page.innerText('.sheet')), await page.innerText('.sheet'));
  await page.keyboard.press('Escape'); await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('all'))); await sleep(350);
  if (LEG === 'on') {
    await repeat('s-show1'); const n = (await list()).length;
    await page.evaluate(() => import('./js/store.js').then(s => { window.gate6 = true; s.setGate(() => false); }));
    await page.click('#rp-save'); await sleep(200);
    ok('read-only: nothing is made and the sheet stays', (await list()).length === n && (await page.locator('#rp-save').count()) === 1);
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(null))); await page.keyboard.press('Escape'); await sleep(200);
  }
  if (shots) { await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await repeat('s-show1'); await page.fill('#rp-count', '20'); await shot('form-dark'); await page.keyboard.press('Escape'); await repeat(made[0].id); await shot('series-dark'); await page.keyboard.press('Escape'); }
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  const fits = () => page.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
  await repeat('s-show1'); const f1 = await fits(); await shot('form-320'); await page.click('#rp-save'); await sleep(350);
  const t = await page.evaluate(() => { const r = document.querySelector('.rp-toast').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
  await shot('undo-320'); await repeat('s-show1'); const f2 = await fits(); await shot('series-320');
  ok('320 px, Extra large text: no sideways scroll, and the message fits', f1 && f2 && t, JSON.stringify([f1, f2, t]));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
