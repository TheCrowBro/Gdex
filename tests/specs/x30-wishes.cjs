// The wish list (item 30): bands to see, from Acts → More for a scout, the Audiophile and Jack of Trades. Adding one by
// picking or typing, newest first, the next show beside it, Seen since with the score, on and off from the act's More, the
// ⭐ on a card, “On your wish list!” on a new gig, a damaged backup, read-only, large text, no errors.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, typePick } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const role = r => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r).then(() => sleep(300));
  const iso = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const act = name => page.evaluate(n => import('./js/store.js').then(s => { const a = s.db.acts.find(x => x.name === n); return a ? JSON.parse(JSON.stringify(a)) : null; }), name);
  const put = (list, items) => page.evaluate(([l, xs]) => import('./js/store.js').then(s => { for (const x of xs) s.upsert(l, x); }), [list, items]);
  const shot = n => SHOTS && page.screenshot({ path: `${SHOTS}/i30-${n}.png` });
  const closeAll = async () => { await page.evaluate(() => import('./js/util.js').then(m => m.closeSheets())); await sleep(250); };
  const openIt = async () => { await go(page, 'acts'); if (await page.locator('.ac-view').count()) { await page.click('.ac-view .back-btn'); await sleep(300); } await moreTool(page, 'Wish list'); await page.waitForSelector('.sheet .ws'); await sleep(200); };
  const toast = async () => page.evaluate(() => ([...document.querySelectorAll('.toast')].pop() || {}).textContent || '');
  const names = () => page.$$eval('.ws > .ws .ws-row strong', els => els.map(e => e.textContent));
  const add = async (name, note, pick = null) => { await page.click('#ws-add'); await sleep(250); const f = topSheet(page); await typePick(f, 'actId', name, pick); if (note) await f.locator('[data-key=note]').fill(note); await f.locator('button[type=submit]').click(); await sleep(350); };

  for (const [r, on] of [['producer', 0], ['manager', 0], ['band', 0], ['solo', 0], ['scout', 1], ['audiophile', 1], ['all', 1]]) { await role(r); await go(page, 'acts'); ok(`${r}: ${on ? 'has' : 'no'} Wish list under More`, (await moreNames(page)).includes('Wish list') === !!on); }

  await role('audiophile'); await openIt();
  ok('empty: one sentence and one button, in the role’s word', (await page.locator('.ws .empty p').count()) === 1 && (await page.locator('.ws button').count()) === 1 && (await page.textContent('#ws-add')) === '+ Band');
  await shot('empty');
  await page.click('#ws-add'); await sleep(250); await topSheet(page).locator('[data-key=actId]').fill('  '); await topSheet(page).locator('button[type=submit]').click(); await sleep(200);
  ok('no name: the form stays', (await topSheet(page).getAttribute('aria-label')) === 'Add to wish list'); await topSheet(page).locator('.form-actions .btn.ghost').click(); await sleep(200);
  await add('Velvet Harbour Lights', 'Sam says they’re great live');
  let a = await act('Velvet Harbour Lights');
  ok('a new name makes the band and wishes for it', !!a && a.wish.note === 'Sam says they’re great live' && a.wish.at > 0, JSON.stringify(a));
  ok('…and says so', (await toast()) === 'On your wish list', await toast());
  const known = await page.evaluate(() => import('./js/store.js').then(s => ({ id: s.db.acts[0].id, name: s.db.acts[0].name, n: s.db.acts.length })));
  await add(known.name.slice(0, 4), '', known.name);
  ok('one you have is wished for, not made again', !!(await act(known.name)).wish && (await page.evaluate(() => import('./js/store.js').then(s => s.db.acts.length))) === known.n);
  ok('newest first', (await names()).join('|') === `${known.name}|Velvet Harbour Lights`, (await names()).join('|'));
  await add('velvet harbour lights', 'New note');
  ok('already on it: the note is kept, nothing twice', (await act('Velvet Harbour Lights')).wish.note === 'New note' && (await names()).length === 2 && /already/.test(await toast()), await toast());

  // A gig saved for a wished-for band
  await closeAll();
  const newShow = async (name, date) => { await page.evaluate(d => import('./js/pages/bookings.js').then(m => m.newBooking({ kind: 'show', blankAct: true, date: d })), date); await sleep(350); const f = topSheet(page); await typePick(f, 'actId', name, name); await typePick(f, 'venueId', 'Lantern', 'The Lantern Rooms'); await f.locator('button[type=submit]').click(); await sleep(350); };
  await put('venues', [{ id: 'v-lan', name: 'The Lantern Rooms' }]);
  await newShow('Velvet Harbour Lights', await iso(40));
  ok('the toast: On your wish list!', / added\. On your wish list!$/.test(await toast()), await toast());
  await newShow('Velvet Harbour Lights', await iso(-300)); ok('not for a gig long past', !/wish/.test(await toast()), await toast());
  await openIt();
  const gig = await page.textContent(`#ws-${a.id} .ws-gig`), short = await page.evaluate(d => import('./js/util.js').then(u => u.parseISO(d).getFullYear() === new Date().getFullYear() ? u.fmtShort(d) : u.parseISO(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })), await iso(40));
  ok('its row shows the gig: day and place', gig === `🎟 ${short} · The Lantern Rooms`, gig);
  ok('the head: how many, and the next', /^2 bands to see/.test(await page.textContent('.ws-sum')) && /Next: /.test(await page.textContent('.ws-sum')), await page.textContent('.ws-sum'));
  ok('one main button', (await page.locator('.ws .btn.primary').count()) === 1);
  await page.click(`#ws-${a.id}`); await sleep(250); await shot('one');
  ok('a tap: the band, one main button to the gig', (await page.textContent('#ws-main')) === 'Open the gig' && (await topSheet(page).locator('.btn.primary').count()) === 1);
  const at0 = (await act('Velvet Harbour Lights')).wish.at; await moreTool(page, 'Edit the note', '.sheet .actions'); await sleep(300); await topSheet(page).locator('textarea').fill('Hear Lanterns live'); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  ok('the note changes, the wish’s day stays', (a = await act('Velvet Harbour Lights')).wish.note === 'Hear Lanterns live' && a.wish.at === at0);
  await page.click('#ws-main'); await sleep(400); ok('…and it opens', /Velvet Harbour Lights/.test(await page.innerText('.bk-page')) && !(await page.locator('.sheet').count()));

  // The star, and the act's More
  await go(page, 'acts');
  const stars = () => page.evaluate(() => import('./js/pages/acts.js').then(m => import('./js/store.js').then(s => s.db.acts.filter(m.onWishList).map(x => x.name).sort().join('|'))));
  ok('wished ones only', (await stars()) === [known.name, 'Velvet Harbour Lights'].sort().join('|'), await stars());
  await page.evaluate(id => import('./js/pages/acts.js').then(m => m.openActCard(id)), a.id); await sleep(300);
  ok('a ⭐ on its card', (await page.locator(`.ac-card[data-id="${a.id}"] .ac-wish`).count()) === 1); await shot('card');
  await page.evaluate(id => import('./js/pages/acts.js').then(m => m.openAct(id)), a.id); await sleep(350);
  const H = '.ac-view .page-head';
  ok('its page: Delete and Take off, in order by name', (await moreNames(page, H)).slice(-2).join('|') === 'Delete this act|Take off the wish list', (await moreNames(page, H)).join('|'));
  await moreTool(page, 'Take off the wish list', H); await sleep(400);
  ok('off it: the key is gone, the band stays', (a = await act('Velvet Harbour Lights')) && !('wish' in a) && (await moreNames(page, H)).includes('Add to wish list'));
  await moreTool(page, 'Add to wish list', H); await sleep(400); ok('and on again', !!(await act('Velvet Harbour Lights')).wish && (await toast()) === 'On your wish list');
  await role('band'); ok('a band: no star, no row under More', (await stars()) === '' && !(await moreNames(page, H)).some(n => /wish/i.test(n))); await role('audiophile');

  // Seen since
  const seen = (id, s) => page.evaluate(([i, e]) => import('./js/store.js').then(st => st.update(d => { const x = d.acts.find(r => r.id === i); x.seen = [...(x.seen || []), { id: 'sn' + Math.random(), savedAt: Date.now(), where: 'Harbour Hall', ...e }]; })), [id, s]);
  await seen(a.id, { date: await iso(-20), rating: 60 }); await openIt();
  ok('an older night logged now: still to see', (await names()).includes('Velvet Harbour Lights'));
  await seen(a.id, { date: await iso(0), rating: 82 }); await sleep(250);
  ok('seen since: it leaves the list', !(await names()).includes('Velvet Harbour Lights') && /Seen since \(1\)/.test(await page.textContent('#ws-seen')) && !(await page.locator('.ws details').evaluate(d => d.open)));
  await page.click('#ws-seen'); await sleep(250); await shot('seen');
  ok('…with where and the score', /Harbour Hall/.test(await page.textContent(`#ws-${a.id}`)) && /82\/100/.test(await page.textContent(`#ws-${a.id}`)));
  await page.click(`#ws-${a.id}`); await sleep(250); await page.click('#ws-main'); await sleep(350); await closeAll(); await openIt();
  ok('Want to see them again: back on the list, first', (await names())[0] === 'Velvet Harbour Lights', (await names()).join('|'));
  await page.click(`#ws-${a.id}`); await sleep(250); await moreTool(page, 'Take off the wish list', '.sheet .actions'); await sleep(350);
  ok('taken off from its sheet, which closes', (await topSheet(page).getAttribute('aria-label')) === 'Wish list' && !(await names()).includes('Velvet Harbour Lights'));
  await closeAll();

  // Two of one name; a long list; a damaged backup
  await put('acts', [{ id: 't1', name: 'Twin' }, { id: 't2', name: 'Twin' }]); await openIt();
  await page.click('#ws-add'); await sleep(250); await topSheet(page).locator('[data-key=actId]').fill('Twin'); await topSheet(page).locator('button[type=submit]').click(); await sleep(250);
  ok('two of that name: a pick is asked for', (await topSheet(page).getAttribute('aria-label')) === 'Add to wish list'); await closeAll();
  const now = Date.now();
  await put('acts', [{ id: 'w1', name: 'Bad One', wish: true, seen: 'x' }, { id: 'w2', name: 'Bad Two', wish: { at: 'soon', note: 5 }, seen: [null, { date: '2020-01-01' }] }, { id: 'w3', name: 'By Day', wish: { at: '2026-01-02' } }, ...[1, 2, 3, 4, 5, 6].map(i => ({ id: 'l' + i, name: `Band ${i}`, wish: { at: now + i, note: '' } }))]);
  await openIt();
  ok('six rows, then Show all', (await names()).length === 6 && /^Show all \(9\)$/.test(await page.textContent('#ws-all-to')), (await names()).join('|') + await page.locator('#ws-all-to').textContent());
  await page.click('#ws-all-to'); await sleep(250); ok('shown', (await names()).length === 9 && (await names()).includes('Bad Two') && !(await names()).includes('Bad One')); await shot('list'); await closeAll();

  // Dark, then 320 px with extra large text
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await page.evaluate(([x, d]) => import('./js/store.js').then(s => s.update(db => { db.acts = db.acts.filter(a => !/^(l[2-6]|w\d|t\d)$/.test(a.id)); db.acts.find(a => a.id === 'l1').seen = [{ id: 'z', date: d, rating: 91, where: 'Harbour Hall', savedAt: Date.now() + 999 }]; db.acts.find(a => a.id === x).wish = { at: Date.now(), note: 'Sam says they’re great live' }; })), [a.id, await iso(0)]);
  await openIt(); await page.click('#ws-seen'); await sleep(250); await shot('dark');
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || (s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });
  await openIt(); await page.click('#ws-seen'); ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320');
  await page.click(`#ws-${a.id}`); await sleep(250); ok('…nor one band', !(await wide())); await shot('320-one'); await closeAll(); ok('…nor the page', !(await wide()));

  if (LEG === 'on') {
    // The free days over: the free Audiophile keeps the whole of it.
    await page.evaluate(() => { localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: Date.now() - 90 * 864e5, seen: Date.now() })); return import('./js/kv.js').then(k => k.kvSet('licence-days', { first: Date.now() - 90 * 864e5, seen: Date.now() })); });
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt(); await add('Free As Air', 'Free'); ok('days over, the Audiophile adds a wish', !!((await act('Free As Air')) || {}).wish);
    await page.click(`#ws-${(await act('Free As Air')).id}`); await sleep(250); await page.click('#ws-main'); await sleep(350); ok('…and a gig for it', (await topSheet(page).getAttribute('aria-label')) === 'New show' || /gig/i.test(await topSheet(page).getAttribute('aria-label')), await topSheet(page).getAttribute('aria-label')); await closeAll();
  }
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); await openIt();
  await page.click(`#ws-${a.id}`); await sleep(250); await moreTool(page, 'Take off the wish list', '.sheet .actions'); await sleep(300);
  ok('refused: nothing changes, nothing claims to', !!(await act('Velvet Harbour Lights')).wish && !/Taken off/.test(await toast()));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
