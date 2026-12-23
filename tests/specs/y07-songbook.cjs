// Songbook (the next thirty, 07): Songs ⋯ More and the setlist editor's ⋯ More. A whole setlist's words and chords, or songs
// picked by hand, as one document: contents, a page a song, in the set's keys, with chords or without, printed or saved.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shots = process.env.SHOTS || '';
const HARBOUR = '[Verse 1]\nG           D/F#      Em\nHarbour lights, a long way home\n\n[Chorus]\nC      G      D\nAm I the last one on the pier\n\nOutro: G  D  G';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b07-${n}.png` }); };
  const store = (fn, arg = null) => page.evaluate(`import('./js/store.js').then(s => { const r = (${fn})(s, ${JSON.stringify(arg)}); return r === undefined ? null : JSON.parse(JSON.stringify(r)); })`);
  const words = (text) => page.evaluate(t => import('./js/chords.js').then(m => m.wordsOnly(t)), text);

  /* ---------------- chords off ---------------- */
  ok('words only: lines of chords go, labels stay', (await words(HARBOUR)) === '[Verse 1]\nHarbour lights, a long way home\n\n[Chorus]\nAm I the last one on the pier\n\nOutro:', JSON.stringify(await words(HARBOUR)));
  ok('words only: chords in the words go with their brackets', (await words('[Am7]Harbour [D/F#]lights and (Am7) more (softly) [x]\ne|--0--2--|')) === 'Harbour lights and more (softly) [x]', JSON.stringify(await words('[Am7]Harbour [D/F#]lights and (Am7) more (softly) [x]\ne|--0--2--|')));
  ok('words only: odd text does no harm', (await words(null)) === '' && (await words(42)) === '42');

  /* ---------------- the setlist's editor ---------------- */
  const ids = await store((s, L) => {
    s.update(d => { d.songs = []; d.setlists = []; });
    const add = (title, x) => s.upsert('songs', { title, actId: 's-owls', status: 'demo', ...x }).id;
    const a = add('Harbour', { key: 'G major', bpm: 92, lyrics: L }), b = add('Bare', { key: 'C major' }), c = add('Capo tune', { key: 'A major', tuning: 'Drop D', lyrics: '[A]Slow [E]down' }), d = add('Alone', { lyrics: 'Only words here' });
    const list = s.upsert('setlists', { name: 'Friday', actId: 's-owls', gap: 20, items: [{ id: 'i1', songId: a, key: 'A major', note: 'Leo starts' }, { id: 'i2', songId: b }, { id: 'i3', isBreak: true, title: 'SET 2' }, { id: 'i4', title: 'Drum solo', duration: 60 }, null, { id: 'i5', songId: c }, { id: 'i6', songId: a, key: 'A major' }, { id: 'i7', songId: 'gone', title: 'Lost' }] }).id;
    s.upsert('setlists', { name: 'Empty', items: [] });
    return { a, b, c, d, list };
  }, HARBOUR);
  await page.evaluate(i => localStorage.setItem('tourbook-chords', JSON.stringify({ [i]: { k: 0, c: 2, from: 'A major|A' } })), ids.c);
  await page.evaluate(() => { window.print = () => { window.prints = (window.prints || 0) + 1; }; });
  const printed = async () => { await page.click('#sb-print'); await page.waitForSelector('#print-root .sb-doc', { state: 'attached' }); const r = await page.evaluate(() => {
    const q = s => [...document.querySelectorAll('#print-root ' + s)];
    return { cls: q('.sb-doc')[0].className, name: q('.sb-contents h2').map(e => e.textContent).join(), list: q('.sb-contents li').map(e => [...e.querySelectorAll('span')].map(x => x.textContent).join('|') || e.textContent), links: q('.sb-contents a').map(e => e.getAttribute('href')).filter(x => !document.querySelector(x)).length,
      songs: q('.sb-song').map(e => ({ t: e.querySelector('h2').textContent, sub: e.querySelector('.cs-sub').textContent, text: e.textContent })) }; });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); return r; };
  await page.evaluate(i => import('./js/setlist.js').then(m => { m.openSetlist(i); }), ids.list); await page.waitForSelector('[data-fk="sl-more"]');
  await moreTool(page, 'Songbook', '.sg-ed-foot'); await page.waitForSelector('.sb-sheet');
  ok('it opens on this setlist', (await page.locator('#sb-from option:checked').innerText()) === 'Friday');
  ok('empty setlists are not offered', same(await page.$$eval('#sb-from option', e => e.map(x => x.textContent)), ['Friday', 'Songs I pick']));
  ok('the answer: how many songs are in the book', (await page.locator('.cr-total').innerText()) === '2 songs in the book', await page.locator('.cr-total').innerText());
  ok('and which have no words, folded', (await page.locator('#sb-none summary').innerText()).replace(/\n/g, '|') === '1 song without words|Left out' && !(await page.locator('#sb-none').evaluate(e => e.open)));
  ok('one filled button', (await page.locator('.sb-sheet .btn.primary').count()) === 1);
  await sleep(400); await shot('light');
  let p = await printed();
  ok('contents: the set in order, with breaks, keys, and what has no page', p.name === 'Friday' && same(p.list, ['1|Harbour|A', '2|Bare|no words', 'SET 2', '3|Drum solo|', '4|Capo tune|A', '5|Harbour|see 1', '6|Lost|']), JSON.stringify(p.list));
  ok('every line of the contents leads to its page', p.links === 0);
  ok('a song played twice is printed once', same(p.songs.map(s => s.t), ['Harbour', 'Capo tune']));
  ok('key, tempo and the set’s note under the title', p.songs[0].sub === 'Key A · 92 BPM · Leo starts', p.songs[0].sub);
  ok('its chords are in the key the set plays it in', p.songs[0].text.includes('E/G#') && !p.songs[0].text.includes('D/F#'));
  ok('the capo, its shapes and the tuning', p.songs[1].sub === 'Key A · Capo 2 (G shapes) · Drop D' && p.songs[1].text.includes('[G]Slow [D]down'), p.songs[1].sub);
  await page.waitForFunction(() => window.prints > 0).catch(() => {}); ok('printed, and nothing is left behind', (await page.evaluate(() => window.prints)) > 0 && !(await page.locator('#print-root').count()));

  /* ---------------- title pages, chords off, large ---------------- */
  await page.click('#sb-none summary'); await sleep(150); await shot('none'); await page.click('[data-fk="sb-bare-true"]'); await sleep(150);
  ok('title pages: every song has a page, and the fold stays open', (await page.locator('.cr-total').innerText()) === '3 songs in the book' && await page.locator('#sb-none').evaluate(e => e.open) && (await page.locator('#sb-none .twirl-sub').innerText()) === 'A title page each');
  await page.click('#sb-chords'); await page.click('#sb-large'); await sleep(150);
  p = await printed();
  ok('a title page has the title and its key', p.songs[1].t === 'Bare' && p.songs[1].text.includes('Key C'));
  ok('large text, and no chords or capo anywhere', /sb-large/.test(p.cls) && !/E\/G#|Capo 2/.test(p.songs.map(s => s.text).join()) && p.songs[0].text.includes('Am I the last one'), p.cls);
  await page.click('[data-fk="sb-bare-false"]'); await page.click('#sb-chords'); await page.click('#sb-large'); await sleep(150);
  await page.click(`[data-fk="sb-w-${ids.b}"]`); await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 3);
  ok('a song without words opens to add them', (await page.locator('.sheet').last().locator('[name=title], input').first().inputValue()) === 'Bare');
  await page.keyboard.press('Escape'); await sleep(200);
  await store((s, i) => { s.patch('songs', i, { lyrics: 'Now it has words' }); }, ids.b); await sleep(200);
  ok('words added: it joins the book', (await page.locator('.cr-total').innerText()) === '3 songs in the book' && !(await page.locator('#sb-none').count()));

  /* ---------------- the saved page ---------------- */
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Save as a web page', '.sb-foot')]);
  const html = require('fs').readFileSync(await dl.path(), 'utf8');
  ok('saved as one web page, with nothing fetched', dl.suggestedFilename() === 'Songbook - Friday.html' && html.includes('Harbour') && !/<script|<link|src=/.test(html), dl.suggestedFilename());
  const view = await browser.newPage({ viewport: { width: 360, height: 740 } }); await view.setContent(html);
  const lined = () => view.evaluate(() => ({ fit: document.documentElement.scrollWidth <= innerWidth, rows: [...document.querySelectorAll('.sb-pair')].map(x => new Set([...x.children].map(c => Math.round(c.getBoundingClientRect().top))).size) }));
  let fit = await lined();
  ok('on a phone the page fits, chords wrapping with their words', fit.fit && fit.rows.every(n => n >= 1), JSON.stringify(fit));
  if (shots) await view.screenshot({ path: `${shots}/b07-page-phone.png`, fullPage: true });
  await view.setViewportSize({ width: 200, height: 700 }); fit = await lined();
  ok('narrower still: a line wraps, whole pieces at a time', fit.rows.some(n => n > 1) && await view.evaluate(() => [...document.querySelectorAll('.sb-bit')].every(b => b.querySelector('b').textContent.length === b.textContent.split('\n')[1].length)));
  await view.setViewportSize({ width: 900, height: 900 }); await view.emulateMedia({ media: 'print' });
  if (shots) await view.pdf({ path: `${shots}/b07-book.pdf`, format: 'A4', preferCSSPageSize: false });
  const pdf = (await view.pdf({ format: 'A4' })).toString('latin1');
  ok('A4: a contents page, then a page a song', (pdf.match(/\/Type\s*\/Page\b(?!s)/g) || []).length === 4, String((pdf.match(/\/Type\s*\/Page\b(?!s)/g) || []).length));
  await view.close();

  /* ---------------- songs picked by hand, from the Songs page ---------------- */
  await page.keyboard.press('Escape'); await sleep(200); await page.keyboard.press('Escape'); await sleep(200);
  await store(s => { s.update(d => { d.songs[0].lyrics = { odd: 1 }; d.songs[0].key = 7; }); });
  await go(page, 'songs'); ok('Songs ⋯ More has it', (await moreNames(page)).includes('Songbook'));
  await moreTool(page, 'Songbook'); await page.waitForSelector('.sb-sheet');
  ok('it starts on a setlist with songs', (await page.locator('#sb-from option:checked').innerText()) === 'Friday');
  await page.selectOption('#sb-from', ''); await sleep(200);
  const on = () => page.$$eval('#sb-picks .sb-tick', e => e.map(x => `${x.querySelector('input').checked ? '+' : '-'}${x.querySelector('span').textContent}`));
  ok('songs I pick: those with words are ticked, A to Z; odd stored words count as none', same(await on(), ['+Alone', '+Bare', '+Capo tune', '-Harbour · no words']), (await on()).join());
  await page.locator('#sb-picks input').nth(1).click(); await sleep(200);
  ok('a tick off comes out of the book, and the focus stays', (await page.locator('.cr-total').innerText()) === '2 songs in the book' && await page.evaluate(() => document.activeElement.type === 'checkbox'));
  p = await printed(); ok('picked songs are numbered as printed', same(p.list, ['1|Alone|', '2|Capo tune|A']), JSON.stringify(p.list));
  await page.locator('#sb-picks input').nth(0).click(); await sleep(200);
  p = await printed(); ok('one song alone: no contents page', !p.list.length && p.songs.length === 1);
  await page.locator('#sb-picks input').nth(2).click(); await sleep(200);
  ok('nothing picked: nothing to print', (await page.isDisabled('#sb-print')) && !(await page.locator('.sb-foot .more-btn').count()));
  await store(s => { s.update(d => { for (let i = 0; i < 30; i++) d.songs.push({ id: 'z' + i, title: `Zebra crossing number ${i}, the long way round`, lyrics: i % 2 ? 'la' : '' }); }); }); await sleep(250);
  await page.fill('#sb-q', 'number 17'); ok('a search finds a song in a long list', (await page.locator('.sb-tick:visible').count()) === 1);
  await page.locator('.sb-tick:visible input').click(); await sleep(200);
  ok('and the search stays while it is ticked', (await page.locator('.sb-tick:visible').count()) === 1 && (await page.inputValue('#sb-q')) === 'number 17' && (await page.locator('.cr-total').innerText()) === '1 song in the book');
  await page.fill('#sb-q', '');
  const wide = () => page.evaluate(() => { const b = document.querySelector('.sb-sheet').closest('.sheet'); return b.scrollWidth <= b.clientWidth && document.documentElement.scrollWidth <= innerWidth; });
  ok('no sideways scroll at 420', await wide());
  await page.emulateMedia({ colorScheme: 'dark' }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await sleep(300); await shot('dark');
  await page.setViewportSize({ width: 320, height: 760 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250); await shot('320');
  ok('no sideways scroll at 320 with Extra large text', await wide());
  ok('long titles wrap inside their own rows', await page.$$eval('.sb-tick', l => l.every(e => e.scrollHeight <= e.clientHeight + 1)));
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => m.sheetSteps('Songbook')));
  ok('its walkthrough is short', steps && steps.length <= 4);
  await page.keyboard.press('Escape'); await sleep(200);
  for (const [role, has] of [['band', true], ['scout', false]]) {
    await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), role); await sleep(200);
    ok(`${role}: ${has ? 'has it' : 'does not'}`, (await page.evaluate(() => import('./js/plus.js').then(m => m.plusItems('songs').some(i => i.id === 'px-songbook')))) === has);
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
