// Next shows text (the next thirty, 25): Bookings → More. Which shows are in it (confirmed, still to come), the three
// styles, the act and how many, leaving one out, private events, ticket links, copying, escaping, damaged data, read-only,
// large text on a narrow phone, no errors.
const { open, ok, sleep, go, topSheet, moreTool, moreNames, toMonth } = require('../helpers.cjs');
const SHOTS = process.env.SHOTS || '';

(async () => {
  const { browser, page, errors } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });
  const role = r => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r).then(() => sleep(300));
  const iso = n => page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const put = (list, xs) => page.evaluate(([l, a]) => import('./js/store.js').then(s => s.update(d => { d[l].push(...a.map(x => ({ updatedAt: Date.now(), ...x }))); })), [list, xs]).then(() => sleep(250));
  const change = (id, f) => page.evaluate(([i, x]) => import('./js/store.js').then(s => { s.patch('bookings', i, x); }), [id, f]).then(() => sleep(250));
  const day = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => page.evaluate(([x, y]) => new Date(x + 'T12:00').toLocaleDateString(undefined, { ...y, ...(x.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) }), [d, o]);
  const openIt = async () => { await go(page, 'bookings'); await toMonth(page); await moreTool(page, 'Next shows text'); await page.waitForSelector('.sheet .ns'); await sleep(200); };
  const text = () => page.textContent('#ns-text');
  const style = async s => { await page.click(`#ns-${s}`); await sleep(150); };
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  const unfold = async id => { if (!(await page.$eval(id, e => e.open))) await page.click(`${id} > summary`); await sleep(200); };
  const shot = n => SHOTS && page.screenshot({ path: `${SHOTS}/b25-${n}.png` });

  for (const [r, on] of [['producer', 1], ['manager', 1], ['band', 1], ['solo', 1], ['scout', 0], ['audiophile', 0], ['all', 1]]) { await role(r); await go(page, 'bookings'); await toMonth(page); ok(`${r}: ${on ? 'has' : 'no'} Next shows text under More`, (await moreNames(page)).includes('Next shows text') === !!on); }

  await openIt();
  ok('empty: one sentence, one button', (await page.locator('.ns .empty p').count()) === 1 && (await page.locator('.ns button').count()) === 1);

  const D = []; for (let i = 0; i < 40; i++) D.push(await iso(i));
  await put('acts', [{ id: 'm', name: 'The Moths' }]);
  await put('venues', [{ id: 'v', name: 'Bar <b>"One"</b> & Co', address: '12 Elm Street, Bristol, BS1 4RB, UK' }, { id: 'w', name: 'The Anchor', address: '9 Dock Rd\nAustin, TX 78701' }]);
  const show = (id, d, x) => ({ id, kind: 'show', status: 'confirmed', date: d, actId: 'm', ...x });
  await put('bookings', [
    show('a', D[5], { venueId: 'v', doors: '19:00', deal: { type: 'guarantee', fee: 987 }, notes: 'Key safe 4411' }),
    show('b', D[9], { venueId: 'w', status: 'advanced', endDate: D[10], setTime: '21:15' }),
    show('h', D[6], { venueName: 'Holdhouse', status: 'hold' }), show('o', D[6], { venueName: 'Offerhouse', status: 'offer' }), show('c', D[6], { venueName: 'Cancelhouse', status: 'cancelled' }),
    show('p', D[7], { title: 'Sam’s wedding', venueName: 'Marsh Farm', address: '4 Marsh Lane, Frome' }),
    { id: 'r', kind: 'rehearsal', status: 'confirmed', date: D[4], venueName: 'Rehearseroom' }, { id: 'x', kind: 'other', status: 'confirmed', date: D[4], title: 'Dentist' },
    show('old', await iso(-3), { venueName: 'Pasthouse' }), show('bad', 'soon', { venueName: 'Badhouse' }), show('bad2', D[30], { venueName: 7, doors: 'late', ticketLink: { a: 1 }, contact: 'x', notes: 5 }),
  ]);
  const t0 = await text();
  ok('the list draws as shows arrive: confirmed ones still to come', t0.includes('Bar <b>"One"</b> & Co, Bristol') && t0.includes('The Anchor, Austin, TX'), t0);
  ok('no hold, offer, cancelled, past, undated, rehearsal or diary entry', !/Hold|Offer|Cancel|Past|Bad|Rehearse|Dentist|undefined|object/.test(t0), t0);
  ok('no street, money or note', !/Elm|Dock|Marsh|BS1|78701|987|4411/.test(t0), t0);
  ok('Short: a heading, then a line a show, dated the person’s way', t0.startsWith('The Moths: next shows\n') && t0.includes(`${await day(D[5])}: Bar`), t0);
  ok('the wedding is left out, and the sheet says so', !/Private/.test(t0) && (await page.textContent('#ns-shows .twirl-sub')) === '3 of 4 in the text', await page.textContent('#ns-shows .twirl-sub'));
  ok('one main button; no act or length to choose with one act and few shows', (await topSheet(page).locator('.btn.primary').count()) === 1 && !(await page.locator('#ns-act:visible').count()));
  await shot('short');

  await unfold('#ns-shows');
  ok('the wedding’s row says why it is unticked', !(await page.isChecked('#ns-in-p')) && /private/i.test(await page.textContent('label[for=ns-in-p]')));
  await shot('shows');
  await page.check('#ns-in-p'); await sleep(150);
  let t = await text();
  ok('ticked, it is only “Private event”: no name, place or address', t.includes(`${await day(D[7])}: Private event`) && !/wedding|Marsh|Frome/.test(t), t);
  await page.uncheck('#ns-in-p'); await page.uncheck('#ns-in-b'); await sleep(150); t = await text();
  ok('a show unticked is out of the text', !t.includes('Anchor') && t.includes('Bar'));
  ok('…and nothing of that is stored', await page.evaluate(() => import('./js/store.js').then(s => !JSON.stringify(s.db.bookings.find(b => b.id === 'b')).includes('ns-') && Object.keys(localStorage).every(k => !/next/i.test(k)))));
  await page.uncheck('#ns-in-a'); await page.uncheck('#ns-in-bad2'); await sleep(150);
  ok('none ticked: says so, and there is nothing to copy', /Tick a show/.test(await text()) && await page.isDisabled('#ns-copy'));
  for (const i of ['a', 'b', 'bad2']) await page.check(`#ns-in-${i}`);
  await page.click('#ns-shows > summary');

  // Ticket links
  await unfold('#ns-links'); await page.fill('#ns-link-a', 'tickets.example.com/moths?a=1&b=2'); await page.keyboard.press('Tab'); await sleep(250);
  ok('a ticket link is kept on the show', (await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 'a').ticketLink))) === 'https://tickets.example.com/moths?a=1&b=2');
  ok('Tab goes on to the next one', (await page.evaluate(() => document.activeElement.id)) === 'ns-link-b');
  await page.fill('#ns-link-b', 'javascript:alert(1)'); await page.keyboard.press('Tab'); await sleep(250);
  ok('not a web address: said, and not kept', (await page.getAttribute('#ns-link-b', 'aria-invalid')) === 'true' && !(await page.evaluate(() => import('./js/store.js').then(s => s.byId('bookings', 'b').ticketLink))));
  await page.fill('#ns-link-b', ''); await page.keyboard.press('Tab'); await sleep(200);
  ok('the closed line counts them', (await page.textContent('#ns-links .twirl-sub')) === '1 of 3 added', await page.textContent('#ns-links .twirl-sub'));
  await page.click('#ns-links > summary');
  t = await text(); ok('Short has the link', t.includes('Bristol, https://tickets.example.com/moths?a=1&b=2'), t);

  await style('social'); t = await text(); await shot('social');
  ok('Social post: day, place, doors or stage time, tickets, each on its line', t.includes(`Bar <b>"One"</b> & Co, Bristol\nDoors 19:00\nTickets: https://tickets.example.com/moths?a=1&b=2\n\n`) && t.includes('On stage 21:15') && !/late/.test(t), t);
  await page.click('#ns-copy'); await sleep(250); ok('Copy copies what is shown', (await copied()) === t);
  await style('web'); t = await text(); await shot('web');
  const web = await page.evaluate(x => { const d = new DOMParser().parseFromString(x, 'text/html'); return { b: d.querySelectorAll('b, script').length, li: d.querySelectorAll('ul > li').length, h: d.querySelector('h2').textContent, first: d.querySelector('li').textContent, time: d.querySelector('time').getAttribute('datetime'), a: d.querySelector('a').getAttribute('href') }; }, t);
  ok('Website: plain HTML, a heading and a list', web.li === 3 && web.h === 'The Moths: next shows' && web.time === D[5] && web.a === 'https://tickets.example.com/moths?a=1&b=2', JSON.stringify(web));
  ok('…with every name escaped', web.b === 0 && web.first.includes('Bar <b>"One"</b> & Co, Bristol') && t.includes('&lt;b&gt;&quot;One&quot;'), t);
  await change('a', { doors: '18:30' }); ok('live: a change to a show shows at once', (await text()).includes('18:30'));

  // More than one act, more than five shows
  await put('acts', [{ id: 'k', name: 'Kites <i>' }]);
  await put('bookings', [11, 12, 13, 14, 15].map(i => show('k' + i, D[i], { actId: 'k', venueName: 'Room ' + i, address: '3 Mill Road' })));
  await style('short'); t = await text();
  ok('two acts: each line says who', t.startsWith('Next shows\n') && t.includes(': The Moths at The Anchor') && t.includes('Kites <i> at Room 11'), t);
  ok('five to start with, a private one not counted', t.trim().split('\n').filter(Boolean).length === 6 && !t.includes('Room 14') && !/Mill/.test(t), t);
  await page.selectOption('#ns-many', 'all'); await sleep(150); ok('All of them', (await text()).includes('Room 15'));
  await page.selectOption('#ns-many', 'until'); await sleep(150); await page.fill('#ns-until', D[12]); await page.dispatchEvent('#ns-until', 'change'); await sleep(150); t = await text();
  ok('Until a day, that day counted', t.includes('Room 12') && !t.includes('Room 13'), t);
  await page.selectOption('#ns-many', 'all'); await page.selectOption('#ns-act', 'k'); await sleep(150); t = await text(); await shot('acts');
  ok('one act: its name is in the heading only', t.startsWith('Kites <i>: next shows\n') && !t.includes('Moths') && !t.includes(' at Room'), t);

  // Narrow, the largest text
  await page.setViewportSize({ width: 320, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(300); await shot('320');
  ok('320 px, Extra large: nothing runs off the side', await page.evaluate(() => { const s = document.querySelector('.sheet .ns'); return s.scrollWidth <= s.clientWidth + 1 && [...s.querySelectorAll('button, select, input, summary')].filter(e => e.offsetWidth).every(e => e.getBoundingClientRect().right <= innerWidth + 1); }));
  if (SHOTS) { // the sample, dark, as it opens
    await page.evaluate(() => { document.documentElement.dataset.text = ''; localStorage.setItem('tourbook-prefs', '{"scheme":"dark"}'); return import('./js/store.js').then(s => s.loadSample()); }); await page.setViewportSize({ width: 420, height: 900 }); await page.reload(); await sleep(800); await openIt(); await style('social'); await shot('dark');
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
