// Pages give the key information and are not overwhelming (the owner, 22 December 2026; docs/layout.md): what can be counted.
// Every page, for every role: one filled button at most in its head, at most 8 rows under More, each with a line saying
// what it does, no name twice, in alphabetical order; and no more controls in the first screen than the page had before the thirty tools.
const { open, ok, sleep, go, toMonth } = require('../helpers.cjs');
// Every menu is in alphabetical order by the names on screen (docs/layout.md 11).
const ABC = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true, numeric: true });
const sorted = names => names.every((n, i) => !i || ABC.compare(names[i - 1], n) <= 0);
const ROLES = ['all', 'producer', 'manager', 'band', 'solo', 'scout', 'audiophile'];
// Controls in the first 900 px as Jack of Trades with the sample, the calendar's own squares aside (measured on 02c2c94).
const FIRST = { acts: 3, people: 21, songs: 6, sessions: 2, backline: 13, venues: 11, money: 5, merch: 10, tools: 9, insurance: 4 };
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const look = scope => page.evaluate(s => {
    const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const head = document.querySelector(s + ' .page-head');
    return { primary: head ? [...head.querySelectorAll('.btn.primary')].filter(seen).length : 0, headButtons: head ? [...head.querySelectorAll('button')].filter(seen).length : 0,
      first: [...document.querySelectorAll('#page button, #page a, #page summary, #page input')].filter(e => seen(e) && e.getBoundingClientRect().top < 900 && !e.closest('#deck')).length };
  }, scope);
  const rows = async () => {
    const m = page.locator('#page .page-head .more-btn').first(); if (!(await m.count())) return [];
    await m.scrollIntoViewIfNeeded(); await sleep(250); await m.click(); await sleep(150);
    const r = await page.$$eval('.more-item', els => els.map(e => ({ name: e.querySelector('.more-name').textContent, sub: (e.querySelector('.more-sub') || {}).textContent || '' })));
    await page.keyboard.press('Escape'); await sleep(100); return r;
  };
  for (const role of ROLES) {
    await page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), role); await sleep(250);
    const pages = await page.evaluate(() => import('./js/roles.js').then(m => m.menuSections().filter(id => id !== 'settings' && id !== 'card')));
    const bad = [], unsorted = []; let menus = 0;
    for (const id of [...pages, 'booking']) {
      if (id === 'booking') { await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(350); } else await go(page, id);
      await page.evaluate(() => scrollTo(0, 0)); const n = await look('#page'), r = await rows(), names = r.map(x => x.name);
      if (names.length > 1) menus++;
      if (!sorted(names)) unsorted.push(`${id}: ${names.join(', ')}`);
      if (n.primary > 1) bad.push(`${id}: ${n.primary} main buttons`);
      if (r.length > 8) bad.push(`${id}: ${r.length} rows under More`);
      if (new Set(names).size !== names.length) bad.push(`${id}: a name twice under More`);
      if (r.some(x => !x.sub || x.sub.length > 60 || x.name.length > 36)) bad.push(`${id}: a row without a short line (${r.filter(x => !x.sub || x.sub.length > 60 || x.name.length > 36).map(x => x.name).join(', ')})`);
      if (role === 'all' && FIRST[id] && n.first > FIRST[id] + 1) bad.push(`${id}: ${n.first} controls in the first screen, was ${FIRST[id]}`); // + 1: More, or one line that says something is due
    }
    ok(`${role}: every page calm (one main button, a short More, no more to look at than before)`, !bad.length, bad.join('; '));
    ok(`${role}: every ⋯ More lists its rows in alphabetical order`, menus > 0 && !unsorted.length, unsorted.join('; ') || `${menus} menus of two rows or more`);
  }
  // Every reminder due at once on Bookings: one group, with no gap between them.
  await page.evaluate(() => Promise.all([import('./js/roles.js'), import('./js/store.js'), import('./js/util.js')]).then(([r, s, u]) => {
    r.setRole('all'); const d0 = u.todayISO(), d = new Date(); d.setDate(d.getDate() + 40);
    s.update(d1 => { d1.bookings.push({ id: 'calm-h', kind: 'show', status: 'hold', date: u.ymd(d), hold: { rank: 1, by: d0 }, updatedAt: Date.now() }); d1.pitches.push({ id: 'calm-p', venueName: 'The Anchor', stage: 'sent', chaseOn: d0, updatedAt: Date.now() }); });
  }));
  await go(page, 'bookings'); await toMonth(page); await sleep(300);
  const due = await page.$$eval('#page .due-line', els => els.map(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }));
  ok('Bookings with a hold and a pitch due: two lines at most, read as one group', due.length === 2 && Math.abs(due[1][0] - due[0][1]) < 1, JSON.stringify(due));
  // The largest text on the narrowest phone: a closed box's line is not cut short.
  await page.setViewportSize({ width: 320, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(400);
  const cut = await page.$$eval('#page .blk-sum', els => els.filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)).map(e => e.textContent));
  ok('320 px, Extra large: every closed box says where it stands in full', !cut.length, cut.join(' | '));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
