// Gear photos (js/gear-photos.js; docs/developers.md, The thirty): the Photos fold on an item's sheet, the small picture on
// its card, the theft report (print and web page), the inventory's With photos, deleting, damaged data, and 320 px.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i27-${n}.png` }); };
  await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/files.js'), import('./js/kv.js')]).then(([s, F, K]) => { window.__s = s; window.__F = F; window.__K = K; window.__prints = 0; window.print = () => { window.__prints++; }; }));
  // A drawn guitar on a coloured wall, 1200 × 900, as a PNG a person could pick.
  const paint = (hue, label) => page.evaluate(([hu, t]) => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d');
    g.fillStyle = `hsl(${hu} 35% 72%)`; g.fillRect(0, 0, 1200, 900); g.fillStyle = `hsl(${hu} 60% 32%)`; g.beginPath(); g.ellipse(430, 520, 230, 190, 0, 0, 7); g.ellipse(620, 500, 150, 140, 0, 0, 7); g.fill();
    g.fillStyle = '#4a2f1b'; g.fillRect(620, 470, 480, 50); g.fillStyle = '#111'; g.font = '60px sans-serif'; g.fillText(t, 60, 110); return c.toDataURL('image/png').split(',')[1]; }, [hue, label]).then(b => Buffer.from(b, 'base64'));
  const pick = async (name, hue) => { await page.setInputFiles('#gp-file', { name, mimeType: 'image/png', buffer: await paint(hue, name) }); await sleep(700); };
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const item = async (id = 's-tele') => { await closeAll(); await go(page, 'backline'); await page.click('#bl-item-' + id); await page.waitForSelector('.bl-sheet'); await sleep(200); };
  const foldText = async () => (await page.locator('.gp-fold > summary').innerText()).replace(/\s+/g, ' ').trim();
  const ids = id => page.evaluate(i => window.__F.filesOf('gear', i).map(f => f.id), id);

  // No photos: the card as it was, one closed fold, no tick on the inventory
  await go(page, 'backline');
  ok('no photo: no picture on any card', (await page.locator('.gp-pic, .gp-card').count()) === 0);
  const flat = await page.locator('#bl-item-s-tele').evaluate(e => e.offsetHeight);
  await moreTool(page, 'Inventory'); ok('no photo: the inventory has no tick for them', (await page.locator('#bl-inv-photos').count()) === 0);
  await item();
  ok('the item’s sheet has one closed Photos fold that says None yet', (await page.locator('.gp-fold').count()) === 1 && !(await page.locator('.gp-fold').evaluate(d => d.open)) && /Photos None yet/.test(await foldText()), await foldText());
  ok('nothing is drawn in it until it is opened', (await page.locator('.gp-fold .fl-box').count()) === 0);
  ok('the item’s More holds Log care and Theft report', (await moreNames(page, '.bl-sheet')).join() === 'Log care,Theft report');

  // Adding
  await page.click('.gp-fold > summary'); await sleep(150);
  ok('opened: one line and two quiet buttons, pictures only', (await page.locator('.gp-fold .btn').count()) === 2 && (await page.locator('.gp-fold .btn.primary').count()) === 0 && (await page.getAttribute('#gp-file', 'accept')) === 'image/*');
  await pick('front.png', 25); await pick('serial.png', 200);
  ok('two photos: the fold stays open and counts them', (await foldText()).includes('Photos (2)') && (await page.locator('.gp-fold').evaluate(d => d.open)) && (await page.locator('.gp-fold .fl-thumb').count()) === 2, await foldText());
  await page.waitForFunction(() => [...document.querySelectorAll('.gp-fold .tk-img')].every(i => i.naturalWidth > 0));
  await page.locator('.gp-fold').scrollIntoViewIfNeeded(); await shot('item');
  await page.locator('.gp-fold .fl-del').nth(1).focus(); await page.evaluate(() => window.__s.patch('gear', 's-tele', { location: 'Van' })); await sleep(200);
  const focused = await page.evaluate(() => !!document.activeElement.closest('.gp-fold') && document.querySelector('.gp-fold').open); await page.evaluate(() => window.__s.patch('gear', 's-tele', { location: '' })); await sleep(200);
  ok('a redraw keeps the fold open and the focus inside it', focused);
  await page.locator('.gp-fold .fl-thumb').first().click(); await sleep(300);
  ok('a tap opens the photo', (await page.locator('.sheet[aria-label="File"]').count()) === 1); await page.keyboard.press('Escape'); await sleep(200);

  // The card
  const [first] = await ids('s-tele');
  await item(); await page.keyboard.press('Escape'); await sleep(300);
  const pic = page.locator('#bl-item-s-tele .gp-pic');
  await page.locator('#bl-item-s-tele').scrollIntoViewIfNeeded(); await page.waitForFunction(() => (document.querySelector('#bl-item-s-tele .gp-pic img') || {}).naturalWidth > 0);
  ok('the card shows the first photo, small, and only this card', (await page.locator('.gp-pic').count()) === 1 && (await pic.getAttribute('data-photo')) === first && (await pic.evaluate(e => e.offsetWidth === 48 && e.offsetHeight === 48 && e.firstChild.naturalWidth <= 96)));
  ok('the card is no taller for it', (await page.locator('#bl-item-s-tele').evaluate(e => e.offsetHeight)) <= flat + 1, `${flat}`);
  await shot('page');
  await page.click('#bl-search'); await page.keyboard.type('tele');
  ok('typing in the search never blinks it', await pic.evaluate(e => !!e.firstChild && e.firstChild.src.startsWith('data:')));
  await page.fill('#bl-search', '');
  const lazy = await page.evaluate(async () => { const ids = window.__s.db.gear.map(g => g.id), last = [...document.querySelectorAll('.bl-card')].pop().dataset.id; window.scrollTo(0, 0);
    const c = document.createElement('canvas'); c.width = c.height = 300; c.getContext('2d').fillRect(9, 9, 200, 200); const b = await new Promise(z => c.toBlob(z, 'image/jpeg')); await window.__F.addFiles('gear', last, [new File([b], 'far.jpg', { type: 'image/jpeg' })]); await new Promise(z => setTimeout(z, 300));
    const img = document.querySelector(`#bl-item-${last} .gp-pic`), before = !!img.firstChild; img.scrollIntoView(); await new Promise(z => setTimeout(z, 500)); return { before, after: !!document.querySelector(`#bl-item-${last} .gp-pic`).firstChild, n: ids.length }; });
  ok('a card far down reads its photo only when it comes near', lazy.before === false && lazy.after === true, JSON.stringify(lazy));

  // The theft report
  await item(); await moreTool(page, 'Theft report', '.bl-sheet'); await page.waitForSelector('#gp-print:not([disabled])');
  const t = await topSheet(page).innerText();
  ok('the report has make, model, serial, value and owner', ['Fender', 'Player Telecaster', 'MX21000001', '$800', 'Maya Brooks'].every(x => t.includes(x)), t);
  ok('its photos, and lines to fill in', (await page.locator('.gp-paper .gp-doc img').count()) === 2 && (await page.locator('.gp-paper .gp-blank').count()) === 3);
  ok('one main button', (await topSheet(page).locator('.btn.primary').count()) === 1);
  await sleep(500); await shot('theft');
  await page.click('#gp-print'); await page.waitForFunction(() => window.__prints === 1);
  ok('Print prints it with its photos ready', await page.evaluate(() => { const l = [...document.querySelectorAll('#print-root .gp-report img')]; return l.length === 2 && l.every(i => i.naturalWidth > 0); }));
  if (shots) { await page.pdf({ path: `${shots}/i27-theft.pdf` }); }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#gp-html')]);
  const html = fs.readFileSync(await dl.path(), 'utf8');
  ok('the web page carries its photos with it', /^Theft report Telecaster .*\.html$/.test(dl.suggestedFilename()) && (html.match(/src="data:image\/jpeg/g) || []).length === 2 && !/blob:/.test(html), dl.suggestedFilename());
  await item('s-hotrod'); await page.evaluate(() => window.__s.patch('gear', 's-hotrod', { serial: '', name: '<b>Amp</b>' })); await sleep(200);
  await moreTool(page, 'Theft report', '.bl-sheet'); await sleep(300);
  ok('no serial or photo: one line says what would help', /Better with serial number and photos/.test(await topSheet(page).innerText()) && /Not recorded/.test(await topSheet(page).innerText()));
  ok('a name is shown as typed', (await page.locator('.gp-paper h2').innerText()) === '<b>Amp</b>');

  // The inventory
  await closeAll(); await moreTool(page, 'Inventory');
  ok('the inventory’s tick is off, and no photos are on it', !(await page.isChecked('#bl-inv-photos')) && (await page.locator('.bl-inv-paper img').count()) === 0);
  await page.check('#bl-inv-photos'); await page.waitForSelector('.bl-inv-paper .gp-item'); await sleep(200);
  const heads = await page.locator('.bl-inv-paper .gp-item h4').allInnerTexts();
  const no = await page.locator('.bl-inv-paper tr.bl-line').evaluateAll(l => l.find(r => /Telecaster/.test(r.innerText)).cells[0].innerText);
  ok('ticked: each item’s photos under its number in the list', heads.length === 2 && heads[0] === `${no}. Telecaster · S/N MX21000001` && (await page.locator('.bl-inv-paper img').count()) === 3, heads.join('|'));
  ok('the focus stays on the tick', await page.evaluate(() => document.activeElement.id === 'bl-inv-photos'));
  await page.selectOption('#bl-inv-who', 's-maya'); await sleep(500);
  ok('whose gear still narrows it', (await page.locator('.bl-inv-paper .gp-item').count()) === 1 && await page.isChecked('#bl-inv-photos'));
  await page.locator('.bl-inv-paper').evaluate(e => { e.scrollTop = 1e4; }); await shot('inventory');
  await page.click('#bl-inv-print'); await page.waitForFunction(() => window.__prints === 2);
  ok('and they print', (await page.locator('#print-root .gp-item img').count()) === 2);
  if (shots) { await page.pdf({ path: `${shots}/i27-inventory.pdf` }); }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.uncheck('#bl-inv-photos'); await sleep(200); ok('unticked: gone again', (await page.locator('.bl-inv-paper img').count()) === 0);

  // Damaged or not here yet: nothing breaks
  await page.evaluate(() => window.__s.update(d => { d.files.push({ id: 'zz1', of: 'gear', ownerId: 's-sm58', at: 'x' }); })); await sleep(300);
  await item('s-sm58'); await page.click('.gp-fold > summary'); await sleep(300);
  ok('a photo not on this device yet is said so', /Not on this device yet/.test(await page.locator('.gp-fold').innerText()));
  await moreTool(page, 'Theft report', '.bl-sheet'); await page.waitForSelector('#gp-print:not([disabled])');
  ok('and on the report', /1 photo not on this device yet/.test(await topSheet(page).innerText()));

  // Delete a photo, then the item
  await item(); await page.click('.gp-fold > summary'); await sleep(200); await page.locator('.gp-fold .fl-del').first().click(); await sleep(300);
  ok('a deleted photo leaves the fold open and the next one first', (await foldText()).includes('Photos (1)') && (await ids('s-tele'))[0] !== first && await page.evaluate(() => !!document.activeElement.closest('.gp-fold')));
  const [left] = await ids('s-tele'); let asked = ''; page.on('dialog', d => { asked = d.message(); });
  await page.click('#bl-edit'); await sleep(300); await topSheet(page).locator('.btn.danger').click(); await sleep(300); await page.evaluate(() => window.__s.emptyBin()); await sleep(300); // kept in Recently deleted until it is emptied
  const gone = await page.evaluate(async id => ({ rec: !window.__s.byId('files', id), tomb: window.__s.db.deleted[id] > 0, bytes: !(await window.__K.kvGet('ticket:' + id)) }), left);
  ok('deleting the item says so and takes its photos, everywhere', /and its photos/.test(asked) && gone.rec && gone.tomb && gone.bytes, asked + JSON.stringify(gone));

  // Read-only: nothing is added
  await item('s-hotrod'); await page.click('.gp-fold > summary'); await sleep(150);
  await page.evaluate(() => { window.__no = true; window.__s.setGate(() => !window.__no); }); await pick('no.png', 90);
  ok('read-only: no photo is stored', (await ids('s-hotrod')).length === 0); await page.evaluate(() => { window.__no = false; }); await closeAll();

  // 320 px with Extra large text, then dark
  await item('s-hotrod'); await page.click('.gp-fold > summary'); await sleep(150); await pick('Averyveryverylongunbrokenphotonameforasmallscreen.png', 320);
  await page.evaluate(() => window.__s.patch('gear', 's-hotrod', { name: 'A very long name for an amplifier', model: 'Averyveryverylongunbrokenmodelname', serial: 'B-1234567890-1234567890-1234567890' }));
  await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  const wide = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.scrollWidth > e.clientWidth + 1).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0), sel);
  ok('320 px, large text: the item’s sheet does not scroll sideways', (await wide('.sheet, .sheet-body, .gp-fold')) === 0); await page.locator('.gp-fold').scrollIntoViewIfNeeded(); await shot('320-item');
  await moreTool(page, 'Theft report', '.bl-sheet'); await page.waitForSelector('#gp-print:not([disabled])'); ok('nor the report', (await wide('.sheet, .sheet-body, .gp-paper')) === 0); await sleep(500); await shot('320-theft');
  await closeAll(); await page.locator('#bl-item-s-hotrod').scrollIntoViewIfNeeded(); ok('nor the page', (await wide('.bl-card')) === 0); await shot('320-page');
  if (shots) {
    await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' })); window.__s.patch('gear', 's-hotrod', { name: 'Hot Rod Deluxe' }); }); await sleep(300);
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await go(page, 'backline'); await sleep(3000); await page.locator('#bl-item-s-hotrod').scrollIntoViewIfNeeded(); await sleep(400); await shot('dark-page');
    await item('s-hotrod'); await shot('dark-item-closed'); await page.click('.gp-fold > summary'); await sleep(500); await shot('dark-item');
    await moreTool(page, 'Theft report', '.bl-sheet'); await sleep(700); await sleep(400).then(() => shot('dark-theft'));
  }
  ok(`no errors in the console (${LEG})`, !errors.length, errors.join(' | '));
  await browser.close();
})();
