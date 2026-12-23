// Stand-in list (js/stand-ins.js; docs/developers.md, The next thirty, 13): the sheet under People's More, + Stand-in (a
// person in People, or a new one), the search by what they play and by an act or a show, who is free that day, call and
// message links, Find a stand-in in the line-up's away warning, broken data, a read-only role, and 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, typePick } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b13-${n}.png` }); };
  const role = id => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(300));
  const person = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(typeof i === 'string' && s.byId('people', i) || s.db.people.find(p => p.name === i) || null))), id);
  const text = () => topSheet(page).innerText();
  const answer = () => page.locator('.si .aw-answer').innerText();
  const names = () => page.locator('.si-row strong').allInnerTexts();
  const rowOf = n => page.locator('.si-row', { hasText: n });
  const openIt = async () => { await go(page, 'people'); await moreTool(page, 'Stand-ins'); await page.waitForSelector('.sheet .si'); await sleep(200); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const box = async (id = 's-show1') => { await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(500); const b = page.locator('#blk-lineup'); await b.locator('summary').first().click(); await sleep(300); return b; };
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || (s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });

  // The way in, by role, and the empty sheet
  await role('scout'); await go(page, 'people');
  ok('a scout has no such tool', !(await moreNames(page)).includes('Stand-ins'));
  await role('all'); await openIt();
  ok('empty: one sentence and one button', /who can cover/.test(await text()) && (await topSheet(page).locator('.sheet-body button').count()) === 1, await text());

  // + Stand-in: someone in People
  await page.click('#si-add'); await sleep(300);
  let f = topSheet(page);
  ok('at most five fields in view, the songs folded', (await f.locator('.field:visible').count()) <= 5 && !(await f.locator('.si-songs').evaluate(d => d.open)));
  await f.locator('button[type=submit]').click(); await sleep(200);
  ok('nobody named: it is not saved', (await f.locator('form').count()) === 1);
  await typePick(f, 'personId', 'Marc', 'Marcus Bell'); await sleep(150);
  ok('picked: what they play is filled in, and no phone is asked for', (await f.locator('[data-key=plays]').inputValue()) === 'Guitar' && !(await f.locator('[data-key=phone]').isVisible()));
  await f.locator('[data-key=plays]').fill('Guitar, bass');
  await f.locator('.si-songs summary').click();
  for (const s of ['Harbour Lights', 'Low Tide', 'Glasshouse']) await f.getByLabel(s).check();
  ok('the closed fold counts them', /3 songs/.test(await f.locator('.si-songs summary').innerText()));
  await f.locator('[data-key=note]').fill('Two weeks’ notice <b>x</b>');
  await shot('form');
  await f.locator('button[type=submit]').click(); await sleep(400);
  let p = await person('s-marcus');
  ok('kept on the person, in the shape other tools read', p.standin.on === true && p.standin.plays === 'Guitar, bass' && p.standin.songIds.slice().sort().join() === 's-sable1,s-song1,s-song3' && p.standin.note === 'Two weeks’ notice <b>x</b>' && p.phone === '+1 555 0150' && p.rate === 180, JSON.stringify(p));
  ok('he is on the list, with what he plays and his songs', /Marcus Bell/.test(await text()) && /Guitar, bass · 3 songs/.test(await text()), await text());

  // Someone new
  await page.click('#si-add'); await sleep(300); f = topSheet(page);
  await f.locator('[data-key=personId]').fill('Nina Okafor'); await f.locator('[data-key=phone]').fill('+1 555 0199'); await f.locator('[data-key=plays]').fill('Keys, bass');
  await f.locator('button[type=submit]').click(); await sleep(400);
  p = await person('Nina Okafor');
  ok('a new name is added to People too', !!p && p.group === 'session' && p.phone === '+1 555 0199' && p.standin.on === true && p.standin.plays === 'Keys, bass', JSON.stringify(p));
  const nina = p.id;

  // Six songs of the set for Nina, one with nothing readable, one off the list; then the search
  await page.evaluate(([n, away]) => import('./js/store.js').then(s => s.update(d => {
    const at = i => d.people.find(x => x.id === i);
    at(n).standin.songIds = ['s-song1', 's-song2', 's-song3', 's-song4', 's-song5', 's-song6', 'gone'];
    d.people.push({ id: 'k1', name: 'Kit Moss', group: 'session', phone: 0, email: 'kit@example.com', standin: { on: true, plays: 'Bass', songIds: 'x' } }, { id: 'k2', name: 'Lou Off', standin: { on: false, plays: 'Bass' } }, { id: 'k3', name: 'Mo Odd', standin: 7 });
    d.away.push({ id: 'aw1', personId: 's-marcus', from: away, to: away });
  })), [nina, iso(5)]); await sleep(300);
  ok('those off the list stay off, and odd data breaks nothing', (await names()).join() === 'Kit Moss,Marcus Bell,Nina Okafor' && !/undefined|NaN|object/.test(await text()), (await names()).join());
  await page.fill('#si-q', 'KEYS'); await sleep(150);
  ok('what they play finds Nina', (await names()).join() === 'Nina Okafor' && (await page.evaluate(() => document.activeElement.id)) === 'si-q');
  await page.fill('#si-q', 'tuba'); await sleep(150);
  ok('no match says so, with a way back', /No stand-in matches “tuba”/.test(await text()) && (await page.locator('.si-row').count()) === 0);
  await page.getByRole('button', { name: 'Show everyone' }).click(); await sleep(150);
  ok('and shows everyone again', (await names()).length === 3);
  await page.fill('#si-q', 'bass');
  await page.selectOption('#si-for', 'b:s-show1'); await sleep(200);
  ok('for a show: the free ones first, the best match on top, the one away last', (await names()).join() === 'Nina Okafor,Kit Moss,Marcus Bell', (await names()).join());
  ok('how much of the set each knows', /Knows 6 of 8 in the set/.test(await rowOf('Nina').innerText()) && /Knows 2 of 8 in the set/.test(await rowOf('Marcus').innerText()));
  ok('who is free that day, and who is not', /Free/.test(await rowOf('Nina').innerText()) && /⚠ Away/.test(await rowOf('Marcus').innerText()) && !/Free/.test(await rowOf('Marcus').innerText()));
  ok('the answer first', /^2 people are free on /.test(await answer()), await answer());
  const sms = decodeURIComponent(await rowOf('Nina').locator('a[href^="sms:"]').getAttribute('href'));
  ok('call, and a message that asks, with no money', (await rowOf('Nina').locator('a[href="tel:+15550199"]').count()) === 1 && /^sms:\+15550199\?&body=Hi Nina, could you stand in with The Night Owls at The Lantern Rooms on /.test(sms) && !/\$/.test(sms), sms);
  ok('no phone number: an email instead', (await rowOf('Kit').locator('a[href^="mailto:kit@example.com"]').count()) === 1 && (await rowOf('Kit').locator('a').count()) === 1);
  await shot('show');
  await page.evaluate(([n, d]) => import('./js/store.js').then(s => s.upsert('bookings', { id: 'clash1', kind: 'show', status: 'confirmed', date: d, venueName: 'Harbour Hall', people: [n] })), [nina, iso(5)]); await sleep(300);
  ok('booked elsewhere that day: said, and no longer first', /⚠ Booked: Harbour Hall/.test(await rowOf('Nina').innerText()) && (await names())[0] === 'Kit Moss' && /^Kit is free on /.test(await answer()), await answer());
  await page.selectOption('#si-for', 'a:s-owls'); await sleep(200);
  ok('for an act: its songs, and no day', /Knows 6 of 8 songs/.test(await rowOf('Nina').innerText()) && (await names())[0] === 'Nina Okafor' && !/Free|⚠/.test(await page.locator('.si .list').innerText()));
  await page.evaluate(() => import('./js/store.js').then(s => { s.remove('bookings', 'clash1'); s.remove('acts', 's-owls'); })); await sleep(300);
  ok('the act deleted meanwhile: back to everything', (await page.locator('#si-for').inputValue()) === '' && (await names()).length === 3);
  await page.reload(); await page.waitForSelector('#deck .dk-next');

  // Edit, and off the list
  await openIt(); await rowOf('Marcus').locator('.pt-open').click(); await sleep(300); f = topSheet(page);
  ok('a tap edits him, with his songs ticked', (await f.innerText()).includes('Marcus Bell') && (await f.locator('.si-songs input:checked').count()) === 3 && (await f.locator('[data-key=plays]').inputValue()) === 'Guitar, bass');
  await f.locator('.btn.danger').click(); await sleep(400);
  p = await person('s-marcus');
  ok('Take off keeps him in People, and his songs for next time', !!p && p.standin.on === false && p.standin.songIds.length === 3 && !(await names()).includes('Marcus Bell'));
  await page.click('#si-add'); await sleep(300); f = topSheet(page); await typePick(f, 'personId', 'Marc', 'Marcus Bell'); await sleep(150);
  ok('put back: his songs are ticked again', (await f.locator('.si-songs input:checked').count()) === 3 && (await f.locator('[data-key=plays]').inputValue()) === 'Guitar, bass');
  await f.locator('button[type=submit]').click(); await sleep(400);

  // Many: a short list
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { for (let i = 0; i < 6; i++) d.people.push({ id: 'm' + i, name: 'Player ' + i, standin: { on: true, plays: 'Drums', songIds: [] } }); }))); await sleep(300);
  ok('many: five, then Show all (9)', (await page.locator('.si-row').count()) === 5 && (await page.locator('#si-all').innerText()) === 'Show all (9)');
  await page.click('#si-all'); await sleep(150);
  ok('Show all shows them', (await page.locator('.si-row').count()) === 9);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.people = d.people.filter(x => !/^m\d/.test(x.id)); })));
  await closeAll();

  // The line-up: only when someone is away
  let b = await box();
  ok('nobody on the line-up is away: nothing new on the page', !/stand-in/i.test(await b.innerText()));
  await page.evaluate(d => import('./js/store.js').then(s => s.upsert('away', { id: 'aw2', personId: 's-leo', from: d, to: d })), iso(5)); await sleep(400);
  const btn = page.locator('#blk-lineup .bk-clashes').getByRole('button', { name: 'Find a stand-in' });
  ok('Leo away: the warning has one Find a stand-in', (await btn.count()) === 1 && (await page.getByRole('button', { name: 'Find a stand-in' }).count()) === 1);
  await btn.scrollIntoViewIfNeeded(); await shot('lineup'); await btn.click(); await page.waitForSelector('.sheet .si'); await sleep(200);
  ok('it opens for that show, with what Leo plays', (await page.locator('#si-for').inputValue()) === 'b:s-show1' && (await page.locator('#si-q').inputValue()) === 'Bass' && (await names())[0] === 'Nina Okafor', (await names()).join());
  await closeAll();
  await role('scout'); await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(500);
  ok('a scout is not offered it', (await page.getByRole('button', { name: 'Find a stand-in', includeHidden: true }).count()) === 0);
  await role('all');

  // Dark, for the pictures; then extra large text at 320 px
  if (shots) { await page.evaluate(() => document.documentElement.setAttribute('data-scheme', 'dark')); await openIt(); await page.selectOption('#si-for', 'b:s-show1'); await sleep(200); await shot('dark'); await page.click('#si-add'); await sleep(300); await shot('dark-form'); await closeAll(); }
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('people', 's-marcus', { name: 'Bartholomew Llanfairpwllgwyngyll' })));
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('tourbook-prefs') || '{}'), text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt();
  await page.selectOption('#si-for', 'b:s-show1'); await sleep(200);
  ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320');
  await rowOf('Bartholomew').locator('.pt-open').click(); await sleep(300); ok('…nor in the form', !(await wide())); await shot('320-form'); await closeAll();

  if (LEG === 'on') { // the free days over: read-only
    await page.evaluate(() => import('./js/store.js').then(s => { s.setGate(() => false); })); await openIt();
    await page.click('#si-add'); await sleep(300); f = topSheet(page);
    await f.locator('[data-key=personId]').fill('Refused Person'); await f.locator('button[type=submit]').click(); await sleep(300);
    ok('refused: nothing is saved', !(await person('Refused Person')));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
