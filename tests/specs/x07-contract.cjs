// Contracts (item 07): Deal & fee → More → Contract. The words for each kind of deal (its amounts the model's), what is
// left blank and one tap to fill it in, draft / sent / signed with the checklist's line and the closed box's, the few
// terms kept on the booking, print, save and copy, the private notes left out, broken data from a backup, typed HTML,
// 320 px with extra-large text, the read-only licence, and no errors in the console.
const fs = require('fs');
const { open, ok, sleep, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ sample: true, permissions: ['clipboard-read', 'clipboard-write'], init: () => { window.print = () => { window.__printed = document.getElementById('print-root').innerHTML; }; } });
  const rec = id => page.evaluate(i => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', i)))), id);
  const set = (id, v) => page.evaluate(([i, x]) => import('./js/store.js').then(s => s.patch('bookings', i, x)), [id, v]).then(() => sleep(250));
  const text = () => page.locator('.ct-paper').innerText();
  const sum = () => page.locator('#blk-deal .blk-sum').innerText();
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/i07-${n}.png` }); };
  const show = async id => {
    await page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id); await sleep(400);
    await page.evaluate(() => { const d = document.getElementById('blk-deal'); if (!d.open) d.querySelector('summary').click(); }); await sleep(250);
  };
  const openIt = async id => { await show(id); await moreTool(page, 'Contract', '#blk-deal'); await page.waitForSelector('.ct-paper .ct-doc'); await sleep(150); };
  const shut = async () => { await page.keyboard.press('Escape'); await sleep(250); };

  /* ---------------- the sheet, and a versus deal ---------------- */
  await show('s-show1');
  ok('the closed deal says nothing of a contract before it is signed', !/contract/.test(await sum()), await sum());
  await openIt('s-show1');
  const calm = await page.evaluate(() => { const s = document.querySelector('.sheet'); return { primary: s.querySelectorAll('.btn.primary').length, on: s.querySelector('.seg .on').textContent, folded: !s.querySelector('#ct-terms').open, due: !!s.querySelector('#ct-gaps'), legal: (s.innerText.match(/not legal advice/g) || []).length }; });
  ok('one main button (Print), a draft, its terms folded, nothing said to be blank when all is known', calm.primary === 1 && calm.on === 'Draft' && calm.folded && !calm.due && calm.legal === 1, JSON.stringify(calm));
  ok('More: copy and save, in alphabetical order', (await moreNames(page, '.ct')).join('|') === 'Copy text|Save as web page');
  await shot('light');
  const T = await text(), best = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/model.js'), import('./js/show-common.js')]).then(([s, m, c]) => c.money(m.dealBest(s.byId('bookings', 's-show1').deal))));
  ok('who: the act and the promoter, with how to reach them', /The Night Owls/.test(T) && /Rosa Lind/.test(T) && /rosa@example\.com/.test(T) && /Represented by Sample Producer, Sample Sound/.test(T), T.slice(0, 400));
  ok('where and when: the venue, on stage for 45 minutes, load-in and curfew', /12 Quay Street/.test(T) && /21:15, for 45 minutes/.test(T) && /Load-in 17:00 · Soundcheck 18:00 · Doors 19:30 · Curfew 23:00/.test(T));
  ok('the versus deal in words, with the model’s own full house', /whichever is more: a guarantee of \$250, or 70% of ticket sales after the Promoter’s agreed costs of \$300/.test(T) && T.includes(`the Artist is paid ${best}.`), best);
  ok('the deposit, already paid', /A deposit of \$100 has been paid and counts towards this/.test(T));
  ok('what the promoter provides', /hot food for 6/.test(T) && /Seaview Inn/.test(T) && /2 spaces behind the venue/.test(T));
  ok('cancelling: 14 days unless changed', /up to 14 days before/.test(T) && /still pays the guarantee of \$250/.test(T));
  ok('two places to sign, and no legal line on the paper', (await page.locator('.ct-paper .ct-line').count()) === 4 && !/legal advice/.test(T));

  /* ---------------- its few terms ---------------- */
  await page.click('#ct-terms > summary'); await sleep(150);
  await page.fill('#ct-days', '30'); await page.fill('#ct-extra', 'Merch: <b>no cut</b>\nNo filming'); await page.fill('#ct-law', 'England'); await page.press('#ct-law', 'Tab'); await sleep(250);
  if (SHOTS) { await page.evaluate(() => document.querySelector('.ct .seg').scrollIntoView()); await sleep(150); await shot('terms'); }
  ok('the terms are kept on the booking, in their shape', JSON.stringify((await rec('s-show1')).contract) === JSON.stringify({ terms: { cancelDays: 30, extra: 'Merch: <b>no cut</b>\nNo filming', law: 'England' } }), JSON.stringify((await rec('s-show1')).contract));
  const T2 = await text();
  ok('…and the paper follows, as typed', /up to 30 days before/.test(T2) && /Merch: <b>no cut<\/b>\nNo filming/.test(T2) && /follows the law of England/.test(T2) && (await page.locator('.ct-paper b b').count()) === 0);
  ok('…the fold’s line says them, and it stays open', (await page.locator('#ct-terms .twirl-sub').innerText()) === '30 days’ notice · extra terms · law of England' && await page.locator('#ct-terms').evaluate(e => e.open));
  await page.fill('#ct-days', '1'); await shut();
  ok('closing keeps what was just typed', (await rec('s-show1')).contract.terms.cancelDays === 1);
  await set('s-show1', { deal: { ...(await rec('s-show1')).deal, notes: 'Promoter pays late, watch him' } });
  await openIt('s-show1');
  ok('one day’s notice reads right; the notes on the deal stay private', /up to 1 day before/.test(await text()) && !/pays late/.test(await text()) && /^1 day’s notice/.test(await page.locator('#ct-terms .twirl-sub').innerText()));

  /* ---------------- print, save, copy ---------------- */
  await page.click('#ct-print'); await page.waitForFunction(() => window.__printed);
  const printed = await page.evaluate(() => window.__printed);
  ok('Print prints the agreement', /PERFORMANCE AGREEMENT/.test(printed) && /follows the law of England/.test(printed) && !/legal advice/.test(printed));
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Save as web page', '.ct')]);
  const file = fs.readFileSync(await dl.path(), 'utf8');
  ok('Save makes a page of its own, with typed marks as text', /^Performance agreement.*\.html$/.test(dl.suggestedFilename()) && /&lt;b&gt;no cut/.test(file) && file.includes('.ct-signs{'), dl.suggestedFilename());
  await sleep(200); await moreTool(page, 'Copy text', '.ct'); await sleep(200);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  ok('Copy text says the same', /^PERFORMANCE AGREEMENT\n/.test(copied) && /The Promoter: Rosa Lind/.test(copied) && /whichever is more/.test(copied) && /Signed for the Artist: _+/.test(copied));
  ok('none of them marks it sent', !(await rec('s-show1')).contract.sentAt);
  await shut();

  /* ---------------- blanks, sent and signed ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.upsert('bookings', { id: 'x-bare', kind: 'show', status: 'confirmed', date: '2027-03-05', venueName: 'The Bare Room', client: 'Moths', deal: { type: 'guarantee', fee: 800, deposit: 400, depositDue: '2027-02-01' } })));
  await openIt('x-bare');
  ok('one line says what is left blank', (await page.locator('#ct-gaps').innerText()).replace(/\s*›/, '') === 'Left blank: the promoter’s name, the set time, the set length', await page.locator('#ct-gaps').innerText());
  await shot('blanks');
  const B = await text();
  ok('a flat fee, a deposit and the day it is due; nothing provided is not a heading', /a fee of \$800, however many tickets/.test(B) && /A deposit of \$400 is due by .*2027/.test(B) && !/THE PROMOTER PROVIDES/i.test(B) && /still pays the fee of \$800/.test(B), B.slice(0, 700));
  await page.click('#ct-gaps'); await sleep(400);
  await topSheet(page).locator('[data-key=contactName]').fill('Ana Gray'); await topSheet(page).locator('button[type=submit]').click(); await sleep(400);
  ok('…a tap fills it in on the show, and the paper follows', /Ana Gray/.test(await text()) && !/name/.test(await page.locator('#ct-gaps').innerText()));
  const today = await page.evaluate(() => import('./js/util.js').then(u => u.todayISO()));
  await page.click('#ct-sent'); await sleep(250);
  let r = await rec('x-bare');
  ok('Sent is kept with its day', r.contract.sentAt === today && !r.contract.signedAt && !(r.checks || {})['show-contract'] && /^Sent /.test(await page.locator('#ct-state').innerText()));
  await page.click('#ct-signed'); await sleep(250); r = await rec('x-bare');
  ok('Signed is kept with its day, and ticks the checklist’s contract', r.contract.sentAt === today && r.contract.signedAt === today && r.checks['show-contract'] === true && (await page.locator('#ct-signed').getAttribute('aria-pressed')) === 'true');
  ok('…and nothing is asked for any more', (await page.locator('#ct-gaps').count()) === 0 && (await page.locator('.sheet .btn.primary').count()) === 1);
  await shot('signed');
  await shut();
  ok('the closed deal: contract signed; the focus is back on More', (await sum()) === '$800 guarantee · contract signed' && await page.evaluate(() => document.activeElement.classList.contains('more-btn')), await sum());
  await openIt('x-bare'); await page.click('#ct-draft'); await sleep(250); r = await rec('x-bare');
  ok('Draft again takes the days and the tick off', !r.contract.sentAt && !r.contract.signedAt && !r.checks['show-contract'] && !(await page.locator('#ct-state').isVisible()));

  /* ---------------- the other deals, and odd data ---------------- */
  const deal = async d => { await set('x-bare', { deal: d }); return text(); };
  ok('a door split', /pays the Artist 80% of ticket sales\./.test(await deal({ type: 'door', pct: 80 })) && /repays what the Artist has already spent/.test(await text()));
  ok('a guarantee plus a %', /a guarantee of \$200, plus 60% of ticket sales once they have covered the guarantee and the Promoter’s agreed costs of \$150/.test(await deal({ type: 'plus', fee: 200, pct: 60, expenses: 150 })));
  ok('no fee', /This performance has no fee\./.test(await deal({ type: 'none' })));
  await deal({ type: 'versus' });
  await set('x-bare', { contact: { name: 'Ana Gray' }, setTime: '00:30', setLength: 40 });
  ok('only the deal’s own left blank: a tap opens the deal', /the fee, the %/.test(await page.locator('#ct-gaps').innerText()) && /00:30 \(after midnight\), for 40 minutes/.test(await text()));
  await page.click('#ct-gaps'); await sleep(300);
  ok('…Deal & fee', (await topSheet(page).getAttribute('aria-label')) === 'Deal & fee'); await shut();
  await set('x-bare', { date: 'soon', endDate: 9, setTime: '99:99', setLength: 'x', contact: 'Bob', hospitality: { a: 1 }, contract: { terms: 'none', signedAt: true, sentAt: 'x' }, deal: { type: 'rocket', fee: 'lots', deposit: 'x' }, checks: null });
  ok('odd data from a backup does not break it', (await page.locator('#ct-draft.on').count()) === 1 && !/undefined|NaN|Invalid|\[object/.test(await text()), (await text()).slice(0, 300));
  await page.click('#ct-signed'); await sleep(250);
  ok('…and it can still be marked signed', (await rec('x-bare')).contract.signedAt === today);
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 'x-bare'))); await sleep(400);
  ok('the show deleted meanwhile: its contract closes', (await page.locator('.ct').count()) === 0);

  /* ---------------- 320 px, extra large; dark ---------------- */
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ scheme: 'dark' })));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt('s-show1'); await shot('dark');
  if (SHOTS) { await page.evaluate(() => document.querySelector('.ct-signs').scrollIntoView({ block: 'end' })); await sleep(200); await shot('dark-end'); }
  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await openIt('s-show1');
  const w = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, over: [...document.querySelectorAll('.sheet, .sheet-body, .ct, .ct-paper')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className), small: [...document.querySelectorAll('.ct button, .ct summary')].filter(b => b.getBoundingClientRect().height < 40).length }));
  ok('320 px, extra-large text: no sideways scroll, buttons big enough', w.page <= 320 && !w.over.length && !w.small, JSON.stringify(w));
  await shot('320');
  if (SHOTS) { await page.evaluate(() => document.querySelector('.ct-paper').scrollIntoView()); await sleep(200); await shot('320-paper'); }

  /* ---------------- the licence: to look at, not to change ---------------- */
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/store.js').then(s => { window.__b = JSON.stringify(s.byId('bookings', 's-show1')); window.__n = 0; s.setGate(() => { window.__n++; return false; }); }));
    await page.click('#ct-signed'); await sleep(250);
    await page.click('#ct-terms > summary'); await page.fill('#ct-law', 'Mars'); await page.press('#ct-law', 'Tab'); await sleep(250);
    await page.keyboard.press('Escape'); await sleep(250);
    ok('read-only: nothing changes, it is said once for each try, and what was typed is not asked again on closing', await page.evaluate(() => import('./js/store.js').then(s => JSON.stringify(s.byId('bookings', 's-show1')) === window.__b && window.__n === 2)), String(await page.evaluate(() => window.__n)));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
