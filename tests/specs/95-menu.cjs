// The top bar (logo · 🔍 · ☰ Menu) and the ☰ menu (js/menu.js): its rows (the old ids), the backups' status and the dot
// on ☰, the keyboard (focus trapped, arrows, Escape), the backdrop and ✕, a row closing the menu before it acts, the
// focus back on ☰, More closed first, sheets and walkthroughs never under it, the rows other features add, and how it
// looks at 320 px with extra-large text. The search itself is 46-search's.
const { open, ok, sleep, go, menuRow } = require('../helpers.cjs');

// Every menu is in alphabetical order by the names on screen (docs/layout.md 11).
const ABC = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true, numeric: true });
const sorted = names => names.every((n, i) => !i || ABC.compare(names[i - 1], n) <= 0);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isOpen = page => page.evaluate(() => !document.getElementById('menuBack').hidden);
const focusId = page => page.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'BODY' : a.id || a.className; });
const openMenu = async page => { await page.click('#menuBtn'); await page.waitForSelector('#menuBack:not([hidden])'); await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished))); await sleep(50); };

(async () => {
  const { browser, page, errors } = await open({ sample: true });

  /* ---------------- the top bar ---------------- */
  const top = await page.evaluate(() => ({ kids: [...document.querySelectorAll('header.top .top-actions > button')].map(b => b.id), old: ['helpBtn', 'installBtn', 'displayBtn', 'cloudBtn'].filter(id => document.getElementById(id)?.closest('header.top')),
    m: ['aria-label', 'aria-haspopup', 'aria-expanded', 'aria-controls'].map(a => document.getElementById('menuBtn').getAttribute(a)), dot: getComputedStyle(document.querySelector('#menuBtn .menu-dot')).display }));
  ok('the top bar is TOURBOOK, 🔍 and ☰: the old buttons are in the menu now', same(top.kids, ['searchBtn', 'menuBtn']) && top.old.length === 0, JSON.stringify(top));
  ok('☰ is named Menu and says it opens a dialog, closed', same(top.m, ['Menu', 'dialog', 'false', 'menu']) && top.dot === 'none', JSON.stringify(top));
  ok('the menu is not on screen until ☰ is tapped (js/menu.js is not loaded yet)', !(await isOpen(page)));

  /* ---------------- opening ---------------- */
  await openMenu(page);
  const m = await page.evaluate(() => { const p = document.getElementById('menu'), r = p.getBoundingClientRect();
    return { role: p.getAttribute('role'), modal: p.getAttribute('aria-modal'), title: document.getElementById(p.getAttribute('aria-labelledby')).textContent, w: Math.round(r.width), right: Math.round(r.right), h: Math.round(r.height), inner: [innerWidth, innerHeight],
      inert: document.getElementById('app').inert, expanded: document.getElementById('menuBtn').getAttribute('aria-expanded'), focus: document.activeElement.id,
      rows: [...p.querySelectorAll('.menu-list > .menu-row, .menu-extra > .menu-row')].map(b => [b.id, b.hidden, b.querySelector('.menu-name').textContent]),
      cloudLine: !!document.querySelector('#cloudBtn #cloudLabel.menu-sub'), foot: document.getElementById('menuVersion').textContent, status: document.getElementById('menuStatus').dataset.state, statusTag: document.getElementById('menuStatus').tagName }; });
  ok('☰ opens a modal dialog called Menu, the page behind inert, ☰ expanded', m.role === 'dialog' && m.modal === 'true' && m.title === 'Menu' && m.inert && m.expanded === 'true', JSON.stringify(m));
  ok('a panel from the inline end, min(340 px, 88vw) wide and full height', m.w === Math.min(340, Math.round(0.88 * m.inner[0])) && m.right === m.inner[0] && m.h === m.inner[1], JSON.stringify(m));
  ok('its rows keep the old ids, in alphabetical order: backups, Install, feedback, Settings, display, tutorial, What’s new', same(m.rows.map(r => r[0]), ['cloudBtn', 'installBtn', 'feedbackBtn', 'menuSettings', 'displayBtn', 'helpBtn', 'whatsNewBtn'])
    && same(m.rows.map(r => r[2]), ['Backups & Google Drive', 'Install Tourbook', 'Send feedback', 'Settings', 'Text size, theme & section menu', 'Tutorial for this page', 'What’s new']), JSON.stringify(m.rows));
  ok('the ☰ rows are in alphabetical order by their names', m.rows.length > 1 && sorted(m.rows.map(r => r[2])), m.rows.map(r => r[2]).join(' | '));
  ok('#cloudLabel is the Backups row’s line, and a version line is at the foot', m.cloudLine && /^Tourbook \d/.test(m.foot), m.foot);
  ok('with only the sample, the status says it is kept on this device (grey, not a button)', m.status === 'off' && m.statusTag === 'DIV' && /Kept on this device/.test(await page.textContent('#menuStatus')), await page.textContent('#menuStatus'));
  ok('the focus is on the first row', m.focus === 'cloudBtn', m.focus);

  /* ---------------- the keyboard ---------------- */
  await page.keyboard.press('ArrowDown'); const d1 = await focusId(page);
  await page.keyboard.press('End'); const end = await focusId(page);
  await page.keyboard.press('ArrowDown'); const wrap = await focusId(page);
  await page.keyboard.press('ArrowUp'); const up = await focusId(page);
  await page.keyboard.press('Home'); const home = await focusId(page);
  ok('↓ ↑ Home End move through ✕ and the rows, wrapping', d1 === (await page.evaluate(() => document.getElementById('installBtn').hidden ? 'feedbackBtn' : 'installBtn')) && end === 'whatsNewBtn' && wrap === 'menuClose' && up === 'whatsNewBtn' && home === 'menuClose', JSON.stringify({ d1, end, wrap, up, home }));
  await page.keyboard.press('Shift+Tab'); const back = await focusId(page);
  await page.keyboard.press('Tab'); const fwd = await focusId(page);
  ok('Tab and Shift+Tab stay inside the menu', back === 'whatsNewBtn' && fwd === 'menuClose', JSON.stringify({ back, fwd }));
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await sleep(300);
  ok('← → inside it do not turn the section menu behind', (await page.evaluate(() => window.logiPage())) === 'bookings' && await isOpen(page));
  await page.keyboard.press('Escape'); await sleep(150);
  ok('Escape closes it: the focus back on ☰, the page usable again', !(await isOpen(page)) && (await focusId(page)) === 'menuBtn' && !(await page.evaluate(() => document.getElementById('app').inert)) && (await page.getAttribute('#menuBtn', 'aria-expanded')) === 'false');
  await openMenu(page);
  await page.click('#menuClose'); await sleep(150);
  ok('✕ closes it, the focus on ☰', !(await isOpen(page)) && (await focusId(page)) === 'menuBtn');
  await openMenu(page);
  await page.mouse.click(10, 450); await sleep(150);
  ok('a tap on the dim backdrop closes it, and nothing on the page under it is pressed', !(await isOpen(page)) && (await page.evaluate(() => window.logiPage())) === 'bookings' && !(await page.$('.sheet')));

  /* ---------------- a row closes the menu, then acts ---------------- */
  await menuRow(page, 'displayBtn'); await page.waitForSelector('.sheet[aria-label="Display & accessibility"]'); await sleep(200);
  ok('Text size, theme & section menu: the menu closes and the display sheet opens', !(await isOpen(page)));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('…and when it closes the focus is on ☰', (await focusId(page)) === 'menuBtn');
  await menuRow(page, 'cloudBtn'); await page.waitForSelector('.sheet[aria-label="Backups"]'); await sleep(200);
  ok('Backups & Google Drive opens the Backups sheet', !(await isOpen(page)));
  await page.keyboard.press('Escape'); await sleep(250);
  await menuRow(page, 'helpBtn'); await page.waitForSelector('.tour-card'); await sleep(300);
  ok('Tutorial for this page runs the page’s walkthrough, with the menu gone and nothing left inert under it but the walkthrough', !(await isOpen(page)));
  await page.keyboard.press('Escape'); await sleep(300);
  ok('…and when it ends the focus is on ☰ and the page usable', (await focusId(page)) === 'menuBtn' && !(await page.evaluate(() => document.getElementById('app').inert)));
  await menuRow(page, 'menuSettings'); await sleep(500);
  ok('Settings goes to Settings', (await page.evaluate(() => window.logiPage())) === 'settings' && !(await isOpen(page)));
  await menuRow(page, 'feedbackBtn'); await page.waitForSelector('.sheet[aria-label="Report a problem or send feedback"]'); await sleep(200);
  ok('Send feedback opens the feedback sheet, with the menu gone', !(await isOpen(page)) && (await page.locator('#fb-text').count()) === 1);
  await page.keyboard.press('Escape'); await sleep(300);
  await menuRow(page, 'whatsNewBtn'); await page.waitForSelector('#wn-close'); await sleep(200);
  ok('What’s new shows the latest notes, with the menu gone', !(await isOpen(page)) && (await page.locator('.wn-list li').count()) > 0);
  await page.click('#wn-close'); await sleep(300);
  await go(page, 'bookings');

  /* ---------------- More closes first; sheets and walkthroughs never under it ---------------- */
  await page.click('#page .more-btn'); await page.waitForSelector('.more-menu');
  await page.evaluate(() => window.tourbookMenu.open()); await sleep(300);
  ok('opening the menu closes an open More first', await isOpen(page) && !(await page.$('.more-menu')));
  await page.evaluate(() => import('./js/util.js').then(u => u.sheet('Over the menu', u.h('p', null, 'x')))); await sleep(200);
  ok('a sheet that opens on its own closes the menu: the sheet is on top, the page still inert under it', !(await isOpen(page)) && !!(await page.$('.sheet[aria-label="Over the menu"]')) && await page.evaluate(() => document.getElementById('app').inert));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('…and once it closes, the page is usable', !(await page.evaluate(() => document.getElementById('app').inert)));
  await openMenu(page);
  await page.evaluate(() => import('./js/tour.js').then(t => t.runTour([{ title: 'A step', text: 'Hello', target: null }]))); await sleep(300);
  ok('a walkthrough that starts on its own closes the menu first', !(await isOpen(page)) && !!(await page.$('.tour-card')));
  await page.keyboard.press('Escape'); await sleep(300);
  ok('…and when it ends the page is not left inert', !(await page.evaluate(() => document.getElementById('app').inert)));
  await page.evaluate(() => import('./js/util.js').then(u => u.sheet('Under it', u.h('p', null, 'x')))); await sleep(200);
  await page.evaluate(() => window.tourbookMenu.open()); await sleep(300);
  ok('the menu never opens over a sheet', !(await isOpen(page)));
  await page.keyboard.press('Escape'); await sleep(250);

  /* ---------------- the backups' status and the dot on ☰ ---------------- */
  // A booking of the person's own and no backup: the status asks for one (no dot yet: it is new).
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings.push({ id: 'own-1', kind: 'show', status: 'confirmed', date: '2030-01-10', venueName: 'Own place', createdAt: Date.now() }); }))); await sleep(400);
  await openMenu(page);
  let st = await page.evaluate(() => ({ tag: document.getElementById('menuStatus').tagName, state: document.getElementById('menuStatus').dataset.state, text: document.getElementById('menuStatus').textContent, dot: document.getElementById('menuBtn').dataset.dot || '', name: document.getElementById('menuBtn').getAttribute('aria-label') }));
  ok('a booking of your own and no backup: the status says No backup yet and is a button; no dot on ☰ yet', st.tag === 'BUTTON' && st.state === 'warn' && /No backup yet/.test(st.text) && st.dot === '' && st.name === 'Menu', JSON.stringify(st));
  await page.click('#menuStatus'); await page.waitForSelector('.sheet[aria-label="Backups"]'); await sleep(200);
  ok('…tapping it closes the menu and opens Backups', !(await isOpen(page)));
  await page.keyboard.press('Escape'); await sleep(250);
  // The last backup 20 days ago: amber dot, and ☰ says why.
  await page.evaluate(() => { localStorage.setItem('tourbook-backup-at', String(Date.now() - 20 * 864e5)); return import('./js/store.js').then(s => s.update(d => { d.bookings.find(b => b.id === 'own-1').createdAt = Date.now() - 30 * 864e5; })); }); await sleep(400);
  st = await page.evaluate(() => ({ dot: document.getElementById('menuBtn').dataset.dot || '', name: document.getElementById('menuBtn').getAttribute('aria-label'), shown: getComputedStyle(document.querySelector('#menuBtn .menu-dot')).display }));
  ok('a backup 20 days old: ☰ carries an amber dot and its name says backups need you', st.dot === 'amber' && st.shown === 'block' && st.name === 'Menu: backups need you', JSON.stringify(st));
  await openMenu(page);
  ok('…and the status says when, as a button', /Last backup 20 days ago/.test(await page.textContent('#menuStatus')) && (await page.evaluate(() => document.getElementById('menuStatus').tagName)) === 'BUTTON', await page.textContent('#menuStatus'));
  await page.keyboard.press('Escape'); await sleep(150);
  await page.evaluate(() => { localStorage.setItem('tourbook-backup-at', String(Date.now() - 60 * 1000)); return import('./js/store.js').then(s => s.redraw()); }); await sleep(400);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings.find(b => b.id === 'own-1').notes = 'x'; }))); await sleep(400);
  await openMenu(page);
  st = await page.evaluate(() => ({ dot: document.getElementById('menuBtn').dataset.dot || '', state: document.getElementById('menuStatus').dataset.state, text: document.getElementById('menuStatus').textContent }));
  ok('a backup a minute ago: no dot, a green status that is not a button', st.dot === '' && st.state === 'ok' && /Backed up/.test(st.text), JSON.stringify(st));
  await page.keyboard.press('Escape'); await sleep(150);

  /* ---------------- rows other features add ---------------- */
  await page.evaluate(() => import('./js/menu.js').then(m => { window.__ran = 0; m.setExtraRows([{ id: 'feedbackBtn', ico: '✉', name: 'Send feedback', sub: 'Report a problem', run: () => { window.__ran++; } }]); m.openMenu(); })); await sleep(200);
  const extra = await page.evaluate(() => [...document.querySelectorAll('#menu .menu-row:not([hidden])')].map(b => [b.id, b.querySelector('.menu-name').textContent]));
  ok('a row added with setExtraRows sits in its alphabetical place, just before Settings', same(extra.map(r => r[0]).filter(id => id !== 'installBtn'), ['cloudBtn', 'feedbackBtn', 'menuSettings', 'displayBtn', 'helpBtn']) && sorted(extra.map(r => r[1])), JSON.stringify(extra));
  await page.click('#feedbackBtn'); await sleep(200);
  ok('…and choosing it closes the menu, then runs it', !(await isOpen(page)) && (await page.evaluate(() => window.__ran)) === 1);

  /* ---------------- a narrow phone, extra-large text and large buttons ---------------- */
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge', targets: 'large' })));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.reload(); await page.waitForSelector('#deck .dk-next');
  await openMenu(page);
  const narrow = await page.evaluate(() => { const p = document.getElementById('menu'), r = p.getBoundingClientRect(), rows = [...p.querySelectorAll('.menu-row:not([hidden])')];
    return { w: Math.round(r.width), page: document.documentElement.scrollWidth, sideways: p.scrollWidth > p.clientWidth + 1, rows: rows.every(b => b.getBoundingClientRect().height >= 58 && b.getBoundingClientRect().right <= innerWidth + 0.5), scrolls: p.scrollHeight > p.clientHeight }; });
  ok('320 px, extra-large text and large buttons: the panel is 88% of the screen, rows tall enough, nothing sideways', narrow.w === Math.round(320 * 0.88) && narrow.page <= 320 && !narrow.sideways && narrow.rows, JSON.stringify(narrow));
  await page.keyboard.press('End'); await sleep(100);
  ok('…the last row reached with the keyboard is in view', await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return document.activeElement.id === 'whatsNewBtn' && r.bottom <= innerHeight + 0.5 && r.top >= 0; }));
  await page.keyboard.press('Escape');

  ok('no errors in the console', errors.length === 0, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL 95-menu crashed — ' + e.message); process.exit(1); });
