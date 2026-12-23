// Setlist flow check (js/set-flow.js; docs/developers.md, The next thirty, 03): the editor's More, every finding and what
// resets it, the slot (typed, or the next show's), a tap to the song, the tempo line said in words, "Reads well", more than
// six findings, a live redraw, nothing written, broken data, and 320 px with the largest text.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b03-${n}.png` }); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  // songs: [title, key, bpm, seconds, tuning]; items: a song's title, or an item as stored.
  const seed = (songs, items, extra = {}) => page.evaluate(([so, it, x]) => import('./js/store.js').then(s => s.update(d => {
    d.songs = d.songs.filter(v => !String(v.id).startsWith('f-')).concat(so.map(([title, key, bpm, duration, tuning]) => ({ id: 'f-' + title, title, actId: 's-owls', key, bpm, duration, tuning })));
    d.setlists = d.setlists.filter(v => v.id !== 'flow').concat({ id: 'flow', name: 'Flow', actId: 's-owls', gap: 20, items: it.map((v, i) => (typeof v === 'string' ? { id: 'n' + i, songId: 'f-' + v } : v && typeof v === 'object' ? { id: 'n' + i, ...v, ...(v.song ? { songId: 'f-' + v.song, song: undefined } : {}) } : v)), ...x });
  })), [songs, items, extra]).then(() => sleep(250));
  const find = (opts = {}) => page.evaluate(o => Promise.all([import('./js/set-flow.js'), import('./js/store.js')]).then(([m, s]) => m.flowFindings(s.byId('setlists', 'flow'), o)), opts);
  const kinds = async o => (await find(o)).map(f => f.kind).join();
  const editor = async (id, opts = {}) => { await closeAll(); await page.evaluate(([i, o]) => import('./js/setlist.js').then(m => m.openSetlist(i, o)), [id, opts]); await page.waitForSelector('.sg-ed'); await sleep(200); };
  const flow = async (id, opts) => { await editor(id, opts); await moreTool(page, 'Check the flow', '.sg-ed'); await page.waitForSelector('.sheet .sf'); await sleep(250); };
  const text = () => topSheet(page).innerText();

  // The sample's set, from the editor's More
  await editor('s-clubset', { target: 45, bookingId: 's-show1' });
  ok('the editor’s More has Check the flow, in order by name', (await moreNames(page, '.sg-ed')).join().includes('Check the flow,Copy as text'), (await moreNames(page, '.sg-ed')).join());
  const kept = await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify([s.db.setlists, s.db.songs])));
  await flow('s-clubset', { target: 45, bookingId: 's-show1' });
  let t = await text();
  ok('the answer first, then the one thing to look at', t.includes('1 thing to look at') && t.includes('8 songs, 33:39') && t.includes('11:21 under the 45m slot: room for another song or two.') && (await page.locator('.sf-row').count()) === 1, t);
  ok('the tempo line is said in words too', (await page.locator('.sf-tempo circle').count()) === 8 && t.includes('Tempo: slowest “Last Ferry Home” at 76 BPM, fastest “Static Hearts” at 140.'), t);
  ok('no filled button, and nothing left unchecked to mention', (await topSheet(page).locator('.btn.primary').count()) === 0 && (await page.locator('#sf-blind').count()) === 0);
  await flow('s-clubset', { target: 38, bookingId: 's-show1' });
  ok('a set that fits and flows: Reads well, and no list', (await text()).includes('Reads well') && (await page.locator('.sf-row').count()) === 0, await text());
  await shot('well');
  ok('nothing was written', kept === await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify([s.db.setlists, s.db.songs]))));

  // Slow songs and one key in a row, and what comes between
  const slow = [['A', 'G major', 80, 200], ['B', 'D major', 72, 200], ['C', 'E minor', 89, 200], ['D', 'C major', 90, 200], ['E', 'A major', '', 200], ['F', 'B major', 60, 200]];
  await seed(slow, ['A', 'B', 'C', 'D']);
  let f = await find();
  ok('three slow songs in a row, named; 90 is not slow', f.length === 1 && f[0].id === 'n0' && f[0].text === 'Three slow songs in a row (under 90 BPM): “A”, “B” and “C”.', JSON.stringify(f));
  await seed(slow, ['A', 'B', 'C', 'F']); f = await find();
  ok('four are one finding, first to last', f.length === 1 && f[0].text === 'Four slow songs in a row (under 90 BPM): “A” to “F”.', JSON.stringify(f));
  for (const [what, mid] of [['a set break', { isBreak: true, title: 'SET 2' }], ['a drum solo', { title: 'Drum solo', duration: 60 }], ['a song with no BPM', 'E']]) { await seed(slow, ['A', 'B', mid, 'C']); ok(`${what} ends the run`, (await kinds()) === '', await kinds()); }
  await seed(slow, ['A', 'B', { song: 'C', encore: true }]); ok('the encore starts afresh', (await kinds()) === '');
  const keys = [['A', 'A♯/B♭ major', 120, 200], ['B', 'A♯/B♭ major', 120, 200], ['C', 'B♭', 120, 200], ['D', 'A♯/B♭ minor', 120, 200], ['E', '', 120, 200]];
  await seed(keys, ['A', 'B', 'C', 'D']); f = await find();
  ok('the same key three times, however it is spelt; the minor is another key', f.length === 1 && f[0].text === 'Three songs in a row in B♭: “A”, “B” and “C”.', JSON.stringify(f));
  await seed(keys, ['A', 'B', 'D']); ok('twice is fine', (await kinds()) === '');

  // Tempo jumps, retuning and a capo between neighbours
  const mix = [['A', 'G major', 100, 200, ''], ['B', 'D major', 150, 200, 'Drop D'], ['C', 'E minor', 101, 200, 'standard'], ['D', 'C major', 51, 200, 'Standard']];
  await seed(mix, ['A', { song: 'B', segue: true }, 'C', 'D']); f = await find();
  ok('jumps of 50 BPM, up and down, and each retune with the time there is', JSON.stringify(f.map(x => [x.id, x.text])) === JSON.stringify([
    ['n1', 'A big jump in tempo into “B”: 100 to 150 BPM.'], ['n1', 'Retune for “B”: Standard to Drop D, with 20 seconds to change.'],
    ['n2', 'Retune for “C”: Drop D to standard, with no gap to change.'], ['n3', 'A big drop in tempo into “D”: 101 to 51 BPM.']]), JSON.stringify(f));
  await seed(mix, ['A', { title: 'Tuning break', duration: 30 }, 'B']); ok('a tuning break between them: no retune, no jump', (await kinds()) === '');
  await seed(mix, ['C', { song: 'D', note: 'Capo 2, slow count-in' }, 'C']); f = (await find()).filter(x => x.kind === 'capo');
  ok('a capo in an item’s note is compared with its neighbours', f.length === 2 && f[0].text === 'Capo change for “D”: none to fret 2, with 20 seconds to change.' && f[1].text === 'Capo change for “C”: fret 2 to none, with 20 seconds to change.', JSON.stringify(f));

  // Lengths and the slot
  const len = [['A', 'G major', 100, 0], ['B', 'D major', 100, 200], ['C', 'E minor', 100, 0]];
  await seed(len, ['A', 'B', 'C', { title: 'Talk to the crowd' }]); f = await find();
  ok('songs with no length are one finding; a free item is not a song', f.length === 1 && f[0].id === 'n0' && f[0].text === '2 songs have no length, so the set is longer than it looks. The first is “A”.', JSON.stringify(f));
  await seed(keys, ['A', 'D', 'B']); f = await find({ target: 10 });
  ok('over: how much, and the song it runs out in', f[0].kind === 'over' && f[0].id === 'n2' && f[0].text === '0:40 over the 10m slot: time runs out during “B”.', JSON.stringify(f));
  ok('no slot and no show: the time is not judged', (await kinds()) === '');
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-show1', { setlistId: 'flow' }))); await sleep(200);
  f = await find();
  ok('no slot typed: the next show’s set length, which it names', f.length === 1 && /^34:20 under the 45m slot at The Lantern Rooms on .+: room for another song or two\.$/.test(f[0].text), JSON.stringify(f));
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-show1', { setlistId: 's-clubset' }))); await sleep(200);

  // Seven or more findings: six, then the rest; a tap goes to the song; the sheet follows the store
  const many = Array.from({ length: 9 }, (_, i) => ['S' + i, i % 2 ? 'G major' : 'D major', i % 2 ? 150 : 95, 200, '']);
  await seed(many, many.map(x => x[0]));
  await flow('flow');
  ok('six findings, then Show all (8)', (await page.locator('.sf-row').count()) === 6 && (await page.locator('#sf-all').innerText()) === 'Show all (8)', await text());
  await shot('many');
  await page.click('#sf-all'); await sleep(200);
  ok('Show all shows them all', (await page.locator('.sf-row').count()) === 8 && (await page.locator('#sf-all').innerText()) === 'Show fewer');
  await page.locator('.sf-row').nth(7).click(); await sleep(300);
  ok('a tap closes it and goes to that song in the editor, its handle focused', await page.evaluate(() => { const a = document.activeElement, li = a.closest('li'), r = li && li.getBoundingClientRect(); return !document.querySelector('.sf') && a.matches('.sg-handle') && li.dataset.id === 'n8' && li.classList.contains('sf-here') && r.top > 0 && r.bottom < innerHeight; }));
  await page.keyboard.press('Enter'); await sleep(250);
  ok('Enter there opens the song’s own item', (await topSheet(page).getAttribute('aria-label')) === 'Setlist item');
  await seed([['A', '', '', 200], ['B', 'D major', '', 200]], ['A', 'B']); await flow('flow');
  t = await text();
  ok('what could not be checked is said, and there is no tempo line', t.includes('Reads well') && t.includes('Not checked: the tempo of every song and the key of 1 song (none entered).') && (await page.locator('.sf-tempo').count()) === 0, t);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('songs', 'f-B', { duration: 0 }))); await sleep(300);
  ok('it follows a change', (await text()).includes('“B” has no length'), await text());
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('setlists', 'flow'))); await sleep(300);
  ok('the setlist deleted elsewhere: it closes', (await page.locator('.sf').count()) === 0);

  // Broken data, a song gone from the library, one song
  await seed([['A', { x: 1 }, 'fast', 'long', 7], ['B', 'D major', -4, 200]], ['A', null, 'B', { songId: '', fromSong: true, title: 'Gone' }, { songId: 'f-nope' }, { note: { a: 1 }, song: 'B' }]);
  await flow('flow'); t = await text();
  ok('a hand-edited backup does not break it', /things? to look at|Reads well/.test(t) && !/undefined|NaN|null/.test(t), t);
  ok('items that are not a list: nothing found, no error', await page.evaluate(() => import('./js/set-flow.js').then(m => m.flowFindings({ id: 'z', items: 'x' }).length === 0)));
  await seed(mix, ['A']); await editor('flow');
  ok('one song: not on the menu', !(await moreNames(page, '.sg-ed')).includes('Check the flow'));

  // The narrowest phone with the largest text and long names
  const L = 'Averyveryverylongsongnamewithnospacesinitatallwhichgoeson';
  await seed([[L, 'G major', 60, 200, 'Drop D'], ['B', 'D major', 150, 200, '']], [L, 'B', L]);
  await page.setViewportSize({ width: 320, height: 800 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  await flow('flow', { target: 5 }); await shot('320');
  ok('320 px, Extra large: nothing runs off the side', await page.evaluate(() => { const b = document.querySelector('.sf').closest('.sheet-body'); return b.scrollWidth <= b.clientWidth + 1 && [...document.querySelectorAll('.sf *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1); }));
  ok('every row is big enough to tap', await page.$$eval('.sf-row', els => els.length > 0 && els.every(e => e.getBoundingClientRect().height >= 44)));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
