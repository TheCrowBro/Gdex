// Pitches (item 9 of the thirty; js/pitches.js): the way in from Bookings → More, the empty sheet, a new pitch from a saved
// venue and from a typed one, one tap from stage to stage, the chase date, the calendar's one line, Booked making a
// linked booking (and a cancelled form changing nothing), the email draft, folds and long lists, deleted venues and
// odd stored data, the roles, 320 px with extra-large text, and no errors in the console.
const { open, ok, sleep, go, topSheet, toMonth, moreTool, moreNames, typePick } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = n => (shots ? page.screenshot({ path: `${shots}/i09-${n}.png` }) : null);
  const db = l => page.evaluate(x => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db[x]))), l);
  const role = id => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(350));
  const iso = n => page.evaluate(d => Promise.all([import('./js/util.js'), import('./js/bookings-kit.js')]).then(([u, k]) => k.addDays(u.todayISO(), d)), n);
  const seed = list => page.evaluate(x => import('./js/store.js').then(s => { s.update(d => { d.pitches = x; }); }), list).then(() => sleep(250));
  const names = g => page.$$eval(`.sheet [data-group=${g}] .pt-open strong`, e => e.map(x => x.textContent));
  const openIt = async () => { await go(page, 'bookings'); await moreTool(page, 'Pitches'); await page.waitForSelector('.sheet[aria-label=Pitches]'); await sleep(200); };
  const shut = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const today = await iso(0), ten = await iso(10), venue = (await db('venues')).find(v => v.contact && v.email) || (await db('venues'))[0];

  /* ---------------- empty, then a pitch ---------------- */
  await go(page, 'bookings');
  ok('nothing pitched: no line on Bookings', !(await page.locator('#bk-pitches').count()));
  await openIt();
  ok('an empty sheet: one sentence and one button', (await topSheet(page).locator('.empty').count()) === 1 && (await topSheet(page).locator('.sheet-body button').count()) === 1);
  await shot('empty');
  await page.click('#pt-add'); await sleep(300);
  let f = topSheet(page);
  const inView = await f.locator('.form > .field:not(details)').count();
  ok('the form asks for five things, the rest folded', inView === 5 && (await f.locator('details.twirl:not([open]) .field').count()) === 3, String(inView));
  await f.locator('button[type=submit]').click(); await sleep(200);
  ok('a pitch needs a venue', !(await db('pitches')).length && (await page.locator('.sheet[aria-label="New pitch"]').count()) === 1);
  await typePick(f, 'venueId', venue.name);
  ok('a saved venue fills in its contact', (await f.locator('[data-key=contact]').inputValue()) === (venue.contact || '') && (await f.locator('[data-key=email]').inputValue()) === (venue.email || ''));
  await typePick(f, 'actId', 'The Night Owls');
  await shot('form');
  await f.locator('button[type=submit]').click(); await sleep(300);
  let p = (await db('pitches'))[0];
  ok('it is stored To send, with its venue and act', p && p.venueId === venue.id && p.venueName === venue.name && p.actId === 's-owls' && p.stage === 'todo' && !p.chaseOn, JSON.stringify(p));
  ok('it is listed under To send, as not sent', (await names('todo')).join() === venue.name && /Not sent yet/.test(await page.locator('.pt-row').innerText()));

  /* ---------------- one tap at a time ---------------- */
  await page.click(`#pt-go-${p.id}`); await sleep(300);
  p = (await db('pitches'))[0];
  ok('Sent: today, and a chase 10 days on', p.stage === 'sent' && p.sentAt === today && p.chaseOn === ten, JSON.stringify(p));
  ok('it waits now, and the focus stays on its button', (await names('waiting')).length === 1 && (await page.evaluate(() => document.activeElement.id)) === `pt-go-${p.id}`);
  await page.click(`#pt-go-${p.id}`); await sleep(300);
  ok('Replied', (await db('pitches'))[0].stage === 'replied');

  /* ---------------- Booked ---------------- */
  const had = (await db('bookings')).length;
  await page.click(`#pt-go-${p.id}`); await page.waitForSelector('.sheet form'); await sleep(300);
  f = topSheet(page);
  ok('Booked opens a new show with the venue, act and contact filled in', (await f.locator('[data-key=venueId]').getAttribute('data-id')) === venue.id && (await f.locator('[data-key=actId]').getAttribute('data-id')) === 's-owls' && (await f.locator('[data-key=contactEmail]').inputValue()) === (venue.email || ''));
  await shut();
  ok('a form that is cancelled changes nothing', (await db('pitches'))[0].stage === 'replied' && (await db('bookings')).length === had);
  await openIt(); await page.click(`#pt-go-${p.id}`); await page.waitForSelector('.sheet form'); await sleep(300);
  await topSheet(page).locator('button[type=submit]').click(); await sleep(500);
  p = (await db('pitches'))[0];
  const made = (await db('bookings')).find(b => b.id === p.bookingId);
  ok('saved: the pitch is Booked and linked to its show', p.stage === 'booked' && made && made.kind === 'show' && made.venueId === venue.id && made.actId === 's-owls', JSON.stringify(p));
  ok('…and the show’s page is open with no sheet over it', (await page.locator('.bk-page').count()) === 1 && !(await page.locator('.sheet').count()));

  /* ---------------- the line, the order, the folds ---------------- */
  const past = await iso(-2), older = await iso(-20), soon = await iso(5);
  await seed([
    { id: 'p1', venueName: 'Later Hall', stage: 'sent', sentAt: older, chaseOn: soon },
    { id: 'p2', venueName: 'Late Rooms', actName: 'Typed Band', contact: 'Rosa Lind', email: 'rosa@example.com', stage: 'sent', sentAt: older, chaseOn: past },
    { id: 'p3', venueName: 'Today Club', actId: 's-owls', stage: 'replied', sentAt: older, chaseOn: today },
    { id: 'p4', venueName: 'Fresh Bar', stage: 'todo' },
    { id: 'p5', venueName: 'Done Deal', stage: 'booked', chaseOn: past },
    { id: 'p6', venueName: 'Not Us', stage: 'no', chaseOn: past },
    { id: 'p7', venueId: 'gone', venueName: 42, actId: {}, stage: 'zzz', sentAt: 7, chaseOn: 'soon', notes: [], email: null },
  ]);
  await toMonth(page);
  ok('Bookings says what is due, in one line', (await page.locator('#bk-pitches').innerText()).startsWith('2 pitches to chase'), await page.locator('.due-line').allInnerTexts().then(x => x.join()));
  await shot('bookings');
  await page.click('#bk-pitches'); await page.waitForSelector('.sheet[aria-label=Pitches]'); await sleep(250);
  ok('To chase first, the longest due on top; then Waiting, then To send', (await names('due')).join() === 'Late Rooms,Today Club' && (await names('waiting')).join() === 'Later Hall' && (await page.$$eval('.sheet [data-group]', e => e.map(x => x.dataset.group).join())) === 'due,waiting,todo,booked,no');
  ok('odd stored data still reads as a pitch', (await names('todo')).sort().join() === 'Fresh Bar,Unnamed venue');
  ok('Booked and No are folded, with counts', (await page.locator('.sheet details[data-group]:not([open])').count()) === 2 && /Booked \(1\)/.test(await page.locator('#pt-fold-booked').innerText()) && /No \(1\)/.test(await page.locator('#pt-fold-no').innerText()));
  ok('one filled button', (await page.locator('.sheet .btn.primary').count()) === 1);
  await shot('list');
  if (shots) { await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await shot('list-dark'); }
  await page.click('#pt-fold-no'); await sleep(100);
  await page.click('#pt-go-p2'); await sleep(300);
  const p2 = (await db('pitches')).find(x => x.id === 'p2');
  ok('Chased: still sent on the same day, due again 10 days on', p2.stage === 'sent' && p2.sentAt === older && p2.chaseOn === ten && (await names('due')).join() === 'Today Club');
  ok('a fold stays open when the list changes', await page.locator('details[data-group=no]').evaluate(d => d.open));

  /* ---------------- one pitch ---------------- */
  await page.click('#pt-p2'); await page.waitForSelector('.sheet[aria-label=Pitch]'); await sleep(250);
  const mail = decodeURIComponent(await page.getAttribute('#pt-email', 'href'));
  ok('its email: to the contact, a short reminder to change', mail.startsWith('mailto:rosa@example.com?subject=Re: Typed Band at Late Rooms') && /Hi Rosa,/.test(mail) && /Typed Band at Late Rooms/.test(mail), mail);
  ok('all five stages, the one it is at marked', (await page.locator('.pt-stages .chip').allInnerTexts()).join() === 'To send,Sent,Replied,Booked,No' && (await page.locator('.pt-stages [aria-pressed=true]').innerText()) === 'Sent');
  await shot('pitch');
  await page.click('#pt-to-booked'); await page.waitForSelector('.sheet form'); await sleep(300);
  f = topSheet(page);
  ok('a typed venue and act go into the booking as typed', (await f.locator('[data-key=venueId]').inputValue()) === 'Late Rooms' && (await f.locator('[data-key=actId]').inputValue()) === 'Typed Band');
  await shut(); await openIt();
  await page.click('#pt-p2'); await sleep(300); await page.click('#pt-to-no'); await sleep(300);
  ok('No: one tap, back on the list', (await db('pitches')).find(x => x.id === 'p2').stage === 'no' && (await page.locator('.sheet').count()) === 1 && (await page.evaluate(() => !!document.activeElement.closest('.sheet'))));
  await page.click('#pt-p1'); await sleep(300); await page.click('#pt-edit'); await sleep(300);
  f = topSheet(page); await f.locator('details summary').click(); await f.locator('[data-key=notes]').fill('Try <b>spring</b>'); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('an edit shows at once, as typed', (await page.locator('.sheet[aria-label=Pitch] .prewrap').innerText()) === 'Try <b>spring</b>');
  await page.click('#pt-edit'); await sleep(300); await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('deleted: its sheet goes too', !(await db('pitches')).some(x => x.id === 'p1') && (await page.locator('.sheet').count()) === 1);
  await shut();

  /* ---------------- a long list, a deleted venue ---------------- */
  await seed(Array.from({ length: 8 }, (_, i) => ({ id: 'q' + i, venueId: venue.id, venueName: venue.name, stage: 'todo' })));
  ok('nothing due: no line', !(await page.locator('#bk-pitches').count()));
  await openIt();
  ok('a long group shows five, then all', (await names('todo')).length === 5 && (await page.locator('#pt-all-todo').innerText()) === 'Show all (8)');
  await page.click('#pt-all-todo'); await sleep(150);
  ok('Show all', (await names('todo')).length === 8 && (await page.evaluate(() => !!document.activeElement.closest('.sheet'))));
  await page.evaluate(id => import('./js/store.js').then(s => s.remove('venues', id)), venue.id); await sleep(200);
  ok('a deleted venue leaves its name on the pitch', (await names('todo'))[0] === venue.name);
  await shut();

  /* ---------------- roles ---------------- */
  await seed([{ id: 'r1', venueName: 'The Very Long Name of a Working Men’s Club and Institute', actName: 'A Band With Quite a Long Name', email: 'a.very.long.address.for.bookings@example-of-a-venue.com', stage: 'sent', sentAt: older, chaseOn: past }]);
  for (const r of ['band', 'solo', 'producer', 'manager']) { await role(r); await go(page, 'bookings'); ok(`${r}: Pitches under More, and the line`, (await moreNames(page)).includes('Pitches') && /^1 pitch to chase/.test(await page.locator('#bk-pitches').innerText())); }
  for (const r of ['scout', 'audiophile']) { await role(r); await go(page, 'bookings'); ok(`${r}: neither`, !(await moreNames(page)).includes('Pitches') && !(await page.locator('#bk-pitches').count())); }
  await role('all');

  /* ---------------- small and large ---------------- */
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await openIt();
  const fits = () => page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-body')].pop(); return document.documentElement.scrollWidth <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 1; });
  ok('320 px, extra-large text: the list fits', await fits()); await shot('small-list');
  await page.click('#pt-r1'); await sleep(300); ok('…and one pitch', await fits()); await shot('small-pitch');
  await page.click('#pt-edit'); await sleep(300); ok('…and its form', await fits());
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
