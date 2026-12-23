// Care details (js/care-details.js; docs/developers.md, The next thirty, 11): the closed fold in a person's form, the closed
// line on their sheet only once filled, the line-up's list (allergies first, diets counted, a call link), the catering copy
// that names nobody unless asked, old or broken data, and that nothing that leaves the app carries any of it.
const fs = require('fs'), path = require('path');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/b11-${n}.png` }); };
  const person = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('people', i)))), id);
  const setCare = m => page.evaluate(x => import('./js/store.js').then(s => s.update(d => d.people.forEach(p => { if (p.id in x) p.care = x[p.id]; }))), m).then(() => sleep(300));
  const openP = id => page.evaluate(i => import('./js/pages/people.js').then(m => { m.openPerson(i); }), id).then(() => sleep(400));
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  const openList = async () => {
    await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(500);
    const b = page.locator('#blk-lineup'); if (!(await b.evaluate(d => d.open))) await b.locator('summary').first().click(); await sleep(250);
    if (shots) { await page.locator('#blk-lineup .more-btn').click(); await sleep(200); await shot('lineup'); await page.keyboard.press('Escape'); }
    await moreTool(page, 'Care details', '#blk-lineup'); await page.waitForSelector('.sheet .cd'); await sleep(200);
  };

  // A person: nothing until something is noted
  await openP('s-maya');
  ok('nothing noted: nothing on the person’s sheet', (await page.locator('.cd-line').count()) === 0 && !/allerg/i.test(await topSheet(page).innerText()));
  await page.click('#pp-edit'); await sleep(300);
  let f = topSheet(page);
  ok('the form has one closed fold', !(await f.locator('.cd-fold').evaluate(d => d.open)) && (await f.locator('.cd-fold .twirl-name').innerText()) === 'Diet, allergies & emergency contact' && !(await f.locator('[data-key=care_diet]').isVisible()));
  await f.locator('button[type=submit]').click(); await sleep(300);
  ok('saved with nothing noted: nothing is stored', !('care' in (await person('s-maya'))) && !Object.keys(await person('s-maya')).some(k => k.startsWith('care')));
  await page.click('#pp-edit'); await sleep(300); f = topSheet(page);
  await f.locator('.cd-fold summary').click();
  ok('the fold says where it stays', /Stays on this device and in your own backups/.test(await f.locator('.cd-fold').innerText()));
  for (const [k, v] of [['allergies', 'Zznuts <b>severe</b>'], ['diet', 'Vegan'], ['contactName', 'Zzana, her sister'], ['contactPhone', '+1 555 0777'], ['access', 'Zzstep-free'], ['notes', 'Zzinhaler']]) await f.locator(`[data-key=care_${k}]`).fill(v);
  await f.locator('.cd-fold').scrollIntoViewIfNeeded(); await shot('form');
  await f.locator('button[type=submit]').click(); await sleep(400);
  let p = await person('s-maya');
  ok('saved in its shape, and nothing else', JSON.stringify(p.care) === JSON.stringify({ diet: 'Vegan', allergies: 'Zznuts <b>severe</b>', access: 'Zzstep-free', contactName: 'Zzana, her sister', contactPhone: '+1 555 0777', notes: 'Zzinhaler' }) && !Object.keys(p).some(k => /^care_/.test(k)), JSON.stringify(p));
  const line = page.locator('.cd-line');
  ok('her sheet has one closed line', (await line.count()) === 1 && !(await line.evaluate(d => d.open)) && /^Care details/.test((await line.innerText()).trim()) && !/Zz/.test(await line.innerText()), await line.innerText());
  await line.locator('summary').click(); await line.scrollIntoViewIfNeeded();
  ok('open: what was noted, and a call link', /Zznuts <b>severe<\/b>/.test(await line.innerText()) && (await line.locator('a[href="tel:+15550777"]').count()) === 1);
  await shot('person'); await closeAll();

  // A line-up: Maya, Jonah, Priya, Leo, Dee (the sample's first show)
  const on = await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 's-show1').people));
  const [b1, b2, b3] = on.filter(i => i !== 's-maya');
  await setCare({ [b1]: { diet: 'vegetarian.', contactName: 'Jo', contactPhone: '' }, [b2]: { diet: 'Veggie', allergies: 'None' }, [b3]: { diet: 7, allergies: ['x'], access: { a: 1 } } });
  await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(500);
  ok('the closed line-up says nothing of it', !/vegan|allerg|Zz/i.test(await page.locator('#blk-lineup').innerText()));
  await openList();
  const s = topSheet(page), t = await s.innerText();
  ok('the answer first: allergies, then diets counted', (await s.locator('.aw-answer').innerText()) === '1 person with allergies · 2 vegetarian, 1 vegan', await s.locator('.aw-answer').innerText());
  ok('allergies come first, then diets, then contacts', t.indexOf('Zznuts') > 0 && t.indexOf('Zznuts') < t.indexOf('2 vegetarian\n') && t.indexOf('2 vegetarian\n') < t.indexOf('Zzana'), t);
  ok('a contact has a call link; one with no number has none', (await s.locator('.cd-contacts a[href="tel:+15550777"]').count()) === 1 && (await s.locator('.cd-contacts a').count()) === 1);
  ok('one line says where it stays; broken data reads as nothing', (t.match(/Stays on this device/g) || []).length === 1 && !/undefined|object|NaN/.test(t));
  ok('one filled button; access and notes folded', (await s.locator('.btn.primary').count()) === 1 && !/Zzinhaler/.test(t));
  await shot('list');
  if (shots) { await page.emulateMedia({ colorScheme: 'dark' }); await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await sleep(200); await shot('list-dark'); await page.emulateMedia({ colorScheme: 'light' }); await page.evaluate(() => { delete document.documentElement.dataset.scheme; }); }
  const names = (await page.evaluate(() => import('./js/store.js').then(x => x.byId('bookings', 's-show1').people.map(i => x.byId('people', i).name)))), named = x => names.some(n => x.includes(n) || x.includes(n.split(' ')[0]));
  await page.click('#cd-copy'); await sleep(200);
  let c = await clip();
  ok('the catering copy has diets and allergies, and names nobody', /- 1 person: Zznuts <b>severe<\/b> \(vegan\)/.test(c) && /Diets: 2 vegetarian, 1 vegan/.test(c) && !named(c) && !/Zzana|0777|Zzinhaler|Zzstep/.test(c), c);
  ok('it says how many have nothing noted', new RegExp(`Nothing noted yet for ${on.length - 3} p`).test(c), c);
  await page.check('#cd-names'); await page.click('#cd-copy'); await sleep(200); c = await clip();
  ok('ticked: with names', /- Maya Brooks: Zznuts/.test(c) && /- Vegetarian: /.test(c) && !/Zzana|0777/.test(c), c);
  // Someone with nothing noted, straight from the list
  const blank = s.locator('details', { hasText: 'Nothing noted' }); await blank.locator('summary').click(); await sleep(150);
  await blank.locator('.aw-row').first().click(); await sleep(400);
  ok('a tap on one with nothing noted opens their form at the fold', await topSheet(page).locator('.cd-fold').evaluate(d => d.open) && await page.evaluate(() => document.activeElement.dataset.key === 'care_allergies'));
  await topSheet(page).locator('[data-key=care_allergies]').fill('Shellfish'); await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  ok('and the list follows', /^2 people with allergies/.test(await s.locator('.aw-answer').innerText()));
  await closeAll();

  // Nothing that leaves the app carries it
  const out = await page.evaluate(async () => {
    const [st, ds, ics, ad, pp, se] = await Promise.all(['store', 'daysheet', 'ics', 'acts-docs', 'pages/people', 'search'].map(m => import(`./js/${m}.js`)));
    const b = st.byId('bookings', 's-show1'), a = st.byId('acts', b.actId), all = Object.fromEntries(ds.PARTS.map(([k]) => [k, true]));
    return { sheet: ds.daySheetText(b, all), html: ds.daySheetHtml(b, all), data: JSON.stringify(ds.daySheetData(b, all)), mail: JSON.stringify(ds.emailFor(b, 'https://x.test/', all)), ics: ics.bookingIcs(b) + ics.allIcs(), epk: ad.epkDoc(a), rider: ad.riderDoc(a), find: pp.personText(st.byId('people', 's-maya')), loaded: !!se };
  });
  const LEAK = /Zz|0777|vegan|shellfish/i, bad = Object.entries(out).filter(([k, v]) => k !== 'loaded' && (typeof v !== 'string' || !v.length || LEAK.test(v.replace(/\r?\n[ \t]/g, '')))).map(x => x[0]);
  ok('not in a day sheet, its link, its email, a calendar file, a press kit, a rider or the search', !bad.length, bad.join(', '));
  await openP('s-maya'); await page.click('#pp-share'); await sleep(300);
  const [d1] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#pp-vcf')]);
  await closeAll(); await go(page, 'people');
  const [d2] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), moreTool(page, /^Save everyone as contacts$/)]);
  const cards = [fs.readFileSync(await d1.path(), 'utf8'), fs.readFileSync(await d2.path(), 'utf8')];
  ok('not in a contact card, one or everyone', cards.every(x => x.includes('Maya') && !LEAK.test(x)));
  ok('but in the person’s own backup', await page.evaluate(() => import('./js/store.js').then(x => /Zznuts/.test(x.exportJSON()))));
  const root = path.join(process.env.TOURBOOK_ROOT || '.', 'js'), walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const readers = walk(root).filter(x => /\b(p|x|m|person|who|member)\.care\b/.test(fs.readFileSync(x, 'utf8'))).map(x => path.relative(root, x).replace(/\\/g, '/')).sort();
  ok('no other file reads it', readers.every(x => ['care-details.js', 'pages/people.js'].includes(x)), readers.join(', '));

  // Cleared, and the empty list
  await openP('s-maya'); await page.click('#pp-edit'); await sleep(300); f = topSheet(page); await f.locator('.cd-fold summary').click();
  for (const k of ['allergies', 'diet', 'contactName', 'contactPhone', 'access', 'notes']) await f.locator(`[data-key=care_${k}]`).fill('');
  await f.locator('button[type=submit]').click(); await sleep(400);
  ok('cleared: the line is gone', (await page.locator('.cd-line').count()) === 0); await closeAll();
  await setCare(Object.fromEntries(on.map(i => [i, i === 's-maya' ? null : 'broken'])));
  await openList();
  ok('nobody noted: one sentence, then who to start with', /Note what people can’t eat/.test(await topSheet(page).innerText()) && (await topSheet(page).locator('.aw-row:visible').count()) === on.length && (await page.locator('#cd-copy').count()) === 0);
  await shot('empty'); await closeAll();
  await page.evaluate(() => import('./js/store.js').then(x => x.patch('bookings', 's-show1', { people: [] }))); await sleep(300);
  ok('nobody on the line-up: no tool', !(await moreNames(page, '#blk-lineup')).length);

  // 320 px, the largest text
  await page.evaluate(i => import('./js/store.js').then(x => x.patch('bookings', 's-show1', { people: i })), on);
  await setCare({ 's-maya': { allergies: 'Peanuts and tree nuts, severe: carries an adrenaline pen', diet: 'Gluten free, vegetarian', contactName: 'Christopher Brooks-Featherstonehaugh, her husband', contactPhone: '+44 7700 900123' }, [b1]: { diet: 'Halal' } });
  await page.setViewportSize({ width: 320, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; });
  await openList();
  ok('two diets on one person stay together; Halal keeps its capital', (await topSheet(page).locator('.aw-answer').innerText()) === '1 person with allergies · 1 Halal, 1 vegetarian + gluten free', await topSheet(page).locator('.aw-answer').innerText());
  ok('320 px, Extra large: nothing off the side', await page.evaluate(() => document.documentElement.scrollWidth <= 320 && [...document.querySelectorAll('.cd *')].every(e => e.getBoundingClientRect().right <= 321)));
  await shot('320'); await closeAll();
  await page.evaluate(() => import('./js/store.js').then(x => x.remove('people', 's-maya'))); await sleep(200);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
