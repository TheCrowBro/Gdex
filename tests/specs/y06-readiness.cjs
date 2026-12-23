// Song readiness (js/readiness.js; docs/developers.md, The next thirty 06): Songs ⋯ More. How many of an act's songs
// everyone in it knows, the others least ready first, the ready ones folded; a tap marks each member; the next show's
// set; readyOf() for the setlist filler and the rehearsal planner; one fact on a song's own sheet once someone is marked.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shots = process.env.SHOTS || '';
const ALL4 = { 's-maya': 2, 's-leo': 2, 's-priya': 2, 's-jonah': 2 };

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const song = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('songs', i)))), id);
  const patch = (list, id, f) => page.evaluate(([l, i, x]) => import('./js/store.js').then(s => { s.patch(l, i, x); }), [list, id, f]).then(() => sleep(200));
  const answer = () => page.locator('.rd-answer').innerText();
  const rows = (scope = '.rd-list') => page.$$eval(`${scope} .rd-song`, els => els.map(e => ({ t: e.querySelector('strong').textContent, who: (e.querySelector('.rd-who') || {}).textContent || '' })));
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b06-${n}.png` }); };
  const setKnow = (pid, k) => topSheet(page).locator(`[data-fk="rd-${pid}-${k}"]`).click().then(() => sleep(150));
  const focus = () => page.evaluate(() => (document.activeElement.dataset || {}).fk || document.activeElement.className || document.activeElement.tagName);
  const known = async id => { await page.evaluate(i => import('./js/pages/songs.js').then(m => { m.openSong(i); }), id); await page.waitForSelector('.sg-hero'); const t = await page.$$eval('.sg-fact', els => els.map(e => [...e.children].map(c => c.textContent).join(': ')).filter(x => /Known by/.test(x))); await page.keyboard.press('Escape'); await sleep(200); return t; };
  const openIt = async () => { await page.evaluate(() => import('./js/readiness.js').then(m => { m.openReadiness(); })); await page.waitForSelector('.rd-sheet'); await sleep(150); };

  await go(page, 'songs');
  ok('nobody marked: the song’s own sheet says nothing about it', !(await known('s-song1')).length);
  ok('Songs ⋯ More has it', (await moreNames(page)).includes('Song readiness'));
  await moreTool(page, 'Song readiness'); await page.waitForSelector('.rd-answer'); await sleep(200);
  ok('the answer first, for the act with the next show', (await answer()) === '0 of 8 songs ready for everyone' && (await page.locator('#rd-act').inputValue()) === 's-owls', await answer());
  ok('nothing marked: one line says how to start', (await page.locator('.rd-why').count()) === 1);
  let r = await rows();
  ok('five songs, then Show all (8); titles only', r.length === 5 && r.every(x => x.who === '') && (await page.locator('[data-fk=rd-all]').innerText()) === 'Show all (8)', JSON.stringify(r));
  ok('nothing ready: no fold', !(await page.locator('.rd-ready').count()));

  /* ---------------- marking ---------------- */
  await page.click('[data-fk="rd-open-s-song6"]'); await page.waitForSelector('.rd-one'); await sleep(200);
  let t = await topSheet(page).innerText();
  ok('a song: each member of the band, nobody else', /Ghost Signal/.test(t) && ['Maya', 'Leo', 'Priya', 'Jonah'].every(n => t.includes(n)) && !/Dee/.test(t) && (await page.locator('.rd-one .seg').count()) === 4, t);
  ok('three choices each, none chosen yet', (await page.locator('.rd-one .seg button').count()) === 12 && !(await page.locator('.rd-one .seg [aria-pressed=true]').count()) && /Not yet\s+Nearly\s+Knows it/.test(t));
  ok('one filled button', (await topSheet(page).locator('.btn.primary').count()) === 1);
  await setKnow('s-maya', 2); await setKnow('s-leo', 1); await setKnow('s-jonah', 0);
  ok('stored as the number for each person', same((await song('s-song6')).ready, { 's-maya': 2, 's-leo': 1, 's-jonah': 0 }), JSON.stringify((await song('s-song6')).ready));
  ok('the choice shows, and keeps the focus', (await page.locator('[data-fk="rd-s-leo-1"]').getAttribute('aria-pressed')) === 'true' && (await focus()) === 'rd-s-jonah-0', await focus());
  await shot('song');
  await page.keyboard.press('Escape'); await sleep(250);
  r = await rows();
  ok('the focus is back in the list', await page.evaluate(() => !!document.activeElement.closest('.rd-sheet')), await focus());
  await page.click('[data-fk=rd-all]'); await sleep(200); r = await rows();
  ok('least ready first: the one someone knows is last, with who is not there', r.length === 8 && r[7].t === 'Ghost Signal' && r[7].who === 'Not yet: Jonah · Nearly: Leo · Not marked: Priya' && r[0].who === 'Not marked yet', JSON.stringify(r[7]));
  ok('the line on how to start is gone', !(await page.locator('.rd-why').count()));
  await page.click('[data-fk="rd-open-s-song6"]'); await sleep(200); await page.click('#rd-everyone'); await sleep(200);
  ok('Everyone knows it marks each member', same((await song('s-song6')).ready, { 's-maya': 2, 's-leo': 2, 's-jonah': 2, 's-priya': 2 }) && (await page.locator('.rd-one [aria-pressed=true]').count()) === 4);
  ok('the last in the list: the button is Done', (await page.locator('#rd-next').innerText()) === 'Done');
  await page.click('#rd-next'); await sleep(250);
  ok('1 of 8, the song folded under Ready', (await answer()) === '1 of 8 songs ready for everyone' && !(await rows()).some(x => x.t === 'Ghost Signal') && !(await page.locator('.rd-ready').evaluate(d => d.open)) && /Ready\s*1/.test(await page.locator('.rd-ready summary').innerText()), await answer());
  ok('its row gone, the focus stays in the sheet', await page.evaluate(() => !!document.activeElement.closest('.rd-sheet')), await focus());
  await page.locator('[data-fk="rd-open-s-song1"]').click(); await sleep(200); await page.click('#rd-everyone'); await sleep(100); await page.click('#rd-next'); await sleep(250);
  ok('Next song goes on to the next in the list, without closing', (await page.locator('.rd-one h2').innerText()) === 'Lanterns' && (await page.locator('.rd-one [aria-pressed=true]').count()) === 0 && await page.evaluate(() => document.activeElement.tagName === 'H2'), await page.locator('.rd-one h2').innerText());
  await page.keyboard.press('Escape'); await sleep(200);
  await page.click('.rd-ready summary'); await sleep(150);
  ok('the ready ones A to Z, with nothing to add', same(await rows('.rd-ready'), [{ t: 'Ghost Signal', who: '' }, { t: 'Harbour Lights', who: '' }]), JSON.stringify(await rows('.rd-ready')));
  await page.click('.rd-ready [data-fk="rd-open-s-song6"]'); await sleep(200); await setKnow('s-leo', 0); await page.keyboard.press('Escape'); await sleep(250);
  ok('marked down again: back in the list', (await answer()).startsWith('1 of 8') && (await rows()).some(x => x.t === 'Ghost Signal' && x.who === 'Not yet: Leo'));
  await patch('songs', 's-song3', { ready: { 's-maya': 0, 's-leo': 0, 's-priya': 0, 's-jonah': 1 } });
  await shot('light');
  ok('more than two names: counted', (await rows()).find(x => x.t === 'Low Tide').who === 'Not yet: 3 people · Nearly: Jonah', JSON.stringify(await rows()));

  /* ---------------- the next show's set ---------------- */
  await patch('setlists', 's-clubset', { items: [{ id: 'a', songId: 's-song1' }, { id: 'b', songId: 's-song6' }, { id: 'c', isBreak: true, title: 'Break' }, null, { id: 'd', songId: 's-song6' }, { id: 'e', songId: 'gone' }, { id: 'f', title: 'Typed' }] });
  const day = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/util.js')]).then(([s, u]) => u.fmtShort(s.byId('bookings', 's-show1').date)));
  const chip = page.locator('#rd-set');
  ok('a chip for the next show’s set, off at first', (await chip.innerText()) === 'Next show’s set' && (await chip.getAttribute('aria-pressed')) === 'false', await chip.innerText());
  await chip.click(); await sleep(200);
  ok('on: only its songs, each once, and the answer says for which day', (await answer()) === `1 of 2 songs ready for ${day}` && same((await rows()).map(x => x.t), ['Ghost Signal']) && (await chip.getAttribute('aria-pressed')) === 'true', await answer());
  await patch('songs', 's-song6', { ready: ALL4 });
  ok('the whole set ready: it says so', (await answer()) === `All 2 songs ready for ${day}` && !(await page.locator('.rd-list').count()), await answer());
  await chip.click(); await sleep(200);
  ok('off: every song again', (await answer()) === '2 of 8 songs ready for everyone');
  await patch('bookings', 's-show1', { setlistId: '' });
  ok('no show with a setlist to come: no chip', !(await chip.count()));
  await patch('bookings', 's-show1', { setlistId: 's-clubset' });

  /* ---------------- acts ---------------- */
  await page.selectOption('#rd-act', 's-sablea'); await sleep(250);
  t = await topSheet(page).innerText();
  ok('an act with nobody in it: one sentence and one way to add them, or its own songs', /Sable/.test(t) && (/Add who plays/.test(t) || /of 2 songs/.test(t)), t);
  await patch('acts', 's-sablea', { members: [] });
  ok('nobody in it: one sentence and one button', (await page.locator('.rd-sheet .empty').count()) === 1 && (await page.locator('.rd-sheet .btn').count()) === 1 && !(await page.locator('.rd-answer').count()), await topSheet(page).innerText());
  await patch('acts', 's-sablea', { members: ['s-dee', 'gone'] });
  ok('one member: ready, not “for everyone”', (await answer()) === '0 of 2 songs ready', await answer());
  await page.selectOption('#rd-act', 's-owls'); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- the song's own sheet, readyOf ---------------- */
  ok('the song’s own sheet: who knows it, as one fact', same(await known('s-song3'), ['Known by: 0 of 4']) && same(await known('s-song1'), ['Known by: Everyone']) && !(await known('s-song8')).length, JSON.stringify([await known('s-song3'), await known('s-song1')]));
  const api = await page.evaluate(() => Promise.all([import('./js/readiness.js'), import('./js/store.js')]).then(([m, s]) => {
    const x = (ready, act = 's-owls') => m.readyOf({ id: 'q', actId: 's-owls', ready }, act), short = v => [v.state, v.who.map(w => `${w.id}:${w.level}`).join()];
    return { none: short(x(undefined)), part: short(x({ 's-maya': 2, 's-leo': 1 })), zero: short(x({ 's-maya': 2, 's-leo': 0, 's-priya': 1, 's-jonah': 2 })), near: short(x({ 's-maya': 2, 's-leo': 1, 's-priya': 2, 's-jonah': 2 }, s.byId('acts', 's-owls'))), all: short(x({ 's-maya': 2, 's-leo': 2, 's-priya': 2, 's-jonah': 2 })),
      odd: ['yes', [2], { 's-maya': '2', 's-leo': 7, 's-priya': null, 'x': 2 }].map(v => short(x(v))[0]), left: short(x({ 's-dee': 2 }))[0], empty: [short(m.readyOf(null, null)), short(m.readyOf({ ready: { a: 2 } }, 'gone')), short(m.readyOf({ actId: 's-owls', ready: { 's-leo': 0 } }))] };
  }));
  ok('readyOf: null when nobody is marked, else the lowest; who is not there yet, least first', same(api.none, [null, 's-maya:null,s-leo:null,s-priya:null,s-jonah:null']) && same(api.part, [0, 's-priya:null,s-jonah:null,s-leo:1']) && same(api.zero, [0, 's-leo:0,s-priya:1']) && same(api.near, [1, 's-leo:1']) && same(api.all, [2, '']), JSON.stringify(api));
  ok('…and broken data, someone who left or a missing act harm nothing', api.odd.every(v => v === null) && api.left === null && same(api.empty.slice(0, 2), [[null, ''], [null, '']]) && api.empty[2][0] === 0, JSON.stringify(api));

  /* ---------------- odd data ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.songs = [{ id: 'o1', title: 42, actId: 's-owls', ready: 'yes' }, { id: 'o2', actId: 's-owls', ready: [2] }, { id: 'o3', title: '<b>x</b>', actId: 's-owls', ready: { 's-maya': '2', 's-leo': 2 } }, { id: 'o4', title: 'No act' }]; d.setlists[0].items = 'x'; })));
  await openIt(); r = await rows();
  ok('odd stored data does no harm', (await answer()) === '0 of 3 songs ready for everyone' && same(r.map(x => x.t), ['42', 'Untitled', '<b>x</b>']) && !(await page.locator('#rd-act, #rd-set').count()), JSON.stringify(r));
  await page.click('[data-fk="rd-open-o1"]'); await sleep(200); await setKnow('s-leo', 1);
  ok('and can be marked', same((await song('o1')).ready, { 's-leo': 1 }));
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.setlists[0].items = []; }); s.remove('songs', 'o1'); })); await sleep(300);
  ok('the song deleted meanwhile: its sheet closes', !(await page.locator('.rd-one').count()) && (await page.locator('.rd-sheet').count()) === 1);
  await page.keyboard.press('Escape'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.songs = [{ id: 'o4', title: 'No act' }]; }))); await openIt();
  ok('songs with no act: one sentence and one button', (await page.locator('.rd-sheet .empty').count()) === 1 && (await page.locator('.rd-sheet button').count()) === 1, await topSheet(page).innerText());
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- refused, narrow, dark, walkthrough, roles ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => {
    const k = (...n) => Object.fromEntries(['s-maya', 's-leo', 's-priya', 's-jonah'].map((p, i) => [p, n[i]]).filter(x => x[1] != null));
    d.songs = [['Harbour Lights', k(2, 2, 2, 2)], ['Lanterns', k(2, 1, 2, 2)], ['A very long song title that goes on and on, Supercalifragilisticexpialidocious (Live)', k(0, 0, 1, 2)], ['Low Tide', k(2, 2, 2, 2)], ['Paper Moon', k()], ['Static Hearts', k(2, 2, 2, 2)], ['Northbound', k(2, 0, 1, 2)]]
      .map(([title, ready], i) => ({ id: 'n' + i, title, actId: 's-owls', status: 'released', ready })).concat([{ id: 'z', title: 'Glasshouse', actId: 's-sablea', status: 'mixing' }]);
    d.setlists[0].items = ['n0', 'n1', 'n6'].map((songId, i) => ({ id: 'i' + i, songId }));
  })));
  await openIt(); await sleep(300); await shot('list');
  await page.click('[data-fk="rd-open-n6"]'); await sleep(200);
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
  await setKnow('s-leo', 2); await sleep(200);
  ok('refused by the licence: the choice goes back', (await song('n6')).ready['s-leo'] === 0 && (await page.locator('[data-fk="rd-s-leo-0"]').getAttribute('aria-pressed')) === 'true');
  await page.evaluate(() => import('./js/licence-state.js').then(l => import('./js/store.js').then(s => s.setGate(l.canWrite))));
  const wide = () => page.evaluate(() => { const b = [...document.querySelectorAll('.sheet')].pop(); return [b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - innerWidth].every(n => n <= 0) && [...b.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= innerWidth + 1); });
  ok('no sideways scroll at 420', await wide()); ok('every choice big enough to tap', await page.$$eval('.rd-one .seg button', els => els.every(e => { const b = e.getBoundingClientRect(); return b.width >= 44 && b.height >= 44; })));
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('tourbook-prefs') || '{}'), scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt();
  await sleep(500); await shot('dark'); await page.click('[data-fk="rd-open-n6"]'); await sleep(400); await shot('dark-song');
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(300); await shot('320-song');
  ok('320 px, Extra large text: no sideways scroll in a song', await wide());
  await page.keyboard.press('Escape'); await sleep(200); await shot('320'); ok('…nor in the list', await wide());
  await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; });
  const steps = async (title, scope) => { const l = await page.evaluate(x => import('./js/tour.js').then(m => m.sheetSteps(x)), title); return !!l && l.length <= 4 && await page.evaluate(([a, s]) => a.every(st => st.target.some(q => document.querySelector(q))) && !!document.querySelector(s), [l, scope]); };
  ok('its walkthrough: every step has something to point at', await steps('Song readiness', '.rd-sheet'));
  await page.click('[data-fk="rd-open-n6"]'); await sleep(200); ok('…and the song’s', await steps('Who knows it', '.rd-one'));
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await sleep(200);
  for (const [role, has] of [['producer', true], ['band', true], ['scout', false], ['audiophile', false]]) {
    await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), role); await sleep(200);
    ok(`${role}: ${has ? 'has it' : 'does not'}`, (await page.evaluate(() => import('./js/plus.js').then(m => m.plusItems('songs').some(i => i.id === 'px-ready')))) === has);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
