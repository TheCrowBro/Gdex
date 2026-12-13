// Feedback and What's new (the owner's list, 27 November 2026, items 2 and 4). Settings starts with a card of its own,
// apart from the sections: "Report a problem or send feedback…" opens a small sheet (a problem, an idea or something
// else, and a box to write in) whose button writes an email to support@crowmade.app in the person's own email app, with
// the app's details (version and build, role, where it runs, browser, screen, language) and never a record; Tourbook
// sends nothing itself, and when no email app opens, "Couldn’t open your email app?" offers Copy and the address.
// What's new (js/whats-new.js) shows the release notes (js/release-notes.js NOTES) once after an update on a device that
// used Tourbook before, never on a first run and never over a sheet, a card or a start; Settings' What's new shows them
// whenever someone wants them. The checks follow NOTES, so a new entry never breaks them.
const { chromium } = require('playwright');
const { open, ok, sleep, go, BASE, licenceLeg } = require('../helpers.cjs');
const path = require('path');
const { pathToFileURL } = require('url');

const KEY = 'tourbook-seen-release';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const { NOTES } = await import(pathToFileURL(path.join(process.env.TOURBOOK_ROOT || '.', 'js', 'release-notes.js')).href);
  const LATEST = String(NOTES[0].id);
  const SHOWN = NOTES.slice(0, 3).flatMap(n => n.bullets);

  /* ------------------------------ the notes themselves ------------------------------ */
  ok('NOTES: newest first, each id one more than the next, dated, with bullets', NOTES.length > 0 && NOTES.every((n, i) => Number.isInteger(n.id) && /^\d{4}-\d{2}-\d{2}$/.test(n.date) && Array.isArray(n.bullets) && n.bullets.length > 0 && (i === 0 || NOTES[i - 1].id === n.id + 1)));
  ok('…every bullet and more item is one plain sentence or two, ending in a full stop', NOTES.every(n => [...n.bullets, ...(n.more || [])].every(b => typeof b === 'string' && /^[A-Z“"]/.test(b) && /[.!?]$/.test(b) && !/\s{2}|\s[,.]/.test(b))));
  ok('…bullets stay short (long items go under more)', NOTES.every(n => n.bullets.every(b => b.length <= 140)));
  const one = NOTES.find(n => n.id === 1);
  ok('entry 1 is dated 3 December 2026 and covers the start, the typed names and the backup days', !!one && one.date === '2026-12-03' && /start/i.test(one.bullets.join(' ')) && /Add to your lists\?/.test([...one.bullets, ...one.more].join(' ')) && /backup/i.test([...one.bullets, ...one.more].join(' ')));

  /* ------------------------------ Settings: the card ------------------------------ */
  {
    const { browser, page, errors } = await open({ sample: true, tab: 'settings', permissions: ['clipboard-read', 'clipboard-write'] });
    await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.profile = { ...d.profile, name: 'Rae Quill', email: 'rae@example.com', phone: '+1 555 0199' }; })));
    await sleep(300);
    const first = await page.evaluate(() => { const head = document.querySelector('#page .page-head'); const n = head && head.nextElementSibling; return n ? { id: n.id, inSection: !!n.closest('details'), list: !!n.nextElementSibling && n.nextElementSibling.matches('.se-list') } : null; });
    ok('Settings starts with the feedback card, right under its heading, before the sections and outside them', !!first && first.id === 'se-fb' && !first.inSection && first.list, JSON.stringify(first));
    ok('…its primary button says Report a problem or send feedback…', (await page.locator('#se-fb #se-feedback.btn.primary').textContent()).includes('Report a problem or send feedback…'));
    ok('…and it has a What’s new button', (await page.locator('#se-fb #se-whats-new').count()) === 1);
    const steps = await page.evaluate(() => import('./js/pages/settings.js').then(m => m.settings.tutorial().map(s => ({ title: s.title, target: s.target[0] }))));
    ok('Settings’ walkthrough has a step on the card, second, after Settings itself', steps[1] && steps[1].target === '#se-fb', JSON.stringify(steps.slice(0, 3)));

    // The sheet
    await page.click('#se-feedback');
    const fb = page.locator('.sheet[aria-label="Report a problem or send feedback"]');
    await fb.waitFor({ timeout: 4000 });
    ok('the feedback sheet opens with A problem, An idea and Something else, a problem picked', (await fb.locator('input[name=fb-kind]').evaluateAll(xs => xs.map(x => x.value + (x.checked ? '*' : '')).join())) === 'problem*,idea,other');
    ok('…and a box to write in, with a label', (await fb.locator('textarea#fb-text').count()) === 1 && (await fb.locator('label[for=fb-text]').count()) === 1);
    ok('…the feedback sheet has its own walkthrough', await page.evaluate(() => import('./js/tour.js').then(t => (t.sheetSteps('Report a problem or send feedback') || []).length >= 2)));
    await fb.locator('textarea#fb-text').fill('The calendar jumped & the "Week" view went blank.');
    await fb.locator('input[name=fb-kind][value=idea]').check();
    const href = await fb.locator('a#fb-send').getAttribute('href');
    const u = new URL(href);
    const body = u.searchParams.get('body') || '', subject = u.searchParams.get('subject') || '';
    ok('the email goes to support@crowmade.app', u.protocol === 'mailto:' && u.pathname === 'support@crowmade.app', href.slice(0, 60));
    ok('…its subject names Tourbook, the version and the kind', /^Tourbook \d+\.\d+\.\d+: an idea$/.test(subject), subject);
    ok('…its body starts with what was written, as written', body.startsWith('The calendar jumped & the "Week" view went blank.'), body.slice(0, 80));
    const v = await page.evaluate(() => import('./js/version.js').then(m => ({ VERSION: m.VERSION, BUILD: m.BUILD })));
    const ua = await page.evaluate(() => navigator.userAgent), lang = await page.evaluate(() => navigator.language);
    ok('…with the details: version and build, role, where it runs, browser, screen and language', body.includes(`Tourbook ${v.VERSION}`) && body.includes(`build ${v.BUILD}`) && /\nRole: Jack of Trades\n/.test(body) && /\nRunning as: the website, in a browser\n/.test(body) && body.includes(`Browser: ${ua}`) && /\nScreen: 420 × 900 window/.test(body) && body.includes(`Language: ${lang}`), body.slice(-600));
    const records = ['Rae Quill', 'rae@example.com', '555 0199', 'The Night Owls', 'Maya Brooks', 'Lantern Live', 'Sample Sound'];
    ok('…and nothing from the records or the person’s details', records.every(r => !body.includes(r) && !subject.includes(r)), records.filter(r => body.includes(r)).join());
    ok('…the sheet shows the same details', (await fb.locator('.fb-details').textContent()).includes(`Browser: ${ua}`));
    await fb.locator('input[name=fb-kind][value=other]').check();
    ok('Something else: the subject says feedback', new URL(await fb.locator('a#fb-send').getAttribute('href')).searchParams.get('subject').endsWith(': feedback'));
    await fb.locator('input[name=fb-kind][value=problem]').check();
    ok('A problem: the subject says a problem', new URL(await fb.locator('a#fb-send').getAttribute('href')).searchParams.get('subject').endsWith(': a problem'));

    // No email app: the tap goes nowhere (the browser has no handler; the test keeps the browser from trying)
    await page.evaluate(() => document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="mailto:"]'); if (a) e.preventDefault(); }, true));
    ok('no help before the button is tapped', (await fb.locator('.fb-fallback').count()) === 0);
    await fb.locator('a#fb-send').click();
    await fb.locator('.fb-fallback').waitFor({ timeout: 5000 });
    const fall = await fb.locator('.fb-fallback').textContent();
    ok('no email app opened: “Couldn’t open your email app?” with the address', fall.includes('Couldn’t open your email app?') && fall.includes('support@crowmade.app'), fall);
    await fb.locator('.fb-fallback #fb-copy').click(); await sleep(300);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    ok('…Copy puts the address, the message and the details on the clipboard', clip.startsWith('To: support@crowmade.app') && clip.includes('The calendar jumped') && clip.includes(`Browser: ${ua}`) && !clip.includes('Rae Quill'), clip.slice(0, 120));
    await page.keyboard.press('Escape'); await sleep(200);
    ok('Escape closes the sheet, and the focus goes back to the button', (await fb.count()) === 0 && (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'se-feedback');

    // Settings' What's new shows every entry, seen or not
    await page.click('#se-whats-new');
    const wn = page.locator('.sheet[aria-label="What’s new"]');
    await wn.waitFor({ timeout: 4000 });
    ok('Settings’ What’s new shows every entry’s bullets, newest first', same(await wn.locator('.wn-list > li').allTextContents(), NOTES.flatMap(n => n.bullets)));
    await wn.locator('#wn-close').click(); await sleep(200);
    ok('…Close closes it and the device has seen the latest', (await wn.count()) === 0 && (await page.evaluate(k => localStorage.getItem(k), KEY)) === LATEST);
    ok('no errors in the console (Settings)', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  /* ------------------------------ What's new as Tourbook opens ------------------------------ */
  const browser = await chromium.launch();
  // A device: tour done or not, a role or not, a seen key or none, and anything else to seed (only when the page is new).
  const device = async (seed, { viewport = { width: 420, height: 900 } } = {}) => {
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block' });
    await ctx.addInitScript(s => { try { if (sessionStorage.getItem('t-seeded')) return; sessionStorage.setItem('t-seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, seed);
    await licenceLeg(ctx);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /Content Security Policy|Refused to/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE); await page.waitForSelector('#deck .dk-next');
    return { ctx, page, errors };
  };
  const USED = { 'tourbook-tour': 'done', 'tourbook-role-nudged': '1', 'tourbook-ask-seen': 'off', 'tourbook-role': 'band' };
  const card = page => page.locator('.sheet[aria-label="What’s new"]');
  const seen = page => page.evaluate(k => localStorage.getItem(k), KEY);

  {
    // A device that used Tourbook before the notes existed: every entry is new to it (at most the 3 latest).
    const { ctx, page, errors } = await device(USED);
    await card(page).waitFor({ timeout: 6000 });
    ok('after the update, a device that used Tourbook before sees What’s new once', (await card(page).count()) === 1);
    ok('…listing the unseen entries’ bullets, newest first (at most the 3 latest entries)', same(await card(page).locator('.wn-list > li').allTextContents(), SHOWN), JSON.stringify(await card(page).locator('.wn-list > li').allTextContents()));
    const more = NOTES.slice(0, 3).flatMap(n => n.more || []);
    const folds = card(page).locator('details.wn-more');
    ok('…the longer items are folded under “and more”, closed', (await folds.count()) === NOTES.slice(0, 3).filter(n => (n.more || []).length).length && (await folds.evaluateAll(ds => ds.every(d => !d.open && d.querySelector('summary').textContent.trim() === 'and more'))));
    if (await folds.count()) { await folds.first().locator('summary').click(); await sleep(150); }
    ok('…and open to show them', same(await card(page).locator('details.wn-more li').allTextContents(), more) && (await folds.count() === 0 || (await folds.first().locator('li').first().isVisible())));
    const close = await card(page).locator('#wn-close').boundingBox();
    ok('…one big Close button, as wide as the card', !!close && close.height >= 44 && close.width >= 300, JSON.stringify(close));
    ok('…and ✕', (await card(page).locator('.sheet-head button[aria-label=Close]').count()) === 1);
    await card(page).locator('#wn-close').click(); await sleep(200);
    ok('Close: gone, and the device has seen the latest entry', (await card(page).count()) === 0 && (await seen(page)) === LATEST, await seen(page));
    await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(2500);
    ok('…opened again: no What’s new', (await card(page).count()) === 0);
    ok('no errors in the console (after an update)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // A device that saw an earlier entry: only the newer ones. With only one entry there is no earlier one: it has seen all.
    const prev = String(NOTES[0].id - 1);
    const { ctx, page, errors } = await device({ ...USED, [KEY]: prev });
    if (NOTES.length > 1) {
      await card(page).waitFor({ timeout: 6000 });
      ok('a device that saw entry ' + prev + ' sees only what came after it', same(await card(page).locator('.wn-list > li').allTextContents(), NOTES.filter(n => n.id > Number(prev)).slice(0, 3).flatMap(n => n.bullets)));
    } else {
      await sleep(2500);
      ok('a device that saw entry 0 sees entry 1 (the only one)', (await card(page).count()) === 1 && same(await card(page).locator('.wn-list > li').allTextContents(), NOTES[0].bullets));
    }
    await page.keyboard.press('Escape'); await sleep(200);
    ok('Escape closes it, and the device has seen the latest', (await card(page).count()) === 0 && (await seen(page)) === LATEST);
    await ctx.close();
    const again = await device({ ...USED, [KEY]: LATEST });
    await sleep(2500);
    ok('a device that has seen the latest: nothing opens', (await card(again.page).count()) === 0);
    ok('no errors in the console (seen before)', errors.length === 0 && again.errors.length === 0, [...errors, ...again.errors].join(' | '));
    await again.ctx.close();
  }
  {
    // ✕ closes it too.
    const { ctx, page } = await device(USED);
    await card(page).waitFor({ timeout: 6000 });
    await card(page).locator('.sheet-head button[aria-label=Close]').click(); await sleep(200);
    ok('✕ closes What’s new, seen', (await card(page).count()) === 0 && (await seen(page)) === LATEST);
    await ctx.close();
  }
  {
    // Never over a sheet: one opened as Tourbook opens keeps it waiting until it closes.
    const { ctx, page, errors } = await device(USED);
    await page.evaluate(() => import('./js/util.js').then(u => { u.sheet('A sheet already up', u.h('p', null, 'Something else first.')); }));
    await sleep(3000);
    ok('a sheet already up: What’s new waits', (await card(page).count()) === 0 && (await page.locator('.sheet[aria-label="A sheet already up"]').count()) === 1);
    await page.keyboard.press('Escape');
    await card(page).waitFor({ timeout: 6000 });
    ok('…and comes once the sheet has closed', (await card(page).count()) === 1 && (await page.locator('.sheet').count()) === 1);
    ok('no errors in the console (a sheet first)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // Never over a walkthrough card: taken as Tourbook opens, What's new waits for it to end.
    const { ctx, page } = await device(USED);
    await page.evaluate(() => import('./js/tour.js').then(t => t.startTour()));
    await sleep(3000);
    ok('a walkthrough on screen: What’s new waits', (await card(page).count()) === 0 && (await page.locator('.tour').count()) > 0);
    await page.keyboard.press('Escape'); await sleep(200);
    if (await page.locator('.tour').count()) { await page.locator('.tour-actions button', { hasText: 'Skip' }).first().click().catch(() => {}); }
    await card(page).waitFor({ timeout: 6000 });
    ok('…and comes once it has ended', (await card(page).count()) === 1 && (await page.locator('.tour').count()) === 0);
    await ctx.close();
  }
  {
    // A first run: never. The role question, then the start (its key set as the role is picked), then the tour.
    const { ctx, page, errors } = await device({});
    await page.locator('.sheet').first().waitFor({ timeout: 5000 });
    ok('a first run: the device counts as having seen the latest at once', (await seen(page)) === LATEST);
    ok('…and What’s new is not over “Who’s using Tourbook?”', (await card(page).count()) === 0);
    await page.keyboard.press('Escape'); await sleep(2500);
    if (await page.locator('.tour').count()) { await page.locator('.tour-actions button', { hasText: 'Skip' }).first().click().catch(() => {}); }
    await sleep(2500);
    ok('…nor after the question and the tour', (await card(page).count()) === 0);
    ok('no errors in the console (first run)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // A start under way (js/start.js) comes back on every open: never under it, and the device counts as new.
    const { ctx, page, errors } = await device({ 'tourbook-role': 'audiophile', 'tourbook-role-nudged': '1', 'tourbook-ask-seen': 'off', 'tourbook-start': JSON.stringify({ role: 'audiophile', made: [] }) });
    await page.locator('.tour-card').waitFor({ timeout: 6000 });
    await sleep(2500);
    ok('a start under way: no What’s new over its card, and the latest counts as seen', (await card(page).count()) === 0 && (await page.locator('.tour-card').count()) === 1 && (await seen(page)) === LATEST);
    ok('no errors in the console (a start)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // Erase this device removes the key; the reload after it is a first run.
    const { ctx, page, errors } = await device({ ...USED, [KEY]: LATEST });
    ok('the key is kept on the device, not in the database', (await seen(page)) === LATEST && !(await page.evaluate(k => JSON.stringify(JSON.parse(localStorage.getItem('tourbook-db-v1') || '{}')).includes(k), KEY)));
    await page.evaluate(() => import('./js/store.js').then(s => s.eraseAll()));
    ok('Erase this device removes tourbook-seen-release', (await seen(page)) === null);
    ok('no errors in the console (Erase)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // 320 px wide with Extra large text: no sideways scroll on the card or the sheet.
    const { ctx, page, errors } = await device({ ...USED, 'tourbook-prefs': JSON.stringify({ text: 'xlarge' }) }, { viewport: { width: 320, height: 640 } });
    await card(page).waitFor({ timeout: 6000 });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.sheet *')].every(el => el.getBoundingClientRect().right <= innerWidth + 1));
    ok('320 px, Extra large text: What’s new fits', await wide());
    await page.keyboard.press('Escape'); await sleep(200);
    await page.evaluate(() => window.logiGo('settings')); await sleep(500);
    ok('…the feedback card fits', await page.evaluate(() => { const r = document.getElementById('se-fb').getBoundingClientRect(); return r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }));
    await page.click('#se-feedback');
    await page.locator('.sheet[aria-label="Report a problem or send feedback"]').waitFor();
    ok('…and so does the feedback sheet', await wide());
    ok('no errors in the console (320 px)', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.log('FAIL 72-feedback-notes crashed — ' + e.message); process.exit(1); });
