// Import contacts (item 28, js/contacts-import.js): People's ⋯ More. What is read from a contacts file (vCard 2.1, 3, 4,
// folded, quoted-printable) and from a spreadsheet (Google's, Outlook's and people's own columns), the columns asked only
// when they can't be told, the ticks, the ones here already and "Fill in what's missing", 500 at most, one change, Undo,
// junk, the phone's own list, the licence's refusal, each role, 320 px with Extra large text, no errors in the console.
const { open, ok, sleep, go, moreTool, moreNames } = require('../helpers.cjs');
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off', shots = process.env.SHOTS || '', NAME = 'Import contacts', S = '.sheet[aria-label="Import contacts"]';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const file = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) });
const card = (...l) => ['BEGIN:VCARD', 'VERSION:3.0', ...l, 'END:VCARD', ''].join('\r\n');

(async () => {
  const { browser, page, errors } = await open({ sample: true, tab: 'people' });
  const outside = []; page.on('request', r => { if (!r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  const people = () => page.evaluate(() => import('./js/store.js').then(s => JSON.parse(JSON.stringify(s.db.people))));
  const imp = async () => { await moreTool(page, NAME); await page.waitForSelector(`${S} #ci-choose`); await sleep(150); };
  const give = async f => { await page.setInputFiles('#ci-file', f); await sleep(250); };
  const shut = async () => { await page.click(`${S} .sheet-tools [aria-label="Close"]`); await sleep(150); };
  const shot = async n => { if (shots) await page.screenshot({ path: `${shots}/i28-${n}.png` }); };
  const rows = sel => page.$$eval(`${sel} .ci-row`, els => els.map(e => [e.querySelector('span').firstChild.textContent, e.querySelector('input').checked, e.querySelector('em').textContent]));
  const vcf = t => page.evaluate(x => import('./js/contacts-import.js').then(m => m.readVcf(x).map(({ tels, mails, ...r }) => r)), t);
  const csv = t => page.evaluate(x => import('./js/contacts-import.js').then(m => { const y = m.readTable(m.csvRows(x)); return y && { sure: y.sure, list: m.fromTable(y).map(({ tels, mails, ...r }) => r) }; }), t);

  /* ---------------- contacts files ---------------- */
  const v3 = await vcf(card('N:Moss;Jo;;;', 'FN:Jo Moss', 'ORG:Moss\\, Hill & Co;Bookings', 'TITLE:Booking agent', 'item1.TEL;type=WORK;type=pref:+44 20 7946 0000', 'TEL;TYPE=CELL:+44 7700 900123', 'TEL;TYPE=FAX:+44 20 7946 0999', 'EMAIL;TYPE=INTERNET:jo@moss.example', 'NOTE:Rings back\\nafter fo', ' ur', 'PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQ', ' SkZJRgABAQ=='));
  ok('vCard 3: name, company, role, email, the mobile first and no fax; a folded note is whole', same(v3, [{ name: 'Jo Moss', phone: '+44 7700 900123', email: 'jo@moss.example', company: 'Moss, Hill & Co', role: 'Booking agent', instrument: '', notes: 'Rings back\nafter four\nOther phone: +44 20 7946 0000' }]), JSON.stringify(v3));
  const v21 = await vcf('BEGIN:VCARD\r\nVERSION:2.1\r\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Lindqvist;Bj=C3=B6=\r\nrn;;;\r\nTEL;CELL;PREF:07700900456\r\nNOTE;ENCODING=QUOTED-PRINTABLE;CHARSET=ISO-8859-1:caf=E9=0D=0Alate\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:2.1\r\nN:Two;Card;;;\r\nEND:VCARD\r\n');
  ok('vCard 2.1: quoted-printable, its soft breaks and its character sets; two cards', v21.length === 2 && v21[0].name === 'Björn Lindqvist' && v21[0].phone === '07700900456' && v21[0].notes === 'café\nlate' && v21[1].name === 'Card Two', JSON.stringify(v21));
  const v4 = await vcf('BEGIN:VCARD\nVERSION:4.0\nFN:Ana Ruiz\nTEL;VALUE=uri;TYPE="voice,cell";PREF=1:tel:+1-555-010-0199\nEMAIL;PREF=2:b@x.example\nEND:VCARD\nBEGIN:VCARD\nVERSION:4.0\nKIND:group\nFN:Family\nEND:VCARD\nBEGIN:VCARD\nFN:\nORG:Lantern Rooms\nEMAIL:hi@lantern.example\nEND:VCARD\nBEGIN:VCARD\nVERSION:4.0\nFN:\nEND:VCARD');
  ok('vCard 4: a tel: address; a group and an empty card are left out; a company with no name goes by its own', same(v4.map(x => [x.name, x.phone, x.email, x.company]), [['Ana Ruiz', '+1-555-010-0199', 'b@x.example', ''], ['Lantern Rooms', '', 'hi@lantern.example', '']]), JSON.stringify(v4));
  const own = await vcf(card('FN:Zoë Hart', 'NOTE:Instruments: Violin\\, viola. Acts: The Moths')), broken = await vcf('BEGIN:VCARD\nFN:Cut Off\nTEL:5550100\nBEGIN:VCARD\nFN:Next One\nrubbish');
  ok('Tourbook’s own card gives the instruments back; a card cut short still counts', own[0].instrument === 'Violin, viola' && own[0].notes === 'Acts: The Moths' && same(broken.map(x => x.name), ['Cut Off', 'Next One']), JSON.stringify([own, broken]));

  /* ---------------- spreadsheets ---------------- */
  const google = await csv('First Name,Middle Name,Last Name,Phonetic First Name,Organization Name,Organization Title,Notes,Labels,E-mail 1 - Label,E-mail 1 - Value,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value\nJo,,Moss,,Moss Ltd,Agent,"Likes ""quiet"", rings\nlate",* myContacts,Work,jo@moss.example ::: jo@home.example,Work,020 7946 0000,Mobile,07700 900123\n');
  ok('Google’s columns, the mobile first, a quoted note over two lines', google.sure && same(google.list, [{ name: 'Jo Moss', phone: '07700 900123', email: 'jo@moss.example', company: 'Moss Ltd', role: 'Agent', instrument: '', notes: 'Likes "quiet", rings\nlate\nOther phone: 020 7946 0000\nOther email: jo@home.example' }]), JSON.stringify(google));
  const outlook = await csv('\ufeffTitle,First Name,Middle Name,Last Name,Company,Job Title,Business Fax,Business Phone,Mobile Phone,E-mail Address,E-mail Type\r\nMs,Ana,,Ruiz,Ruiz AV,FOH engineer,555 0177,555 010 0100,555 010 0101,ana@ruiz.example,SMTP\r\n');
  ok('Outlook’s: Job Title is the role, not Ms; no fax', outlook.sure && outlook.list[0].name === 'Ana Ruiz' && outlook.list[0].role === 'FOH engineer' && outlook.list[0].phone === '555 010 0101' && !/0177/.test(outlook.list[0].notes), JSON.stringify(outlook));
  const semi = await csv('Name;Email;Tel\nJo;jo@x.example;07700 900123\n'), old = await csv('Wie;Bereikbaar\nJo;07700 900123\n'), bare = await csv('Jo Moss,07700 900123\nAna Ruiz,07700 900124\n');
  ok('semicolons; headings nobody knows are not sure, nor a list with none (its first line is a person)', semi.sure && semi.list[0].phone === '07700 900123' && !old.sure && old.list[0].name === 'Jo' && !bare.sure && bare.list.length === 2 && bare.list[0].name === 'Jo Moss', JSON.stringify([semi, old, bare]));
  const tel = await page.evaluate(() => import('./js/contacts-import.js').then(m => [m.samePhone('+44 7700 900123', '07700 900123'), m.samePhone('0044 (0)7700 900123', '+447700900123'), m.samePhone('1 212 555 0100', '(212) 555-0100'), m.samePhone('212 555 0100', '312 555 0100'), m.samePhone('+1 212 555 0100', '+44 212 555 0100'), m.samePhone('', '')]));
  ok('a number is the same with and without its country’s code, and not another area’s', same(tel, [true, true, true, false, false, false]), JSON.stringify(tel));

  /* ---------------- the sheet ---------------- */
  ok('Import contacts is under People’s More', (await moreNames(page)).includes(NAME));
  await imp(); await shot('start');
  ok('it opens on one filled button and one line on privacy; no phone list where the browser has none', (await page.locator(`${S} .btn.primary:visible`).count()) === 1 && /sent nowhere/.test(await page.innerText(S)) && !(await page.locator('#ci-phone').count()));
  for (const [n, f, re] of [['a picture', file('me.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')), /^No contacts in that file\. Try a \.vcf/], ['an empty file', file('x.csv', ''), /empty/], ['prose', file('x.txt', 'Dear all,\nsee you, there'), /^No contacts/], ['a workbook', file('x.xlsx', 'PK\u0003\u0004abc'), /Save it as CSV first/], ['cards with nobody in them', file('x.vcf', 'BEGIN:VCARD\nEND:VCARD'), /^No contacts/]]) {
    await give(f); const t = await page.innerText('#ci-wrong').catch(() => ''); ok(`${n}: a kind sentence, and the choice stays`, re.test(t) && await page.locator('#ci-choose').isVisible(), t);
  }
  await shot('junk');

  // One is here by email under another name with no phone; a second by phone, complete; a third by name.
  await page.evaluate(() => import('./js/store.js').then(s => { s.update(d => { d.people.push({ id: 't-a', name: 'Prue Shaw', group: 'crew', email: 'prue@x.example', phone: '', notes: 'mine', updatedAt: 5, createdAt: 5 }, { id: 't-b', name: 'Tom Oak', group: 'crew', phone: '07700 900555', email: 'tom@x.example', company: 'Oak', role: 'Driver', updatedAt: 5 }, { id: 't-c', name: 'Lee  Fern' }); }); })); await sleep(200);
  const before = await people();
  const text = card('FN:P. Shaw', 'EMAIL:PRUE@x.example', 'TEL:07700 900777', 'NOTE:theirs') + card('FN:Thomas Oak', 'TEL:+44 7700 900555') + card('FN:lee fern', 'EMAIL:lee@x.example') + card('FN:Nia Cole', 'TITLE:Promoter', 'ORG:Cole Live', 'EMAIL:nia@x.example') + card('FN:Nia Cole', 'TEL:07700 900888', 'EMAIL:nia@x.example') + card('FN:Abe <b>Low</b>', 'TEL:07700 900999');
  await give(file('friends.vcf', text)); await shot('review');
  ok('the answer first: 2 to add, 3 already here; twins in the file are one', /^2 people to add, 3 already here$/.test(await page.innerText('#ci-sum')), await page.innerText('#ci-sum'));
  ok('new ones start ticked, by name, with a line on who they are; typed text stays text', same(await rows('#ci-new'), [['Abe <b>Low</b>', true, '07700 900999'], ['Nia Cole', true, 'Promoter · Cole Live']]), JSON.stringify(await rows('#ci-new')));
  ok('those here already are folded, unticked, and one line says how it stands', !(await page.locator('#ci-here').getAttribute('open')) && (await page.innerText('#ci-here .twirl-sub')) === '2 people can be filled in');
  ok('one filled button, at most five boxes to fill in, no search on a short list', (await page.locator(`${S} .btn.primary:visible`).count()) === 1 && !(await page.locator('#ci-find').isVisible()) && (await page.innerText('#ci-save')) === 'Add 2 people');
  await page.click('#ci-here > summary');
  const hr = await rows('#ci-here');
  ok('…each says what a tick adds, or that there is nothing to', same(hr, [['lee fern', false, 'Adds email'], ['P. Shaw', false, 'Here as Prue Shaw. Adds phone'], ['Thomas Oak', false, 'Here as Tom Oak. Nothing to add']]) && await page.locator('#ci-here .ci-row').last().locator('input').isDisabled(), JSON.stringify(hr));
  await page.click('#ci-fill'); await shot('here');
  ok('Fill in what’s missing ticks the ones that can be', (await page.innerText('#ci-save')) === 'Add 2, fill in 2');
  await page.locator('#ci-new .ci-row input').first().uncheck(); await page.selectOption('#ci-group', 'crew');
  await page.evaluate(() => { window.writes = 0; return import('./js/store.js').then(s => s.subscribe(() => { window.writes++; })); });
  await page.click('#ci-save'); await sleep(350);
  const after = await people(), by = n => after.find(p => p.name === n) || {}, nia = by('Nia Cole'), priya = by('Prue Shaw');
  ok('one change: the ticked one is added to the group, whole; the unticked one is not', await page.evaluate(() => window.writes) === 1 && after.length === before.length + 1 && same([nia.group, nia.role, nia.company, nia.email, nia.phone, !!nia.id, nia.createdAt > 0], ['crew', 'Promoter', 'Cole Live', 'nia@x.example', '07700 900888', true, true]), JSON.stringify(nia));
  ok('filled in: only what was blank; name and notes stay', priya.phone === '07700 900777' && priya.notes === 'mine' && priya.email === 'prue@x.example' && by('Lee  Fern').email === 'lee@x.example' && same(by('Tom Oak'), before.find(p => p.id === 't-b')), JSON.stringify(priya));
  ok('the sheet closes and the message says it, with Undo', !(await page.locator(S).count()) && /^1 person added, 2 filled in/.test(await page.innerText('.rp-toast'))); await shot('done');
  await page.click('#ci-undo'); await sleep(250);
  const back = await people(), strip = l => l.map(({ updatedAt, ...p }) => p);
  ok('Undo puts it all back, with a tombstone, and the focus on More', same(strip(back), strip(before)) && await page.evaluate(id => import('./js/store.js').then(s => s.db.deleted[id] > 0), nia.id) && await page.evaluate(() => document.activeElement.classList.contains('more-btn')));

  // Undo after one was put on a booking: it comes off it, as with any delete.
  await imp(); await give(file('one.vcf', card('FN:Solo Import', 'TEL:07700 900321'))); await page.click('#ci-save'); await sleep(250);
  await page.evaluate(() => import('./js/store.js').then(s => { const p = s.db.people.find(x => x.name === 'Solo Import'); s.patch('bookings', 's-show1', { people: [...s.byId('bookings', 's-show1').people, p.id] }); window.soloId = p.id; })); await sleep(100);
  await page.click('#ci-undo'); await sleep(250);
  ok('Undo takes someone put on a booking since off it too', await page.evaluate(() => import('./js/store.js').then(s => !s.byId('people', window.soloId) && !s.byId('bookings', 's-show1').people.includes(window.soloId))));

  /* ---------------- the columns ---------------- */
  await imp(); await give(file('list.csv', 'Wie,Achternaam,Bereikbaar,Bureau,Kleur\nJo,Moss,07700 900123,Moss Ltd,red\nAna,Ruiz,07700 900124,,blue\n')); await shot('columns');
  ok('columns nobody can tell: asked, four boxes in view, a first guess, and how the first one reads', (await page.locator(`${S} select:visible`).count()) === 4 && /^The first one reads Jo, 07700 900123$/.test((await page.innerText('#ci-first')).trim()), await page.innerText('#ci-first').catch(() => 'no columns step'));
  await page.selectOption('#ci-c-last', '1'); await page.click(`${S} details summary`); await page.selectOption('#ci-c-company', '3');
  ok('…it follows the choice', /Jo Moss, Moss Ltd · 07700/.test(await page.innerText('#ci-first')), await page.innerText('#ci-first'));
  await page.click('#ci-next'); await sleep(200);
  ok('Continue shows the list', same((await rows('#ci-new')).map(r => r[0]), ['Ana Ruiz', 'Jo Moss']));
  await page.click('#ci-back'); ok('Back from a spreadsheet’s list is its columns, and Back again the file', await page.locator('#ci-next').isVisible()); await page.click('#ci-back'); ok('…', await page.locator('#ci-choose').isVisible());

  /* ---------------- many ---------------- */
  const many = Array.from({ length: 620 }, (_, i) => card(`FN:Guest ${String(i).padStart(3, '0')}`, `EMAIL:g${i}@many.example`)).join('');
  await give(file('many.vcf', many)); await shot('many');
  ok('620: eight in view, Show all, a search, and 500 at most said once', (await page.locator('#ci-new .ci-row').count()) === 8 && (await page.innerText('#ci-more')) === 'Show all (620)' && await page.locator('#ci-find').isVisible() && /500 is the most/.test(await page.innerText('#ci-note')) && (await page.innerText('#ci-save')) === 'Add 500 people');
  await page.fill('#ci-find', 'guest 61'); ok('the search finds the rest, unticked', (await rows('#ci-new')).length === 10 && (await rows('#ci-new')).every(r => !r[1]));
  await page.locator('#ci-new input').first().click(); ok('…and the 501st is not ticked', !(await page.locator('#ci-new input').first().isChecked()) && /500 is the most at once/.test(await page.locator('.toast').last().innerText()));
  await page.fill('#ci-find', ''); await page.click('#ci-save'); await sleep(500);
  ok('500 go in', (await people()).filter(p => /^Guest/.test(p.name)).length === 500);
  await imp(); await give(file('many.vcf', many)); ok('the file again: the other 120', /^120 people to add, 500 already here$/.test(await page.innerText('#ci-sum')), await page.innerText('#ci-sum'));
  await page.click('#ci-all'); ok('Untick all, then Add asks for one', (await page.innerText('#ci-all')) === 'Tick all' && (await page.innerText('#ci-save')) === 'Add'); await page.click('#ci-save'); await sleep(100); ok('…and the sheet stays', await page.locator('#ci-save').isVisible());
  await page.evaluate(() => import('./js/store.js').then(s => s.upsert('people', { name: 'Guest 619', email: 'g619@many.example' }))); await sleep(150);
  ok('someone added meanwhile (another device) is seen at once', /^119 people to add, 501 already here$/.test(await page.innerText('#ci-sum')), await page.innerText('#ci-sum'));
  await shut(); await page.click('#ci-undo', { timeout: 1500 }).catch(() => {});
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.people = d.people.filter(p => !/^Guest/.test(p.name)); }))); await sleep(200);
  await imp(); await give(file('here.vcf', card('FN:Tom Oak', 'TEL:07700900555'))); await shot('no-one-new');
  ok('no one new: it says so, the fold is open, and there is no button to press', /^No one new, 1 already here$/.test(await page.innerText('#ci-sum')) && await page.locator('#ci-here .ci-row').isVisible() && !(await page.locator('#ci-save').isVisible()) && !(await page.locator('#ci-group').isVisible())); await shut();

  /* ---------------- the phone's own list ---------------- */
  await page.evaluate(() => { window.asked = null; Object.defineProperty(navigator, 'contacts', { configurable: true, value: { select: async (p, o) => { window.asked = [p, o]; return window.none ? [] : [{ name: ['Ida Fox'], tel: ['07700 900222', '07700 900223'], email: [] }, { name: [''], tel: [], email: [] }]; } } }); });
  await imp(); await shot('phone');
  ok('where the phone has it, Pick from my phone is the filled button', (await page.locator('#ci-phone.primary').count()) === 1 && (await page.locator(`${S} .btn.primary:visible`).count()) === 1);
  await page.evaluate(() => { window.none = true; }); await page.click('#ci-phone'); await sleep(150); ok('nobody picked: nothing happens', await page.locator('#ci-phone').isVisible());
  await page.evaluate(() => { window.none = false; }); await page.click('#ci-phone'); await sleep(200);
  ok('the picked ones come to the same list', same(await rows('#ci-new'), [['Ida Fox', true, '07700 900222']]) && same(await page.evaluate(() => window.asked), [['name', 'email', 'tel'], { multiple: true }]));

  /* ---------------- help, small screens, roles, read-only ---------------- */
  await page.click(`${S} .sheet-help`); await page.waitForSelector('.tour-card'); await page.waitForFunction(() => /Who comes in/.test(document.querySelector('.tour-card')?.innerText || ''), null, { timeout: 4000 }).catch(() => {}); ok('? walks through the list', /Who comes in/.test(await page.innerText('.tour-card')), await page.innerText('.tour-card')); await page.keyboard.press('Escape'); await sleep(200);
  await page.setViewportSize({ width: 320, height: 700 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(200);
  const fits = () => page.evaluate(s => { const b = document.querySelector(s); return document.documentElement.scrollWidth <= innerWidth && [b, ...b.querySelectorAll('.sheet-body, form, .check, .btn, select, .twirl')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1); }, S);
  const wide = [await fits()]; await shot('320-review'); await page.click('#ci-back'); await sleep(150); wide.push(await fits()); await shot('320-start');
  await give(file('list.csv', 'Wie,Bereikbaar\nA very long name of somebody somewhere,07700 900123\n')); wide.push(await fits()); await shot('320-columns');
  await page.click('#ci-back'); await give(file('friends.vcf', text)); await page.click('#ci-here > summary'); await page.click('#ci-fill'); wide.push(await fits()); await shot('320-here');
  ok('320 px, Extra large text: no sideways scroll at any step', wide.every(Boolean), JSON.stringify(wide));
  await shut(); await page.setViewportSize({ width: 420, height: 900 }); await page.evaluate(() => { delete document.documentElement.dataset.text; });
  const has = {}; for (const r of ['producer', 'manager', 'band', 'solo', 'scout']) { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), r); await go(page, 'people'); has[r] = (await moreNames(page)).includes(NAME); }
  ok('every role with People has it', Object.values(has).every(Boolean), JSON.stringify(has));
  if (LEG === 'on') {
    await page.evaluate(() => import('./js/roles.js').then(m => m.setRole('band'))); await go(page, 'people'); await imp(); await give(file('one.vcf', card('FN:Not Saved', 'TEL:07700 900321')));
    await page.evaluate(() => import('./js/store.js').then(s => { s.setGate(() => false); })); const n = (await people()).length;
    await page.click('#ci-save'); await sleep(250); ok('read-only: nothing is added and the sheet stays', (await people()).length === n && await page.locator('#ci-save').isVisible());
  }
  ok('nothing went to any server', !outside.length, outside.join(' '));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
