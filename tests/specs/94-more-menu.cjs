// ⋯ More (js/more-menu.js): the button and its menu on the Bookings calendar, Backline and People; its words and ARIA,
// where it opens (under the button, right-aligned, flipped above, never off a narrow screen), the keyboard, everything
// that closes it, the focus after a tool and after the tool's sheet, and the walkthrough steps that point at it.
const fs = require('fs');
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');

const menuOpen = page => page.locator('.more-menu').count().then(n => n === 1);
const activeIs = (page, sel) => page.evaluate(s => document.activeElement === document.querySelector(s), sel);
const openMore = async (page, scope = '#page') => { await page.click(`${scope} .more-btn`); await page.waitForSelector('.more-menu'); };

(async () => {
  const { browser, page, errors } = await open({ sample: true });

  /* ---------------- the Bookings calendar ---------------- */
  const btn = '#page .page-head .more-btn';
  ok('Bookings: the head is title · More · + New', await page.evaluate(() => { const k = [...document.querySelectorAll('#page .page-head .more-btn, #page .page-head .bk-new')]; return k.length === 2 && k[0].classList.contains('more-btn') && k[1].classList.contains('bk-new'); }));
  ok('the old Export calendar button is gone from the head', (await page.locator('#page .bk-export').count()) === 0);
  ok('More is a ghost button that says ⋯ More', (await page.textContent(btn)).replace(/\s+/g, ' ').trim() === '⋯ More' && await page.$eval(btn, b => b.classList.contains('ghost')));
  ok('More: aria-haspopup=menu, aria-expanded=false, named "More calendar tools"', (await page.getAttribute(btn, 'aria-haspopup')) === 'menu' && (await page.getAttribute(btn, 'aria-expanded')) === 'false' && (await page.getAttribute(btn, 'aria-label')) === 'More calendar tools');
  await openMore(page);
  ok('the menu opens: role=menu with the button’s name, aria-expanded=true', (await page.getAttribute('.more-menu', 'role')) === 'menu' && (await page.getAttribute('.more-menu', 'aria-label')) === 'More calendar tools' && (await page.getAttribute(btn, 'aria-expanded')) === 'true');
  const items = await page.$$eval('.more-menu [role=menuitem]', els => els.map(el => ({ name: document.getElementById(el.getAttribute('aria-labelledby')).textContent, sub: document.getElementById(el.getAttribute('aria-describedby'))?.textContent || '', ico: el.querySelector('.more-ico').textContent, h: el.getBoundingClientRect().height, focused: document.activeElement === el })));
  const item = { ...items.find(x => x.name === 'Export calendar'), focused: items[0].focused };
  ok('its row: 📆 Export calendar, named by its name alone, a line under it', item.name === 'Export calendar' && item.ico === '📆' && /calendar file/.test(item.sub), JSON.stringify(item));
  ok('rows are at least 52 px tall', item.h >= 52, String(item.h));
  ok('the focus is on the first item', item.focused);
  const place = await page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(), m = document.querySelector('.more-menu').getBoundingClientRect(); return { below: m.top >= b.bottom, right: Math.abs(m.right - b.right), inside: m.left >= 0 && m.right <= innerWidth }; }, btn);
  ok('it opens under More, right-aligned with it, on screen', place.below && (place.right < 2 || place.inside) && place.inside, JSON.stringify(place));
  const card = await page.$eval('.more-menu', el => { const c = getComputedStyle(el); return { r: c.borderTopLeftRadius, shadow: c.boxShadow !== 'none' }; });
  ok('a card: the theme’s 14 px radius and a soft shadow', card.r === '14px' && card.shadow, JSON.stringify(card));
  await page.keyboard.press('ArrowRight'); await sleep(300);
  ok('→ inside the menu does not turn the section menu', (await page.evaluate(() => window.logiPage())) === 'bookings' && await menuOpen(page));
  await page.keyboard.press('Escape'); await sleep(100);
  ok('Escape closes it and puts the focus on More', !(await menuOpen(page)) && await activeIs(page, btn) && (await page.getAttribute(btn, 'aria-expanded')) === 'false');
  await page.keyboard.press('ArrowDown'); await sleep(100);
  ok('↓ on More opens it on its first item', await menuOpen(page) && await page.evaluate(() => document.activeElement.getAttribute('role') === 'menuitem'));
  await page.keyboard.press('Tab'); await sleep(100);
  ok('Tab closes it, the focus back on More', !(await menuOpen(page)) && await activeIs(page, btn));
  await page.keyboard.press('Enter'); await sleep(100);
  ok('Enter on More opens it', await menuOpen(page));
  await page.click(btn); await sleep(100);
  ok('More again closes it', !(await menuOpen(page)));
  await openMore(page);
  await page.mouse.click(5, 880); await sleep(100);
  ok('a tap elsewhere closes it', !(await menuOpen(page)));
  await openMore(page);
  await page.setViewportSize({ width: 430, height: 900 }); await sleep(150);
  ok('a resize closes it', !(await menuOpen(page)));
  await page.setViewportSize({ width: 420, height: 900 }); await sleep(150);
  await openMore(page);
  await page.evaluate(() => import('./js/store.js').then(s => s.redraw())); await sleep(200);
  ok('a redraw closes it', !(await menuOpen(page)));
  await openMore(page);
  await page.evaluate(() => import('./js/util.js').then(u => u.sheet('Over it', u.h('p', null, 'x')))); await sleep(200);
  ok('a sheet opening over it closes it', !(await menuOpen(page)));
  await page.keyboard.press('Escape'); await sleep(200);
  await openMore(page);
  await go(page, 'acts');
  ok('a page change closes it', !(await menuOpen(page)));
  await go(page, 'bookings');
  // Choosing a tool: the menu closes, the focus is on More, the tool runs.
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Export calendar')]);
  ok('Export calendar saves the .ics file', /\.ics$/.test(dl.suggestedFilename()) && /BEGIN:VCALENDAR/.test(fs.readFileSync(await dl.path(), 'utf8')), dl.suggestedFilename());
  await sleep(100);
  ok('…and the menu has closed with the focus on More', !(await menuOpen(page)) && await activeIs(page, btn));

  /* ---------------- Backline ---------------- */
  await go(page, 'backline');
  ok('Backline: title · More · + Add', await page.evaluate(() => { const k = [...document.querySelectorAll('#page .bl-head .more-btn, #page .bl-head #bl-add')]; return k.length === 2 && k[0].classList.contains('more-btn'); }));
  ok('Backline’s More is named "More backline tools" and holds Case list, CSV, Gear care, Inventory and Loan log, in alphabetical order', (await page.getAttribute('#page .more-btn', 'aria-label')) === 'More backline tools' && (await moreNames(page)).join() === 'Case list,CSV,Gear care,Inventory,Loan log');
  ok('the old row of Inventory and CSV buttons is gone', (await page.locator('#page .bl-docs').count()) === 0);
  await moreTool(page, 'Inventory');
  await page.waitForSelector('.sheet[aria-label="Backline inventory"]');
  ok('Inventory opens its sheet', true);
  await page.keyboard.press('Escape'); await sleep(250);
  ok('…and when the sheet closes the focus is back on More', await activeIs(page, '#page .more-btn'));
  // The walkthrough points at More.
  await page.evaluate(() => window.logiHelp()); await sleep(400);
  let titles = [];
  for (let i = 0; i < 10 && (await page.locator('.tour-card').count()); i++) {
    const t = await page.textContent('.tour-card h2'); titles.push(t);
    if (t === 'Inventory') { ok('the walkthrough’s Inventory step says Under More and lights More', /^Under More/.test(await page.textContent('.tour-card p, #tour-text')) && await page.evaluate(() => { const s = document.querySelector('.tour-spot').getBoundingClientRect(), b = document.querySelector('#page .more-btn').getBoundingClientRect(); return s.left <= b.left + 2 && s.right >= b.right - 2; })); break; }
    await page.keyboard.press('ArrowRight'); await sleep(250);
  }
  ok('the walkthrough reached its Inventory step', titles.includes('Inventory'), titles.join());
  await page.keyboard.press('Escape'); await sleep(250);
  await page.click('#bl-tab-packs'); await sleep(200);
  ok('no More on Stage packs', (await page.locator('#page .more-btn').count()) === 0);
  await page.click('#bl-tab-items'); await sleep(200);

  /* ---------------- People ---------------- */
  await go(page, 'people');
  const ppMore = await moreNames(page);
  ok('People: title · More · + Add, More named "More people tools", its tools in alphabetical order', (await page.getAttribute('#page .page-head .more-btn', 'aria-label')) === 'More people tools' && ppMore.join() === 'Documents,Import contacts,Save everyone as contacts,Stand-ins,Who’s away', ppMore.join());
  ok('the old Save as contacts button at the foot is gone', (await page.locator('#page .pp-foot').count()) === 0);

  /* ---------------- flipped above, and a narrow phone with extra-large text ---------------- */
  await page.evaluate(() => import('./js/more-menu.js').then(m => { const b = m.moreButton([{ ico: '1', label: 'One', onclick: () => {} }, { ico: '2', label: 'Two', onclick: () => {} }, { show: false, label: 'Hidden', onclick: () => {} }], { name: 'Test tools' }); b.id = 'test-more'; b.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:5'; document.body.append(b); }));
  await page.click('#test-more'); await page.waitForSelector('.more-menu');
  const up = await page.evaluate(() => { const b = document.getElementById('test-more').getBoundingClientRect(), m = document.querySelector('.more-menu').getBoundingClientRect(); return { above: m.bottom <= b.top + 1, n: document.querySelectorAll('.more-menu [role=menuitem]').length }; });
  ok('with no room below, it opens above the button', up.above, JSON.stringify(up));
  ok('an item with show: false is left out', up.n === 2);
  await page.keyboard.press('End'); ok('End goes to the last item', await page.evaluate(() => document.activeElement.textContent.includes('Two')));
  await page.keyboard.press('Home'); ok('Home goes to the first', await page.evaluate(() => document.activeElement.textContent.includes('One')));
  await page.keyboard.press('ArrowUp'); ok('↑ from the first wraps to the last', await page.evaluate(() => document.activeElement.textContent.includes('Two')));
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('test-more').remove());
  ok('a More with nothing to show is no button at all', await page.evaluate(() => import('./js/more-menu.js').then(m => m.moreButton([{ show: false, label: 'x' }, null]) === null)));

  await page.evaluate(() => { localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge', targets: 'large' })); });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.reload(); await page.waitForSelector('#deck .dk-next');
  for (const id of ['bookings', 'backline', 'people']) {
    await go(page, id);
    await page.locator('#page .more-btn').first().scrollIntoViewIfNeeded(); await sleep(300);
    await openMore(page);
    const fit = await page.evaluate(() => { const m = document.querySelector('.more-menu').getBoundingClientRect(), h = document.querySelector('#page .page-head').getBoundingClientRect(); return { inside: m.left >= 0 && m.right <= innerWidth, wide: document.documentElement.scrollWidth <= innerWidth, head: h.right <= innerWidth }; });
    ok(`320 px, extra-large text: ${id}’s More menu stays on screen, no sideways scroll`, fit.inside && fit.wide && fit.head, JSON.stringify(fit));
    await page.keyboard.press('Escape'); await sleep(100);
  }
  // A real scroll closes it (People is long enough to scroll).
  await page.evaluate(() => scrollTo(0, 0)); await sleep(200);
  await openMore(page);
  await page.mouse.wheel(0, 300); await sleep(300);
  ok('a real scroll closes it', !(await menuOpen(page)));

  ok('no errors in the console', errors.length === 0, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL 94-more-menu crashed — ' + e.message); process.exit(1); });
