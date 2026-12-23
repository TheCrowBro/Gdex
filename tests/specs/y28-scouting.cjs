// The scouting board (item 28; js/scouting.js): the way in, the empty board, adding an act, stages and due order, a step done,
// Signed and Passed folded, comparing two or three, the line on an act's page, damaged data, a refusal, large text, no errors.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, typePick } = require('../helpers.cjs');
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: false });
  const role = r => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r).then(() => sleep(300));
  const iso = n => page.evaluate(k => import('./js/util.js').then(u => { const d = new Date(); d.setDate(d.getDate() + k); return u.ymd(d); }), n);
  const act = name => page.evaluate(n => import('./js/store.js').then(s => { const a = s.db.acts.find(x => x.name === n); return a ? JSON.parse(JSON.stringify(a)) : null; }), name);
  const put = (list, items) => page.evaluate(([l, xs]) => import('./js/store.js').then(s => { for (const x of xs) s.upsert(l, x); }), [list, items]);
  const shot = n => SHOTS && page.screenshot({ path: `${SHOTS}/b28-${n}.png` });
  const closeAll = async () => { await page.evaluate(() => import('./js/util.js').then(m => m.closeSheets())); await sleep(250); };
  const openIt = async () => { await closeAll(); await go(page, 'acts'); if (await page.locator('.ac-view').count()) { await page.click('.ac-view .back-btn'); await sleep(300); } await moreTool(page, 'Scouting board'); await page.waitForSelector('.sheet .sc'); await sleep(200); };
  const title = () => topSheet(page).getAttribute('aria-label');
  const toast = () => page.evaluate(() => ([...document.querySelectorAll('.toast')].pop() || {}).textContent || '');
  const names = g => page.$$eval(`#sc-g-${g} .ws-row strong:first-child`, els => els.map(e => e.textContent).join('|'));
  const fill = async (f, o) => { for (const [k, v] of Object.entries(o)) { const c = f.locator(`[data-key=${k}]`); if (k === 'stage') await c.selectOption(v); else await c.fill(v); } };
  const submit = async () => { await topSheet(page).locator('button[type=submit]').click(); await sleep(350); };
  const wide = () => page.evaluate(() => { const s = [...document.querySelectorAll('.sheet')].pop(); return document.documentElement.scrollWidth > innerWidth + 1 || (s && [s, ...s.querySelectorAll('.sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1)); });

  await role('scout'); await go(page, 'acts'); ok('no acts: no row under More', !(await moreNames(page)).includes('Scouting board'));
  await put('acts', [{ id: 'k', name: 'The Kites', genre: 'Indie rock' }, { id: 'v', name: 'Velvet Harbour' }, { id: 'm', name: 'Moth Parade' }, { id: 'n', name: 'Not Scouted' }]);
  for (const [r, on] of [['producer', 1], ['manager', 1], ['band', 0], ['solo', 0], ['audiophile', 0], ['all', 1], ['scout', 1]]) { await role(r); await go(page, 'acts'); ok(`${r}: ${on ? 'has' : 'no'} Scouting board under More`, (await moreNames(page)).includes('Scouting board') === !!on); }

  // Empty, then the first act
  await openIt();
  ok('empty: one sentence, one button in the role’s word', (await page.locator('.sc .empty p').count()) === 1 && (await page.locator('.sc button').count()) === 1 && (await page.textContent('#sc-add')) === '+ Act');
  await page.click('#sc-add'); await sleep(300); await shot('add');
  ok('the form: five boxes in view, the rest folded', (await topSheet(page).locator('.form > .field').count()) === 5 && (await topSheet(page).locator('.form details .field').count()) === 3 && !(await topSheet(page).locator('.form details').evaluate(d => d.open)));
  await submit(); ok('nobody picked: the form stays', (await title()) === 'Add to the board');
  await typePick(topSheet(page), 'actId', 'Kites', 'The Kites'); await fill(topSheet(page), { stage: 'talking', next: 'Call their manager', by: await iso(6) }); await submit();
  let a = await act('The Kites');
  ok('added: only what was filled is kept', JSON.stringify(a.scout) === JSON.stringify({ stage: 'talking', next: 'Call their manager', by: await iso(6) }), JSON.stringify(a.scout));
  ok('its row: the step and its day, under Talking', (await names('talking')) === 'The Kites' && /^Call their manager · /.test(await page.textContent('#sc-k span span')), await page.textContent('#sc-k'));
  ok('one act: nothing to compare', !(await page.locator('#sc-compare').count()));
  await page.click('#sc-add'); await sleep(250); await typePick(topSheet(page), 'actId', 'Fresh Paint', null); await submit();
  ok('a new name makes the act, watching', (await act('Fresh Paint')).scout.stage === 'watching' && (await toast()) === 'On the board');
  await page.click('#sc-add'); await sleep(250); await typePick(topSheet(page), 'actId', 'Kites', 'The Kites'); await fill(topSheet(page), { next: 'Send the offer' }); await submit();
  ok('one already here: its own form, with what was typed, nothing saved yet', (await title()) === 'Edit scouting' && (await topSheet(page).locator('[data-key=next]').inputValue()) === 'Send the offer' && (await topSheet(page).locator('[data-key=stage]').inputValue()) === 'talking' && (await act('The Kites')).scout.next === 'Call their manager');
  await topSheet(page).locator('.form-actions .btn.ghost').click(); await sleep(250);

  // Stages, order, scores and the draw
  await put('acts', [
    { ...(await act('The Kites')), seen: [{ id: 's1', date: await iso(-40), rating: 70 }, { id: 's2', date: await iso(-9), rating: 84 }] },
    { ...(await act('Velvet Harbour')), scout: { stage: 'talking', next: 'Hear the demo', by: await iso(-2), followers: '12,000', town: 'Leeds' }, seen: [{ id: 's3', date: await iso(-20), rating: 66 }] },
    { ...(await act('Moth Parade')), scout: { stage: 'talking' } }, { id: 'o', name: 'Ada Offer', scout: { stage: 'offer', next: 'Send terms', by: await iso(3) } },
    { id: 's', name: 'Sig Signed', scout: { stage: 'signed' } }, { id: 'p', name: 'Pat Passed', scout: { stage: 'passed', next: 'Old', by: await iso(-90) } }]);
  await put('bookings', [{ id: 'b1', kind: 'show', status: 'done', actId: 'k', date: await iso(-9), settlement: { tickets: 140 } }, { id: 'b2', kind: 'show', status: 'cancelled', actId: 'k', date: await iso(-3), report: { attendance: 999 } }]);
  await sleep(300);
  ok('due first, then no date', (await names('talking')) === 'Velvet Harbour|The Kites|Moth Parade', await names('talking'));
  ok('groups in order of stage', (await page.$$eval('.sc h3', e => e.map(x => x.textContent).join('|'))) === 'Watching|Talking|Offer');
  ok('the head: how many, and what is late', /^5 acts in playLate: Velvet Harbour · /.test(await page.textContent('.sc .aw-answer')), await page.textContent('.sc .aw-answer'));
  ok('a late step says so', /was due /.test(await page.textContent('#sc-v .sc-late')));
  ok('times seen, the counted crowd, the last score', /Seen 2 times · draws 140/.test(await page.textContent('#sc-k')) && (await page.textContent('#sc-k b')) === '84/100', await page.textContent('#sc-k'));
  ok('Signed and Passed are folded, with counts', (await page.$$eval('.sc details', d => d.map(x => x.open + x.querySelector('summary').textContent).join('|'))) === 'falseSigned (1)|falsePassed (1)');
  ok('one main button', (await page.locator('.sc .btn.primary').count()) === 1); await shot('board');
  await page.click('#sc-fold-passed'); await sleep(150); ok('…and open', await page.locator('#sc-p').isVisible());

  // One act
  await page.click('#sc-v'); await sleep(300); await shot('one');
  ok('one: name, stage and facts', /Velvet HarbourTalkingLast score 66\/100 · seen once · Leeds · 12,000 followers/.test(await topSheet(page).locator('.ws-sum').first().textContent()), await topSheet(page).locator('.ws-sum').first().textContent());
  await page.click('#sc-done'); await sleep(300);
  ok('Done: the step goes, the rest stays', (x => x.stage === 'talking' && x.town === 'Leeds' && x.followers === '12,000' && !('next' in x) && !('by' in x))((await act('Velvet Harbour')).scout) && (await page.textContent('#sc-edit')) === '+ Next step', JSON.stringify((await act('Velvet Harbour')).scout));
  await page.click('#sc-edit'); await sleep(300); ok('the fold says what is in it', /Leeds · 12,000/.test(await topSheet(page).locator('summary').textContent()));
  await fill(topSheet(page), { stage: 'offer', next: 'Meet', by: await iso(1) }); await submit(); await page.keyboard.press('Escape'); await sleep(300);
  ok('moved to Offer, first there', (await names('offer')) === 'Velvet Harbour|Ada Offer', await names('offer'));

  // Compare
  await page.click('#sc-compare'); await sleep(250);
  ok('ticks, one main button, off until two', (await page.locator('.sc-pick').count()) >= 5 && (await page.locator('.sc .btn.primary').count()) === 1 && await page.isDisabled('#sc-go'));
  for (const id of ['k', 'v', 'm']) { await page.click(`[data-fk=sc-tick-${id}]`); await sleep(120); }
  ok('three at most', (await page.textContent('#sc-go')) === 'Compare (3)' && await page.isDisabled('[data-fk=sc-tick-o]') && !(await page.isDisabled('[data-fk=sc-tick-k]'))); await shot('pick');
  ok('the focus stays on the tick', (await page.evaluate(() => document.activeElement.dataset.fk)) === 'sc-tick-m');
  await page.click('#sc-go'); await sleep(300); await shot('side');
  const table = await page.$$eval('.sc-side tbody', b => Object.fromEntries(b.map(x => [x.querySelector('th').textContent, [...x.querySelectorAll('td')].map(t => t.textContent)]))), cols = await page.$$eval('.sc-side thead th', e => e.map(x => x.textContent)), at = cols.indexOf('The Kites');
  ok('side by side: scores, times, draw, followers, town, next step', cols.length === 3 && table['Last score'][at] === '84/100' && table['Average score'][at] === '77/100' && table['Times seen'][at] === '2' && table['Times seen'][cols.indexOf('Moth Parade')] === '0' && table.Draw[at] === '140' && table.Followers[cols.indexOf('Velvet Harbour')] === '12,000' && table.Followers[at] === '–' && table.Town.includes('Leeds') && /Call their manager/.test(table['Next step'][at]), JSON.stringify(table));
  ok('the best average first', (await topSheet(page).locator('.aw-answer').textContent()) === 'Best average: The Kites, 77/100');
  await page.keyboard.press('Escape'); await sleep(250); await page.click('#sc-cancel'); await sleep(200); ok('Cancel: the board again', (await page.locator('.sc-pick').count()) === 0 && await page.isVisible('#sc-add'));

  // The act's own page
  const openAct = async id => { await closeAll(); await page.evaluate(i => import('./js/pages/acts.js').then(m => m.openAct(i)), id); await sleep(350); };
  await openAct('n'); ok('not on the board: no line', !(await page.locator('#ac-scout').count()));
  await openAct('k'); ok('on it: its stage in one line', (await page.textContent('#ac-scout')) === 'Scouting: Talking ›'); await shot('act');
  await page.click('#ac-scout'); await sleep(400); ok('…which opens it', (await title()) === 'Scouting' && /The Kites/.test(await topSheet(page).textContent()));
  await moreTool(page, 'Take off the board', '.sheet'); await sleep(350);
  ok('off the board: the key goes, the act and scores stay, no line', !('scout' in (await act('The Kites'))) && (await act('The Kites')).seen.length === 2 && !(await page.locator('.sheet, #ac-scout').count()));
  await openAct('v'); await role('band'); await go(page, 'acts'); ok('a band: no line', !(await page.locator('#ac-scout').count())); await role('producer');
  await openIt(); ok('a producer’s word', (await page.textContent('#sc-add')) === '+ Artist' && /artists in play/.test(await page.textContent('.sc .aw-answer'))); await role('scout');

  // A long group; damaged data
  await put('acts', [{ id: 'x1', name: 'Bad One', scout: true, seen: 'x' }, { id: 'x2', name: 'Bad Two', scout: { stage: 9, next: 5, by: 'soon', notes: {} }, seen: [null, { date: 7 }] }, { id: 'x3', name: 'Bad Three', scout: ['a'] }, ...[1, 2, 3, 4, 5].map(i => ({ id: 'l' + i, name: `Long ${i}`, scout: { stage: 'watching' } }))]);
  await openIt(); ok('five rows, then Show all', (await page.locator('#sc-g-watching .ws-row').count()) === 5 && (await page.textContent('#sc-all-watching')) === 'Show all (7)');
  await page.click('#sc-all-watching'); await sleep(200); ok('shown; what can’t be read is left out', (await page.locator('#sc-g-watching .ws-row').count()) === 7 && !/Bad One|Bad Three/.test(await page.textContent('.sc')));
  await page.click('#sc-x2'); await sleep(250); ok('a damaged one opens', /Bad Two/.test(await topSheet(page).textContent())); await closeAll();

  // Dark, then 320 px with extra large text
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' }))); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await openIt(); await shot('dark'); await page.click('#sc-compare'); await sleep(200); for (const id of ['v', 'o', 'm']) { await page.click(`[data-fk=sc-tick-${id}]`); await sleep(120); } await page.click('#sc-go'); await sleep(300); await shot('dark-side');
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  await openIt(); ok('320 px, extra large: no sideways scroll', !(await wide())); await shot('320');
  await page.click('#sc-compare'); await sleep(200); for (const id of ['v', 'o', 'm']) { await page.click(`[data-fk=sc-tick-${id}]`); await sleep(120); } ok('…nor picking', !(await wide())); await shot('320-pick');
  await page.click('#sc-go'); await sleep(300); ok('…nor side by side', !(await wide())); await shot('320-side');
  await openIt(); await page.click('#sc-v'); await sleep(250); ok('…nor one act', !(await wide())); await shot('320-one');

  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false)));
  await moreTool(page, 'Take off the board', '.sheet:has(#sc-act)'); await sleep(300);
  ok('refused: nothing changes, nothing claims to', !!(await act('Velvet Harbour')).scout && !/Taken off/.test(await toast()));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
