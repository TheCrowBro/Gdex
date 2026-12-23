// Door mode (item 14, js/door.js): the Door button on the Guest list box, one tap in and out, plus-ones counted as they
// arrive, who is in sinks to the bottom, the search, the counts, 300 names, the screen kept on, nothing about money or the
// booking's own notes, broken data, 320 px with extra-large text, the read-only licence, no errors in the console.
const { open, ok, sleep, topSheet, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const SHOTS = process.env.SHOTS || '';
const INIT = () => { // a screen lock that is counted: Chromium without a screen may refuse the real one
  window.__locks = 0;
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__locks++; const off = []; return { addEventListener: (t, f) => off.push(f), release: async () => { window.__locks--; off.forEach(f => f()); } }; } } });
};

(async () => {
  const { browser, page, errors } = await open({ sample: true, init: INIT });
  const show = id => page.evaluate(i => import('./js/pages/bookings.js').then(m => m.openBooking(i)), id).then(() => sleep(400));
  const openBox = () => page.evaluate(() => { const d = document.getElementById('blk-guests'); if (!d.open) d.querySelector('summary').click(); }).then(() => sleep(250));
  const rec = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.byId('bookings', 's-show1')))));
  const guest = async id => (await rec()).guestList.find(g => g.id === id);
  const set = v => page.evaluate(x => import('./js/store.js').then(s => s.patch('bookings', 's-show1', x)), v).then(() => sleep(300));
  const sum = () => page.evaluate(() => (document.querySelector('#blk-guests .blk-sum') || {}).textContent || '');
  const sh = page.locator('.sheet[aria-label="Door"]');
  const names = () => sh.locator('.dr-row .dr-name').allInnerTexts();
  const counts = () => sh.locator('.dr-count').innerText();
  const tick = async n => { await sh.getByRole('button', { name: new RegExp('^' + n + ',') }).click(); await sleep(350); };
  const shot = async n => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/i14-${n}.png` }); };

  /* ---------------- the box ---------------- */
  await show('s-show1'); await openBox();
  const box = page.locator('#blk-guests .blk-body');
  ok('the box has Door beside More, a quiet button: + Add stays the filled one', (await box.locator('.sh-g-tools > .btn').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim()).join('|') === '🚪 Door|⋯ More' && (await box.locator('.btn.primary').count()) === 1, (await box.locator('.sh-g-tools > .btn').allInnerTexts()).join('|'));
  ok('…and no more buttons than before: each guest keeps only ✎, whose sheet takes them off', (await box.locator('.sh-g-row button').count()) === 2 && (await box.locator('button').count()) <= 7, String(await box.locator('button').count()));
  ok('More still has the list’s other tools', (await moreNames(page, '#blk-guests')).join('|') === 'Copy as text|Print door list');
  await shot('box');
  await set({ notes: 'Secret booking note', guestCap: 12, guestList: [
    { id: 'a', name: 'Ivy Chen', plus: 2, note: 'Agent', in: false }, { id: 'b', name: 'Zoë <b>Åberg</b>', plus: 0, note: '' }, { id: 'c', name: 'Sam', plus: 1, note: 'Photo pass, needs an armband for the pit', in: false },
    { id: 'd', name: 'Marcus Webb', plus: 0 }, { id: 'e', name: 'Dana Fox', plus: 3, note: 'Family' }, { id: 'f', name: 'Rosa Lind', plus: 0, note: 'Press' }] });
  await box.locator('#sh-g-door').click(); await sleep(500);

  /* ---------------- the sheet ---------------- */
  ok('Door opens a sheet as tall as the screen, the search first', await sh.evaluate(e => e.getBoundingClientRect().height >= innerHeight - 1 && e.querySelector('.sheet-body input, .sheet-body button').id === 'dr-find'));
  ok('…the counts under it, heads with their +1s', (await counts()) === '0 in · 12 to come', await counts());
  ok('…then the names, A to Z, each big enough to tap', (await names()).join('|') === 'Dana Fox|Ivy Chen|Marcus Webb|Rosa Lind|Sam|Zoë <b>Åberg</b>' && await sh.evaluate(e => [...e.querySelectorAll('.dr-tick')].every(b => b.getBoundingClientRect().height >= 56)), (await names()).join('|'));
  const T = await sh.innerText();
  ok('a guest’s note shows; no money and none of the booking’s notes', /Photo pass, needs an armband/.test(T) && !/[$£€]/.test(T) && !/Secret|deal|fee/i.test(T), T);
  ok('no filled button and no +/− until someone is in', (await sh.locator('.btn.primary, .dr-plus').count()) === 0);
  ok('the screen stays on while it is open', (await page.evaluate(() => window.__locks)) === 1);
  await shot('open');

  /* ---------------- in, out, sinking ---------------- */
  await tick('Dana Fox');
  ok('one tap ticks a guest in, their plus-ones with them', (await guest('e')).in === true && (await counts()) === '4 in · 8 to come', await counts());
  ok('…the row stays under the finger, with − and + for who came', (await names())[0] === 'Dana Fox' && (await sh.locator('.dr-plus').innerText()).replace(/\s+/g, ' ').includes('+3 of 3'), await sh.locator('.dr-plus').innerText());
  await sh.getByRole('button', { name: 'One fewer with Dana Fox' }).click(); await sleep(150); await sh.getByRole('button', { name: 'One fewer with Dana Fox' }).click(); await sleep(200);
  ok('− counts the plus-ones who are here, kept on the guest', (await guest('e')).inPlus === 1 && (await counts()) === '2 in · 10 to come', await counts());
  await tick('Ivy Chen');
  ok('the next tick sinks the one before', (await names()).join('|').startsWith('Ivy Chen|Marcus Webb|') && (await names()).pop() === 'Dana Fox', (await names()).join('|'));
  await sleep(4300);
  ok('…and left alone, the last one sinks too, under “In”', (await names()).slice(-2).join('|') === 'Dana Fox|Ivy Chen' && (await sh.locator('.dr-in-head').textContent()).trim() === 'In', (await names()).join('|'));
  await shot('some-in');
  await sh.getByRole('button', { name: 'One more with Dana Fox' }).click(); await sleep(200);
  ok('+ when another arrives later', (await guest('e')).inPlus === 2 && (await counts()) === '6 in · 6 to come', await counts());
  await tick('Ivy Chen');
  ok('a tap again undoes it, and the plus-ones go with it', await guest('a').then(g => g.in === false && g.inPlus === undefined) && (await counts()) === '3 in · 9 to come', await counts());
  await sleep(4300);
  ok('…back among those to come', (await names())[0] === 'Ivy Chen', (await names()).join('|'));
  // A double tap where rows have just moved must not tick the next guest.
  await tick('Ivy Chen');
  const m = await sh.getByRole('button', { name: /^Marcus Webb,/ }).boundingBox(); await page.mouse.dblclick(m.x + 40, m.y + m.height / 2); await sleep(300);
  ok('a double tap is one tick, and never ticks the guest who moved up under the finger', (await guest('f')).in !== true && (await guest('d')).in === true, JSON.stringify((await rec()).guestList.map(g => [g.name, g.in])));

  /* ---------------- the search ---------------- */
  await page.fill('#dr-find', 'aberg'); await sleep(200);
  ok('the search finds a name without its accents', (await names()).length === 1 && /Åberg/.test((await names())[0]));
  await page.fill('#dr-find', 'press'); await sleep(200);
  ok('…and a note', (await names()).join() === 'Rosa Lind');
  await page.fill('#dr-find', 'nobody'); await sleep(200);
  ok('…and says when there is no one', /No one called “nobody” on the list\./.test(await sh.innerText()) && (await names()).length === 0);
  await page.fill('#dr-find', 'rosa'); await tick('Rosa Lind'); await sh.locator('.dr-name').first().waitFor(); await page.focus('#dr-find');
  await page.keyboard.type('sam'); await sleep(200);
  ok('going back to the search types over the last name', (await page.inputValue('#dr-find')) === 'sam' && (await names()).join() === 'Sam', await page.inputValue('#dr-find'));
  await tick('Sam'); await page.fill('#dr-find', ''); await tick('Zoë <b>Åberg</b>');
  ok('with everyone in, it says so', /^Everyone’s in/.test(await sh.locator('.dr-count').innerText()) === (await rec()).guestList.every(g => g.in && (g.inPlus == null || g.inPlus >= g.plus)), await counts());
  await sh.getByRole('button', { name: 'One more with Dana Fox' }).click(); await sleep(200);
  ok('…once the last plus-one is here', (await counts()) === 'Everyone’s in · 12', await counts());

  /* ---------------- the box agrees ---------------- */
  await sh.getByRole('button', { name: 'One fewer with Sam' }).click(); await sleep(200);
  await page.keyboard.press('Escape'); await sleep(300);
  ok('closed, the box counts the same and Door has the focus', (await sum()).includes('12 of 12 · 11 in') && await page.evaluate(() => document.activeElement.id === 'sh-g-door'), await sum());
  ok('…and the screen may sleep again', (await page.evaluate(() => window.__locks)) === 0);
  await box.locator('.sh-g-tools .more-btn').click(); await page.click('#sh-g-reset'); await sleep(300);
  ok('Untick everyone clears the plus-ones who came', (await rec()).guestList.every(g => !g.in && g.inPlus === undefined));

  /* ---------------- broken data, gone ---------------- */
  await set({ guestList: [{ id: 'x1', name: 7, plus: 'lots', in: true, inPlus: 'x' }, null, 'no', { id: 'x2', name: null, plus: -3, note: { a: 1 }, in: 1 }, { id: 'x3', name: 'Real', plus: 2, inPlus: 99, in: true }] });
  await page.evaluate(() => import('./js/door.js').then(d => d.openDoor('s-show1'))); await sleep(400);
  ok('a broken list still opens and counts', (await names()).length === 3 && (await counts()) === 'Everyone’s in · 5', `${await counts()} ${(await names()).join('|')}`);
  const keep = await rec();
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 's-show1'))); await sleep(300);
  ok('the show deleted on another device closes it', (await sh.count()) === 0);
  await page.evaluate(b => import('./js/store.js').then(s => s.upsert('bookings', b)), keep); await sleep(200);
  ok('Door on a show that is not there does nothing', await page.evaluate(() => import('./js/door.js').then(d => d.openDoor('nope') || true)) && (await sh.count()) === 0);

  /* ---------------- 300 names ---------------- */
  await set({ guestCap: 500, guestList: Array.from({ length: 300 }, (_, i) => ({ id: 'n' + i, name: `Guest ${String(i).padStart(3, '0')} Person`, plus: i % 4, note: i % 3 ? '' : 'Press', in: false })) });
  await show('s-show1'); await openBox();
  ok('with 300 names Door is over the list, not under it', await page.evaluate(() => !!(document.getElementById('sh-g-door').compareDocumentPosition(document.querySelector('.sh-g-list')) & 4)));
  await page.click('#sh-g-door'); await sleep(800);
  const fast = await page.evaluate(async () => {
    const q = document.getElementById('dr-find'), frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    let t = performance.now(); q.value = '15'; q.dispatchEvent(new Event('input', { bubbles: true })); await frame(); const find = performance.now() - t;
    q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    const taps = []; for (const b of [...document.querySelectorAll('.dr-tick')].slice(100, 105)) { t = performance.now(); b.click(); await frame(); taps.push(performance.now() - t); }
    return { find, tap: taps.sort((a, z) => a - z)[2] };
  });
  ok('300 names: a search and a tick are quick', fast.find < 200 && fast.tap < 400, JSON.stringify(fast));
  ok('…all five ticked', (await rec()).guestList.filter(g => g.in).length === 5);
  const mid = sh.getByRole('button', { name: /^Guest 200 Person,/ }); await mid.scrollIntoViewIfNeeded(); await sleep(200);
  const y0 = (await mid.boundingBox()).y; await mid.click(); await sleep(350); const y1 = (await mid.boundingBox()).y;
  ok('far down the list, a ticked row stays where it was', Math.abs(y1 - y0) < 2, `${y0} → ${y1}`);
  ok('…and the search is still in view', await page.evaluate(() => { const r = document.getElementById('dr-find').getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight; }));
  await shot('300');

  /* ---------------- the walkthrough, small and large ---------------- */
  await sh.locator('.sheet-help').click(); await sleep(400);
  ok('? walks through it', /tick/i.test(await page.locator('.tour-card').innerText()));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await page.setViewportSize({ width: 320, height: 700 }); await sleep(300);
  await page.fill('#dr-find', '107'); await tick('Guest 107 Person');
  ok('a tap right after a search counts', (await guest('n107')).in === true);
  ok('320 px, extra-large text: nothing goes off the side', await sh.evaluate(e => { const b = e.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth && [...e.querySelectorAll('button')].every(x => x.getBoundingClientRect().right <= innerWidth); }));
  await shot('320');
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- read-only ---------------- */
  if (LEG === 'on') {
    await page.evaluate(() => { const t = Date.now() - 40 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: t, seen: Date.now() })); return import('./js/kv.js').then(k => k.kvSet('licence-days', { first: t, seen: Date.now() }).catch(() => {})); });
    await page.reload(); await page.waitForSelector('#deck'); await sleep(600);
    const before = (await rec()).guestList.filter(g => g.in).length;
    await page.evaluate(() => import('./js/door.js').then(d => d.openDoor('s-show1'))); await sleep(600);
    ok('free days over: the list can still be looked at', (await names()).length === 300);
    await sh.locator('.dr-tick').first().click(); await sleep(600);
    ok('…but a tap ticks no one in and says why', (await rec()).guestList.filter(g => g.in).length === before && (await counts()).startsWith(String((await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/blocks/guests.js')]).then(([s, g]) => g.guestCounts(s.byId('bookings', 's-show1')).in))))) && (await topSheet(page).evaluate(e => /licence/.test(e.className))));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
