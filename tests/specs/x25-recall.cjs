// Session recall (item 25): the box on a studio session. How it reads when closed, adding, changing and deleting a source,
// the form's five things in view with the rest folded, its photos (picked for a new source, added at once to an old one,
// none kept when the form is cancelled), a long list cut short, copying from another session with the same act, the printed
// sheet, broken data from a backup, a session deleted, who has the box, 320 px with extra-large text, the read-only
// licence, and no errors in the console.
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const pic = name => ({ name, mimeType: 'image/png', buffer: png });

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const show = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(400));
  const openBox = () => page.evaluate(() => { const d = document.getElementById('blk-recall'); if (!d.open) d.querySelector('summary').click(); }).then(() => sleep(250));
  const db = list => page.evaluate(l => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db[l]))), list);
  const mine = id => db('recalls').then(l => l.filter(r => r.bookingId === id));
  const put = (list, recs) => page.evaluate(([l, x]) => import('./js/store.js').then(s => x.forEach(r => s.upsert(l, r))), [list, recs]).then(() => sleep(300));
  const sum = () => page.evaluate(() => (document.querySelector('#blk-recall .blk-sum') || {}).textContent || '');
  const box = page.locator('#blk-recall .blk-body');
  const inView = () => topSheet(page).evaluate(el => [...el.querySelectorAll('.field')].filter(f => f.offsetParent && !f.closest('details:not([open])')).map(f => f.querySelector('label, .cr-label').textContent.replace(' *', '')));
  const save = () => topSheet(page).locator('button[type=submit]').click().then(() => sleep(400));
  const fill = (k, v) => topSheet(page).locator(`[data-key="${k}"]`).fill(v);
  const shot = async n => { if (SHOTS) { await page.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 8000 }).catch(() => {}); await page.screenshot({ path: `${SHOTS}/i25-${n}.png` }); } };
  const toBox = () => page.evaluate(() => document.getElementById('blk-recall').scrollIntoView({ block: 'center' })).then(() => sleep(250));

  /* ---------------- closed and empty ---------------- */
  await show('s-sess1');
  ok('a session has the box, closed, in Music, and says nothing is noted', (await page.locator('.bk-group-music #blk-recall:not([open])').count()) === 1 && (await sum()) === 'Nothing noted yet', await sum());
  await openBox();
  ok('open: one sentence and + Source, no More with nothing under it', (await box.locator('p').count()) === 1 && (await box.locator('button').allInnerTexts()).join('|') === '+ Source', await box.innerText());
  await toBox(); await shot('empty');

  /* ---------------- a source ---------------- */
  await page.click('#rc-add'); await sleep(300);
  ok('+ Source asks for five things first', (await inView()).join('|') === 'Source|Microphone|Preamp|Settings|Photos', (await inView()).join('|'));
  ok('…with your own microphones suggested', await topSheet(page).evaluate(el => [...el.querySelector('[data-key=mic]').list.options].map(o => o.value).includes('SM58')));
  await shot('form');
  await save(); ok('a source needs a name', (await page.locator('.sheet').count()) === 1 && !(await db('recalls')).length);
  await page.setInputFiles('#rc-new-file', [pic('gone.png')]);
  await topSheet(page).locator('.btn.ghost', { hasText: 'Cancel' }).click(); await sleep(300);
  ok('cancelled, its photo is not kept', !(await db('files')).length && !(await db('recalls')).length);
  await page.click('#rc-add'); await sleep(300);
  await fill('source', 'Vocal <b>lead</b>'); await fill('mic', 'U87'); await fill('pre', '1073'); await fill('settings', '+35 dB\nHPF 80');
  await page.setInputFiles('#rc-new-file', [pic('one.png')]); await page.setInputFiles('#rc-new-file', [pic('two.png')]);
  ok('photos picked one after another add up', (await page.locator('#rc-new-said').innerText()) === '2 photos');
  await topSheet(page).locator('details.twirl > summary').click(); await sleep(150);
  await fill('chain', '1176, 4:1'); await fill('notes', 'A hand from the grille'); await topSheet(page).locator('[data-key=songId]').selectOption('s-sable2');
  await save(); await page.waitForFunction(() => import('./js/store.js').then(s => s.db.files.length === 2)); await sleep(300);
  const [v] = await mine('s-sess1');
  ok('it is kept in its shape, with its photos', v && v.source === 'Vocal <b>lead</b>' && v.mic === 'U87' && v.pre === '1073' && v.settings === '+35 dB\nHPF 80' && v.chain === '1176, 4:1' && v.songId === 's-sable2' && v.notes === 'A hand from the grille' && (await db('files')).every(f => f.of === 'recall' && f.ownerId === v.id), JSON.stringify(v));
  const row = box.locator('.rc-row').first(), said = (await row.innerText()).replace(/\s+/g, ' ');
  ok('its row: the source as typed, mic · preamp · settings, its photos', /Vocal <b>lead<\/b>/.test(said) && /U87 · 1073 · \+35 dB, HPF 80/.test(said) && /📷 2/.test(said), said);
  ok('the closed line: 1 source noted', (await sum()) === '1 source noted', await sum());

  /* ---------------- change it ---------------- */
  await row.click(); await sleep(350);
  ok('a tap opens it: five in view, the fold says what is in it', (await inView()).length === 5 && /1176, 4:1 · .+ · notes/.test(await topSheet(page).locator('.tv-fold .twirl-sub').innerText()), await topSheet(page).locator('.tv-fold .twirl-sub').innerText());
  await fill('mic', 'C12');
  await page.setInputFiles('#rc-file', [pic('three.png')]); await page.waitForFunction(() => document.querySelectorAll('.sheet .fl-thumb').length === 3);
  ok('a photo added here shows at once, and what was typed stays', (await topSheet(page).locator('[data-key=mic]').inputValue()) === 'C12' && (await db('files')).length === 3);
  await shot('edit');
  await save();
  ok('the change is kept with nothing else lost', await mine('s-sess1').then(l => l.length === 1 && l[0].mic === 'C12' && l[0].chain === '1176, 4:1' && l[0].songId === 's-sable2'));

  /* ---------------- print ---------------- */
  await put('recalls', [{ bookingId: 's-sess1', source: 'Bass DI', pre: 'Neve', createdAt: Date.now() + 1 }]);
  await page.evaluate(() => { window.print = () => { window.__doc = document.getElementById('print-root').innerHTML; window.__cols = [...document.querySelectorAll('#print-root th')].map(x => x.textContent).join('|'); window.__pics = document.querySelectorAll('#print-root img').length; }; });
  ok('More has only what applies: Print, no session to copy from yet', (await moreNames(page, '#blk-recall')).join('|') === 'Print recall sheet');
  await moreTool(page, 'Print recall sheet', '#blk-recall'); await page.waitForFunction(() => window.__doc);
  const P = await page.evaluate(() => [window.__cols, window.__pics, window.__doc]);
  ok('the printed sheet: every source, the columns in use, the photos', P[0] === 'Source|Mic|Preamp|Settings|Chain|Song|Notes' && P[1] === 3 && /Bass DI/.test(P[2]) && /RECALL SHEET/.test(P[2]) && !/<b>lead/.test(P[2]), P[0] + ' ' + P[1]);
  ok('…with no money on it', !/\$|45/.test(P[2].replace(/src="[^"]*"/g, '').replace(/<[^>]*>/g, ' ').replace(/\d{4}/g, '')));
  if (SHOTS) { await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: `${SHOTS}/i25-print.png` }); await page.emulateMedia({ media: null }); }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await sleep(200);

  /* ---------------- copy from another session ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => { const act = s.byId('bookings', 's-sess1').actId; s.upsert('bookings', { id: 't-old', kind: 'session', status: 'done', actId: act, date: '2026-01-05', songIds: [] }); s.upsert('bookings', { id: 't-other', kind: 'session', status: 'done', actId: 's-owls', date: '2026-02-05' }); s.upsert('recalls', { bookingId: 't-old', source: 'Kick', mic: 'D112' }); s.upsert('recalls', { bookingId: 't-other', source: 'Harp' }); }));
  await show('s-sess0'); await openBox();
  await moreTool(page, 'Copy from another session', '#blk-recall'); await sleep(300);
  const from = await page.locator('.rc-from').allInnerTexts();
  ok('sessions with the same act, the newest first', from.length === 2 && /2 sources: Vocal/.test(from[0]) && /1 source: Kick/.test(from[1]) && /2026/.test(from[1]), from.join(' / '));
  await shot('copy');
  await page.locator('.rc-from').first().click(); await sleep(400);
  const c = await mine('s-sess0');
  ok('a tap copies its sources in order and closes the sheet; the photos and another song stay behind', (await page.locator('.sheet').count()) === 0 && c.length === 2 && c[0].mic === 'C12' && c[1].source === 'Bass DI' && c[0].createdAt < c[1].createdAt && c.every(r => !r.songId) && (await db('files')).length === 3 && (await sum()) === '2 sources noted', JSON.stringify(c));
  await moreTool(page, 'Copy from another session', '#blk-recall'); await sleep(300); await page.locator('.rc-from').first().click(); await sleep(300);
  ok('copied again, nothing is doubled', (await mine('s-sess0')).length === 2);

  /* ---------------- delete ---------------- */
  await show('s-sess1'); await openBox();
  await box.locator('.rc-row').first().click(); await sleep(300); await topSheet(page).locator('.btn.danger').click(); await sleep(400);
  ok('deleting a source takes its photos, and leaves the others', (await mine('s-sess1')).length === 1 && !(await db('files')).length && (await sum()) === '1 source noted');
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 't-old'))); await sleep(200);
  ok('a deleted session takes its sources', !(await mine('t-old')).length);

  /* ---------------- broken data, a long list ---------------- */
  await put('recalls', [{ id: 'bad', bookingId: 's-sess1', source: { a: 1 }, mic: 57, pre: null, settings: ['x'], songId: 'nowhere', createdAt: 'soon' }]);
  ok('an odd record from a backup does not break the box', (await box.locator('.rc-row').count()) === 2 && !/could not be shown|undefined|NaN|null|\[object/.test(await box.innerText()) && /57/.test(await box.innerText()), await box.innerText());
  await box.locator('.rc-row', { hasText: '57' }).click(); await sleep(300); await fill('source', 'Snare'); await save();
  ok('…and it can be put right', await db('recalls').then(l => l.some(r => r.id === 'bad' && r.source === 'Snare' && r.mic === '57')));
  await put('recalls', ['Kick', 'Snare under', 'Hi-hat', 'Tom 1', 'Tom 2', 'Overheads', 'Room', 'Electric guitar', 'Piano'].map((source, i) => ({ bookingId: 's-sess1', source, mic: ['D112', 'SM57', 'KM184', 'MD421', 'MD421', 'C414 pair', 'U87', 'R121', 'KM184 pair'][i], pre: 'API 512', settings: `+${30 + i} dB`, createdAt: Date.now() + 10 + i })));
  ok('a long list shows eight, then Show all', (await box.locator('.rc-row').count()) === 8 && (await page.locator('#rc-all').innerText()) === 'Show all (11)' && (await sum()) === '11 sources noted');
  await toBox(); await shot('box');
  await page.click('#rc-all'); await sleep(200);
  ok('…and all of them, the focus on the next one', (await box.locator('.rc-row').count()) === 11 && await page.evaluate(() => document.activeElement === document.querySelectorAll('.rc-row')[8]));

  /* ---------------- who has it ---------------- */
  const who = await page.evaluate(() => Promise.all([import('./js/roles.js'), import('./js/blocks/index.js')]).then(([r, b]) => {
    const has = k => b.blocksFor(k).some(x => x.id === 'recall'), out = {};
    for (const id of ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile']) { r.setRole(id); out[id] = ['show', 'session', 'rehearsal', 'other'].map(has).join(); }
    r.setRole('all'); return out;
  }));
  ok('only on studio sessions, for the working roles', ['all', 'producer', 'manager', 'band', 'solo'].every(r => who[r] === 'false,true,false,false') && ['scout', 'audiophile'].every(r => who[r] === 'false,false,false,false'), JSON.stringify(who));

  /* ---------------- 320 px, extra large, dark ---------------- */
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark', text: 'xlarge' })));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await show('s-sess1'); await openBox(); await toBox();
  const w = () => page.evaluate(() => ({ page: document.documentElement.scrollWidth, sheet: [...document.querySelectorAll('.sheet, .sheet-body')].every(e => e.scrollWidth <= e.clientWidth + 1), small: [...document.querySelectorAll('#blk-recall .blk-body button')].filter(b => b.getBoundingClientRect().height < 40).length }));
  const a = await w(); await shot('320');
  await page.click('#rc-add'); await sleep(300); const f = await w(); await shot('320-form');
  ok('320 px, extra-large text: no sideways scroll, buttons big enough', a.page <= 320 && a.small === 0 && f.page <= 320 && f.sheet, JSON.stringify([a, f]));
  await page.keyboard.press('Escape'); await sleep(200);
  if (SHOTS) { await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.setViewportSize({ width: 420, height: 900 }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await show('s-sess1'); await openBox(); await toBox(); await shot('dark'); await page.click('#rc-add'); await sleep(300); await shot('dark-form'); await page.keyboard.press('Escape'); await sleep(200); }

  /* ---------------- the licence: to look at, not to change ---------------- */
  if (LEG === 'on') {
    const n = (await db('recalls')).length;
    await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
    await page.click('#rc-add'); await sleep(300); await fill('source', 'Triangle'); await topSheet(page).locator('button[type=submit]').click(); await sleep(250);
    ok('read-only: nothing is added', (await db('recalls')).length === n);
  }

  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
