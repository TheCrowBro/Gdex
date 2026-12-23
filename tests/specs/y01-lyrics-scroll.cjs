// Scrolling lyrics (js/lyrics-scroll.js) in Stage view: a Lyrics control only for a song that has them; the words with the
// chords over them, timed so the last line arrives as the song ends; pause, speed kept on the song, a hand on the words,
// the pedal, a song with no length, reduced motion, damaged data, and that it fits a small screen.
const { open, ok, sleep } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true, init: () => { Element.prototype.requestFullscreen = undefined; } });
  const store = (fn, a) => page.evaluate(`import('./js/store.js').then(s => (${fn})(s, ${JSON.stringify(a) || 'null'}))`);
  const key = async k => { await page.keyboard.press(k); await sleep(150); };
  const text = s => page.evaluate(q => (document.querySelector(q) || {}).textContent || '', s);
  const top = () => page.evaluate(() => document.querySelector('.sl-words').scrollTop);
  const range = () => page.evaluate(() => { const b = document.querySelector('.sl-words'); return b.scrollHeight - b.clientHeight; });
  const scroll = id => store((s, x) => s.byId('songs', x).scroll, id);
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };
  // The song's own clock, moved on without waiting for it.
  await page.evaluate(() => { const now = performance.now.bind(performance); window.__skip = 0; performance.now = () => now() + window.__skip; });
  const skip = async s => { await page.evaluate(x => { window.__skip += x * 1000; }, s); await sleep(120); };
  const secs = async () => { const m = /(\d+):(\d\d)/.exec(await text('#sl-play')); return m ? m[1] * 60 + +m[2] : -1; };

  const verse = ['[Verse 1]', 'Am            F', 'Harbour lights are burning low', 'C              G', 'Nobody left on the water', '', '[Chorus]', 'Am  F  C  G', 'So [Am]carry me [F]home', 'Long after the ferries have gone and the last of the gulls has settled down for the night'].join('\n');
  const id = await store((s, v) => {
    const a = s.upsert('songs', { id: 'y-a', title: 'Harbour', key: 'A minor', bpm: 100, duration: 200, lyrics: `${v}\n\n${v}\n\n${v}\nThe very last line` }).id;
    s.upsert('songs', { id: 'y-b', title: 'No words', bpm: 120, duration: 100 });
    s.upsert('songs', { id: 'y-c', title: 'No length', lyrics: Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the song`).join('\n'), scroll: 'fast' });
    s.upsert('songs', { id: 'y-d', title: 'Broken', duration: 100, lyrics: { a: 1 } });
    return s.upsert('setlists', { name: 'Words', items: [{ id: 'w1', songId: a, note: 'Count of four' }, { id: 'w2', songId: 'y-b' }, { id: 'w3', songId: 'y-c' }, { id: 'w4', songId: 'y-d' }, { id: 'w5', isBreak: true, title: 'SET 2' }, { id: 'w6', songId: a, duration: 50 }, { id: 'w7', songId: a }] }).id;
  }, verse);
  await store((s, x) => s.patch('bookings', 's-show1', { setlistId: x }), id);
  const enter = async () => { await page.evaluate(x => { localStorage.removeItem('tourbook-stage'); return import('./js/stage.js').then(m => m.openStage(x, { bookingId: 's-show1' })); }, id); await page.waitForSelector('.sv'); await sleep(200); };

  /* ---------------- the control ---------------- */
  await enter();
  ok('a song with lyrics has one quiet Lyrics control, off', (await text('#sv-lyrics')) === 'Lyrics' && (await page.getAttribute('#sv-lyrics', 'aria-pressed')) === 'false' && !(await page.locator('.sl').count()));
  const seen = [];
  for (let i = 0; i < 6; i++) { seen.push(await page.isVisible('#sv-lyrics')); await key('Space'); }
  ok('none for a song without words, damaged words or a break', seen.join() === 'true,false,true,false,false,true', seen.join());
  await key('Home');
  await page.click('#sv-lyrics'); await sleep(200);
  ok('a tap shows the words, over the song', (await page.isVisible('.sl')) && !(await page.isVisible('.sv-title')) && (await text('.sl-head')).includes('Harbour') && (await text('.sl-head')).includes('Count of four'), await text('.sl-head'));
  ok('large, on black', await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.sl-line')).fontSize) >= 26 && getComputedStyle(document.querySelector('.sl')).backgroundColor === 'rgb(0, 0, 0)'));
  const over = await page.evaluate(() => [...document.querySelectorAll('.sl-line')].slice(0, 2).map(l => [...l.querySelectorAll('.sl-seg')].filter(s => s.querySelector('b')).map(s => { const b = s.querySelector('b'); return b.textContent + '>' + s.textContent.slice(b.textContent.length).trim() + (b.getBoundingClientRect().bottom <= s.getBoundingClientRect().bottom - 20 ? '' : ' not above'); }).join()).join(' | '));
  ok('each chord sits over its own word', over === 'Am>Harbour,F>are | C>Nobody,G>the', over);
  ok('no word is lost, and a section has its name', await page.evaluate(() => { const l = document.querySelector('.sl-line').cloneNode(true); l.querySelectorAll('b').forEach(b => b.remove()); return l.textContent.trim() === 'Harbour lights are burning low' && document.querySelector('.sl-part').textContent === 'Verse 1'; }));
  ok('chords in the words stay in them', (await page.$$eval('.sl-line b.sl-in', b => b.slice(0, 2).map(x => x.textContent).join())) === '[Am],[F]');

  ok('the click’s flashing frame is over the words', await page.evaluate(() => { const b = document.querySelector('.sv-beat'); b.style.pointerEvents = 'auto'; const e = document.elementFromPoint(2, 450); b.style.pointerEvents = ''; return e === b; }));

  /* ---------------- timed ---------------- */
  const a0 = await top(); await skip(20); const a1 = await top();
  ok('it scrolls by itself, by the song’s length', a1 > a0 && Math.abs(a1 / (await range()) - .1) < .03, `${a0} ${a1} of ${await range()}`);
  ok('the time left is in view, with the set’s own clock', Math.abs((await secs()) - 179) <= 3 && (await page.isVisible('#sv-clock')), await text('#sl-play'));
  await page.mouse.click(300, 400); await sleep(100); const p0 = await top(); await skip(10);
  ok('a tap on the words pauses, and does not change song', (await top()) === p0 && (await page.getAttribute('#sl-play', 'aria-label')).startsWith('Play') && (await text('.sv-count')) === '1 of 6');
  await page.mouse.click(300, 400); await sleep(60); await skip(10);
  ok('another carries on from there', (await top()) > p0 && (await page.getAttribute('#sl-play', 'aria-label')).startsWith('Pause'));
  await shot('y01-words');
  const l0 = await secs(); await page.click('#sl-up'); await page.click('#sl-up'); await sleep(100);
  ok('+ is faster: kept on the song, less time left', (await scroll('y-a')) === 1.2 && (await text('.sl-rate')).includes('1.2×') && Math.abs((await secs()) - l0 / 1.2) <= 3, `${await scroll('y-a')} ${l0} ${await secs()}`);
  ok('…without losing the place', (await top()) > p0);
  await page.click('#sl-down'); await page.click('#sl-down'); await page.click('#sl-down'); await sleep(100);
  ok('− is slower', (await scroll('y-a')) === .9);
  await page.click('#sl-up'); await sleep(60);
  await page.evaluate(() => { document.querySelector('.sl-words').scrollTop = 30; }); await sleep(900);
  ok('moved by hand, it goes on from there', Math.abs((await top()) - 30) < 12 && (await secs()) > 180, `${await top()} ${await secs()}`);
  await shot('y01-head'); await skip(300);
  const end = await page.evaluate(() => { const b = document.querySelector('.sl-words').getBoundingClientRect(), l = [...document.querySelectorAll('.sl-line')].pop(), r = l.getBoundingClientRect(); return { text: l.textContent, in: r.top > b.top + b.height * .2 && r.bottom < b.top + b.height * .75 }; });
  ok('at the end the last line has arrived, in the middle', end.text === 'The very last line' && end.in && (await text('#sl-play')).includes('Again'), JSON.stringify(end));
  await page.click('#sl-play'); await sleep(100);
  ok('Again starts from the top', (await top()) < 5 && (await secs()) > 195);

  /* ---------------- the pedal ---------------- */
  await key('Space');
  ok('Space after a tap goes to the next song; without words it shows as before', (await text('.sv-title')) === 'No words' && !(await page.isVisible('.sl')) && (await page.isVisible('.sv-title')));
  await key('PageDown');
  ok('the next song’s words come up by themselves, from the top', (await page.isVisible('.sl')) && (await text('.sl-head')).includes('No length') && (await top()) < 5);
  ok('no length and a damaged speed: a sensible time, said to be about', /~2:00|~1:5\d/.test(await text('#sl-play')) && (await text('.sl-rate')).includes('1×'), await text('#sl-play') + await text('.sl-rate'));
  await key('End'); await key('ArrowLeft');
  ok('a length of its own in the setlist is used', Math.abs((await secs()) - 50) <= 2, await text('#sl-play'));
  await skip(20); await key('ArrowRight');
  ok('the same song again starts again', (await secs()) >= 198 && (await top()) < 5, await text('#sl-play'));
  const tabs = []; for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => document.activeElement.id)); }
  ok('Tab reaches the words’ controls', ['sl-play', 'sl-down', 'sl-up', 'sv-lyrics'].every(t => tabs.includes(t)), tabs.join());
  await page.focus('#sl-play'); await key('Enter');
  ok('…and Enter presses them', (await page.getAttribute('#sl-play', 'aria-label')).startsWith('Play') && (await text('.sl-head')).includes('Harbour'));
  await store(s => s.patch('songs', 'y-a', { lyrics: 'Changed elsewhere\nTwo' })); await sleep(200);
  ok('words changed elsewhere show at once', (await text('.sl-line')) === 'Changed elsewhere');
  await store((s, v) => s.patch('songs', 'y-a', { lyrics: `${v}\n${v}\nThe end` }), verse);
  await page.evaluate(() => localStorage.setItem('tourbook-chords', JSON.stringify({ 'y-a': { k: 2, c: 0, from: 'A minor|Am' } })));
  await page.click('#sv-lyrics'); await sleep(100);
  ok('Lyrics again: the song’s name is back', (await page.isVisible('.sv-title')) && !(await page.locator('.sl').count()));
  await page.click('#sv-lyrics'); await sleep(150);
  ok('the chords are in the key they are shown in on the song', (await page.$$eval('.sl-seg b', b => b.slice(0, 2).map(x => x.textContent).join())) === 'Bm,G' && (await text('.sl-head')).includes('Bm'), await text('.sl-head'));
  await key('Escape'); await sleep(200);
  ok('Escape closes Stage view', !(await page.locator('.sv').count()));

  /* ---------------- reduced motion ---------------- */
  await page.evaluate(() => { document.documentElement.dataset.motion = 'off'; });
  await enter(); await page.click('#sv-lyrics'); await sleep(100); const r0 = await top(); await skip(30);
  ok('reduced motion: it starts paused', (await top()) === r0 && (await page.getAttribute('#sl-play', 'aria-label')).startsWith('Play'));
  await page.click('#sl-play'); await skip(60); const r1 = await top();
  const onLine = await page.evaluate(() => { const b = document.querySelector('.sl-words'), l = [...b.querySelectorAll('.sl-part, .sl-line')]; return l.some(x => Math.abs(x.offsetTop - l[0].offsetTop - b.scrollTop) < 1.5); });
  await sleep(300);
  ok('…and moves a whole line at a time', r1 > 0 && onLine && (await top()) === r1, `${r1} ${await top()}`);
  await key('Escape'); await page.evaluate(() => { document.documentElement.dataset.motion = 'on'; });

  /* ---------------- it fits ---------------- */
  await store(s => s.patch('songs', 'y-a', { title: 'Donaudampfschifffahrtsgesellschaftskapitän', lyrics: 'Am     F\nDonaudampfschifffahrtsgesellschaftskapitänsmütze\ne|--3--5--7--3--5--7--3--5--7--3--5--7--3--5--7--|\n' + s.byId('songs', 'y-a').lyrics }));
  await store((s, x) => { const l = s.byId('setlists', x); s.patch('setlists', x, { items: [...Array.from({ length: 23 }, (_, i) => ({ id: 'f' + i, songId: 'y-b' })), l.items[0]] }); }, id); // “24 of 24”
  for (const [w, hgt, size] of [[320, 568, 'xlarge'], [568, 320, 'xlarge'], [320, 568, 'normal'], [360, 740, 'normal'], [393, 850, 'large'], [420, 900, 'normal'], [420, 900, 'xlarge'], [431, 900, 'normal'], [460, 900, 'xlarge'], [521, 900, 'xlarge'], [1280, 800, 'normal']]) {
    await page.setViewportSize({ width: w, height: hgt }); await page.evaluate(t => { document.documentElement.dataset.text = t; }, size);
    await enter(); await key('End'); await page.click('#sv-lyrics'); await page.click('#sv-click'); await sleep(200); if (w === 420) await shot(`y01-start-${size}`); await skip(20);
    const bad = await page.evaluate(() => {
      const v = document.querySelector('.sv'), out = [], b = v.querySelector('.sl-words');
      if (v.scrollWidth > v.clientWidth + 1 || v.scrollHeight > v.clientHeight + 1) out.push('scrolls');
      if (b.scrollWidth > b.clientWidth + 1) out.push('words cut'); if (b.clientHeight < 90) out.push('words ' + b.clientHeight);
      const s = [...v.querySelectorAll('.sv-count, .sv-bar button, .sl-foot button, .sl-rate, .sv-next-t')].filter(e => e.offsetParent !== null && !e.hidden).map(e => [e, e.getBoundingClientRect()]);
      s.forEach(([e, r], i) => {
        if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('off ' + (e.id || e.className));
        if (e.scrollWidth > e.clientWidth + 1 && !e.matches('.sv-next-t')) out.push('cut ' + (e.id || e.className));
        if (e.tagName === 'BUTTON' && (r.height < 44 || r.width < 44)) out.push('small ' + e.id);
        for (const [o, q] of s.slice(i + 1)) if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(`${e.id || e.className} over ${o.id || o.className}`);
      });
      return out.join(', ');
    });
    await shot(`y01-${w}-${hgt}-${size}`);
    ok(`nothing is cut at ${w}×${hgt}, ${size} text`, !bad, bad);
    await key('Escape');
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
