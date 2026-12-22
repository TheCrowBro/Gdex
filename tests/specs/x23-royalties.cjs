// Royalty checklist (the thirty, 23): Songs ⋯ More. How many songs are fully registered, then only the songs missing
// something with a tick for each of the four places, the done ones folded; and one fact on a song's own sheet.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shots = process.env.SHOTS || '';
const FOUR = { pro: true, mlc: true, exchange: true, content: true }, SPLITS = [{ id: 'x1', name: 'Ana', role: 'Writer', share: 100 }];

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const song = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('songs', i)))), id);
  const patch = (id, f) => page.evaluate(([i, x]) => import('./js/store.js').then(s => { s.patch('songs', i, x); }), [id, f]);
  const setSongs = list => page.evaluate(l => import('./js/store.js').then(s => { s.update(d => { d.songs = l; }); }), list);
  const answer = () => page.locator('.ry-answer').innerText();
  const rows = (scope = '.ry-list') => page.$$eval(`${scope} .ry-song`, els => els.map(e => ({ t: e.querySelector('.ry-title').textContent, lacks: (e.querySelector('.ry-lacks') || {}).textContent || '', on: [...e.querySelectorAll('input')].map(i => i.checked).join() })));
  const tick = (id, k) => page.locator(`[data-fk="ry-${id}-${k}"]`).click();
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i23-${n}.png` }); };
  const facts = async id => { await page.evaluate(i => import('./js/pages/songs.js').then(m => { m.openSong(i); }), id); await page.waitForSelector('.sg-hero'); const t = await page.$$eval('.sg-fact', els => els.map(e => [...e.children].map(c => c.textContent).join(' '))); await page.keyboard.press('Escape'); await sleep(200); return t; };

  await go(page, 'songs');
  ok('a song never registered says nothing about it', !(await facts('s-song1')).some(t => /Registered/.test(t)));
  ok('Songs ⋯ More has it', (await moreNames(page)).includes('Royalty checklist'));
  await moreTool(page, 'Royalty checklist'); await page.waitForSelector('.ry-answer');
  ok('the answer first', (await answer()) === '0 of 10 songs fully registered', await answer());
  ok('nothing ticked yet: one line says what it is for', (await page.locator('.ry-why').count()) === 1);
  let r = await rows();
  ok('five songs, then Show all (10)', r.length === 5 && (await page.locator('[data-fk=ry-all]').innerText()) === 'Show all (10)');
  ok('released songs first, A to Z', same(r.map(x => x.t), ['Ghost Signal', 'Harbour Lights', 'Lanterns', 'Last Ferry Home', 'Low Tide']), r.map(x => x.t).join());
  ok('what the song itself lacks, in words', r[0].lacks === 'No splits agreed · No ISRC', r[0].lacks);
  ok('no filled button, no links to the bodies, nothing done to fold', !(await page.locator('.ry-sheet .btn.primary, .ry-sheet a').count()) && !(await page.locator('.ry-done').count()));
  const names = await page.$$eval('.ry-song:first-child input', els => els.map(e => e.getAttribute('aria-label')));
  ok('each tick says what it is and whose', same(names, ['Performing rights (PRO)', 'Mechanicals', 'Sound recording', 'YouTube Content ID'].map(n => `${n}: Ghost Signal`)), names.join());
  ok('a tick is big enough to tap', await page.$$eval('.ry-tick', els => els.every(e => { const b = e.getBoundingClientRect(); return b.width >= 44 && b.height >= 44; })));
  await sleep(400); await shot('light');

  /* ---------------- a tick ---------------- */
  await patch('s-song1', { isrc: 'GBAYE2400001', splits: SPLITS, regNote: 'kept' }); await sleep(200);
  ok('a song with splits and an ISRC lacks nothing', (await rows())[1].lacks === '');
  await tick('s-song1', 'pro'); await sleep(200);
  ok('a tick is stored on the song, and nothing else changes', same((await song('s-song1')).reg, { pro: true }) && (await song('s-song1')).regNote === 'kept' && (await song('s-song1')).title === 'Harbour Lights');
  ok('the focus stays on it, and the row where it was', await page.evaluate(() => document.activeElement.dataset.fk === 'ry-s-song1-pro') && (await rows())[1].on === 'true,false,false,false');
  ok('the line that says what it is for is gone', !(await page.locator('.ry-why').count()));
  await tick('s-song1', 'pro'); await sleep(200);
  ok('tapped again: off, and gone from the song', same((await song('s-song1')).reg, {}));
  await tick('s-song1', 'pro'); await tick('s-song1', 'mlc'); await sleep(200);
  await page.click('[data-fk="ry-open-s-song1"]'); await page.waitForSelector('.sg-hero'); await sleep(400); await shot('song');
  ok('the name opens the song, which says In 2 of 4', (await page.locator('.sg-facts').innerText()).toLowerCase().includes('registered\nin 2 of 4'), await page.locator('.sg-facts').innerText());
  await page.keyboard.press('Escape'); await sleep(250);
  await tick('s-song1', 'exchange'); await tick('s-song1', 'content'); await sleep(300);
  ok('the last tick: 1 of 10, folded under Done', (await answer()) === '1 of 10 songs fully registered' && !(await rows()).some(x => x.t === 'Harbour Lights') && (await page.locator('.ry-done summary').innerText()).replace(/\s+/g, ' ').includes('Done 1') && !(await page.evaluate(() => document.querySelector('.ry-done').open)));
  ok('the focus goes to the song now in its place', await page.evaluate(() => document.activeElement.dataset.fk === 'ry-open-s-song7'), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 120)));
  await patch('s-song2', { isrc: '', splits: [{ id: 'x', name: 'Ana', share: 80 }], reg: FOUR }); await page.click('[data-fk=ry-all]'); await sleep(250);
  r = await rows();
  const moon = r.find(x => x.t === 'Paper Moon');
  ok('Show all: every one missing something', r.length === 9 && !(await page.locator('[data-fk=ry-all]').count()));
  ok('all four ticked but no ISRC and splits at 80%: still listed, and why', moon.on === 'true,true,true,true' && moon.lacks === 'Splits not at 100% · No ISRC' && (await answer()).startsWith('1 of 10'), JSON.stringify(moon));
  ok('songs not released yet come last', same(r.slice(-2).map(x => x.t), ['Glasshouse', 'Undertow']), r.map(x => x.t).join());
  ok('with songs of two acts, each says whose', (await page.locator('.ry-song .ry-act').first().innerText()) === 'The Night Owls');
  await page.click('.ry-done summary'); await sleep(150);
  await tick('s-song1', 'mlc'); await sleep(250);
  ok('a tick taken off under Done brings the song back', (await answer()).startsWith('0 of 10') && (await rows()).some(x => x.t === 'Harbour Lights') && await page.evaluate(() => document.activeElement.dataset.fk === 'ry-s-song1-mlc'));

  /* ---------------- who to register with ---------------- */
  ok('the examples are folded', !(await page.evaluate(() => document.querySelector('.ry-who').open)));
  await page.click('.ry-who summary'); const who = await page.locator('.ry-who').innerText();
  ok('names per country, and no links', ['ASCAP', 'BMI', 'The MLC', 'SoundExchange', 'PRS', 'MCPS', 'PPL'].every(n => who.includes(n)) && !(await page.locator('.ry-who a').count()), who);
  await page.locator('.ry-who').scrollIntoViewIfNeeded(); await shot('who'); await page.keyboard.press('Escape'); await sleep(200);
  ok('the song’s own sheet: Registered in 3 of 4', (await facts('s-song1')).includes('Registered In 3 of 4'), (await facts('s-song1')).join());

  /* ---------------- odd data, all done, one song, none ---------------- */
  const openIt = async () => { await page.evaluate(() => import('./js/royalties.js').then(m => { m.openRoyalties(); })); await page.waitForSelector('.ry-sheet'); await sleep(150); };
  await setSongs([{ id: 'o1', title: 42, reg: 'yes', splits: [null, 5], isrc: 7, status: 9 }, { id: 'o2', reg: [true], splits: [null] }, { id: 'o3', title: '<b>x</b>', reg: { pro: 'no', mlc: true, extra: true }, splits: SPLITS }]);
  await openIt(); r = await rows();
  ok('odd stored data does no harm', r.length === 3 && (await answer()) === '0 of 3 songs fully registered' && r.some(x => x.t === 'Untitled') && r.find(x => x.t === '<b>x</b>').on === 'false,true,false,false', JSON.stringify(r));
  await tick('o1', 'pro'); await tick('o3', 'pro'); await sleep(250);
  ok('and can be ticked', same((await song('o1')).reg, { pro: true }) && same((await song('o3')).reg, { pro: true, mlc: true, extra: true }), JSON.stringify([await song('o1'), await song('o3')]));
  await setSongs([{ id: 'd1', title: 'One', isrc: 'X', splits: SPLITS, reg: FOUR }, { id: 'd2', title: 'Two', isrc: 'X', splits: SPLITS, reg: FOUR }]); await sleep(250);
  ok('all done: it says so, and only folds are left', (await answer()) === 'All 2 songs fully registered' && !(await page.locator('.ry-list').count()) && (await page.locator('.ry-sheet details').count()) === 2);
  await setSongs([{ id: 'd1', title: 'One', isrc: 'X', splits: SPLITS, reg: { pro: true, mlc: true, exchange: true } }]); await sleep(250);
  ok('one song, of one act: no act named', (await answer()) === '0 of 1 song fully registered' && !(await page.locator('.ry-act').count()));
  await tick('d1', 'content'); await sleep(250);
  ok('the last song done: the focus goes to Done', (await answer()) === 'Your song is fully registered' && await page.evaluate(() => document.activeElement.dataset.fk === 'ry-done'), await answer());
  await setSongs([]); await sleep(250);
  ok('no songs: one sentence and one button', (await page.locator('.ry-sheet .empty').count()) === 1 && (await page.locator('.ry-sheet button').count()) === 1);
  await page.keyboard.press('Escape'); await sleep(200);
  ok('no songs: not under More', !(await moreNames(page)).includes('Royalty checklist'));

  /* ---------------- refused, narrow, dark, tutorial, roles ---------------- */
  const LONG = 'A very long song title that goes on and on, Supercalifragilisticexpialidocious (Live)';
  await setSongs(['Harbour Lights', 'Lanterns', LONG, 'Low Tide', 'Paper Moon', 'Static Hearts', 'Northbound'].map((title, i) => ({ id: 'n' + i, title, status: 'released', isrc: i % 3 ? 'GBAYE2400001' : '', splits: i % 2 ? SPLITS : [], reg: i === 5 ? FOUR : i === 1 ? { pro: true, mlc: true } : i === 3 ? { pro: true } : {} })));
  await openIt();
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
  await tick('n0', 'pro'); await sleep(300);
  ok('refused by the licence: the tick goes back', !(await song('n0')).reg.pro && !(await page.locator('[data-fk="ry-n0-pro"]').isChecked()));
  await page.evaluate(() => import('./js/licence-state.js').then(l => import('./js/store.js').then(s => s.setGate(l.canWrite))));
  const wide = () => page.evaluate(() => { const b = document.querySelector('.ry-sheet').closest('.sheet'); return [b.scrollWidth - b.clientWidth, document.documentElement.scrollWidth - innerWidth].every(n => n <= 0) && [...b.querySelectorAll('*')].every(e => e.getBoundingClientRect().right <= innerWidth + 1); });
  ok('no sideways scroll at 420', await wide());
  await page.emulateMedia({ colorScheme: 'dark' }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await sleep(3500); await shot('dark');
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250); await shot('320');
  ok('no sideways scroll at 320 with Extra large text', await wide());
  await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; });
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => m.sheetSteps('Royalty checklist')));
  ok('its walkthrough: short, and every step has something to point at', steps && steps.length <= 4 && await page.evaluate(l => l.every(s => s.target.some(t => document.querySelector(t))), steps));
  await page.keyboard.press('Escape'); await sleep(200);
  for (const [role, has] of [['producer', true], ['band', true], ['scout', false], ['audiophile', false]]) {
    await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), role); await sleep(200);
    ok(`${role}: ${has ? 'has it' : 'does not'}`, (await page.evaluate(() => import('./js/plus.js').then(m => m.plusItems('songs').some(i => i.id === 'px-royalties')))) === has);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
