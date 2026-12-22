// Releases (item 22 of the thirty; js/releases.js): the way in from Songs → More, the empty sheet, a new release and its jobs
// dated back from its day, ticking, moving a job and the release day, songs, what is late or due in Songs' one line, the
// calendar file, past releases folded, odd stored data, a refused change, the roles, 320 px, and no console errors.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const shots = process.env.SHOTS || '';
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = n => (shots ? page.screenshot({ path: `${shots}/i22-${n}.png` }) : null);
  const rel = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.releases))));
  const role = id => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(350));
  const iso = n => page.evaluate(d => Promise.all([import('./js/util.js'), import('./js/bookings-kit.js')]).then(([u, k]) => k.addDays(u.todayISO(), d)), n);
  const seed = list => page.evaluate(x => import('./js/store.js').then(s => { s.update(d => { d.releases = x; }); }), list).then(() => sleep(250));
  const openIt = async () => { await go(page, 'songs'); await moreTool(page, 'Releases'); await page.waitForSelector('.sheet[aria-label=Releases]'); await sleep(250); };
  const shut = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const jobs = () => topSheet(page).locator('.rl-job strong').allInnerTexts();
  const inSheet = () => page.evaluate(() => !!document.activeElement.closest('.sheet'));
  const today = await iso(0), day60 = await iso(60);

  /* ---------------- empty, then a release ---------------- */
  await go(page, 'songs');
  ok('no release: no line on Songs', !(await page.locator('#sg-releases').count()));
  await openIt();
  ok('an empty sheet: one sentence and one button', (await topSheet(page).locator('.empty').count()) === 1 && (await topSheet(page).locator('.sheet-body button').count()) === 1);
  await shot('empty');
  await page.click('#rl-add'); await sleep(300);
  let f = topSheet(page);
  ok('the form has five fields', (await f.locator('.field').count()) === 5);
  await f.locator('[data-key=title]').fill('Harbour <b>Lights</b>'); await f.locator('button[type=submit]').click(); await sleep(150);
  ok('a release needs a day', !(await rel()).length);
  await f.locator('[data-key=type]').selectOption('ep'); await f.locator('[data-key=actId]').selectOption('s-owls'); await f.locator('[data-key=date]').fill(day60);
  await shot('form');
  await f.locator('button[type=submit]').click(); await sleep(400);
  let r = (await rel())[0];
  const due = t => ((r.tasks.find(j => j.t === t)) || {}).due;
  ok('eight jobs, dated back from the day', r.type === 'ep' && r.actId === 's-owls' && r.tasks.length === 8 && due('Send to your distributor') === await iso(32) && due('Masters finished') === await iso(18) && due('Release-day posts') === day60, JSON.stringify(r.tasks));
  ok('it opens on its jobs, the next due first, five of them', (await page.locator('.sheet[aria-label=Release] h2').nth(1).innerText()) === 'Harbour <b>Lights</b>' && (await jobs()).length === 5 && (await jobs())[0] === 'Masters finished' && (await page.locator('#rl-all-todo').innerText()) === 'Show all (8)');
  ok('it says how long and how far', (await page.locator('.rl-when').innerText()) === '60 days · 0 of 8 done');
  await shot('release');
  await page.click('#rl-all-todo'); await sleep(150);
  ok('Show all', (await jobs()).length === 8 && await inSheet());

  /* ---------------- ticking, moving, adding ---------------- */
  await page.locator('.rl-job input').first().click(); await sleep(250);
  ok('a tick is kept, and the job goes under Done', (await rel())[0].tasks[0].done === true && /Done \(1\)/.test(await page.locator('#rl-fold-done').innerText()) && (await jobs())[0] === 'Artwork finished' && await inSheet());
  await page.click('.rl-job .rl-open'); await sleep(300);
  await topSheet(page).locator('[data-key=due]').fill(await iso(1)); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  ok('a job’s day moves', /Due tomorrow/.test(await page.locator('.rl-job').first().innerText()));
  await page.click('#rl-job-add'); await sleep(300);
  await topSheet(page).locator('[data-key=t]').fill('Film the video'); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  ok('a job of your own, with no date, comes last', (await jobs()).indexOf('Film the video') === 7 && /1 of 9 done/.test(await page.locator('.rl-when').innerText()), (await jobs()).join());
  await page.click('#rl-fold-done'); await sleep(100); await page.locator('details[data-group=done] input').click(); await sleep(250);
  ok('ticked by mistake: it comes back', !(await rel())[0].tasks[0].done);

  /* ---------------- songs ---------------- */
  ok('the songs are folded, and say where they stand', /None picked yet/.test(await page.locator('#rl-fold-songs').innerText()) && !(await page.locator('details[data-group=songs]').evaluate(d => d.open)));
  await page.click('#rl-fold-songs'); await sleep(150);
  const own = await page.evaluate(() => import('./js/store.js').then(s => s.db.songs.filter(x => x.actId === 's-owls').length));
  ok('only the act’s own songs', (await page.locator('details[data-group=songs] input').count()) === own && own > 0);
  await page.locator('details[data-group=songs] input').first().click(); await sleep(250);
  const sid = (await rel())[0].songIds[0];
  ok('one picked: named on the closed line, the fold still open', !!sid && !/None picked/.test(await page.locator('#rl-fold-songs').innerText()) && await page.locator('details[data-group=songs]').evaluate(d => d.open));
  await page.evaluate(id => import('./js/store.js').then(s => s.remove('songs', id)), sid); await sleep(200);
  ok('a deleted song leaves it', !(await rel())[0].songIds.length && /None picked yet/.test(await page.locator('#rl-fold-songs').innerText()));

  /* ---------------- the release day moves ---------------- */
  await page.click('#rl-edit'); await sleep(300);
  await topSheet(page).locator('[data-key=date]').fill(await iso(67)); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  r = (await rel())[0];
  ok('a week later: the open jobs move a week too', r.date === await iso(67) && due('Send to your distributor') === await iso(39) && due('Artwork finished') === await iso(8) && due('Film the video') === '');
  await page.click('#rl-edit'); await sleep(300);
  await topSheet(page).locator('[data-key=date]').fill(await iso(5)); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  r = (await rel())[0];
  ok('brought forward: never into the past', due('Masters finished') === today && due('Release-day posts') === await iso(5));
  await page.click('#rl-edit'); await sleep(300); await topSheet(page).locator('.btn.danger').click(); await sleep(300);
  ok('deleted: its sheet goes too', !(await rel()).length && (await page.locator('.sheet').count()) === 1);
  await page.click('#rl-add'); await sleep(300); f = topSheet(page);
  await f.locator('[data-key=title]').fill('Old one'); await f.locator('[data-key=date]').fill('2024-03-01'); await f.locator('button[type=submit]').click(); await sleep(300);
  ok('one already out gets no jobs', (await rel())[0].tasks.length === 0 && /No jobs yet/.test(await topSheet(page).innerText()));
  await shut();

  /* ---------------- the line, the order, the folds, odd data ---------------- */
  const J = (id, t, d, done = false) => ({ id, t, due: d, done });
  const later = { id: 'r1', title: 'Later Album', type: 'album', actId: 's-owls', date: await iso(90), songIds: [], tasks: [J('a', 'Masters finished', await iso(48))] };
  const next = { id: 'r2', title: 'Next Single', type: 'single', actId: 's-owls', date: await iso(12), songIds: [], tasks: [J('a', 'Send to your distributor', await iso(-2)), J('b', 'Announce it', await iso(3)), J('c', 'Release-day posts', await iso(12)), J('d', 'Artwork finished', await iso(-9), true)] };
  const past = { id: 'r3', title: 'Gone By', type: 'ep', date: await iso(-200), tasks: [J('a', 'Register the songs', await iso(-210))] };
  await seed([later, past]); await go(page, 'songs');
  ok('nothing due, and an old release with a job left: no line', !(await page.locator('#sg-releases').count()));
  await seed([{ ...next, tasks: next.tasks.slice(1) }]);
  ok('due in three days: one line', /^1 release job due by /.test(await page.locator('#sg-releases').innerText()) && (await page.locator('.due-line').count()) === 1);
  await seed([later, past, next, { id: 'r4', title: 7, type: 'zz', actId: {}, date: ['2026-01-01'], songIds: 'x', tasks: [null, 'x', { t: [], due: 5 }, { id: 'q', due: 'soon' }, { id: 'q' }], notes: {} }, { id: 'r5', tasks: 'none' }]);
  ok('late: said in words', /^1 release job late/.test(await page.locator('#sg-releases').innerText()));
  await shot('songs');
  await page.click('#sg-releases'); await page.waitForSelector('.sheet[aria-label=Releases]'); await sleep(250);
  const text = await topSheet(page).innerText();
  ok('what to do next first, the late job in words', (await page.$$eval('.sheet [data-group]', e => e.map(x => x.dataset.group).join())) === 'due,coming,past' && /1 job late/.test(text) && /Late: was due .* · Next Single/.test(text));
  ok('the next release on top, with its days and jobs', (await page.locator('[data-group=coming] .rl-open strong').allInnerTexts()).slice(0, 2).join() === 'Next Single,Later Album' && /The Night Owls · .*\n12 days · 1 of 4 done/.test(await page.locator('#rl-r2').innerText()));
  ok('odd stored data still reads as a release', (await page.locator('[data-group=coming] .rl-open strong').allInnerTexts()).slice(2).join() === 'Untitled release,Untitled release');
  ok('past ones folded, with a count', !(await page.locator('details[data-group=past]').evaluate(d => d.open)) && /Out already \(1\)/.test(await page.locator('#rl-fold-past').innerText()));
  ok('one filled button', (await page.locator('.sheet .btn.primary').count()) === 1);
  await shot('list');
  if (shots) { await page.evaluate(() => { document.documentElement.dataset.scheme = 'dark'; }); await shot('list-dark'); await page.click('#rl-r2'); await sleep(350); await shot('release-dark'); await page.keyboard.press('Escape'); await sleep(250); await page.evaluate(() => { delete document.documentElement.dataset.scheme; }); }
  await page.click('#rl-r4'); await sleep(300);
  ok('…and opens, its jobs tickable one by one', (await jobs()).length === 3);
  await topSheet(page).locator('.rl-job input').first().click(); await sleep(250);
  ok('…', (await rel()).find(x => x.id === 'r4').tasks.filter(j => j.done).length === 1);
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- a refused change, the calendar file ---------------- */
  await page.evaluate(() => { const tick = document.querySelector('#rl-tick-r2-a'); return import('./js/store.js').then(s => { window.__up = s.setGate; s.setGate(() => false); tick.click(); s.setGate(null); }); }); await sleep(200);
  ok('a change that is refused leaves the box as it was', !(await page.locator('#rl-tick-r2-a').isChecked()) && !(await rel()).find(x => x.id === 'r2').tasks[0].done);
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Export dates', '.sheet')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  ok('the calendar file: jobs to come and release days, all day, nothing late or done', /\.ics$/.test(dl.suggestedFilename()) && (ics.match(/BEGIN:VEVENT/g) || []).length === 5 && ics.includes('SUMMARY:Announce it: Next Single') && ics.includes('DTSTART;VALUE=DATE:' + next.date.replace(/-/g, '')) && !/distributor|Artwork/.test(ics), ics);
  await page.click('#rl-tick-r2-a'); await sleep(250);
  ok('ticked from the list: gone, the focus on the next', (await page.locator('[data-group=due] .rl-job').count()) === 1 && (await page.evaluate(() => document.activeElement.id)) === 'rl-tick-r2-b');
  await shut();
  ok('the line follows', /^1 release job due by /.test(await page.locator('#sg-releases').innerText()));

  /* ---------------- roles, small and large ---------------- */
  for (const x of ['band', 'solo', 'producer']) { await role(x); await go(page, 'songs'); ok(`${x}: Releases under More, and the line`, (await moreNames(page)).includes('Releases') && (await page.locator('#sg-releases').count()) === 1); }
  for (const x of ['scout', 'audiophile']) { await role(x); await go(page, 'songs'); ok(`${x}: neither`, !(await moreNames(page)).includes('Releases') && !(await page.locator('#sg-releases').count())); }
  await role('all');
  await seed([{ ...next, title: 'A Title That Goes On Rather Longer Than Anyone Would Print On A Sleeve' }, later]);
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await go(page, 'songs'); await page.click('#sg-releases'); await sleep(300);
  const fits = () => page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-body')].pop(); return document.documentElement.scrollWidth <= innerWidth + 1 && b.scrollWidth <= b.clientWidth + 1; });
  ok('320 px, extra-large text: the list fits', await fits()); await shot('small-list');
  await page.click('#rl-r2'); await sleep(300); ok('…and one release', await fits()); await shot('small-release');
  await page.click('#rl-edit'); await sleep(300); ok('…and its form', await fits());
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
