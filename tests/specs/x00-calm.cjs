// Pages give the key information and are not overwhelming (the owner, 22 December 2026; docs/layout.md): what can be counted.
// Every page, for every role: one filled button at most in its head, at most 8 rows under More, each with a line saying
// what it does, no name twice; and no more controls in the first screen than the page had before the thirty tools.
const { open, ok, sleep, go } = require('../helpers.cjs');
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
    const bad = [];
    for (const id of [...pages, 'booking']) {
      if (id === 'booking') { await page.evaluate(() => import('./js/pages/bookings.js').then(m => m.openBooking('s-show1'))); await sleep(350); } else await go(page, id);
      await page.evaluate(() => scrollTo(0, 0)); const n = await look('#page'), r = await rows(), names = r.map(x => x.name);
      if (n.primary > 1) bad.push(`${id}: ${n.primary} main buttons`);
      if (r.length > 8) bad.push(`${id}: ${r.length} rows under More`);
      if (new Set(names).size !== names.length) bad.push(`${id}: a name twice under More`);
      if (r.some(x => !x.sub || x.sub.length > 60 || x.name.length > 36)) bad.push(`${id}: a row without a short line (${r.filter(x => !x.sub || x.sub.length > 60 || x.name.length > 36).map(x => x.name).join(', ')})`);
      if (role === 'all' && FIRST[id] && n.first > FIRST[id] + 1) bad.push(`${id}: ${n.first} controls in the first screen, was ${FIRST[id]}`); // + 1: More, or one line that says something is due
    }
    ok(`${role}: every page calm (one main button, a short More, no more to look at than before)`, !bad.length, bad.join('; '));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
