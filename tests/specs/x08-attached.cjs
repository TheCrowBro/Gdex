// Files on a booking (js/blocks/attached.js, js/files.js): the box's one line while closed, the sentence while empty, adding a
// photo and a PDF, the opened file's size, date and rename, the delete sheet naming the files, and which roles have the box.
const { open, ok, sleep, moreTool } = require('../helpers.cjs');
const { until } = require('./90-drive.cjs');
const png = name => ({ name, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') });
const pdf = (name, size = 2048) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(size - 9, 0x20)]) });
const role = (page, id) => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id);
const openB = async (page, id) => { await page.evaluate(b => import('./js/pages/bookings.js').then(m => m.openBooking(b)), id); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250); };
const files = page => page.evaluate(() => import('./js/files.js').then(m => JSON.parse(JSON.stringify(m.filesOf('booking', 's-show1')))));
const line = page => page.locator('#blk-attached > summary .blk-sum').innerText();
const delSheet = async page => { await moreTool(page, 'Delete…', '.bk-page > .page-head'); await sleep(200); const t = await page.locator('.sheet[aria-label="Delete this booking?"]').innerText(); await page.keyboard.press('Escape'); await sleep(250); return t; };

(async () => {
  const { browser, page, errors } = await open({ sample: true });
  /* ---------------- which roles, which kinds ---------------- */
  const who = await page.evaluate(() => Promise.all([import('./js/roles.js'), import('./js/blocks/index.js')]).then(([r, b]) => ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile'].filter(id => { r.setRole(id); return ['show', 'session', 'rehearsal', 'other'].every(k => b.blocksFor(k).some(x => x.id === 'attached')); })));
  ok('Files is a box for the working roles, not the scout or the Audiophile', who.join() === 'all,producer,manager,band,solo', who.join());
  await role(page, 'all'); await openB(page, 's-show1');
  ok('closed, it says “No files yet”, under Notes & tickets', (await line(page)) === 'No files yet' && await page.evaluate(() => { const box = document.getElementById('blk-attached'); let e = box; while (e && !(e.matches && e.matches('h3')) && !(e.querySelector && e !== box && e.querySelector('h3'))) e = e.previousElementSibling || e.parentElement; return /Notes & tickets/.test(e ? e.textContent : ''); }), await line(page));
  ok('with no files, Delete… says nothing of files', !/\bfiles?\b/i.test(await delSheet(page)));

  /* ---------------- empty, then two files ---------------- */
  await page.click('#blk-attached > summary'); await sleep(200);
  const empty = await page.locator('#blk-attached .blk-body p.muted:not(:empty)').allInnerTexts();
  ok('open and empty: one sentence on what it is for', empty.length === 1 && /contract/.test(empty[0]) && /stage plan/.test(empty[0]) && /parking pass/.test(empty[0]) && empty[0].split('.').filter(x => x.trim()).length === 1, JSON.stringify(empty));
  ok('…two quiet buttons, none filled', (await page.locator('#blk-attached .blk-body button').count()) === 2 && (await page.locator('#blk-attached .btn.primary').count()) === 0);
  await page.setInputFiles('#blk-attached input[capture]', png('IMG_2041.png'));
  await until(async () => (await files(page)).length === 1); await sleep(250);
  ok('a photo: the line says “1 file”', (await line(page)) === '1 file', await line(page));
  ok('one file: the delete sheet says it goes too', /file on it goes with it too/i.test(await delSheet(page)));
  await page.setInputFiles('#blk-attached input[multiple]', pdf('scan0001.pdf'));
  await until(async () => (await files(page)).length === 2); await sleep(250);
  ok('…and a PDF: “2 files”, each with its thumbnail, the sentence gone', (await line(page)) === '2 files' && (await page.locator('#blk-attached .fl-thumb').count()) === 2 && !/parking pass/.test(await page.locator('#blk-attached .blk-body').innerText()), await line(page));
  ok('Delete… names the 2 files', /2 files/.test(await delSheet(page)));

  /* ---------------- the opened file: size, date, rename ---------------- */
  const doc = (await files(page)).find(f => f.type === 'application/pdf');
  const view = page.locator('.sheet[aria-label="File"]');
  await page.click(`#blk-attached .fl-thumb[data-id="${doc.id}"]`); await view.waitFor();
  const meta = await view.locator('.tk-view-about').innerText();
  ok('the opened file says its size and the day it was added', /2 KB/.test(meta) && meta.includes(String(new Date().getFullYear())), meta);
  await view.locator('.tk-rename').click(); await sleep(100);
  ok('Rename: a box with the name in it, focused', await page.evaluate(() => document.activeElement.matches('.tk-rename-form input') && document.activeElement.value === 'scan0001.pdf'));
  await page.keyboard.press('Escape'); await sleep(100);
  ok('Escape leaves the name as it was, the file still open', (await view.count()) === 1 && (await view.locator('.tk-rename-form').count()) === 0 && (await view.locator('.tk-view-name').innerText()) === 'scan0001.pdf');
  await view.locator('.tk-rename').click();
  await view.locator('.tk-rename-form input').fill('   '); await page.keyboard.press('Enter'); await sleep(150);
  ok('an empty name is not taken', (await files(page)).find(f => f.id === doc.id).name === 'scan0001.pdf' && (await view.locator('.tk-rename-form').count()) === 1);
  await view.locator('.tk-rename-form input').fill('  Parking <b>pass</b> '); await page.keyboard.press('Enter'); await sleep(250);
  ok('Enter saves it: in the sheet, on the record and under the thumbnail', (await view.locator('.tk-view-name').innerText()) === 'Parking <b>pass</b>' && (await files(page)).find(f => f.id === doc.id).name === 'Parking <b>pass</b>' && (await page.locator(`#blk-attached .fl-thumb[data-id="${doc.id}"] .tk-name`).textContent()) === 'Parking <b>pass</b>');
  ok('…the focus back on Rename, the size and type as they were', await page.evaluate(() => document.activeElement.matches('.tk-rename')) && (await files(page)).find(f => f.id === doc.id).size === 2048);
  const [dl] = await Promise.all([page.waitForEvent('download'), view.locator('.tk-save').click()]);
  ok('Save a copy still makes a .pdf', /pass.*\.pdf$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  await page.keyboard.press('Escape'); await sleep(300);
  ok('closed: the focus is back on the file', await page.evaluate(id => document.activeElement.dataset.id === id, doc.id));
  // Read-only (the licence's gate on the store): the old name stays, and nothing says it was saved.
  await page.click(`#blk-attached .fl-thumb[data-id="${doc.id}"]`); await view.waitFor(); await view.locator('.tk-rename').click();
  await page.evaluate(id => import('./js/store.js').then(s => s.remove('files', id)), doc.id);
  await view.locator('.tk-rename-form input').fill('Gone'); await page.keyboard.press('Enter'); await sleep(200);
  ok('a file deleted meanwhile is not brought back by a rename', !(await files(page)).some(f => f.id === doc.id) && (await files(page)).length === 1);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await sleep(300);

  /* ---------------- full, a ticket, a copy ---------------- */
  await page.setInputFiles('#blk-attached input[multiple]', [1, 2, 3, 4, 5, 6, 7].map(n => png(`p${n}.png`)));
  await until(async () => (await files(page)).length === 8); await sleep(300);
  ok('8 files: one line says that is all that fits, in place of the buttons', /8 files/.test(await page.locator('#blk-attached .blk-body').innerText()) && (await page.locator('#blk-attached .fl-actions').count()) === 0);
  const copy = await page.evaluate(() => Promise.all([import('./js/pages/bookings.js'), import('./js/store.js'), import('./js/files.js')]).then(([b, s, f]) => { const c = s.upsert('bookings', b.copyOf(s.byId('bookings', 's-show1'), '2031-05-05')); return f.filesOf('booking', c.id).length; }));
  ok('a duplicate starts with no files', copy === 0);
  await page.evaluate(() => { import('./js/ticket-view.js'); });
  const tk = await page.evaluate(async () => { const T = await import('./js/tickets.js'), s = await import('./js/store.js'), V = await import('./js/ticket-view.js'); await T.addTickets('s-show1', [new File([await (await fetch('icons/icon-192.png')).blob()], 't.png', { type: 'image/png' })]); const v = await V.openTicket(s.byId('bookings', 's-show1').tickets[0]); const r = { open: !!v, plain: !!v && !v.el.querySelector('.tk-rename, .tk-view-about') }; if (v) v.close(); return r; });
  ok('a ticket’s view is as it was: no Rename, no size', tk.open && tk.plain, JSON.stringify(tk));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL spec crashed — ' + (e && e.stack || e)); process.exit(1); });
