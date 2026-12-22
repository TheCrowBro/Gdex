// Chord transpose (the thirty, 21): what is a chord and what is a word, the sums (transpose, moveKey, keyName), and the
// song sheet's Lyrics & chords: Key − +, Capo, Print, Save in this key, all on this device until it is saved.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shots = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const T = (text, n, key = '') => page.evaluate(([t, x, k]) => import('./js/chords.js').then(m => m.transpose(t, x, { key: k })), [text, n, key]);
  const F = text => page.evaluate(t => import('./js/chords.js').then(m => m.chordsIn(t)), text);
  const eq = async (name, text, n, key, want) => { const got = await T(text, n, key); ok(name, got === want, got === want ? '' : JSON.stringify(got) + ' wanted ' + JSON.stringify(want)); };
  const finds = async (name, text, want) => { const got = await F(text); ok(name, same(got, want), same(got, want) ? '' : JSON.stringify(got)); };

  /* ---------------- what is a chord ---------------- */
  await finds('a line of chords', 'Am   F  C   G', ['Am', 'F', 'C', 'G']);
  await finds('every kind of chord', 'Cmaj7 Dsus4 Gadd9 Bdim Eaug F#m7b5 A7sus4 E7#9 Bb13 G6/9 CM7 Am(maj7) G7(b9) Cmaj7(#11) A5 C+ B° Fø7 Dm9 C-7',
    ['Cmaj7', 'Dsus4', 'Gadd9', 'Bdim', 'Eaug', 'F#m7b5', 'A7sus4', 'E7#9', 'Bb13', 'G6/9', 'CM7', 'Am(maj7)', 'G7(b9)', 'Cmaj7(#11)', 'A5', 'C+', 'B°', 'Fø7', 'Dm9', 'C-7']);
  await finds('slash chords', 'D/F# C/E G/B Am7/G B♭/D', ['D/F#', 'C/E', 'G/B', 'Am7/G', 'B♭/D']);
  await finds('chords in brackets in the words', '[Am7]Harbour [D/F#]lights and (Am7) more (G)', ['Am7', 'D/F#', 'Am7', 'G']);
  await finds('bar lines, repeats, slashes, N.C. and a label', 'Intro: | Am / F / | C  G | x2 N.C.\n||: Dm % G :||  (hold it)\n[Verse 1] E A\nAm-F-C-G', ['Am', 'F', 'C', 'G', 'Dm', 'G', 'E', 'A', 'Am', 'F', 'C', 'G']);
  await finds('several in one pair of brackets', 'Outro [Am F C] and out', ['Am', 'F', 'C']);
  for (const words of ['A long way home', 'Am I dreaming', 'Go', 'Do', 'Add a little', 'Dad', 'Be']) await finds(`words, not chords: ${words}`, words, []);
  await finds('a lyric with names of notes in it', 'She got an A and a B in the end\nGet to C, the sea\nEm said go', []);
  await finds('labels are not chords', '[Chorus]\n[Bridge]\n(Verse 2)\n[A]\nsome words\n[B]\nmore words', []);
  await finds('but [G] alone is one where the song has chords in brackets', '[G]\n[C]Harbour [D]lights', ['G', 'C', 'D']);
  await finds('(C) and vitamin (A) are words', '(C) 2024 The Moths\nVitamin (A)', []);
  await finds('tab is left alone', 'e|--0--2--3--|\nB|--1--3--0--|\nG|-----------|\nD--2--0--', []);
  await finds('nothing to read', '', []);
  ok('odd stored text does no harm', same(await page.evaluate(() => import('./js/chords.js').then(m => [m.chordsIn(null), m.chordsIn(42), m.transpose(undefined, 3), m.keyName({}), m.keyName('TBC'), m.moveKey(null, 2)])), [[], [], '', '', '', '']));
  const t0 = Date.now(); await F('C' + '69'.repeat(200) + '!\nC(' + '69,'.repeat(200) + '!\n' + 'Am F C G words here\n'.repeat(2000)); ok('a long text is read quickly', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);

  /* ---------------- transpose ---------------- */
  await eq('C up 2 is D', 'C Am F G', 2, 'C major', 'D Bm G A');
  await eq('0 changes nothing at all', 'C  A# Gb  D', 0, 'C major', 'C  A# Gb  D');
  await eq('12 changes nothing at all', 'C  A# Gb  D', 12, 'C major', 'C  A# Gb  D');
  await eq('down is the same as up the rest', 'C Am F G', -10, 'C major', 'D Bm G A');
  await eq('flats for F', 'E A B7', 1, 'E major', 'F Bb C7');
  await eq('sharps for E', 'D G A Bm F#m', 2, 'D major', 'E A B C#m G#m');
  await eq('flats for E♭', 'C F G Am Dm', 3, 'C major', 'Eb Ab Bb Cm Fm');
  await eq('flats for C minor', 'Am Dm F G', 3, 'A minor', 'Cm Fm Ab Bb');
  await eq('F♯ minor has sharps', 'Em Am D G B7', 2, 'E minor', 'F#m Bm E A C#7');
  await eq('E♭ minor has flats, F♯ major sharps', 'Em C D G', -1, 'E minor', 'Ebm B Db Gb');
  await eq('F♯ major', 'G C D Em', -1, 'G major', 'F# B C# D#m');
  await eq('a borrowed ♭7 stays flat in a sharp key', 'C Bb F C', -3, 'C major', 'A G D A');
  await eq('♭6 and ♭7 in E', 'C Ab Bb C', 7, 'C major', 'G Eb F G');
  await eq('a slash bass keeps its place in the chord', 'G D/F# Em G/B', 5, 'G major', 'C G/B Am C/E');
  await eq('D/F# stays F# in C', 'A E/G# F#m B7/D#', 3, 'A major', 'C G/B Am D7/F#');
  await eq('E/G# in A minor', 'Bm F#/A# Bm/A', -2, 'B minor', 'Am E/G# Am/G');
  await eq('a diminished chord leading up is sharp', 'G G#dim Am', -7, 'G major', 'C C#dim Dm');
  await eq('the rest of the chord is kept', 'Cmaj7 F#m7b5 G7(b9) Asus4 D6/9 Eadd9', 2, 'C major', 'Dmaj7 G#m7b5 A7(b9) Bsus4 E6/9 F#add9');
  await eq('C with a flat five', 'Cb5 F', 2, 'C major', 'D(b5) G');
  await eq('♯ and ♭ where they are typed', 'F♯m B♭', 1, '', 'Gm B');
  await eq('♯ kept', 'E♭ A♭', 2, 'E♭ major', 'F B♭');
  await eq('no key: from the chords', 'G C D Em G', 1, '', 'Ab Db Eb Fm Ab');
  await eq('no key, a minor song', 'Am F G Am', 2, '', 'Bm G A Bm');
  await eq('only the chords move', '[Verse 1]\nAm        F\nA harbour of lights, Am I home\nIt is [G]A long [D/F#]way (Am7) down', 2, 'A minor', '[Verse 1]\nBm        G\nA harbour of lights, Am I home\nIt is [A]A long [E/G#]way (Bm7) down');
  await eq('chords stay over their words', 'G    D    Em\nOne  two  three', 1, 'G major', 'Ab   Eb   Fm\nOne  two  three');
  await eq('and back when they get shorter', 'Ab   Eb   Fm\nOne  two  three', -1, 'G♯/A♭ major', 'G    D    Em\nOne  two  three');
  await eq('the next wide gap makes up for a tight one', 'C C   C', 1, 'C major', 'Db Db Db');
  await eq('a list of chords keeps one space', 'Ab Db Eb', -1, 'G♯/A♭ major', 'G C D');
  await eq('bars and repeats stay', '| Am / F / | C G | x2', 3, 'A minor', '| Cm / Ab / | Eb Bb | x2');
  await eq('Windows line ends stay', 'Am F\r\nwords\r\n', 2, 'A minor', 'Bm G\r\nwords\r\n');
  await eq('tab stays', 'G\ne|--3--|', 2, 'G major', 'A\ne|--3--|');
  const round = await page.evaluate(async () => {
    const { transpose, moveKey, chordsIn } = await import('./js/chords.js'), { KEYS } = await import('./js/model.js'), bad = [];
    const pcs = t => chordsIn(t).map(c => c.replace(/^([A-G][#b]?).*$/, '$1')).map(n => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12);
    const src = 'C    Am7  F/A  G7sus4   E/G#  Bb   F#dim   Dm';
    for (const key of ['', ...KEYS]) for (let n = 0; n < 12; n++) {
      const up = transpose(src, n, { key });
      if (JSON.stringify(pcs(up)) !== JSON.stringify(pcs(src).map(p => (p + n) % 12))) bad.push(`${key} +${n}: ${up}`);
      if (/[EB]#|[CF]b|##|bb/.test(up)) bad.push(`${key} +${n} spelt ${up}`);
      if (JSON.stringify(pcs(transpose(up, 12 - n, { key: moveKey(key, n) }))) !== JSON.stringify(pcs(src))) bad.push(`${key} ${n} and back`);
      if (key && (!KEYS.includes(moveKey(key, n)) || moveKey(moveKey(key, n), 12 - n) !== key)) bad.push(`key ${key} +${n}`);
    }
    return bad;
  });
  ok('every key, every step: the right notes, no E# or Cb, and back again', !round.length, round.slice(0, 5).join(' | '));
  const names = await page.evaluate(() => import('./js/chords.js').then(m => ['G major', 'C♯/D♭ major', 'C♯/D♭ minor', 'D♯/E♭ minor', 'F♯/G♭ major', 'Am', 'Bb', 'D dorian'].map(m.keyName)));
  ok('key names', same(names, ['G', 'D♭', 'C♯m', 'E♭m', 'F♯', 'Am', 'B♭', 'D dorian']), names.join(', '));

  /* ---------------- the song's sheet ---------------- */
  const text = '[Verse 1]\nG      D/F#   Em     C\nHarbour lights, a long way home\n[Chorus]\nC      G      D\nAm I the last one on the pier';
  const ids = await page.evaluate(async t => {
    const s = await import('./js/store.js');
    return [s.upsert('songs', { title: 'Chord test', key: 'G major', lyrics: t, status: 'demo' }), s.upsert('songs', { title: 'Words test', key: 'G major', lyrics: 'A long way\nto go' }), s.upsert('songs', { title: 'No key test', key: '', lyrics: '[Am]Slow [F]down' })].map(x => x.id);
  }, text);
  const song = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('songs', i)))), id);
  const openSong = async (id, fold = true) => { await page.evaluate(i => import('./js/pages/songs.js').then(m => { m.openSong(i); }), id); await page.waitForSelector('.sg-lyr'); if (fold && !(await page.evaluate(() => document.querySelector('.sg-lyr').open))) await page.click('.sg-lyr > summary'); await sleep(250); };
  const shut = async () => { await page.keyboard.press('Escape'); await page.waitForSelector('.sg-lyr', { state: 'detached' }); };
  const view = () => page.evaluate(() => { const q = s => document.querySelector('.sg-lyr ' + s); return { text: q('.sg-lyrics').textContent, key: q('.ch-key')?.textContent, capo: q('#ch-capo')?.value, note: q('.ch-note') && !q('.ch-note').hidden ? q('.ch-note').textContent : '', sub: q('.twirl-sub').textContent }; });
  const store = () => page.evaluate(() => localStorage.getItem('tourbook-chords'));
  await go(page, 'songs');
  await openSong(ids[1]);
  ok('a song with only words: no row, just the words', !(await page.locator('.ch-bar').count()) && (await view()).text === 'A long way\nto go' && (await view()).sub === '');
  await shut();
  await openSong(ids[0]);
  let v = await view();
  ok('at first: the song as saved, in its own key, no capo, nothing to say', v.text === text && v.key === 'G' && v.capo === '0' && !v.note && !v.sub, JSON.stringify(v));
  ok('three things in the row: the key, the capo, More', (await page.locator('.ch-bar .ch-f').count()) === 2 && (await page.locator('.ch-bar .more-btn').count()) === 1);
  ok('More starts with Print alone', same(await moreNames(page, '.ch-bar'), ['Print']));
  await page.click('[data-fk=ch-up]'); await page.click('[data-fk=ch-up]'); v = await view();
  ok('+ twice: in A, the words untouched', v.key === 'A' && v.text === '[Verse 1]\nA      E/G#   F#m    D\nHarbour lights, a long way home\n[Chorus]\nD      A      E\nAm I the last one on the pier', JSON.stringify(v));
  ok('the closed box says so', v.sub === 'Shown in A');
  ok('the focus stays on +', await page.evaluate(() => document.activeElement.dataset.fk === 'ch-up'));
  ok('the song itself has not changed', (await song(ids[0])).lyrics === text && (await song(ids[0])).key === 'G major');
  await page.selectOption('#ch-capo', '2'); v = await view();
  ok('capo 2 shows the shapes to play', v.text === text && v.key === 'A' && v.note === 'Play G shapes. It sounds in A.' && v.sub === 'Shown in A · Capo 2', JSON.stringify(v));
  if (shots) await page.screenshot({ path: `${shots}/i21-row.png` });
  await shut(); await page.reload(); await sleep(500); await go(page, 'songs'); await openSong(ids[0]);
  v = await view();
  ok('remembered on this device', v.key === 'A' && v.capo === '2');
  ok('kept as tourbook-chords, not in the data', JSON.parse(await store())[ids[0]].k === 2 && !JSON.stringify(await song(ids[0])).includes('capo'));

  /* ---------------- print, save, back ---------------- */
  await page.evaluate(() => { window.print = () => { window.printed = document.getElementById('print-root').innerText || document.getElementById('print-root').textContent; window.dispatchEvent(new Event('afterprint')); }; });
  await moreTool(page, 'Print', '.ch-bar'); await page.waitForFunction(() => window.printed);
  const printed = await page.evaluate(() => window.printed);
  ok('Print is what is shown, with its key and capo', printed.includes('Chord test') && printed.includes('Key A · Capo 2') && printed.includes('D/F#'), printed.slice(0, 80));
  ok('More now saves and goes back too', same(await moreNames(page, '.ch-bar'), ['Print', 'Save in this key', 'Back to the original']));
  await moreTool(page, 'Save in this key', '.ch-bar'); await sleep(400);
  let s = await song(ids[0]); v = await view();
  ok('Save in this key: the song is stored in A', s.key === 'A major' && s.lyrics.includes('A      E/G#   F#m    D') && s.title === 'Chord test' && s.status === 'demo', JSON.stringify(s));
  ok('what is on the screen has not moved', v.key === 'A' && v.capo === '2' && v.text === text && v.sub === 'Capo 2', JSON.stringify(v));
  ok('the sheet’s Key says A', (await page.locator('.sg-facts').innerText()).includes('A major'));
  await moreTool(page, 'Back to the original', '.ch-bar'); await sleep(200); v = await view();
  ok('Back to the original: as saved, no capo, nothing kept', v.key === 'A' && v.capo === '0' && v.text === s.lyrics && !v.sub && (await store()) === null, JSON.stringify(v));
  await page.click('[data-fk=ch-down]'); ok('− goes down a semitone, with flats', (await view()).key === 'A♭' && (await view()).text.includes('Ab     Eb/G'), JSON.stringify(await view()));
  await page.evaluate(i => import('./js/store.js').then(m => m.patch('songs', i, { key: 'C major', lyrics: 'C F G' })), ids[0]); await sleep(300); v = await view();
  ok('a song saved in another key elsewhere starts from there', v.key === 'C' && v.text === 'C F G', JSON.stringify(v));
  await shut();

  await openSong(ids[2]); v = await view();
  ok('a song with no key counts steps', v.key === '0');
  await page.click('[data-fk=ch-down]'); v = await view(); ok('−1, its chords moved', v.key === '−1' && v.text === '[G#m]Slow [E]down' && v.sub === 'Shown −1', JSON.stringify(v));
  for (let i = 0; i < 11; i++) await page.click('[data-fk=ch-down]');
  ok('round the twelve: as written again', (await view()).key === '0' && (await view()).text === '[Am]Slow [F]down');
  await shut();

  /* ---------------- odd storage, read-only, narrow, tutorial ---------------- */
  await page.evaluate(i => localStorage.setItem('tourbook-chords', JSON.stringify({ [i]: { k: 'x', c: 99 }, gone: 5 })), ids[2]);
  await openSong(ids[2]); ok('odd stored views read as none', (await view()).key === '0' && (await view()).capo === '0'); await shut();
  await page.evaluate(() => localStorage.setItem('tourbook-chords', '[broken')); await openSong(ids[2]); ok('so does a broken one', (await view()).key === '0');
  const steps = await page.evaluate(() => import('./js/tour.js').then(m => m.sheetSteps('Song').map(x => x.title)));
  ok('the sheet’s walkthrough has it', steps.includes('Key and capo'));
  await shut();
  await page.setViewportSize({ width: 320, height: 800 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  await openSong(ids[0]); await page.click('[data-fk=ch-up]'); await page.selectOption('#ch-capo', '1');
  const fit = await page.evaluate(() => { const b = document.querySelector('.ch-bar').getBoundingClientRect(); return { page: document.documentElement.scrollWidth <= innerWidth + 1, sheet: [...document.querySelectorAll('.sheet, .sheet-body, .sg-lyr .twirl-body')].every(e => e.scrollWidth <= e.clientWidth + 1), bar: [...document.querySelectorAll('.ch-bar *')].every(e => e.getBoundingClientRect().right <= b.right + 1), hit: [...document.querySelectorAll('.ch-bar button')].every(e => e.getBoundingClientRect().height >= 43) }; });
  ok('320 px with extra large text: no sideways scroll, full-size buttons', fit.page && fit.sheet && fit.bar && fit.hit, JSON.stringify(fit));
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/store.js').then(m => m.setGate(() => false)));
    const was = await view(); await moreTool(page, 'Save in this key', '.ch-bar'); await sleep(300);
    ok('read-only: saving is refused, and the view stays as it was', (await song(ids[0])).key === 'C major' && same(await view(), was));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
