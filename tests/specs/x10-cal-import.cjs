// Import a calendar (js/cal-import.js; docs/developers.md, The thirty): the way in, reading .ics files (folded lines,
// escapes, whole days, UTC, time zones, durations, repeats, moved and cancelled ones), the review list, one write with
// Undo, no doubles (the same file again, Tourbook's own file here and on another device), junk files, roles, 320 px.
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '';
const iso = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const c = d => d.replace(/-/g, '');
const cal = (...ev) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN', ...ev.map(e => ['BEGIN:VEVENT', ...e, 'END:VEVENT'].join('\r\n')), 'END:VCALENDAR', ''].join('\r\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i10-${n}.png` }); };
  const parse = (text, today) => page.evaluate(([t, d]) => import('./js/cal-import.js').then(m => m.parseIcs(t, d)), [text, today]);
  const books = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.bookings))));
  const role = id => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id).then(() => sleep(300));
  const closeAll = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await sleep(150); } };
  const openIt = async () => { await go(page, 'bookings'); await moreTool(page, 'Import a calendar'); await page.waitForSelector('.sheet .ci'); await sleep(200); };
  const give = async (text, name = 'my.ics') => { await page.setInputFiles('#ci-file', { name, mimeType: 'text/calendar', buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) }); await sleep(350); };
  const rows = (sel = '.ci > .ci-list') => page.$$eval(sel + ' .ci-row', els => els.map(e => ({ name: e.querySelector('strong').textContent, text: e.querySelector('.ci-text').textContent, on: e.querySelector('.ci-tick').checked, kind: (e.querySelector('.ci-kind') || {}).value })));
  const addText = () => page.locator('#ci-add').innerText();

  /* ---------------- the way in, and the first look ---------------- */
  for (const r of ['scout', 'audiophile', 'all']) { await role(r); await go(page, 'bookings'); ok(`${r}: under the calendar’s More`, (await moreNames(page)).includes('Import a calendar')); }
  await openIt();
  ok('first: one sentence, one filled button, and three closed lines on where to get the file', (await page.locator('.ci .btn').count()) === 1 && (await page.locator('.ci .btn.primary').innerText()) === 'Choose a calendar file' && (await page.locator('.ci-how details').count()) === 3 && (await page.locator('.ci-how details[open]').count()) === 0);
  await shot('start');
  for (const [name, buf, re] of [['junk', 'hello there', /not a calendar file/], ['zip', Buffer.from([0x50, 0x4b, 3, 4, 0, 0]), /\.zip\. Open it first/], ['no dates', cal(), /no dates in that file/], ['5 MB', Buffer.alloc(5 * 1024 * 1024 + 1, 65), /bigger than 5 MB/], ['only cancelled', cal(['UID:x', `DTSTART;VALUE=DATE:${c(iso(3))}`, 'SUMMARY:Gig', 'STATUS:CANCELLED']), /no dates in that file/], ['empty', '', /not a calendar file/]]) {
    await give(buf); const t = (await page.locator('.ci [role=alert]').count()) ? await page.locator('.ci [role=alert]').innerText() : '';
    ok(`${name}: a kind sentence, and the button to try again`, re.test(t) && (await page.locator('#ci-pick').count()) === 1, t);
  }
  await shot('error');

  /* ---------------- reading ---------------- */
  const T0 = '2027-01-04'; // a Monday
  let e = await parse(cal(
    ['UID:a', 'DTSTART:20270108T200000', 'DTEND:20270109T003000', 'SUMMARY:Gig: Fire\\, Water \\; Air \\\\ and a very lo', ' ng name', 'LOCATION:The Lantern Rooms\\n12 Canal St', 'BEGIN:VALARM', 'UID:alarm', 'DESCRIPTION:no', 'SUMMARY:no', 'END:VALARM'],
    ['UID:b', 'DTSTART;VALUE=DATE:20270110', 'DTEND;VALUE=DATE:20270113', 'SUMMARY:Festival'],
    ['UID:c', 'DTSTART;TZID="Europe/Berlin":20270115T190000', 'DURATION:PT2H30M', 'SUMMARY:Berlin'],
    ['UID:d', 'DTSTART:20270116T120000Z', 'SUMMARY:UTC'],
    ['UID:e', 'DTSTART:20271399T120000Z', 'SUMMARY:No such day'], ['UID:f', 'SUMMARY:No start'],
    ['UID:g', 'DTSTART:20270120T000000', 'DTEND:20270121T000000', 'SUMMARY:Midnight to midnight'],
    ['UID:h', 'DTSTART;TZID=Eastern Standard Time:20270122T200000', 'SUMMARY:Outlook zone', 'STATUS:TENTATIVE'],
    ['UID:a', 'SEQUENCE:2', 'DTSTART:20270109T210000', 'SUMMARY:Moved gig'],
    ['UID:z', 'DTSTART:20270123T200000', 'SUMMARY:Canceled: Old gig']), T0);
  const by = id => e.find(x => x.uid === id) || {};
  ok('two versions of an event: the later one', by('a').title === 'Moved gig' && by('a').date === '2027-01-09' && e.length === 6, JSON.stringify(e.map(x => [x.uid, x.title])));
  ok('whole days: the last day is the day before the end', by('b').date === '2027-01-10' && by('b').endDate === '2027-01-12' && by('b').time === '');
  ok('a time zone keeps the clock time of the place; a duration gives the end', by('c').time === '19:00' && by('c').endTime === '21:30' && by('c').tz === 'Europe/Berlin', JSON.stringify(by('c')));
  const utc = await page.evaluate(() => { const d = new Date(Date.UTC(2027, 0, 16, 12)); return `${String(d.getHours()).padStart(2, '0')}:00`; });
  ok('UTC becomes this device’s time', by('d').time === utc, by('d').time);
  ok('midnight to midnight is a whole day; a zone the browser does not know is no trouble; tentative is a hold', by('g').time === '' && by('g').endDate === '2027-01-20' && by('h').time === '20:00' && by('h').status === 'hold');
  e = await parse(cal(['UID:a', 'DTSTART:20270108T200000', 'DTEND:20270109T003000', 'SUMMARY:Gig: Fire\\, Water \\; Air \\\\ and a very lo', ' ng name', 'LOCATION:The Lantern Rooms\\n12 Canal St', 'BEGIN:VALARM', 'SUMMARY:no', 'END:VALARM']).replace(/\r\n/g, '\n'), T0);
  ok('folded lines, escapes, an alarm inside, plain line ends', e[0].title === 'Gig: Fire, Water ; Air \\ and a very long name' && e[0].place === 'The Lantern Rooms\n12 Canal St' && e[0].endDate === '2027-01-08' && e[0].endTime === '00:30', JSON.stringify(e[0]));
  const rule = async (r, start = '20270104T190000', ...more) => (await parse(cal(['UID:r', `DTSTART:${start}`, `RRULE:${r}`, 'SUMMARY:R', ...more]), T0))[0];
  let r = await rule('FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4'); ok('weekly on two days, four times', same(r.dates, ['2027-01-05', '2027-01-07', '2027-01-12', '2027-01-14']) && r.repeat === 'run', r.dates.join());
  r = await rule('FREQ=WEEKLY;INTERVAL=2;UNTIL=20270201T235959'); ok('every two weeks, until a day', same(r.dates, ['2027-01-04', '2027-01-18', '2027-02-01']), r.dates.join());
  r = await rule('FREQ=WEEKLY', '19900101T190000'); ok('weekly since 1990: from today, twelve months at most', r.dates[0] === T0 && r.dates.length === 53 && r.dates[52] === '2028-01-03', `${r.dates.length} ${r.dates[0]}`);
  r = await rule('FREQ=WEEKLY;COUNT=3', '20261221T190000'); ok('a count is counted from its start', same(r.dates, ['2027-01-04']), r.dates.join());
  r = await rule('FREQ=MONTHLY;COUNT=3', '20270131T190000'); ok('monthly on the 31st skips the short months', same(r.dates, ['2027-01-31', '2027-03-31', '2027-05-31']), r.dates.join());
  r = await rule('FREQ=MONTHLY;BYDAY=-1FR;COUNT=2', '20270129T190000'); ok('the last Friday', same(r.dates, ['2027-01-29', '2027-02-26']), r.dates.join());
  r = await rule('FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2;COUNT=2', '20270112T190000'); ok('the second Tuesday, as Outlook writes it', same(r.dates, ['2027-01-12', '2027-02-09']), r.dates.join());
  r = await rule('FREQ=WEEKLY;COUNT=3', '20270104T190000', 'EXDATE:20270111T190000'); ok('a day taken out of a run', same(r.dates, ['2027-01-04', '2027-01-18']), r.dates.join());
  r = await rule('FREQ=DAILY;COUNT=5'); ok('daily: only the first, and it is marked so', same(r.dates, ['2027-01-04']) && r.repeat === 'first');
  r = await rule('FREQ=WEEKLY;INTERVAL=0;BYDAY=XX'); ok('a rule it cannot read: only the first', same(r.dates, ['2027-01-04']) && r.repeat === 'first');
  e = await parse(cal(['UID:r', 'DTSTART:20270104T190000', 'RRULE:FREQ=WEEKLY;COUNT=3', 'SUMMARY:R'], ['UID:r', 'RECURRENCE-ID:20270111T190000', 'DTSTART:20270112T200000', 'SUMMARY:R moved'], ['UID:r', 'RECURRENCE-ID:20270118T190000', 'DTSTART:20270118T190000', 'SUMMARY:R', 'STATUS:CANCELLED']), T0);
  ok('one of a run moved, another called off', e.length === 2 && same(e[0].dates, ['2027-01-04']) && e[1].date === '2027-01-12' && e[1].title === 'R moved', JSON.stringify(e.map(x => x.dates)));
  ok('odd input never throws', await page.evaluate(() => import('./js/cal-import.js').then(m => m.parseIcs(null) === null && m.parseIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART\n:::\nRRULE:;;=\nDTSTART:20270101\nRRULE:FREQ=MONTHLY;BYMONTHDAY=99\nEXDATE:zz\nDURATION:P').length === 1)));
  ok('5 MB of repeats is read in good time', await page.evaluate(() => import('./js/cal-import.js').then(m => { const t = 'BEGIN:VCALENDAR\n' + Array.from({ length: 20000 }, (_, i) => `BEGIN:VEVENT\nUID:${i}\nDTSTART:19900101T190000\nRRULE:FREQ=WEEKLY;UNTIL=19950101\nSUMMARY:x\nEND:VEVENT\n`).join('') + 'END:VCALENDAR', a = performance.now(); m.parseIcs(t); return performance.now() - a < 8000; })));

  /* ---------------- the review list ---------------- */
  const FILE = cal(
    ['UID:g1', `DTSTART:${c(iso(20))}T193000`, `DTEND:${c(iso(20))}T233000`, 'SUMMARY:The Night Owls live at the Lantern', 'LOCATION:the lantern rooms\\, 12 Canal St', 'DESCRIPTION:Fee 900 cash'],
    ['UID:s1', `DTSTART;TZID=America/New_York:${c(iso(22))}T100000`, `DTEND;TZID=America/New_York:${c(iso(22))}T180000`, 'SUMMARY:Vocal overdubs', 'LOCATION:Blue Door\\, 4 High St\\, Leeds'],
    ['UID:r1', `DTSTART:${c(iso(-30))}T190000`, `DTEND:${c(iso(-30))}T220000`, 'RRULE:FREQ=WEEKLY', 'SUMMARY:Band practice'],
    ['UID:o1', `DTSTART;VALUE=DATE:${c(iso(25))}`, `DTEND;VALUE=DATE:${c(iso(28))}`, 'SUMMARY:Dentist <b>x</b>', 'LOCATION:https://example.com/room'],
    ['UID:y1', `DTSTART;VALUE=DATE:${c(iso(30))}`, 'RRULE:FREQ=YEARLY', 'SUMMARY:Birthday'],
    ['UID:n1', `DTSTART:${c(iso(41))}T003000`, `DTEND:${c(iso(41))}T013000`, 'SUMMARY:Late DJ set'],
    ['UID:p1', `DTSTART:${c(iso(-9))}T200000`, 'SUMMARY:Old gig'], ['UID:p2', `DTSTART:${c(iso(-40))}T200000`, 'SUMMARY:Older gig']);
  const before = await books();
  await give(FILE); let l = await rows();
  ok('upcoming ones, ticked, soonest first; a run is one row', l.length === 6 && l.every(x => x.on) && l[0].name === 'Band practice' && /Repeats: 5[23] dates/.test(l[0].text), JSON.stringify(l));
  const runs = Number(/(\d+) dates/.exec(l[0].text)[1]), kinds = Object.fromEntries(l.map(x => [x.name, x.kind]));
  ok('the kinds it guesses', same([kinds['The Night Owls live at the Lantern'], kinds['Vocal overdubs'], kinds['Band practice'], kinds['Dentist <b>x</b>'], kinds['Late DJ set']], ['show', 'session', 'rehearsal', 'other', 'show']), JSON.stringify(kinds));
  ok('the answer first, and the button counts every date', (await page.locator('.ci-answer').innerText()) === `${5 + runs} new dates coming up` && (await addText()) === `Add ${5 + runs} bookings`, await addText());
  ok('a time zone that is not this one is named; a yearly one says only this date', /10:00 \(New York time\)/.test(l[2].text) && /only this date is added/.test(l.find(x => x.name === 'Birthday').text), l[2].text);
  ok('a set after midnight is on the night before', l[5].text.includes(await page.evaluate(d => import('./js/util.js').then(u => u.fmtShort(d).split(',').pop().trim()), iso(40))), l[5].text);
  ok('past ones folded, unticked, with a count', !(await page.locator('#ci-past').evaluate(d => d.open)) && (await page.locator('#ci-past .tag').innerText()) === '2' && (await page.locator('.ci-list').count()) === 1);
  ok('the focus is on the answer; one filled button', await page.evaluate(() => document.activeElement.classList.contains('ci-answer')) && (await page.locator('.ci .btn.primary').count()) === 1);
  await shot('review');
  await page.click('#ci-past summary'); await sleep(200);
  ok('open, the past ones are unticked, newest first', same((await rows('#ci-past')).map(x => [x.name, x.on]), [['Old gig', false], ['Older gig', false]]));
  await page.locator('#ci-past .ci-tick').first().check(); ok('a past one can be ticked', (await addText()) === `Add ${6 + runs} bookings`);
  await page.locator('.ci-row', { hasText: 'Dentist' }).locator('.ci-label').click(); await page.locator('.ci-row', { hasText: 'Birthday' }).locator('.ci-tick').uncheck();
  await page.locator('.ci-row', { hasText: 'Vocal overdubs' }).locator('select').focus(); await page.locator('.ci-row', { hasText: 'Vocal overdubs' }).locator('select').selectOption('show');
  ok('changing a kind keeps the ticks, the open fold and the focus', (await addText()) === `Add ${4 + runs} bookings` && await page.evaluate(() => document.activeElement.classList.contains('ci-kind')) && await page.locator('#ci-past').evaluate(d => d.open));
  await page.locator('.ci-row', { hasText: 'Vocal overdubs' }).locator('select').selectOption('session');
  await page.locator('.ci-head .ci-toggle').click(); ok('Untick all, then Tick all', (await rows()).every(x => !x.on) && (await addText()) === 'Add 1 booking' && (await page.locator('.ci-head .ci-toggle').innerText()) === 'Tick all');
  await page.locator('#ci-past .ci-toggle').click(); ok('nothing ticked: the button waits', await page.locator('#ci-add').isDisabled());
  await page.locator('.ci-head .ci-toggle').click();

  /* ---------------- adding, and Undo ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => { window.__n = 0; s.afterWrite(() => { window.__n++; }); }));
  await page.click('#ci-add'); await sleep(300);
  let b = await books(); const added = b.filter(x => !before.some(y => y.id === x.id)), one = u => added.find(x => x.importUid === u) || {};
  ok('added in one write, and the sheet closes', added.length === 5 + runs && (await page.evaluate(() => window.__n)) === 1 && (await page.locator('.sheet').count()) === 0, String(added.length));
  const g = one('g1'), s1 = one('s1'), late = one('n1');
  ok('the show: the saved venue by name, its times, confirmed, nothing of its description', g.kind === 'show' && g.venueId === 's-lantern' && g.date === iso(20) && g.doors === '19:30' && g.curfew === '23:30' && g.status === 'confirmed' && !JSON.stringify(g).includes('900'), JSON.stringify(g));
  ok('the session: its place as typed, its start and finish', s1.kind === 'session' && s1.venueName === 'Blue Door' && s1.address === '4 High St, Leeds' && s1.start === '10:00' && s1.end === '18:00', JSON.stringify(s1));
  ok('three whole days, no link as a place; after midnight goes on the night before', one('o1').date === iso(25) && one('o1').endDate === iso(27) && one('o1').venueName === '' && late.date === iso(40) && late.doors === '00:30' && !late.curfew, JSON.stringify([one('o1'), late]));
  const run = added.filter(x => x.kind === 'rehearsal');
  ok('a run: one booking a week, kept together, each with an id of its own', run.length === runs && new Set(run.map(x => x.repeatId)).size === 1 && !!run[0].repeatId && new Set(run.map(x => x.importUid)).size === runs && run.every(x => x.start === '19:00' && x.end === '22:00'));
  ok('the toast says so, with Undo', (await page.locator('.ci-toast span').innerText()) === `${5 + runs} bookings added`); await shot('undo');
  await page.click('#ci-undo'); await sleep(300); b = await books();
  ok('Undo takes them out again, and only them', same(b.map(x => x.id), before.map(x => x.id)) && await page.evaluate(id => import('./js/store.js').then(s => s.db.deleted[id] > 0), g.id));
  ok('the focus is back on More', await page.evaluate(() => document.activeElement.dataset.fk === 'bk-cal-more'));
  await openIt(); await give(FILE); await page.click('#ci-add'); await sleep(250);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-show1', { notes: 'x' }))); await sleep(150);
  ok('any other change: Undo goes', (await page.locator('.ci-toast').count()) === 0);

  /* ---------------- no doubles ---------------- */
  await openIt(); await give(FILE);
  ok('the same file again: nothing new; the past ones and those here are folded', /^No new dates coming up/.test(await page.locator('.ci-answer').innerText()) && (await page.locator('#ci-here .tag').innerText()) === '6' && (await page.locator('#ci-add').isDisabled()), await page.locator('.ci-answer').innerText());
  await page.click('#ci-here summary'); await sleep(200); ok('…marked, and unticked', (await rows('#ci-here')).every(x => !x.on)); await shot('again');
  await closeAll();
  await openIt(); await give(cal(['UID:other', `DTSTART:${c(iso(20))}T193000`, 'SUMMARY:THE NIGHT OWLS live at the lantern'], ['UID:r1', `DTSTART:${c(iso(-30))}T190000`, 'RRULE:FREQ=WEEKLY', 'SUMMARY:Practice', `EXDATE:${c(iso(5))}T190000`]));
  ok('the same day and title counts too, and so does a run', (await page.locator('#ci-here .tag').innerText()) === '2' && (await page.locator('.ci-answer').innerText()) === 'Every date in this file is in Tourbook already.' && (await page.locator('#ci-pick').innerText()) === 'Choose another file'); await closeAll();
  const own = () => page.evaluate(() => Promise.all([import('./js/ics.js'), import('./js/store.js')]).then(([i, s]) => i.allIcs(s.upcoming())));
  await page.evaluate(d => import('./js/store.js').then(s => { s.upsert('bookings', { id: 'late1', kind: 'show', status: 'offer', title: '', actId: 's-owls', date: d, venueId: 's-lantern', setTime: '00:30', setLength: 45 }); s.upsert('bookings', { id: 'client1', kind: 'session', status: 'hold', title: '', client: 'Somebody New', date: d, venueName: 'Attic', address: '1 Top St', start: '10:00', end: '16:00' }); }), iso(50));
  const mine = await own(), up = await page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.upcoming()))));
  await openIt(); await give(mine);
  ok('Tourbook’s own file: all of it is here already', (await page.locator('.ci-answer').innerText()) === 'Every date in this file is in Tourbook already.', await page.locator('.ci').innerText()); await closeAll();
  // Another device with the same acts and venues, and no bookings
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings = []; }))); await openIt(); await give(mine); await page.click('#ci-add'); await sleep(300); b = await books();
  const KEYS = ['kind', 'status', 'title', 'actId', 'client', 'date', 'endDate', 'venueId', 'venueName', 'address', 'loadIn', 'soundcheck', 'doors', 'setTime', 'setLength', 'curfew'], pickK = x => JSON.stringify(KEYS.map(k => x[k] || ''));
  const wrong = up.filter(x => x.date >= iso(0)).filter(x => { const y = b.find(z => z.importUid === `${x.id}@tourbook.crowmade.app`); return !y || pickK(x) !== pickK(y) || (x.kind !== 'show' && x.start && x.start !== y.start); });
  ok('on another device it comes in as it was: kind, status, act, place and times', b.length === up.length && !wrong.length, wrong.slice(0, 2).map(x => pickK(x) + ' → ' + pickK(b.find(z => z.importUid === `${x.id}@tourbook.crowmade.app`) || {})).join(' | '));
  const back = await own(); await openIt(); await give(back); ok('and its own file from there makes no doubles either', (await page.locator('.ci-answer').innerText()) === 'Every date in this file is in Tourbook already.'); await closeAll();
  // Bookings with odd values do not break the look-up
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings.push({ id: 'odd', importUid: 7, title: '', people: 3 }, { id: 'odd2' }); d.venues.push({ id: 'v-odd' }); })));

  /* ---------------- many, roles, a refusal, a small screen ---------------- */
  const many = n => cal(...Array.from({ length: n }, (_, i) => [`UID:m${i}`, `DTSTART:${c(iso(60 + i % 200))}T200000`, `SUMMARY:Gig ${i}`]));
  await openIt(); await give(many(12)); ok('twelve: the next eight, then Show all (12); all are counted', (await rows()).length === 8 && (await page.locator('.ci-all').innerText()) === 'Show all (12)' && (await addText()) === 'Add 12 bookings');
  await shot('many'); await page.click('.ci-all'); await sleep(150); ok('Show all shows them, with the focus on the first new one', (await rows()).length === 12 && await page.evaluate(() => document.activeElement === document.querySelectorAll('.ci-tick')[8]));
  await closeAll(); await openIt(); await give(many(501)); ok('more than 500 at a time is held back, and says so', await page.locator('#ci-add').isDisabled() && (await page.locator('.ci-many').innerText()) === 'Up to 500 at a time. Untick some first.');
  const n0 = (await books()).length; await closeAll(); await openIt(); await give(many(2));
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); await page.click('#ci-add'); await sleep(250);
  ok('a write the licence refuses: nothing added, the ticks stay', (await books()).length === n0 && (await page.locator('#ci-add').count()) === 1 && (await page.locator('.ci-toast').count()) === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(null))); await closeAll();
  await page.evaluate(() => document.documentElement.setAttribute('data-scheme', 'dark')); await openIt(); await shot('dark-start'); await give(FILE.replace(/UID:/g, 'UID:k').replace(/SUMMARY:/g, 'SUMMARY:New ')); await shot('dark-review'); await closeAll();

  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('tourbook-prefs') || '{}'), text: 'xlarge' }))); await page.setViewportSize({ width: 320, height: 700 }); await page.reload(); await page.waitForSelector('#deck .dk-next');
  const wide = () => page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.sheet, .sheet-body')].some(e => e.scrollWidth > e.clientWidth + 1));
  await openIt(); ok('320 px, extra large text: no sideways scroll', !(await wide())); await shot('320-start');
  await give(FILE.replace(/UID:/g, 'UID:q').replace(/SUMMARY:/g, 'SUMMARY:Llanfairpwllgwyngyllgogerych ')); await page.click('#ci-past summary'); await sleep(200); ok('…nor in the list', !(await wide())); await page.locator('.sheet-body').evaluate(x => { x.scrollTop = 0; }); await shot('320-review');
  await page.click('#ci-add'); await sleep(300); ok('…nor with the toast', !(await wide())); await shot('320-undo');

  if (LEG === 'on') { // a free Audiophile whose working roles need a licence: only shows
    await page.setViewportSize({ width: 420, height: 900 });
    await page.evaluate(() => { const t = Date.now() - 40 * 864e5; localStorage.setItem('tourbook-licence', JSON.stringify({ on: true, statusAt: Date.now(), first: t, seen: Date.now() })); return import('./js/kv.js').then(k => k.kvSet('licence-days', { first: t, seen: Date.now() })); });
    await role('audiophile'); await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(300); await closeAll(); await openIt();
    await give(cal(['UID:f1', `DTSTART:${c(iso(20))}T193000`, 'SUMMARY:Concert: The Moths'], ['UID:f2', `DTSTART:${c(iso(21))}T100000`, 'SUMMARY:Studio day'])); l = await rows();
    ok('a free Audiophile: no kind to choose; only what looks like a gig is ticked', (await page.locator('.ci-kind').count()) === 0 && same(l.map(x => x.on), [true, false]) && (await page.locator('.ci-only').innerText()) === 'Tick the ones that are gigs.', JSON.stringify(l)); await shot('fan');
    await page.locator('.ci-tick').nth(1).check(); await page.click('#ci-add'); await sleep(300); b = await books();
    ok('…and every one goes in as a gig', b.filter(x => /^f[12]$/.test(x.importUid)).length === 2 && b.filter(x => /^f[12]$/.test(x.importUid)).every(x => x.kind === 'show' && x.status === 'confirmed'));
  }
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
