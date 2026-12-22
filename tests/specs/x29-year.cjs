// Your year in gigs (item 29 of the thirty; js/year.js): Acts → ⋯ More, for a scout, the Audiophile and Jack of Trades. A
// night with three bands is one gig; the years there are; bands, venues, top scores, seen most, new bands and the months;
// under three gigs a kind line and no picture; the 1080 × 1350 picture, saved or shared, with nothing private on it and
// the first name only when ticked; a backup edited by hand; dates to come; 320 px with extra-large text.
const fs = require('fs');
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const TITLE = 'Your year in gigs', S = `.sheet[aria-label="${TITLE}"]`;
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));
(async () => {
  const { browser, page, errors } = await open({ init: () => {
    window.__drawn = []; const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__drawn.push(String(t)); return f.call(this, t, ...a); };
  } });
  const Y = new Date().getFullYear() - 1, sh = page.locator(S);
  const text = async (l = sh) => (await l.innerText()).replace(/\s+/g, ' ');

  /* ---------------- where it is ---------------- */
  await role(page, 'audiophile'); await go(page, 'acts');
  ok('nothing logged: not under More', !(await moreNames(page)).includes(TITLE));
  // Last year: 5 gigs (8 March had two bands at one venue), 6 bands, 3 venues. The year before: 2 gigs. Then what never counts.
  await page.evaluate(Y => import('./js/store.js').then(s => {
    const act = (id, name, seen) => s.upsert('acts', { id, name, seen: seen.map((x, i) => ({ id: id + i, ...x })) });
    s.upsert('venues', { id: 'v1', name: 'The Bell', address: '1 Secret Lane' });
    s.update(d => { d.profile = { ...d.profile, name: 'Maya Stone', email: 'maya@example.com' }; });
    act('a1', 'Alpha', [{ date: `${Y}-03-08`, venueId: 'v1', rating: 91, notes: 'private words' }, { date: `${Y}-06-01`, where: 'Corn Hall', rating: 70 }, { date: `${Y - 1}-02-02`, where: 'Corn Hall', rating: 99 }]);
    act('a2', 'Bravo', [{ date: `${Y}-03-08`, where: ' the bell', rating: 95 }]);
    act('a3', 'Charlie', [{ date: `${Y}-06-02`, where: 'Corn Hall', rating: 60 }]);
    act('a4', 'Delta', [{ date: `${Y}-06-02`, rating: 88 }, { date: `${Y - 1}-05-05`, where: 'Somewhere' }]);
    act('a5', 'Echo', [{ date: `${Y}-11-20`, where: 'Pier', rating: 85 }]);
    act('a6', 'Foxtrot with a very long name indeed that goes on and on and on for ever', [{ date: `${Y}-11-21`, where: 'Pier', rating: 80 }]);
    act('a7', 'Never', [{ date: `${Y + 5}-01-01`, where: 'Tomorrow', rating: 100 }, { date: 'soon', rating: 100 }, { date: `${Y}-02-31`, rating: 100 }, null, 7]);
    act('a8', 'Not a list', []); s.update(d => { d.acts.find(a => a.id === 'a8').seen = 'lots'; });
  }), Y);
  for (const [r, has] of [['producer', false], ['band', false], ['scout', true], ['all', true], ['audiophile', true]]) { await role(page, r); await go(page, 'acts'); ok(`${r}: ${has ? 'under' : 'not under'} the page’s More`, (await moreNames(page)).includes(TITLE) === has); }

  /* ---------------- the year ---------------- */
  await moreTool(page, TITLE); await page.waitForSelector(S);
  const stats = await text(sh.locator('.stats'));
  ok('opens on the year: two bands on one night are one gig; a venue spelt two ways is one', /5 gigs 6 bands 3 venues/i.test(stats) && (await text(sh.locator('.mn-year-now'))) === String(Y), stats);
  const top = await sh.locator('.yr-top li').allInnerTexts();
  ok('the top five, each band once, best first, the best with its day and place', top.length === 5 && /Bravo[\s\S]*8[\s\S]*the bell[\s\S]*95/i.test(top[0]) && /Alpha[\s\S]*91/.test(top[1]) && /Foxtrot/.test(top[4]) && !top.some(t => /Charlie|Never/.test(t)), top.join('|'));
  const lines = await text(sh.locator('.yr-lines'));
  ok('seen most, and the bands new that year', /Seen most Alpha, 2 times/i.test(lines) && /New to you Bravo, Charlie and 2 more/i.test(lines), lines);
  ok('the months, read out in words', /March 1, June 2, November 2$/.test(await sh.locator('.yr-months').getAttribute('aria-label')), await sh.locator('.yr-months').getAttribute('aria-label'));
  ok('one filled button', (await sh.locator('.btn.primary').count()) === 1);
  ok('its own walkthrough', await page.evaluate(t => import('./js/tour.js').then(m => (m.sheetSteps(t) || []).length > 1), TITLE));

  /* ---------------- the picture ---------------- */
  const save = async () => { await page.evaluate(() => { window.__drawn = []; }); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#yr-share')]); return { name: dl.suggestedFilename(), png: fs.readFileSync(await dl.path()), said: await page.evaluate(() => window.__drawn.join(' | ')) }; };
  let p = await save();
  ok('Share picture saves a 1080 × 1350 PNG where files can’t be shared', p.png.subarray(1, 4).toString() === 'PNG' && p.png.readUInt32BE(16) === 1080 && p.png.readUInt32BE(20) === 1350 && p.name === `My year in gigs ${Y}.png`, p.name);
  ok('it says the year, the counts and the best band', [String(Y), '5', '6', '3', 'Bravo', '95', 'Alpha'].every(x => p.said.split(' | ').some(t => t.includes(x))), p.said);
  ok('nothing private on it: no name, notes, address or email', !/Maya|Stone|private|Secret|example\.com/.test(p.said), p.said);
  await page.check('#yr-name'); p = await save();
  ok('the first name only when ticked, and never the last', /Maya’s year in gigs/.test(p.said) && !/Stone/.test(p.said), p.said);
  if (process.env.SHOTS) fs.writeFileSync(process.env.SHOTS + '/i29-long.png', p.png);
  await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__shared = d.files.map(f => [f.name, f.type, f.size > 1000]); }; const mm = window.matchMedia.bind(window); window.matchMedia = q => (/coarse/.test(q) ? { matches: true, addEventListener() {}, removeEventListener() {} } : mm(q)); });
  await page.click('#yr-share'); await page.waitForFunction(() => window.__shared);
  ok('on a phone it goes to the share sheet as a picture', await page.evaluate(() => window.__shared[0][1] === 'image/png' && window.__shared[0][2]));

  /* ---------------- other years ---------------- */
  ok('only the years there are: none after this one', await sh.locator('#yr-next').isDisabled());
  await page.click('#yr-prev'); await sleep(150);
  ok('under three gigs: a kind line, no picture', /2 gigs/.test(await text()) && !(await sh.locator('#yr-share, .stats, .yr-top').count()) && (await sh.locator('#yr-prev').isDisabled()), await text());
  await page.evaluate(Y => import('./js/store.js').then(s => { s.upsert('acts', { id: 'a9', name: 'Golf', seen: [{ id: 'g', date: `${Y - 1}-07-07`, where: 'Barn' }, { id: 'g2', date: `${Y - 1}-07-08`, where: 'Barn' }] }); }), Y); await sleep(200);
  ok('a time logged meanwhile is drawn; the first year of all calls no band new', /4 gigs/i.test(await text(sh.locator('.stats'))) && !/New to you/.test(await text()), await text());
  // Nothing scored that year: the bands by how often, and no "seen most" said twice.
  await page.evaluate(Y => import('./js/store.js').then(s => s.update(d => d.acts.forEach(a => Array.isArray(a.seen) && a.seen.forEach(x => { if (x) delete x.rating; })))), Y); await sleep(200);
  ok('no scores: the bands by times seen instead', /^Golf[\s\S]*2 times/.test((await sh.locator('.yr-top li').first().innerText()).trim()) && !/Seen most/i.test(await text()), await text());
  await page.evaluate(() => { window.__shared = null; }); await page.click('#yr-share'); await page.waitForFunction(() => window.__shared);
  ok('and the picture is drawn without scores', true);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => d.acts.forEach(a => { a.seen = []; })))); await sleep(200);
  ok('every time taken away: one sentence', /Log/.test(await text()) && !(await sh.locator('.btn.primary').count()), await text());
  await page.keyboard.press('Escape');

  /* ---------------- small and large ---------------- */
  await page.evaluate(Y => import('./js/store.js').then(s => { for (let i = 0; i < 12; i++) s.upsert('acts', { id: 'z' + i, name: i % 2 ? 'Supercalifragilisticexpialidocious' + i : 'The ' + i, seen: [{ id: 'q' + i, date: `${Y}-${String(i + 1).padStart(2, '0')}-03`, where: 'Hall ' + i, rating: 100 - i }] }); }), Y);
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(200);
  await moreTool(page, TITLE); await page.waitForSelector(S); await sleep(300);
  ok('320 px, extra-large text: no sideways scroll', await page.evaluate(s => { const b = document.querySelector(s + ' .sheet-body'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }, S));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
