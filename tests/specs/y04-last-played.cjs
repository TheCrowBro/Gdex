// Last played here (the next thirty, 04): the quiet line in a show's Setlist box, when it is there and when it is not,
// the sheet behind it with the songs of both sets ticked, copying that set, broken data, 320 px, and the read-only licence.
const { open, ok, sleep, topSheet } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const S = async (fn, arg) => { const m = await page.evaluateHandle(() => import('./js/store.js')), r = await m.evaluate(fn, arg); await sleep(300); return r; };
  const put = (list, rec) => S((s, [l, r]) => { s.upsert(l, r); }, [list, rec]);
  const shot = n => (SHOTS ? page.screenshot({ path: `${SHOTS}/b04-${n}.png` }) : null);
  const show = async id => {
    await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(400);
    await page.evaluate(() => { for (let p = document.getElementById('blk-setlist'); p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true; }); await sleep(250);
    await page.evaluate(() => document.getElementById('blk-setlist').scrollIntoView({ block: 'start' })); await sleep(150);
  };
  const line = page.locator('#blk-setlist .lp-line');
  const text = async () => ((await line.count()) ? (await line.innerText()).replace(/\s+/g, ' ').trim() : '');
  const day = n => page.evaluate(d => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }, n);

  /* ---------------- the line ---------------- */
  await show('s-show1');
  ok('the same setlist as last time: the line says so', /^Last here .*\d.*: this same setlist ›$/.test(await text()) && (await line.count()) === 1, await text());
  await put('setlists', { id: 't-new', name: 'New set', actId: 's-owls', gap: 20, items: [{ id: 'a', songId: 's-song4' }, { id: 'b', songId: 's-song1' }, { id: 'c', isBreak: true, title: 'SET 2' }, { id: 'd', songId: 's-song7' }, { id: 'e', songId: 's-sable1' }] });
  await S(s => { s.patch('bookings', 's-show1', { setlistId: 't-new' }); });
  ok('another set: how many of these songs were played', / 3 of these songs ›$/.test(await text()), await text());
  await shot('box');

  /* ---------------- the sheet ---------------- */
  await line.click(); await sleep(350);
  const sh = topSheet(page), hits = () => sh.locator('.lp-tick').evaluateAll(l => l.filter(x => x.textContent).length);
  ok('a tap shows what was played, in order, those in this set ticked', (await sh.innerText()).includes('Last played here') && (await sh.locator('.sg-mini-t').allInnerTexts()).join('|') === 'Static Hearts|Harbour Lights|Northbound|Lanterns|Paper Moon|Ghost Signal|Low Tide|Last Ferry Home' && (await hits()) === 3, (await sh.innerText()).slice(0, 300));
  ok('…the answer first: the songs, the time, how many are in both', /8 songs · 33:39/.test(await sh.locator('.lp-answer').innerText()) && /3 of them are in this show’s set/.test(await sh.locator('.lp-answer').innerText()));
  ok('…and no copying over a setlist that is there', (await sh.locator('.btn.primary').count()) === 0);
  await shot('sheet');
  await S(s => { s.patch('setlists', 't-new', { items: [{ id: 'a', songId: 's-song4' }] }); });
  ok('it follows a change while it is open', (await hits()) === 1 && /1 of them is in/.test(await sh.innerText()));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('every song played last time: “all of these songs”', /: all of these songs ›$/.test(await text()), await text());
  await S(s => { s.patch('setlists', 't-new', { items: [{ id: 'a', songId: 's-sable1' }] }); });
  ok('none of them: “none of these songs”', /: none of these songs ›$/.test(await text()), await text());
  await S(s => { s.patch('setlists', 't-new', { items: [{ id: 'a', fromSong: true, title: 'paper moon' }, { id: 'b', songId: 's-sable1' }] }); });
  ok('a song kept only by its title still matches', /: 1 of these songs ›$/.test(await text()), await text());

  /* ---------------- when there is nothing to say ---------------- */
  const past = f => S((s, x) => { s.patch('bookings', 's-past', x); }, f);
  for (const [name, f, back] of [
    ['a cancelled show', { status: 'cancelled' }, { status: 'done' }], ['a past hold', { status: 'hold' }, { status: 'done' }],
    ['another act’s show', { actId: 's-sablea' }, { actId: 's-owls' }], ['another venue', { venueId: 's-harbour' }, { venueId: 's-lantern' }],
    ['a show with no setlist', { setlistId: '' }, { setlistId: 's-clubset' }], ['a show still to come', { date: await day(3) }, { date: await day(-10) }], ['a date that is not one', { date: 'soon' }, { date: await day(-10) }],
  ]) { await past(f); ok(`${name} does not count`, (await line.count()) === 0); await past(back); }
  ok('…and it is back once put right', (await line.count()) === 1);
  await past({ venueId: '', venueName: 'the lantern-rooms' });
  ok('a typed venue matches by its name', (await line.count()) === 1);
  await past({ venueId: 's-lantern', venueName: '' });
  await put('bookings', { id: 't-older', kind: 'show', status: 'done', actId: 's-owls', date: '2019-05-03', venueId: 's-lantern', setlistId: 't-new' });
  ok('the latest show counts, not an older one', !/2019/.test(await text()), await text());
  await show('s-past');
  ok('a past show looks back from its own day, the year said when it is not this one', /2019/.test(await text()), await text());
  await S(s => { s.upsert('setlists', { id: 't-bad', name: 'Bad', actId: 's-owls', items: 'x' }); s.patch('bookings', 't-older', { setlistId: 't-bad' }); });
  ok('broken data from a backup: no line, the box still there', (await line.count()) === 0 && (await page.locator('#blk-setlist .sg-mini').count()) === 1);
  await S(s => { s.remove('bookings', 't-older'); });

  /* ---------------- no setlist yet: copy that one ---------------- */
  await S(s => { s.patch('bookings', 's-show1', { setlistId: '', checks: {} }); });
  await show('s-show1');
  ok('no setlist yet: the line says how many songs were played', /: 8 songs ›$/.test(await text()), await text());
  await shot('empty');
  await line.click(); await sleep(350);
  const copy = sh.locator('.btn.primary');
  ok('one filled button: copy that set', (await copy.count()) === 1 && (await copy.innerText()) === 'Copy that set as a new one' && (await hits()) === 0);
  await shot('copy');
  if (LEG === 'on') {
    const n = await S(s => s.db.setlists.length);
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
    await copy.click(); await sleep(350);
    ok('read-only: nothing is copied', (await S(s => s.db.setlists.length)) === n && !(await S(s => s.byId('bookings', 's-show1').setlistId)));
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(null)));
    await line.click(); await sleep(350);
  }
  await copy.click(); await sleep(500);
  const r = await S(s => { const b = s.byId('bookings', 's-show1'), n = s.byId('setlists', b.setlistId), o = s.byId('setlists', 's-clubset'); return { b, n, o }; });
  ok('copied as a new setlist of this show’s, every item under an id of its own', r.n && r.n.id !== r.o.id && /^The Lantern Rooms · /.test(r.n.name) && r.n.items.map(i => i.songId).join() === r.o.items.map(i => i.songId).join() && r.n.items[2].segue === true && r.n.items[7].encore === true && !r.n.items.some(i => r.o.items.some(j => j.id === i.id)), JSON.stringify(r.n && r.n.items));
  ok('…“Setlist ready” is ticked, and the editor is open on it', r.b.checks['show-setlist'] === true && (await page.locator('.sheet').count()) === 1 && (await page.locator('#sl-name').inputValue()) === r.n.name);
  await page.keyboard.press('Escape'); await sleep(300);
  ok('a rehearsal has no such line', await show('s-reh').then(() => line.count()) === 0);

  /* ---------------- 320 px, extra large, dark ---------------- */
  await S(s => { s.patch('bookings', 's-show1', { setlistId: 't-new' }); });
  for (const [n, w, ht, prefs] of [['320', 320, 800, { scheme: 'dark', text: 'xlarge' }], ['dark', 420, 900, { scheme: 'dark' }]]) {
    await page.evaluate(p => localStorage.setItem('tourbook-prefs', JSON.stringify(p)), prefs);
    await page.setViewportSize({ width: w, height: ht }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await show('s-show1'); await shot(n + '-box');
    const tall = (await line.boundingBox()).height; await line.click(); await sleep(350); await shot(n + '-sheet');
    ok(`${n}: no sideways scroll, and a line big enough to tap`, tall >= 40 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet, .sheet-body')].every(e => e.scrollWidth <= e.clientWidth + 1)), String(tall));
    await page.keyboard.press('Escape'); await sleep(200);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
