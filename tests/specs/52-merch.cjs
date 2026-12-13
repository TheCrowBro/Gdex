// Merch (owner list 27 Nov, item 1): every role but the Audiophile keeps an inventory of merch and sells it at shows. The
// roles (the section, the menus, the show's box; one inventory per act for a producer and a manager, one for everyone
// else, none for the Audiophile), the model's sums (stock per size from the add-only ledger, a show's sales), the page
// (the Add sheet's presets and your own, sizes S to XXL, Sell and Stock, undo, add stock, set stock, edit and delete),
// the show's box (sales carry the show and count in its settlement, on top of the counts by hand), backups (a round
// trip, the restore summary's words), Google Drive's merge keeping both devices' sales, Erase, the walkthroughs, the
// licence leg (read-only: a sale is refused), 320 px with extra-large text, and no errors in the console.
const { open, ok, sleep, go, topSheet } = require('../helpers.cjs');

const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const DAY = 864e5, HOUR = 36e5;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(350));
const db = (page, list) => page.evaluate(l => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db[l]))), list);
const stock = (page, id) => page.evaluate(i => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => m.merchStock(s.byId('merch', i)).per), id);
const pageText = page => page.evaluate(() => document.getElementById('page').innerText);
const sheetSteps = (page, title) => page.evaluate(t => import('./js/tour.js').then(m => { const s = m.sheetSteps(t); return (typeof s === 'function' ? s() : s || []).map(x => x.title); }), title);
const wide = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const shots = process.env.SHOTS || '';

async function addItem(page, pick, values) {
  await page.click('#mc-add'); await sleep(300);
  await page.click(pick); await sleep(300);
  const sh = topSheet(page);
  for (const [k, v] of Object.entries(values)) {
    if (k === 'sizes') { const box = sh.locator('label.check', { hasText: 'Counted by size' }).locator('input'); if ((await box.isChecked()) !== v) await box.click(); continue; }
    if (k === 'actId') { await sh.locator('[data-key=actId]').selectOption(v); continue; }
    await sh.locator(`[data-key="${k}"]`).fill(String(v));
  }
  await sh.locator('.form-actions .btn.primary').click(); await sleep(400);
}

