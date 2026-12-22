// The setlist's click (js/stage-click.js) in Stage view: off until tapped, at the song's tempo, following from song to song,
// waiting where there is no tempo, off at a break, on closing and out of sight; the flash, Flash only kept on this device;
// the pedal; nothing cut on a small screen; and the engine shared with Tools' metronome.
const { open, ok, sleep } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true, init: () => {
    Element.prototype.requestFullscreen = undefined; // a full-screen window cannot be resized from here
    // Listen in: when each click starts, and how loud what it goes through is.
    window.__osc = []; window.__gains = [];
    const st = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t) { window.__osc.push(t); return st.call(this, t); };
    const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) window.__master = this; return con.call(this, to, ...r); };
    window.__flash = 0; const an = Element.prototype.animate; Element.prototype.animate = function (...a) { if (this.classList.contains('sv-beat')) window.__flash++; return an.apply(this, a); };
  } });
  const store = (fn, a) => page.evaluate(`import('./js/store.js').then(s => (${fn})(s, ${JSON.stringify(a) || 'null'}))`);
  const st = () => page.evaluate(() => ({ ...window.tourbookAudioState().stageClick, context: window.tourbookAudioState().context }));
  const key = async k => { await page.keyboard.press(k); await sleep(120); };
  const title = () => page.textContent('.sv-title');
  const pressed = s => page.getAttribute(s, 'aria-pressed');
  const vis = s => page.isVisible(s);
  const vol = () => page.evaluate(() => window.__master.gain.value);
  const shot = async n => { if (shots) { await page.evaluate(() => { if (window.tourbookAudioState().stageClick.running) document.querySelector('.sv-beat').style.opacity = 1; }); await page.screenshot({ path: `${shots}/${n}.png` }); await page.evaluate(() => { document.querySelector('.sv-beat').style.opacity = ''; }); } };
  const gaps = () => page.evaluate(() => window.__osc.slice(1).map((t, i) => t - window.__osc[i]));
  const reset = () => page.evaluate(() => { window.__osc = []; });

  const id = await store(s => {
    const song = (title, bpm) => s.upsert('songs', { title, bpm, key: 'A minor', duration: 200 }).id;
    const items = [song('Slow one', 92.5), song('Fast one', 180), song('Same speed', 180), song('No tempo yet', ''), song('After it', 120)].map((songId, i) => ({ id: 'c' + i, songId }));
    items.push({ id: 'cb', isBreak: true, title: 'SET 2' }, { id: 'c6', songId: items[0].songId }, { id: 'c7', songId: song('Far too fast', 100000) }, { id: 'c8', songId: song('By hand', 'fast') });
    return s.upsert('setlists', { name: 'Clicks', actId: 's-owls', items }).id;
  });
  await store((s, x) => s.patch('bookings', 's-show1', { setlistId: x }), id);
  const enter = async (list = id) => { await page.evaluate(x => { localStorage.removeItem('tourbook-stage'); return import('./js/stage.js').then(m => m.openStage(x, { bookingId: 's-show1' })); }, list); await page.waitForSelector('.sv'); await sleep(200); };

  /* ---------------- off until tapped ---------------- */
  await enter();
  let s = await st();
  ok('Stage view opens with one quiet Click, off, and no sound', (await page.textContent('#sv-click')) === 'Click' && (await pressed('#sv-click')) === 'false' && !(await vis('#sv-flash')) && !s.on && !s.running && s.context === 'none', JSON.stringify(s));
  await shot('i12-off');
  // Before the first flash on a device, the warning: Cancel leaves it off; once read, it is not asked again.
  await page.evaluate(() => { window.__asked = []; window.__say = false; window.confirm = t => { window.__asked.push(t); return window.__say; }; });
  await page.click('#sv-click'); await sleep(400);
  s = await st();
  ok('the first tap warns about flashing light, and Cancel starts nothing', !s.on && !s.running && (await page.evaluate(() => window.__flash === 0 && window.__asked.length === 1 && /Flashing light can trigger seizures/.test(window.__asked[0]))), JSON.stringify(s));
  await page.evaluate(() => { window.__say = true; });
  await page.click('#sv-click'); await sleep(2100);
  s = await st();
  ok('a tap starts it at the song’s own tempo', s.running && s.bpm === 92.5 && (await pressed('#sv-click')) === 'true' && s.context === 'running', JSON.stringify(s));
  let g = await gaps();
  ok('the clicks are exactly 60 / 92.5 seconds apart', g.length >= 2 && g.every(x => Math.abs(x - 60 / 92.5) < 1e-6), g.join());
  ok('the edge flashes on the beat', (await page.evaluate(() => window.__flash)) >= 2 && s.beats >= 2);
  ok('it makes a sound', (await vol()) > .1, String(await vol()));
  await shot('i12-on');

  /* ---------------- following ---------------- */
  ok('after the tap the pedal still goes on', (await page.evaluate(() => document.activeElement.id)) === 'sv-on');
  await reset(); await key('Space'); await sleep(900);
  s = await st(); g = await gaps();
  ok('the next song: its tempo, straight away', (await title()) === 'Fast one' && s.bpm === 180 && g.length >= 1 && g.every(x => Math.abs(x - 1 / 3) < 1e-6), JSON.stringify(s) + g.join());
  await key('Space'); await sleep(700); g = await gaps();
  ok('the same tempo carries on without a gap', (await title()) === 'Same speed' && g.length >= 4 && g.every(x => Math.abs(x - 1 / 3) < 1e-6), g.join());
  await store(st2 => { const x = st2.db.songs.find(y => y.title === 'Same speed'); st2.patch('songs', x.id, { bpm: 150 }); }); await sleep(200);
  ok('a tempo changed elsewhere is followed too', (await st()).bpm === 150);
  await key('Space');
  s = await st();
  ok('a song with no tempo: quiet, waiting', (await title()) === 'No tempo yet' && s.on && !s.running && (await vis('#sv-click')) && !(await vis('#sv-flash')) && /no tempo/.test(await page.getAttribute('#sv-click', 'aria-label')));
  await shot('i12-wait');
  await key('Space');
  s = await st();
  ok('…and it picks up at the next one', s.running && s.bpm === 120 && (await page.getAttribute('#sv-click', 'aria-label')) === 'Click');
  await page.focus('#sv-click'); await key('ArrowRight');
  s = await st();
  ok('a break turns it off, and shows no Click', (await title()) === 'SET 2' && !s.on && !s.running && s.context === 'none' && !(await vis('#sv-click')), JSON.stringify(s));
  ok('…and the focus is not lost with it', (await page.evaluate(() => document.activeElement.id)) === 'sv-on');
  await key('Space');
  ok('after the break it is off until tapped', !(await st()).on && (await vis('#sv-click')) && (await pressed('#sv-click')) === 'false');
  await key('Space'); const wild = !(await vis('#sv-click')); await key('Space');
  ok('a tempo nobody could play, or no number: no Click', wild && !(await vis('#sv-click')));

  /* ---------------- flash only ---------------- */
  await key('Home'); await page.click('#sv-click'); await sleep(300); await reset();
  await page.click('#sv-flash'); await sleep(1500);
  s = await st(); g = await gaps();
  ok('Flash only: silent, still flashing, the beat not shifted', (await vol()) < .001 && s.running && s.flash && (await pressed('#sv-flash')) === 'true' && s.beats >= 2 && g.length >= 1 && g.every(x => Math.abs(x - 60 / 92.5) < 1e-6), `${await vol()} ${g.join()}`);
  ok('it is remembered on this device', (await page.evaluate(() => localStorage.getItem('tourbook-stage-click'))) === '{"flash":true,"told":true}');
  ok('the warning was asked until it was accepted, and never again', (await page.evaluate(() => window.__asked.length)) === 2);
  await shot('i12-flash');
  await key('Space');
  ok('…and stays silent at the next song', (await vol()) < .001 && (await st()).bpm === 180);
  await page.click('#sv-click'); await sleep(100);
  s = await st();
  ok('a second tap stops it', !s.on && !s.running && s.context === 'none');
  await key('Escape'); await sleep(200); await enter();
  ok('opened again: off, whatever it was', !(await st()).on);
  await page.click('#sv-click'); await sleep(300);
  ok('…and tapped, silent as it was left', (await st()).running && (await vol()) < .001);
  await page.click('#sv-flash'); await sleep(900); // (the browser works the volume out as a click goes through it)
  ok('the sound comes back', (await vol()) > .1 && (await pressed('#sv-flash')) === 'false');

  /* ---------------- out of sight, closed ---------------- */
  const hide = async v => { await page.evaluate(x => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, v); await sleep(100); };
  await hide('hidden');
  s = await st();
  ok('out of sight it stops', !s.on && !s.running && s.context === 'none');
  await hide('visible');
  ok('…and stays off on return', !(await st()).on && (await pressed('#sv-click')) === 'false');
  await page.click('#sv-click'); await sleep(150); await key('Escape'); await sleep(200);
  s = await st();
  ok('closing stops it', !s.on && !s.running && s.context === 'none');
  await enter(); await page.evaluate(() => { document.getElementById('sv-click').click(); document.getElementById('sv-close').click(); }); await sleep(300);
  s = await st();
  ok('closed before the sound woke: nothing is left playing', !s.on && !s.running && s.context === 'none' && !(await page.locator('.sv').count()));

  /* ---------------- reduced motion, no sound at all ---------------- */
  await page.emulateMedia({ reducedMotion: 'reduce' }); await enter();
  await page.evaluate(() => { window.__flash = 0; window.__AC = window.AudioContext; window.AudioContext = window.webkitAudioContext = undefined; });
  await page.click('#sv-click'); await sleep(1500);
  s = await st();
  ok('a browser with no sound, reduced motion on: the flash still keeps time', s.running && (await page.evaluate(() => window.__flash)) >= 2, JSON.stringify(s));
  await page.evaluate(() => { window.AudioContext = window.__AC; }); await key('Escape'); await page.emulateMedia({ reducedMotion: 'no-preference' });

  /* ---------------- it fits ---------------- */
  const long = await store((s, x) => { const songId = s.byId('setlists', x).items[0].songId; return s.upsert('setlists', { name: 'Long', items: Array.from({ length: 24 }, (_, i) => ({ id: 'l' + i, songId, note: i === 23 ? 'Capo 2, slow count-in' : '' })) }).id; }, id);
  for (const [w, hgt, size] of [[320, 568, 'xlarge'], [568, 320, 'xlarge'], [360, 740, 'xlarge'], [393, 850, 'xlarge'], [420, 900, 'xlarge'], [1280, 800, 'xlarge'], [320, 568, 'normal'], [360, 740, 'normal'], [360, 740, 'large'], [412, 850, 'large'], [431, 900, 'large'], [401, 850, 'normal'], [441, 900, 'xlarge'], [346, 740, 'normal']]) {
    await page.setViewportSize({ width: w, height: hgt }); await page.evaluate(t => { document.documentElement.dataset.text = t; }, size);
    await enter(long); await key('End'); await page.click('#sv-click'); await sleep(250);
    const look = () => page.evaluate(() => {
      const v = document.querySelector('.sv'), bad = [], seen = [...v.querySelectorAll('.sv-bar .sv-count, .sv-bar button')].filter(e => !e.hidden && getComputedStyle(e).visibility !== 'hidden').map(e => [e, e.getBoundingClientRect()]);
      if (v.scrollWidth > v.clientWidth + 1 || v.scrollHeight > v.clientHeight + 1) bad.push('scrolls');
      seen.forEach(([e, r], i) => {
        if (r.left < 0 || r.right > innerWidth || e.scrollWidth > e.clientWidth + 1) bad.push(`${e.className} ${e.scrollWidth}>${e.clientWidth}`);
        for (const [o, q] of seen.slice(i + 1)) if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) bad.push(`${e.className} over ${o.className}`);
        if (e.tagName === 'BUTTON' && (r.height < 44 || r.width < 44)) bad.push('small ' + e.className);
      });
      const b = v.querySelector('.sv-now').getBoundingClientRect(), f = v.querySelector('.sv-fit').getBoundingClientRect();
      if (f.top < b.top - 1 || f.bottom > b.bottom + 1) bad.push('song cut');
      return bad.join(', ');
    });
    const plain = await look(); await shot(`i12-${w}-${size}`);
    for (let i = 0; i < 3 && (await page.textContent('#sv-clock')) !== 'Start again?'; i++) { await page.click('#sv-clock'); await sleep(200); }
    const ask = (await page.textContent('#sv-clock')) === 'Start again?' ? await look() : 'the clock did not ask'; await shot(`i12-${w}-${size}-ask`);
    ok(`nothing is cut or overlaps at ${w}×${hgt}, ${size} text, the clock asking too`, !plain && !ask, `${plain} / ${ask}`);
    await key('Escape'); await sleep(150);
  }
  ok('Tools’ own metronome was left as it was', await page.evaluate(() => { const m = window.tourbookAudioState().metronome; return !m.running && m.bpm === 120; }));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