(async () => {
  const { browser, page, errors } = await open({ sample: true });

  /* ---------------- roles ---------------- */
  const R = await page.evaluate(() => import('./js/roles.js').then(m => {
    const out = {};
    for (const r of [...m.ROLES, m.EVERYTHING]) { m.setRole(r.id); out[r.id] = { on: m.merchOn(), byAct: m.merchByAct(), menu: m.menuSections().includes('merch'), off: m.offMenu().includes('merch'), shown: m.blockShown('merch'), folded: m.blockFolded('merch') }; }
    m.setRole('all');
    return { out, sections: m.SECTIONS.includes('merch'), free: m.FREE_SECTIONS.includes('merch') };
  }));
  ok('Merch is a section, and not one of the free ones', R.sections && !R.free);
  ok('a producer and a manager keep one inventory per act', R.out.producer.byAct && R.out.manager.byAct, JSON.stringify(R.out));
  ok('a band, a solo artist, a scout and Jack of Trades keep one inventory', ['band', 'solo', 'scout', 'all'].every(id => R.out[id].on && !R.out[id].byAct));
  ok('every role but the Audiophile has Merch on its menu and a Merch box on shows', ['producer', 'manager', 'band', 'solo', 'scout', 'all'].every(id => R.out[id].menu && R.out[id].shown));
  ok('the Audiophile has no Merch: not on its menu, not a bonus track, no box, not folded', !R.out.audiophile.on && !R.out.audiophile.menu && !R.out.audiophile.off && !R.out.audiophile.shown && !R.out.audiophile.folded);
  await sleep(300);

  /* ---------------- the model ---------------- */
  const M = await page.evaluate(() => import('./js/model.js').then(m => import('./js/store.js').then(s => {
    const sizes = m.merchStock(s.byId('merch', 's-tee')).per, lp = m.merchStock(s.byId('merch', 's-lp'));
    return { sizes, lp: lp.total, none: m.merchStock(null).total, sales: m.merchSales({ bookingId: 's-show1' }).qty };
  })));
  ok('the sample: stock per size from its stock-ins, none sold', same(M.sizes, { S: 6, M: 12, L: 12, XL: 6, XXL: 2 }) && M.lp === 15 && M.none === 0 && M.sales === 0, JSON.stringify(M));

  /* ---------------- the page, Jack of Trades: one inventory ---------------- */
  await go(page, 'merch');
  ok('the page: Merch, + Add, Sell and Stock, the sample’s three items', (await page.locator('#page h1').innerText()) === 'Merch' && (await page.locator('#mc-add').count()) === 1 && (await page.locator('#mc-v-sell').count()) === 1 && (await page.locator('#page .mc-item').count()) === 3);
  ok('one inventory: no act chips', (await page.locator('.mc-acts').count()) === 0);
  await page.click('#mc-add'); await sleep(300);
  const picks = await topSheet(page).locator('.mc-pick b').allInnerTexts();
  ok('the Add sheet offers your own, then what is usually sold at shows', picks[0] === 'Add your own' && ['Add T-shirt', 'Add Hoodie', 'Add Tote bag', 'Add Vinyl LP', 'Add CD', 'Add Cassette', 'Add Poster', 'Add Sticker', 'Add Badge or pin', 'Add Cap or beanie', 'Add Patch', 'Add Signed photo'].every(p => picks.includes(p)), picks.join(', '));
  if (shots) await page.screenshot({ path: shots + '/add-sheet.png' });
  await page.keyboard.press('Escape'); await sleep(200);
  // A hoodie by size, with stock.
  await page.click('#mc-add'); await sleep(300); await page.click('#mc-p-hoodie'); await sleep(300);
  const hoodieForm = await page.evaluate(() => { const sh = [...document.querySelectorAll('.sheet')].pop(); const vis = k => !sh.querySelector(`[data-key="${k}"]`).closest('.field').hidden; return { title: sh.getAttribute('aria-label'), name: sh.querySelector('[data-key=name]').value, one: vis('stock_one'), m: vis('stock_M') }; });
  ok('Add Hoodie: its name filled in, counted by size (S to XXL boxes, not one)', hoodieForm.title === 'Add Hoodie' && hoodieForm.name === 'Hoodie' && !hoodieForm.one && hoodieForm.m, JSON.stringify(hoodieForm));
  const sh = topSheet(page);
  await sh.locator('[data-key=price]').fill('40'); await sh.locator('[data-key=stock_M]').fill('3'); await sh.locator('[data-key=stock_L]').fill('1');
  await sh.locator('.form-actions .btn.primary').click(); await sleep(400);
  const hoodie = (await db(page, 'merch')).find(m => m.name === 'Hoodie');
  ok('the hoodie is stored with its price and sizes, and no act (one inventory)', hoodie && hoodie.price === 40 && hoodie.sizes === true && !('actId' in hoodie), JSON.stringify(hoodie));
  ok('its stock came in per size', same(await stock(page, hoodie.id), { S: 0, M: 3, L: 1, XL: 0, XXL: 0 }));
  // Your own, no sizes.
  await addItem(page, '#mc-own', { name: 'Zine', price: 5, stock_one: 10 });
  const zine = (await db(page, 'merch')).find(m => m.name === 'Zine');
  ok('Add your own: a zine at 5 with 10 in stock', zine && zine.price === 5 && !zine.sizes && (await stock(page, zine.id))[''] === 10);

  // Selling.
  await page.click(`#mc-sell-${hoodie.id}-M`); await sleep(400);
  await page.click(`#mc-sell-${hoodie.id}-M`); await sleep(400);
  await page.click(`#mc-sell-${zine.id}-one`); await sleep(400);
  ok('sales subtract from the stock, per size', same(await stock(page, hoodie.id), { S: 0, M: 1, L: 1, XL: 0, XXL: 0 }) && (await stock(page, zine.id))[''] === 9);
  const log = await db(page, 'merchlog'), sales = log.filter(e => e.kind === 'sale');
  ok('each sale is a ledger entry at the item’s price, with no show', sales.length === 3 && sales.every(e => !e.bookingId) && sales.filter(e => e.itemId === hoodie.id).every(e => e.price === 40 && e.size === 'M' && e.qty === 1));
  ok('a size with one left is marked low; the button says how many are left', /low/.test(await page.getAttribute(`#mc-sell-${hoodie.id}-M`, 'class')) && /1 left/.test(await page.getAttribute(`#mc-sell-${hoodie.id}-M`, 'aria-label')));
  ok('the undo bar names the last sale', /Last sale: Zine/.test(await page.locator('.mc-undo').innerText()));
  await page.click('#mc-undo'); await sleep(400);
  ok('Undo takes the last sale back', (await stock(page, zine.id))[''] === 10 && (await db(page, 'merchlog')).filter(e => e.kind === 'sale').length === 2);
  ok('the stats: sold and takings', /2\s*sold/.test(await page.locator('.mc-stats').innerText()) && /\$80/.test(await page.locator('.mc-stats').innerText()), await page.locator('.mc-stats').innerText());
  if (shots) await page.screenshot({ path: shots + '/sell.png', fullPage: true });

  // Stock view: add and set.
  await page.click('#mc-v-stock'); await sleep(400);
  ok('Stock shows the counts per size', (await page.locator(`.mc-stock[data-id="${hoodie.id}"] .mc-count`).count()) === 5);
  await page.click(`#mc-in-${hoodie.id}`); await sleep(300);
  await topSheet(page).locator('[data-key=stock_XL]').fill('4'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(400);
  ok('+ Stock adds what came in', (await stock(page, hoodie.id)).XL === 4);
  await page.click(`#mc-set-${hoodie.id}`); await sleep(300);
  ok('Set stock is filled with the counts now', (await topSheet(page).locator('[data-key=stock_M]').inputValue()) === '1');
  await topSheet(page).locator('[data-key=stock_M]').fill('5'); await topSheet(page).locator('[data-key=stock_XL]').fill('2'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(400);
  const corr = (await db(page, 'merchlog')).filter(e => e.itemId === hoodie.id && e.kind === 'in');
  ok('Set stock writes correcting stock-ins; the sales stay', same(await stock(page, hoodie.id), { S: 0, M: 5, L: 1, XL: 2, XXL: 0 }) && corr.some(e => e.qty === -2 && e.size === 'XL') && (await db(page, 'merchlog')).filter(e => e.kind === 'sale').length === 2);
  if (shots) await page.screenshot({ path: shots + '/stock.png', fullPage: true });
  // Edit: a new price leaves the sales made at theirs.
  await page.click(`#mc-edit-${hoodie.id}`); await sleep(300);
  ok('the edit form is Edit merch item', (await topSheet(page).getAttribute('aria-label')) === 'Edit merch item');
  await topSheet(page).locator('[data-key=price]').fill('45'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(400);
  ok('a new price; the sales already made keep theirs', (await db(page, 'merch')).find(m => m.id === hoodie.id).price === 45 && (await db(page, 'merchlog')).filter(e => e.kind === 'sale' && e.itemId === hoodie.id).every(e => e.price === 40));
  // Delete the zine: its records go, each with a tombstone.
  const zineLog = (await db(page, 'merchlog')).filter(e => e.itemId === zine.id).map(e => e.id);
  await page.click(`#mc-edit-${zine.id}`); await sleep(300);
  await topSheet(page).locator('.form-actions .btn.danger').click(); await sleep(400);
  const dead = await page.evaluate(() => import('./js/store.js').then(s => s.db.deleted));
  ok('deleting an item deletes its stock and sales records, with tombstones', !(await db(page, 'merch')).some(m => m.id === zine.id) && !(await db(page, 'merchlog')).some(e => e.itemId === zine.id) && zineLog.every(id => dead[id]) && dead[zine.id]);
  await page.click('#mc-v-sell'); await sleep(300);

  /* ---------------- a show: the box, the settlement ---------------- */
  const settleBefore = await page.evaluate(() => import('./js/model.js').then(m => import('./js/store.js').then(s => m.settle(s.byId('bookings', 's-past')))));
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-past', { box: 'merch' }))); await sleep(700);
  ok('the show has a Merch box: No sales yet', (await page.locator('#blk-merch').count()) === 1 && /No sales yet/.test(await page.locator('#blk-merch > summary').innerText()));
  await page.click('#mcb-sell-s-tee-L'); await sleep(400);
  await page.click('#mcb-sell-s-lp-one'); await sleep(400);
  const showSales = (await db(page, 'merchlog')).filter(e => e.bookingId === 's-past');
  ok('sales in the box carry the show', showSales.length === 2);
  ok('the box says what sold: 2 sold · $45', /2 sold · \$45/.test(await page.locator('#blk-merch > summary').innerText()) && /T-shirt \(L\) × 1/.test(await page.locator('#blk-merch .mc-show-sales').innerText()), await page.locator('#blk-merch > summary').innerText());
  const settleAfter = await page.evaluate(() => import('./js/model.js').then(m => import('./js/store.js').then(s => m.settle(s.byId('bookings', 's-past')))));
  ok('the settlement adds the show’s sales to the counts by hand', settleAfter.merch === settleBefore.merch + 45 && settleAfter.merchSold === 45 && settleAfter.merchHand === settleBefore.merch && settleAfter.profit === settleBefore.profit + 45, `${settleBefore.merch} → ${settleAfter.merch}`);
  await page.evaluate(() => { const d = document.getElementById('blk-settlement'); if (d) d.open = true; }); await sleep(400);
  ok('the settlement box shows the Merch box’s sales', /Sold in the Merch box/.test(await page.locator('#blk-settlement').innerText()));
  if (shots) { await page.locator('#blk-merch').scrollIntoViewIfNeeded(); await page.screenshot({ path: shots + '/show-box.png' }); }
  await page.click('#mcb-undo'); await sleep(400);
  ok('Undo in the box takes back this show’s last sale', (await db(page, 'merchlog')).filter(e => e.bookingId === 's-past').length === 1);

  /* ---------------- a producer and a manager: one inventory per act ---------------- */
  for (const id of ['producer', 'manager']) {
    await role(page, id); await go(page, 'merch');
    const chips = await page.locator('.mc-acts .chip').allInnerTexts();
    ok(`${id}: an act chip per act, the Night Owls’ merch shown`, chips.includes('The Night Owls') && chips.includes('Sable') && (await page.locator('#page .mc-item').count()) === 3, chips.join(','));
  }
  await page.click('#mc-act-s-sablea'); await sleep(400);
  ok('manager: Sable has no merch yet', (await page.locator('#page .mc-item').count()) === 0 && /No merch for Sable yet/.test(await pageText(page)));
  await page.keyboard.press('Escape'); await sleep(200);
  await page.click('#mc-add'); await sleep(300); await page.click('#mc-p-cd'); await sleep(300);
  ok('a new item is for the act on screen', (await topSheet(page).locator('[data-key=actId]').inputValue()) === 's-sablea');
  await topSheet(page).locator('[data-key=price]').fill('12'); await topSheet(page).locator('[data-key=stock_one]').fill('20'); await topSheet(page).locator('.form-actions .btn.primary').click(); await sleep(400);
  const cd = (await db(page, 'merch')).find(m => m.name === 'CD');
  ok('Sable’s CD is in Sable’s inventory only', cd && cd.actId === 's-sablea' && (await page.locator('#page .mc-item').count()) === 1);
  await page.click('#mc-act-s-owls'); await sleep(400);
  ok('the Night Owls’ inventory does not show it', !(await pageText(page)).includes('CD'));
  if (shots) await page.screenshot({ path: shots + '/manager.png', fullPage: true });
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-sess1'))); await sleep(300);
  // A Sable show sells only Sable's merch.
  const sableShow = await page.evaluate(() => import('./js/store.js').then(s => s.upsert('bookings', { kind: 'show', status: 'confirmed', actId: 's-sablea', date: '2030-01-10', title: 'Sable live' }).id));
  await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i, { box: 'merch' })), sableShow); await sleep(700);
  ok('the act’s show sells the act’s merch only', (await page.locator('#blk-merch .mc-item').count()) === 1 && /CD/.test(await page.locator('#blk-merch').innerText()));
  await role(page, 'band'); await sleep(300);
  ok('a band: one inventory, every item on its show', (await page.locator('#blk-merch .mc-item').count()) === (await db(page, 'merch')).length);
  await role(page, 'audiophile'); await sleep(300);
  ok('the Audiophile: no Merch box on its gig', (await page.locator('#blk-merch').count()) === 0);
  await go(page, 'merch');
  ok('the Audiophile reaching the page by a link is told Merch is for the selling roles', /Merch is for the roles that sell at shows/.test(await pageText(page)) && (await page.locator('.mc-item').count()) === 0);
  await role(page, 'all');

  /* ---------------- backups and Google Drive ---------------- */
  const words = await page.evaluate(() => import('./js/backup.js').then(async b => {
    const r = await import('./js/roles.js'); const c = { merch: 2, merchlog: 1 };
    const on = b.countText(c); r.setRole('audiophile'); const off = b.countText(c); r.setRole('all');
    return { on, off, many: b.countText({ merchlog: 3 }) };
  }));
  ok('the restore summary says merch items and stock or sale records', words.on === '2 merch items · 1 stock or sale record' && words.many === '3 stock and sale records', JSON.stringify(words));
  ok('…and leaves them out for the Audiophile', words.off === 'nothing yet', words.off);
  const round = await page.evaluate(() => import('./js/store.js').then(s => {
    const file = JSON.parse(s.exportJSON()), before = JSON.stringify([s.db.merch, s.db.merchlog]);
    s.replaceAll({ ...file, merch: [], merchlog: [] }); const emptied = s.db.merch.length + s.db.merchlog.length;
    s.mergeIn(file);
    return { emptied, back: JSON.stringify([s.db.merch, s.db.merchlog]) === before, inFile: file.merch.length > 0 && file.merchlog.length > 0 };
  }));
  ok('a backup carries merch and its ledger, and brings them back', round.inFile && round.emptied === 0 && round.back, JSON.stringify(round));
  const merged = await page.evaluate(() => import('./js/store.js').then(s => {
    const base = JSON.parse(s.exportJSON()), t = Date.now();
    const sale = (id, at) => ({ id, itemId: 's-lp', qty: 1, kind: 'sale', price: 25, at, createdAt: at, updatedAt: at });
    const a = JSON.parse(JSON.stringify(base)), b = JSON.parse(JSON.stringify(base));
    a.merchlog.push(sale('dev-a', t + 1)); b.merchlog.push(sale('dev-b', t + 2));
    const m = s.mergeDb(a, b), n = s.mergeDb(b, a);
    return { both: ['dev-a', 'dev-b'].every(id => m.merchlog.some(e => e.id === id)), same: JSON.stringify(m.merchlog.map(e => e.id).sort()) === JSON.stringify(n.merchlog.map(e => e.id).sort()) };
  }));
  ok('Google Drive’s merge keeps both devices’ sales', merged.both && merged.same, JSON.stringify(merged));

  /* ---------------- walkthroughs ---------------- */
  const tut = {};
  for (const t of ['Add merch', 'Add your own', 'Add T-shirt', 'Add Signed photo', 'Edit merch item', 'Add stock', 'Set stock']) tut[t] = await sheetSteps(page, t);
  ok('walkthroughs for the Add sheet, your own, every preset, the edit and the stock forms', Object.values(tut).every(s => s.length > 0), JSON.stringify(tut));
  ok('Backline keeps its own Edit item walkthrough', (await sheetSteps(page, 'Edit item')).length > 0 && !(await sheetSteps(page, 'Edit item')).includes('Sizes'));
  await go(page, 'merch');
  const pt = await page.evaluate(() => import('./js/pages/merch.js').then(m => m.merch.tutorial().map(s => s.title)));
  ok('the page has its walkthrough', pt.includes('Sell one') && pt.includes('Undo'), pt.join(','));

  /* ---------------- 320 px, extra-large text ---------------- */
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => { localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge', targets: 'large' })); }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await go(page, 'merch');
  ok('320 px with extra-large text: no sideways scroll on Sell', !(await wide(page)));
  if (shots) await page.screenshot({ path: shots + '/320-sell.png', fullPage: true });
  await page.click('#mc-v-stock'); await sleep(400);
  ok('…nor on Stock', !(await wide(page)));
  await page.click('#mc-add'); await sleep(300);
  ok('…nor with the Add sheet open', !(await wide(page)));
  await page.keyboard.press('Escape'); await sleep(200);
  await page.setViewportSize({ width: 420, height: 900 });

  /* ---------------- Erase ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.eraseAll())); await sleep(300);
  ok('Erase removes merch and its ledger', (await db(page, 'merch')).length === 0 && (await db(page, 'merchlog')).length === 0);

  /* ---------------- the licence leg: read-only refuses a sale ---------------- */
  if (LEG === 'on') {
    const ended = { on: true, statusAt: Date.now(), first: Date.now() - 31 * DAY, seen: Date.now() - HOUR };
    const ro = await open({ init: `try { localStorage.setItem('tourbook-licence', ${JSON.stringify(JSON.stringify(ended))}); } catch (e) {}` });
    await ro.page.waitForSelector('.sheet.licence-over', { timeout: 8000 }).catch(() => {});
    await ro.page.evaluate(() => import('./js/store.js').then(s => s.adopt({ ...JSON.parse(s.exportJSON()), merch: [{ id: 'x-tee', name: 'T-shirt', price: 20, sizes: true }], merchlog: [{ id: 'x-in', itemId: 'x-tee', size: 'M', qty: 5, kind: 'in', at: 1 }] })));
    await ro.page.keyboard.press('Escape'); await sleep(300);
    await go(ro.page, 'merch');
    await ro.page.click('#mc-sell-x-tee-M'); await sleep(500);
    ok('read-only (free days over): a sale is refused and nothing is stored', (await db(ro.page, 'merchlog')).length === 1 && (await ro.page.locator('.sheet').count()) > 0);
    ok('no errors in the console (read-only)', ro.errors.length === 0, ro.errors.slice(0, 3).join(' | '));
    await ro.browser.close();
  }

  ok('no errors in the console', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL merch crashed — ' + e.message); process.exit(1); });
