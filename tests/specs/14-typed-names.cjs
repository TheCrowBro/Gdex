// The booking form's band and venue boxes take typing (the owner, 15 Nov 2026: "You should be able to type into the band
// name or venue bar. If a name of either exists it'll show to be selected. If no band exists then you should be able to
// type in the name and venue yourself. Doing so should ask if you want to add one, the other, or both to your lists."):
// js/combo.js (the box: its markup, matching, keys, taps and the room for its list) and js/pages/bookings.js (the
// question "Add to your lists?", a typed band kept on the booking as client and read everywhere a booking's band is,
// "+ Add to Bands" on a gig's score row, two saved names that fold the same, the question on a wide screen, who a
// rehearsal's invoice is for, the role's words). Both legs; its read-only check runs only in the on leg.
const fs = require('fs');
const { open, ok, sleep, typePick, toMonth, moreTool } = require('../helpers.cjs');

const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const DAY = 864e5, HOUR = 3600e3;
const store = (page, fn, arg) => page.evaluate(`import('./js/store.js').then(s => (${fn.toString()})(s, ${JSON.stringify(arg === undefined ? null : arg)}))`);
const dayIso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sheetNamed = (page, t) => page.locator(`.sheet[aria-label="${t}"]`);
const setRole = async (page, id) => { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id); await sleep(400); };
const closeSheets = page => page.evaluate(() => import('./js/util.js').then(u => u.closeSheets())).then(() => sleep(200));
const newForm = async (page, kind, title) => {
  await closeSheets(page);
  await page.evaluate(k => import('./js/pages/bookings.js').then(m => m.newBooking({ kind: k })), kind);
  const f = sheetNamed(page, title); await f.waitFor(); await sleep(120); return f;
};
const box = (scope, key) => scope.locator(`input[role=combobox][data-key="${key}"]`);
const optNames = (scope, key) => scope.locator(`[id$="-${key}-list"] .cb-opt .cb-name`).allTextContents();
const listShown = (scope, key) => scope.locator(`[id$="-${key}-list"]`).isVisible();
// A sheet's own walkthrough (its ? button), by the sheet's title: its steps' words, joined.
const helpOf = (page, t) => page.evaluate(t => import('./js/tour.js').then(m => { const s = m.sheetSteps(t); return (typeof s === 'function' ? s() : s || []).map(x => x.text).join(' '); }), t);
const stateOf = (scope, key) => box(scope, key).evaluate(el => document.getElementById(el.getAttribute('aria-describedby')).innerText);
const counts = page => store(page, s => ({ acts: s.db.acts.length, venues: s.db.venues.length, bookings: s.db.bookings.length }));
const byTitle = (page, t) => page.evaluate(t => Promise.all([import('./js/store.js'), import('./js/model.js')]).then(([s, m]) => { const b = s.db.bookings.find(x => m.bookingTitle(x) === t); return b ? JSON.parse(JSON.stringify(b)) : null; }), t);
const actNamed = (page, n) => store(page, (s, n) => { const a = s.db.acts.find(x => x.name === n); return a ? JSON.parse(JSON.stringify(a)) : null; }, n);
const venueNamed = (page, n) => store(page, (s, n) => { const v = s.db.venues.find(x => x.name === n); return v ? JSON.parse(JSON.stringify(v)) : null; }, n);
const focusedIs = (page, sel) => page.evaluate(sel => !!document.activeElement && document.activeElement.matches(sel), sel);

(async () => {
  const { browser, page, errors } = await open({ sample: true, touch: true });
  await store(page, (s, past) => {
    s.upsert('acts', { id: 'c-owl', name: 'Owl Parliament', color: '#ffb020', formerNames: [{ name: 'The Old Owls', until: past }] });
    s.upsert('acts', { id: 'c-motor', name: 'Motörhead Tribute' });
    s.upsert('acts', { id: 'c-sabre', name: 'Sabre' });
    s.upsert('acts', { id: 'c-owlsley', name: 'Owlsley' });
  }, dayIso(-400));
  await sleep(200);

  /* ---- 1. the boxes ---- */
  let f = await newForm(page, 'show', 'New show');
  const marks = await f.evaluate(form => ['actId', 'venueId'].map(key => {
    const el = form.querySelector(`input[role=combobox][data-key="${key}"]`); if (!el) return null;
    const list = document.getElementById(el.getAttribute('aria-controls')), line = document.getElementById(el.getAttribute('aria-describedby')), all = el.parentNode.querySelector('.cb-all');
    return { label: (form.querySelector(`label[for="${el.id}"]`) || {}).textContent, auto: el.getAttribute('aria-autocomplete'), exp: el.getAttribute('aria-expanded'), role: list && list.getAttribute('role'), hidden: list && list.hidden,
      listName: list && list.getAttribute('aria-label'), line: !!line && line.classList.contains('cb-state'), spell: el.getAttribute('spellcheck'), spellOn: el.spellcheck, tab: all && all.getAttribute('tabindex'), all: all && all.getAttribute('aria-label') };
  }));
  ok('the band box is a text box with a list: labelled Act, aria-autocomplete list, closed, its list a hidden listbox “Your acts”, described by its line, no spell-check, ▾ out of the Tab order', JSON.stringify(marks[0]) === JSON.stringify({ label: 'Act', auto: 'list', exp: 'false', role: 'listbox', hidden: true, listName: 'Your acts', line: true, spell: 'false', spellOn: false, tab: '-1', all: 'All your acts' }), JSON.stringify(marks[0]));
  ok('…and the venue box the same, its list “Your venues”', JSON.stringify(marks[1]) === JSON.stringify({ label: 'Venue', auto: 'list', exp: 'false', role: 'listbox', hidden: true, listName: 'Your venues', line: true, spell: 'false', spellOn: false, tab: '-1', all: 'All your venues' }), JSON.stringify(marks[1]));
  const loose = [], picking = [];
  for (const [kind, title] of [['show', 'New show'], ['session', 'New studio session'], ['rehearsal', 'New rehearsal'], ['other', 'New diary entry']]) {
    const g = await newForm(page, kind, title);
    loose.push(await g.evaluate(form => form.querySelectorAll('[data-key="venueName"], [data-key="client"], select[data-key="actId"], select[data-key="venueId"]').length));
    await box(g, 'venueId').fill('harb'); await sleep(80); const venueLine = await stateOf(g, 'venueId');
    await box(g, 'actId').fill('owl'); await sleep(80);
    picking.push([venueLine, await stateOf(g, 'actId')]);
  }
  ok('no form of any kind has a box of its own for a venue’s name or a client, nor a list to pick from', loose.every(n => n === 0), loose.join(','));
  ok('in every kind, while the list shows saved names (“harb”, “owl”) the line asks for a pick, not that the name is new: “Pick one from the list, or keep typing for a new name.”', picking.every(l => l.every(x => x === 'Pick one from the list, or keep typing for a new name.')), JSON.stringify(picking));

  /* ---- 2. matching ---- */
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('sa'); await sleep(80);
  let names = await optNames(f, 'actId');
  ok('“sa” lists Sable and Sabre, A to Z: the names that start with it', JSON.stringify(names) === JSON.stringify(['Sable', 'Sabre']), names.join(' | '));
  ok('…and while the list shows them, the line says “Pick one from the list, or keep typing for a new name.”, not that “sa” is new', (await stateOf(f, 'actId')) === 'Pick one from the list, or keep typing for a new name.', await stateOf(f, 'actId'));
  await box(f, 'actId').fill('motor'); await sleep(80);
  ok('“motor” finds Motörhead Tribute (no accents counted)', JSON.stringify(await optNames(f, 'actId')) === JSON.stringify(['Motörhead Tribute']));
  await box(f, 'actId').fill('OLD OWLS'); await sleep(80);
  const old = await f.locator('[id$="-actId-list"] .cb-opt').allTextContents();
  ok('“OLD OWLS” finds Owl Parliament by its earlier name, with “formerly The Old Owls” under it', JSON.stringify(old) === JSON.stringify(['Owl Parliamentformerly The Old Owls']), old.join(' | '));
  await box(f, 'actId').fill('owl'); await sleep(80);
  names = await optNames(f, 'actId');
  ok('“owl” lists Owl Parliament and Owlsley (they start with it) before The Night Owls (a word starts with it)', JSON.stringify(names) === JSON.stringify(['Owl Parliament', 'Owlsley', 'The Night Owls']), names.join(' | '));
  await box(f, 'actId').fill('owls night'); await sleep(80);
  ok('“owls night” finds The Night Owls: every word, in any order', JSON.stringify(await optNames(f, 'actId')) === JSON.stringify(['The Night Owls']));
  await box(f, 'actId').fill('zzz'); await sleep(80);
  ok('“zzz” closes the list', !(await listShown(f, 'actId')) && (await box(f, 'actId').getAttribute('aria-expanded')) === 'false');
  ok('…and with nothing listed the line says “Not in your acts yet. You’ll be asked whether to add it.”', (await stateOf(f, 'actId')) === 'Not in your acts yet. You’ll be asked whether to add it.', await stateOf(f, 'actId'));
  /* ---- 5. the count said aloud ---- */
  await box(f, 'actId').fill('sa'); await sleep(700);
  const liveId = (await box(f, 'actId').getAttribute('id')) + '-live';
  ok('the count is said aloud once the typing stops: “2 matches in your acts”', (await page.locator('#' + liveId).textContent()) === '2 matches in your acts');
  await box(f, 'actId').fill('zzz'); await sleep(700);
  ok('…and “No matches in your acts”', (await page.locator('#' + liveId).textContent()) === 'No matches in your acts');

  /* ---- 3. keys ---- */
  await box(f, 'actId').fill('sa'); await sleep(80);
  ok('typing opens the list with no option active', (await listShown(f, 'actId')) && (await box(f, 'actId').getAttribute('aria-expanded')) === 'true' && (await box(f, 'actId').getAttribute('aria-activedescendant')) === null);
  await page.keyboard.press('ArrowDown');
  const act0 = await box(f, 'actId').getAttribute('aria-activedescendant'), first = f.locator('[id$="-actId-list"] .cb-opt').first();
  ok('↓ makes the first option active (aria-activedescendant, aria-selected)', !!act0 && act0 === (await first.getAttribute('id')) && (await first.getAttribute('aria-selected')) === 'true');
  await page.keyboard.press('ArrowDown');
  const second = f.locator('[id$="-actId-list"] .cb-opt').nth(1);
  ok('↓ moves to the next, and only it is selected', (await box(f, 'actId').getAttribute('aria-activedescendant')) === (await second.getAttribute('id')) && (await first.getAttribute('aria-selected')) === 'false');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  ok('↑ back to the first, and ↑ from the first leaves none active', (await box(f, 'actId').getAttribute('aria-activedescendant')) === null && (await f.locator('[id$="-actId-list"] .cb-opt[aria-selected="true"]').count()) === 0);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(120);
  ok('Enter picks it without sending the form: the box says Sable, carries its id, the list is closed and the line says “✓ In your acts”',
    (await box(f, 'actId').inputValue()) === 'Sable' && (await box(f, 'actId').getAttribute('data-id')) === 's-sablea' && (await box(f, 'actId').getAttribute('aria-expanded')) === 'false' && await f.isVisible() && (await sheetNamed(page, 'Add to your lists?').count()) === 0 && (await stateOf(f, 'actId')) === '✓ In your acts', await stateOf(f, 'actId'));
  await box(f, 'actId').fill('sa'); await sleep(80);
  await page.keyboard.press('Escape'); await sleep(120);
  ok('Escape with the list open closes the list and leaves the sheet up', !(await listShown(f, 'actId')) && await f.isVisible());
  ok('…and with the list closed, “sa” is a name of its own: “Not in your acts yet. You’ll be asked whether to add it.”', (await stateOf(f, 'actId')) === 'Not in your acts yet. You’ll be asked whether to add it.', await stateOf(f, 'actId'));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('…a second Escape closes the sheet', (await f.count()) === 0);
  f = await newForm(page, 'show', 'New show');
  const before = await counts(page);
  await box(f, 'actId').fill('sa'); await sleep(80);
  await page.keyboard.press('Enter'); await sleep(250);
  ok('Enter with the list open and none active only closes it', !(await listShown(f, 'actId')) && await f.isVisible() && (await sheetNamed(page, 'Add to your lists?').count()) === 0 && JSON.stringify(await counts(page)) === JSON.stringify(before));
  await box(f, 'actId').fill('sa'); await sleep(80);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Tab'); await sleep(80);
  ok('Tab with an option active picks it, and moves on', (await box(f, 'actId').inputValue()) === 'Sable' && (await box(f, 'actId').getAttribute('data-id')) === 's-sablea' && !(await focusedIs(page, 'input[data-key="actId"]')));

  /* ---- 4. exact typing ---- */
  await box(f, 'actId').fill('sable'); await sleep(80);
  ok('“sable” typed and not picked is Sable all the same: its id, the text as typed, and the line names it as saved (“✓ In your acts, as Sable”)', (await box(f, 'actId').getAttribute('data-id')) === 's-sablea' && (await box(f, 'actId').inputValue()) === 'sable' && (await stateOf(f, 'actId')) === '✓ In your acts, as Sable', await stateOf(f, 'actId'));
  await f.locator('[data-key="title"]').fill('Exact typing'); await f.locator('[data-key="date"]').fill(dayIso(30));
  await f.locator('button[type="submit"]').click(); await sleep(500);
  let rec = await byTitle(page, 'Exact typing');
  ok('…and the show is saved with that act and no typed name', rec && rec.actId === 's-sablea' && rec.client === '' && (await sheetNamed(page, 'Add to your lists?').count()) === 0, JSON.stringify(rec && { a: rec.actId, c: rec.client }));
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('the old owls'); await sleep(80);
  ok('“the old owls” is Owl Parliament, and the line says so', (await box(f, 'actId').getAttribute('data-id')) === 'c-owl' && (await stateOf(f, 'actId')) === '✓ In your acts, as Owl Parliament', await stateOf(f, 'actId'));

  /* ---- 6. ▾, and a tap ---- */
  await box(f, 'actId').fill('');
  await f.locator('input[data-key="actId"] + .cb-all').click(); await sleep(120);
  const nActs = (await counts(page)).acts;
  ok('▾ lists every act', (await f.locator('[id$="-actId-list"] .cb-opt').count()) === nActs && (await f.locator('input[data-key="actId"] + .cb-all').getAttribute('aria-expanded')) === 'true');
  const sabre = f.locator('[id$="-actId-list"] .cb-opt[data-id="c-sabre"]'), at = await sabre.boundingBox();
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); await sleep(150);
  ok('a tap on an option picks it, and the box keeps the focus without the keyboard (inputmode none)', (await box(f, 'actId').inputValue()) === 'Sabre' && (await box(f, 'actId').getAttribute('data-id')) === 'c-sabre' && await focusedIs(page, 'input[data-key="actId"]') && (await box(f, 'actId').getAttribute('inputmode')) === 'none');
  await page.keyboard.press('End'); await sleep(50);
  ok('…which comes back at the next key', (await box(f, 'actId').getAttribute('inputmode')) === null);

  /* ---- 7. the venue ---- */
  await typePick(f, 'venueId', 'harb', 'Harbour Hall'); await sleep(120);
  ok('a saved venue picked by typing hides the address box and shows its address', !(await f.locator('[data-key="address"]').isVisible()) && /Pier Road/.test(await f.locator('.bk-venue-note').innerText()) && (await box(f, 'venueId').getAttribute('data-id')) === 's-harbour');
  await box(f, 'venueId').fill('lantern r'); await sleep(80);
  ok('…the box unlinked again as it is changed, its address box back', (await box(f, 'venueId').getAttribute('data-id')) === '' && await f.locator('[data-key="address"]').isVisible() && (await f.locator('.bk-venue-note').textContent()) === '');
  await typePick(f, 'venueId', 'lantern r', 'The Lantern Rooms'); await sleep(120);
  ok('…and an empty contact fills from the venue picked', (await f.locator('[data-key="contactName"]').inputValue()) === 'Rosa Lind' && (await f.locator('[data-key="contactPhone"]').inputValue()) === '+1 555 0170' && /Quay Street/.test(await f.locator('.bk-venue-note').innerText()));
  for (const k of ['contactName', 'contactPhone', 'contactEmail']) await f.locator(`[data-key="${k}"]`).fill('');
  await box(f, 'venueId').fill('The Moth Club'); await sleep(100);
  ok('a new name shows the address box and the line “Not in your venues yet. You’ll be asked whether to add it.”', await f.locator('[data-key="address"]').isVisible() && (await stateOf(f, 'venueId')) === 'Not in your venues yet. You’ll be asked whether to add it.' && (await box(f, 'venueId').getAttribute('data-id')) === '');

  /* ---- 8. the question, both new ---- */
  const D = dayIso(3);
  await box(f, 'actId').fill('New Band'); await sleep(60);
  await f.locator('[data-key="address"]').fill('Valette Street, Hackney');
  await f.locator('[data-key="date"]').fill(D);
  await f.locator('[data-key="setTime"]').fill('21:00');
  let n0 = await counts(page);
  await f.locator('button[type="submit"]').click();
  let q = sheetNamed(page, 'Add to your lists?'); await q.waitFor(); await sleep(250);
  const qs = await q.evaluate(el => ({ q: el.querySelector('#bk-add-q').textContent, why: el.querySelector('#bk-add-why').textContent, btns: [...el.querySelectorAll('button[id^="bk-add"]')].map(b => b.textContent), desc: el.getAttribute('aria-describedby'), focus: document.activeElement === el }));
  ok('both new: “Add to your lists?” asks about both, word for word', qs.q === '“New Band” and “The Moth Club” aren’t in your lists yet. Add them?' && qs.why === 'Once added, they’re there to pick next time. Whatever you choose, the show keeps both names.', JSON.stringify(qs));
  ok('…with Add both, Just the act, Just the venue, Neither and Back to the form', JSON.stringify(qs.btns) === JSON.stringify(['Add both', 'Just the act', 'Just the venue', 'Neither', 'Back to the form']), qs.btns.join(' | '));
  ok('…the dialog described by the question and its why, and no answer focused', qs.desc === 'bk-add-q bk-add-why' && qs.focus);
  await q.locator('#bk-add-back').click(); await sleep(200);
  ok('Back to the form: the form with both names, nothing stored, the focus in the band box', await f.isVisible() && (await box(f, 'actId').inputValue()) === 'New Band' && (await box(f, 'venueId').inputValue()) === 'The Moth Club' && JSON.stringify(await counts(page)) === JSON.stringify(n0) && await focusedIs(page, 'input[data-key="actId"]'));
  await f.locator('button[type="submit"]').click();
  q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  await q.locator('#bk-add-none').click(); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  const typed = await byTitle(page, 'New Band @ The Moth Club');
  ok('Neither: nothing new in any list, the show kept with both as typed', typed && !typed.actId && typed.client === 'New Band' && !typed.venueId && typed.venueName === 'The Moth Club' && typed.address === 'Valette Street, Hackney' && JSON.stringify(await counts(page)) === JSON.stringify({ ...n0, bookings: n0.bookings + 1 }), JSON.stringify(typed));
  const TID = typed.id;
  // Just the act
  const colours = await store(page, s => s.db.acts.map(a => a.color));
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('Band Two'); await box(f, 'venueId').fill('Hall Two'); await f.locator('[data-key="address"]').fill('2 Hall Street');
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  await q.locator('#bk-add-act').click(); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  let a2 = await actNamed(page, 'Band Two'); rec = await byTitle(page, 'Band Two @ Hall Two');
  ok('Just the act: one new act, in a colour no other act had, and the show linked to it', a2 && !colours.includes(a2.color) && (await store(page, s => s.db.acts.filter(a => a.name === 'Band Two').length)) === 1 && rec && rec.actId === a2.id && rec.client === '', JSON.stringify({ c: a2 && a2.color, colours }));
  ok('…the venue kept as typed, with its address', rec && rec.venueId === '' && rec.venueName === 'Hall Two' && rec.address === '2 Hall Street' && !(await venueNamed(page, 'Hall Two')));
  // Add both
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('Band Three'); await box(f, 'venueId').fill('Hall Three'); await f.locator('[data-key="address"]').fill('3 Hall Street\nTown');
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  await q.locator('#bk-add-both').click(); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  const a3 = await actNamed(page, 'Band Three'), v3 = await venueNamed(page, 'Hall Three'); rec = await byTitle(page, 'Band Three @ Hall Three');
  ok('Add both: the act, and a venue of kind venue with the address typed and its house rules stored empty', a3 && v3 && v3.kind === 'venue' && v3.address === '3 Hall Street\nTown' && JSON.stringify(v3.rules) === '{}' && v3.rulesNote === '' && v3.rulesTone === '', JSON.stringify(v3));
  ok('…and the show linked to both, nothing typed left on it', rec && rec.actId === a3.id && rec.venueId === v3.id && rec.client === '' && rec.venueName === '' && rec.address === '', JSON.stringify(rec && { a: rec.actId, v: rec.venueId, c: rec.client, n: rec.venueName }));
  // A session's place is a studio, a rehearsal's a rehearsal room; one new: its own question
  f = await newForm(page, 'session', 'New studio session');
  await box(f, 'actId').fill('Juno'); await box(f, 'venueId').fill('Studio Nine');
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  ok('a session’s question names the studio session, and its place the studio: “Just the studio”', (await q.locator('#bk-add-why').textContent()) === 'Once added, they’re there to pick next time. Whatever you choose, the studio session keeps both names.' && (await q.locator('#bk-add-venue').textContent()) === 'Just the studio', await q.locator('#bk-add-venue').textContent());
  await q.locator('#bk-add-venue').click(); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  const v9 = await venueNamed(page, 'Studio Nine'); rec = await byTitle(page, 'Juno @ Studio Nine');
  ok('Just the studio on a session: a studio, linked, and the artist kept as typed', v9 && v9.kind === 'studio' && rec && rec.venueId === v9.id && rec.client === 'Juno' && !rec.actId && !(await actNamed(page, 'Juno')), JSON.stringify(v9 && v9.kind));
  /* ---- 9. one new ---- */
  f = await newForm(page, 'rehearsal', 'New rehearsal');
  await typePick(f, 'actId', 'owl', 'The Night Owls'); await box(f, 'venueId').fill('Room Nine');
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  const one = await q.evaluate(el => ({ q: el.querySelector('#bk-add-q').textContent, why: el.querySelector('#bk-add-why').textContent, btns: [...el.querySelectorAll('button[id^="bk-add"]')].map(b => b.id + ':' + b.textContent) }));
  ok('one new (a venue): its own question, Yes, add it / No, keep it as typed / Back to the form', one.q === '“Room Nine” isn’t in your venues yet. Add it?' && one.why === 'Once added, it’s there to pick next time. Whatever you choose, the rehearsal keeps the name.' && JSON.stringify(one.btns) === JSON.stringify(['bk-add-yes:Yes, add it', 'bk-add-no:No, keep it as typed', 'bk-add-back:Back to the form']), JSON.stringify(one));
  await q.locator('#bk-add-yes').click(); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  const r9 = await venueNamed(page, 'Room Nine');
  ok('…Yes on a rehearsal: a rehearsal room, linked', r9 && r9.kind === 'rehearsal' && (await byTitle(page, 'The Night Owls @ Room Nine') || {}).venueId === r9.id);
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('Solo Band'); await typePick(f, 'venueId', 'lant', 'The Lantern Rooms');
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
  ok('one new (a band): ““Solo Band” isn’t in your acts yet. Add it?”', (await q.locator('#bk-add-q').textContent()) === '“Solo Band” isn’t in your acts yet. Add it?' && (await q.locator('#bk-add-why').textContent()) === 'Once added, it’s there to pick next time. Whatever you choose, the show keeps the name.');
  /* ---- 11. a double click on Yes, a held Enter ---- */
  n0 = await counts(page);
  await q.locator('#bk-add-yes').dblclick(); await sleep(500);
  ok('a double click on Yes saves one show and one act', JSON.stringify(await counts(page)) === JSON.stringify({ ...n0, acts: n0.acts + 1, bookings: n0.bookings + 1 }) && (await store(page, s => s.db.acts.filter(a => a.name === 'Solo Band').length)) === 1 && (await page.locator('.sheet').count()) === 0, JSON.stringify(await counts(page)));
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('Held Band'); await box(f, 'actId').focus();
  n0 = await counts(page);
  await page.keyboard.down('Enter'); await sleep(30);
  for (let i = 0; i < 6; i++) { await page.keyboard.down('Enter'); await sleep(40); }
  await page.keyboard.up('Enter'); await sleep(250);
  ok('a held Enter asks once, answers nothing and stores nothing', (await sheetNamed(page, 'Add to your lists?').count()) === 1 && await f.isVisible() && JSON.stringify(await counts(page)) === JSON.stringify(n0));
  await page.keyboard.press('Escape'); await sleep(200);
  ok('Escape on the question is Back to the form: nothing stored, the focus in the band box', (await sheetNamed(page, 'Add to your lists?').count()) === 0 && await f.isVisible() && await focusedIs(page, 'input[data-key="actId"]') && JSON.stringify(await counts(page)) === JSON.stringify(n0));

  /* ---- 10. edits ---- */
  await closeSheets(page);
  await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id)), TID); await page.waitForSelector('.bk-page .bk-edit');
  await page.click('.bk-page .bk-edit'); f = sheetNamed(page, 'Edit show'); await f.waitFor(); await sleep(120);
  ok('an edit opens with the band and venue as typed, unlinked: “Typed, not picked from your acts.”', (await box(f, 'actId').inputValue()) === 'New Band' && (await box(f, 'actId').getAttribute('data-id')) === '' && (await stateOf(f, 'actId')) === 'Typed, not picked from your acts.' && (await stateOf(f, 'venueId')) === 'Typed, not picked from your venues.');
  await f.locator('[data-key="title"]').fill('');
  await f.locator('button[type="submit"]').click(); await sleep(400);
  ok('…saved keeping them asks nothing', (await sheetNamed(page, 'Add to your lists?').count()) === 0 && (await f.count()) === 0);
  await page.click('.bk-page .bk-edit'); f = sheetNamed(page, 'Edit show'); await f.waitFor(); await sleep(120);
  await box(f, 'actId').fill('New Band Two');
  await f.locator('button[type="submit"]').click(); await sleep(300);
  ok('…a changed name asks', (await sheetNamed(page, 'Add to your lists?').count()) === 1 && (await sheetNamed(page, 'Add to your lists?').locator('#bk-add-q').textContent()) === '“New Band Two” isn’t in your acts yet. Add it?');
  await closeSheets(page);
  const OLD = (await store(page, (s, d) => s.upsert('bookings', { kind: 'show', status: 'confirmed', date: d, actId: '', client: 'Sable', venueName: 'Somewhere', address: '' }).id, dayIso(12)));
  await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id)), OLD); await page.waitForSelector('.bk-page .bk-edit');
  await page.click('.bk-page .bk-edit'); f = sheetNamed(page, 'Edit show'); await f.waitFor(); await sleep(120);
  ok('an old booking whose typed name is exactly a saved act’s opens unlinked', (await box(f, 'actId').inputValue()) === 'Sable' && (await box(f, 'actId').getAttribute('data-id')) === '');
  await f.locator('button[type="submit"]').click(); await sleep(400);
  rec = await store(page, (s, id) => s.byId('bookings', id), OLD);
  ok('…and stays so when saved untouched, with no question', rec.actId === '' && rec.client === 'Sable' && (await sheetNamed(page, 'Add to your lists?').count()) === 0);

  /* ---- 12. a session ---- */
  f = await newForm(page, 'session', 'New studio session');
  ok('a session has no “Artist or client” box: the act box says who the session is for', !(await f.locator('[data-key="client"]').count()) && (await box(f, 'actId').getAttribute('placeholder')) === 'Who the session is for' && !/Artist or client/.test(await f.innerText()));
  await box(f, 'actId').fill('Juno Two'); await sleep(60);
  await typePick(f, 'actId', 'sa', 'Sable'); await f.locator('[data-key="title"]').fill('Picked after typing');
  await f.locator('button[type="submit"]').click(); await sleep(500);
  rec = await byTitle(page, 'Picked after typing');
  ok('…a name typed, then an act picked: the act, and no typed name kept', rec && rec.actId === 's-sablea' && rec.client === '' && (await sheetNamed(page, 'Add to your lists?').count()) === 0, JSON.stringify(rec && { a: rec.actId, c: rec.client }));

  /* ---- 13. a typed band reads everywhere a booking's band reads ---- */
  await store(page, (s, d) => s.upsert('bookings', { id: 'c-clash', kind: 'show', status: 'confirmed', date: d, actId: 's-owls', venueId: 's-harbour', setTime: '21:00' }), D);
  await sleep(150);
  const reads = await page.evaluate(id => Promise.all(['./js/store.js', './js/model.js', './js/bookings-cal.js', './js/daysheet.js', './js/ics.js', './js/show-common.js', './js/pages/bookings.js', './js/search.js'].map(p => import(p))).then(async ([s, m, cal, ds, ics, sc, bk, se]) => {
    const b = s.byId('bookings', id);
    s.update(d => { d.profile.name = ''; d.profile.business = ''; d.profile.updatedAt = Date.now(); });
    await se.searchReady();
    const ical = ics.bookingIcs(b);
    const merged = s.mergeDb({ ...JSON.parse(s.exportJSON()), bookings: [] }, JSON.parse(s.exportJSON()));
    return {
      title: m.bookingTitle(b), card: cal.bookingCard(b).textContent, overlap: m.overlapText(s.byId('bookings', 'c-clash')),
      search: (se.searchAll('new band').gigs || []).includes(id), sheet: ds.daySheetData(b).title,
      ics: /SUMMARY:New Band @ The Moth Club/.test(ical) && /Artist: New Band/.test(ical.replace(/\r\n /g, '')),
      head: sc.docHead(b, 'Settlement')[0].querySelector('.cs-brand').textContent, copy: bk.copyOf(b, '2031-01-01').client,
      norm: s.normalise({ bookings: [{ id: 'x', kind: 'show', client: 42 }] }).bookings[0].client, merged: (merged.bookings.find(x => x.id === id) || {}).client,
    };
  }), TID);
  ok('the title: “New Band @ The Moth Club”, and the Coming up card says it', reads.title === 'New Band @ The Moth Club' && /New Band @ The Moth Club/.test(reads.card), reads.card);
  ok('another show that night overlaps with New Band', /Overlaps with New Band, 21:00/.test(reads.overlap), reads.overlap);
  ok('the search finds the show by the band typed', reads.search);
  ok('the day sheet, the calendar file (Artist: New Band) and a printed document’s head (no profile name: the band) read it', reads.sheet === 'New Band @ The Moth Club' && reads.ics && reads.head === 'New Band', JSON.stringify([reads.sheet, reads.head]));
  ok('a duplicate, the store’s clean-up of what is brought in (a number becomes text) and Google Drive’s merge keep it', reads.copy === 'New Band' && reads.norm === '42' && reads.merged === 'New Band', JSON.stringify([reads.copy, reads.norm, reads.merged]));
  await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id)), TID); await page.waitForSelector('.bk-page .bk-hero'); await sleep(200);
  ok('the booking’s page shows the band typed in its act row', (await page.locator('.bk-act-row .bk-client').innerText()) === '🎙 New Band');
  await toMonth(page);
  const square = await page.locator(`.bk-day[data-date="${D}"]`).first().getAttribute('aria-label');
  ok('a day square’s spoken name says it', /New Band @ The Moth Club/.test(square || ''), square);
  // The shows' spreadsheet (Money), read from the saved file: a show today is always in this year's.
  await store(page, (s, d) => s.upsert('bookings', { kind: 'show', status: 'confirmed', date: d, client: 'Sheet Band', venueName: 'Sheet Hall' }), dayIso(0));
  await page.evaluate(() => window.logiGo('money')); await page.waitForSelector('#page .page-head .more-btn');
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, /^Shows and settlements /)]);
  const csvText = fs.readFileSync(await dl.path(), 'utf8');
  ok('the shows’ spreadsheet has the band typed in its Act column', /,Sheet Band,Sheet Hall,/.test(csvText), csvText.split('\n').filter(l => /Sheet/.test(l)).join(' / '));
  const round = await store(page, (s, id) => { const file = s.exportJSON(); s.replaceAll(JSON.parse(file)); return s.byId('bookings', id).client; }, TID);
  ok('a backup file brought back keeps it', round === 'New Band', round);
  // Who a rehearsal's or diary entry's invoice is for does not change with how its band was put in (js/money.js partyTo).
  const to = await page.evaluate(() => import('./js/money.js').then(m => {
    const base = { invoice: { number: 'INV-1', status: 'draft', lines: [], payments: [] }, status: 'confirmed', date: '2031-02-01', title: 'Radio session', contact: { name: 'Jo Producer', role: 'Producer' }, venueName: 'Studio Nine' };
    const read = (kind, band) => m.snapshot({ ...base, kind, id: `to-${kind}`, ...band }, 'invoice').to;
    return ['rehearsal', 'other'].map(k => [read(k, { actId: '', client: 'New Band' }), read(k, { actId: 's-owls', client: '' })]);
  }));
  ok('a rehearsal’s or diary entry’s invoice is for its contact alone, the band typed or picked', to.every(([typed, picked]) => JSON.stringify(typed) === '["Jo Producer, Producer"]' && JSON.stringify(picked) === JSON.stringify(typed)), JSON.stringify(to));

  /* ---- 14. the score row, as the Audiophile ---- */
  await setRole(page, 'audiophile');
  const PAST = await store(page, (s, d) => s.upsert('bookings', { kind: 'show', status: 'confirmed', date: d, client: 'The Moths', venueName: 'The Moth Club', address: '' }).id, dayIso(-3));
  await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id)), PAST); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  ok('a past gig with a band typed: “The Moths isn’t in your bands yet. Add them to score this gig.” and “+ Add to Bands”', (await page.locator('.bk-score-typed .bk-score-text').innerText()) === 'The Moths isn’t in your bands yet. Add them to score this gig.' && (await page.locator('#bk-score-add').innerText()) === '+ Add to Bands' && (await page.locator('#bk-score-add').getAttribute('aria-label')) === 'Add The Moths to your bands');
  const step = await page.evaluate(() => import('./js/pages/bookings.js').then(m => (m.bookings.tutorial().find(s => s.title === 'Score this show') || {}).text || ''));
  ok('…and its walkthrough step says to add them', step === 'Add them to your bands, then score the night here. It goes on their card.', step);
  await page.click('#bk-score-add'); await sleep(500);
  const moths = await actNamed(page, 'The Moths'); rec = await store(page, (s, id) => s.byId('bookings', id), PAST);
  ok('a tap makes the band and links the gig', moths && rec.actId === moths.id && rec.client === '');
  ok('…says so, and the focus is on ★ Score The Moths', (await page.locator('.toast').allTextContents()).includes('The Moths is in your bands now.') && await focusedIs(page, '#bk-score') && /Score The Moths/.test(await page.locator('#bk-score').innerText()));
  const SAB = await store(page, (s, d) => s.upsert('bookings', { kind: 'show', status: 'confirmed', date: d, client: 'Sable', venueName: 'The Moth Club' }).id, dayIso(-4));
  await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id)), SAB); await sleep(400);
  ok('with a saved band of that name, the “Pick the band” row stays', (await page.locator('#bk-score-act').count()) === 1 && (await page.locator('#bk-score-add').count()) === 0);

  /* ---- 14b. two saved names that fold the same ---- */
  await store(page, s => {
    s.upsert('acts', { id: 'c-sable2', name: 'SABLÉ' });
    s.upsert('venues', { id: 'v-hall2', name: 'harbour hall', kind: 'venue', address: 'Other Street 9', rules: {} });
    s.upsert('venues', { id: 'v-o2a', name: 'O2 Academy', kind: 'venue', address: '211 Stockwell Road, Brixton', rules: {} });
    s.upsert('venues', { id: 'v-o2b', name: 'O2 Academy', kind: 'venue', address: '55 Cookridge Street, Leeds', rules: {} });
  });
  await sleep(200);
  f = await newForm(page, 'show', 'New gig'); // the Audiophile's words
  const boxNow = async key => ({ id: await box(f, key).getAttribute('data-id'), tied: await box(f, key).getAttribute('data-tied'), line: await stateOf(f, key), list: await listShown(f, key) });
  await box(f, 'actId').fill('SABLÉ'); await sleep(100);
  let cb = await boxNow('actId');
  ok('Sable and SABLÉ saved: “SABLÉ” typed to the letter is SABLÉ, “✓ In your bands”', cb.id === 'c-sable2' && cb.tied === null && cb.line === '✓ In your bands', JSON.stringify(cb));
  await box(f, 'actId').fill('SABLE'); await sleep(100);
  cb = await boxNow('actId');
  const both = (await optNames(f, 'actId')).slice(0, 2).sort().join(' + ');
  ok('…“SABLE” is both: neither linked (data-tied 2), the list open with both first, “Two of your bands have this name. Pick the one you mean from the list.”', cb.id === '' && cb.tied === '2' && cb.list && both === 'SABLÉ + Sable' && cb.line === 'Two of your bands have this name. Pick the one you mean from the list.', JSON.stringify({ ...cb, both }));
  await box(f, 'venueId').fill('Harbour Hall'); await sleep(100);
  cb = await boxNow('venueId');
  ok('a venue “Harbour Hall” typed to the letter is the saved Harbour Hall (Pier Road), not “harbour hall”', cb.id === 's-harbour' && cb.line === '✓ In your venues' && /Pier Road/.test(await f.locator('.bk-venue-note').innerText()), JSON.stringify(cb));
  await box(f, 'venueId').fill('harbour hall'); await sleep(100);
  cb = await boxNow('venueId');
  ok('…and “harbour hall” is “harbour hall” (Other Street 9)', cb.id === 'v-hall2' && /Other Street 9/.test(await f.locator('.bk-venue-note').innerText()), JSON.stringify(cb));
  await box(f, 'venueId').fill('O2 Academy'); await sleep(100);
  cb = await boxNow('venueId');
  const towns = await f.locator('[id$="-venueId-list"] .cb-opt[aria-label^="O2 Academy, "]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
  ok('two venues called O2 Academy: neither linked, the line asks for a pick, the list tells them apart by their address', cb.id === '' && cb.tied === '2' && cb.line === 'Two of your venues have this name. Pick the one you mean from the list.' && towns.some(t => /Brixton/.test(t)) && towns.some(t => /Leeds/.test(t)), JSON.stringify({ ...cb, towns }));
  await f.locator('[data-key="title"]').fill('Tied names'); await f.locator('[data-key="date"]').fill(dayIso(-5));
  n0 = await counts(page);
  await f.locator('button[type="submit"]').click(); await sleep(600);
  rec = await byTitle(page, 'Tied names');
  const n1 = await counts(page);
  ok('…Add with both tied: no “Add to your lists?”, nothing added to the lists, the gig kept with both names as typed', (await sheetNamed(page, 'Add to your lists?').count()) === 0 && rec && rec.actId === '' && rec.client === 'SABLE' && rec.venueId === '' && rec.venueName === 'O2 Academy' && n1.acts === n0.acts && n1.venues === n0.venues && n1.bookings === n0.bookings + 1, JSON.stringify({ rec: rec && [rec.actId, rec.client, rec.venueId, rec.venueName], n0, n1 }));
  await page.waitForSelector('.bk-page .bk-hero'); await sleep(250);
  ok('…its score row says “Pick the band”: two of the bands have that name', (await page.locator('#bk-score-act').count()) === 1 && (await page.locator('#bk-score-add').count()) === 0);
  f = await newForm(page, 'show', 'New gig');
  await typePick(f, 'venueId', 'o2', 'O2 Academy, 55 Cookridge Street, Leeds'); await sleep(120);
  cb = await boxNow('venueId');
  ok('a pick from the list links the one picked (Leeds), “✓ In your venues”', cb.id === 'v-o2b' && cb.tied === null && cb.line === '✓ In your venues' && /Leeds/.test(await f.locator('.bk-venue-note').innerText()), JSON.stringify(cb));
  await typePick(f, 'actId', 'sab', 'SABLÉ'); await sleep(120);
  await box(f, 'actId').fill('Sablé'); await sleep(100);
  cb = await boxNow('actId');
  ok('…a band picked stays picked while its name is still what is typed, and the line names it (“✓ In your bands, as SABLÉ”)', cb.id === 'c-sable2' && cb.line === '✓ In your bands, as SABLÉ', JSON.stringify(cb));
  // A double click on Add on a wide screen: the second click lands on the question's backdrop, which leaves it up.
  await page.setViewportSize({ width: 1280, height: 800 }); await sleep(200);
  f = await newForm(page, 'show', 'New gig');
  await box(f, 'actId').fill('Dbl Band'); await sleep(80);
  n0 = await counts(page);
  const add = await f.locator('button[type="submit"]').boundingBox();
  await page.mouse.dblclick(add.x + add.width / 2, add.y + add.height / 2); await sleep(500);
  ok('1280 px: a double click on Add opens “Add to your lists?” and it stays up; nothing stored', (await sheetNamed(page, 'Add to your lists?').count()) === 1 && await f.isVisible() && JSON.stringify(await counts(page)) === JSON.stringify(n0));
  await page.mouse.click(8, 8); await sleep(300);
  ok('…a click on its backdrop leaves it up too (✕, Escape and Back to the form close it)', (await sheetNamed(page, 'Add to your lists?').count()) === 1 && JSON.stringify(await counts(page)) === JSON.stringify(n0));
  await page.click('#bk-add-back'); await sleep(200);
  ok('…Back to the form: the form, nothing stored', (await sheetNamed(page, 'Add to your lists?').count()) === 0 && await f.isVisible() && JSON.stringify(await counts(page)) === JSON.stringify(n0));
  await closeSheets(page);
  await page.setViewportSize({ width: 420, height: 900 }); await sleep(200);

  /* ---- 15. the role's words ---- */
  for (const [role, label, many, word, noun] of [['audiophile', 'Band', 'bands', 'band', 'gig'], ['producer', 'Artist', 'artists', 'artist', 'show'], ['band', 'Band', 'bands', 'band', 'show'], ['manager', 'Act', 'acts', 'act', 'show'], ['solo', 'Act', 'acts', 'act', 'show'], ['all', 'Act', 'acts', 'act', 'show'], ['scout', 'Act', 'acts', 'act', 'show']]) {
    await setRole(page, role);
    f = await newForm(page, 'show', `New ${noun}`); // the Audiophile's “New gig”, everyone else’s “New show”
    await box(f, 'actId').fill('owl'); await sleep(60);
    const picking = await stateOf(f, 'actId');
    await box(f, 'actId').fill('Nobody Yet'); await box(f, 'venueId').fill('Nowhere Yet'); await sleep(60);
    const words = { label: (await f.locator('label[for$="-actId"]').innerText()).trim(), all: await f.locator('input[data-key="actId"] + .cb-all').getAttribute('aria-label'), line: await stateOf(f, 'actId') };
    ok(`${role}: while the list shows saved names (“owl”) the line says “Pick one from the list, or keep typing for a new name.”`, picking === 'Pick one from the list, or keep typing for a new name.', picking);
    await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor();
    Object.assign(words, { just: await q.locator('#bk-add-act').textContent(), place: await q.locator('#bk-add-venue').textContent(), why: await q.locator('#bk-add-why').textContent(), help: await helpOf(page, 'Add to your lists?') });
    ok(`${role}: the box, its ▾, its line and the question in the role’s words (${label}, ${many}, “Just the ${word}”, “Just the venue”, “the ${noun} keeps…”)`, words.label === label && words.all === `All your ${many}` && words.line === `Not in your ${many} yet. You’ll be asked whether to add it.` && words.just === `Just the ${word}` && words.place === 'Just the venue' && words.why === `Once added, they’re there to pick next time. Whatever you choose, the ${noun} keeps both names.`, JSON.stringify(words));
    ok(`${role}: …and its walkthrough says a name not added “stays on the ${noun} as typed”`, words.help === `Added, a name goes on its list, ready to pick next time you type it. A name you don’t add stays on the ${noun} as typed. Back to the form, or ✕, saves nothing.`, words.help);
  }
  // A producer's studio session: the artist and the studio, in the producer's words, wherever the question names them.
  await closeSheets(page);
  await setRole(page, 'producer');
  f = await newForm(page, 'session', 'New studio session');
  const sess = { label: (await f.locator('label[for$="-actId"]').innerText()).trim(), all: await f.locator('input[data-key="actId"] + .cb-all').getAttribute('aria-label'),
    place: (await f.locator('label[for$="-venueId"]').innerText()).trim(), placeAll: await f.locator('input[data-key="venueId"] + .cb-all').getAttribute('aria-label') };
  ok('producer: a studio session’s boxes are Artist (▾ “All your artists”) and Studio (▾ “All your venues”)', sess.label === 'Artist' && sess.all === 'All your artists' && sess.place === 'Studio' && sess.placeAll === 'All your venues', JSON.stringify(sess));
  await box(f, 'actId').fill('Kit Juno'); await box(f, 'venueId').fill('Studio Ten'); await page.keyboard.press('Tab'); await sleep(60);
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor(); await sleep(150);
  const sq = await q.evaluate(el => ({ q: el.querySelector('#bk-add-q').textContent, why: el.querySelector('#bk-add-why').textContent, btns: [...el.querySelectorAll('.bk-add-answers button')].map(b => b.textContent) }));
  ok('producer: both new on a studio session: “Add both | Just the artist | Just the studio | Neither”, the studio session keeps both names', sq.q === '“Kit Juno” and “Studio Ten” aren’t in your lists yet. Add them?' && sq.why === 'Once added, they’re there to pick next time. Whatever you choose, the studio session keeps both names.' && JSON.stringify(sq.btns) === JSON.stringify(['Add both', 'Just the artist', 'Just the studio', 'Neither']), JSON.stringify(sq));
  const sHelp = await helpOf(page, 'Add to your lists?');
  ok('producer: …and its walkthrough says “stays on the studio session as typed”', sHelp === 'Added, a name goes on its list, ready to pick next time you type it. A name you don’t add stays on the studio session as typed. Back to the form, or ✕, saves nothing.', sHelp);
  await closeSheets(page);
  await setRole(page, 'all');

  /* ---- 16. room for the list ---- */
  await page.setViewportSize({ width: 420, height: 560 }); await sleep(200);
  f = await newForm(page, 'show', 'New show');
  await box(f, 'venueId').scrollIntoViewIfNeeded(); await box(f, 'venueId').fill('a'); await sleep(200);
  const room = await f.evaluate(form => {
    const list = form.querySelector('[id$="-venueId-list"]'), r = list.getBoundingClientRect(), bar = form.querySelector('.form-actions').getBoundingClientRect();
    const hit = parseFloat(getComputedStyle(list).getPropertyValue('--hit'));
    return { top: r.top, bottom: r.bottom, h: r.height, bar: bar.top, vh: innerHeight, hit, shown: !list.hidden };
  });
  ok('on a short screen (a phone’s keyboard up) the open list is on screen, above the Save bar, at least two rows tall', room.shown && room.top >= 0 && room.bottom <= room.vh && room.bottom <= room.bar + 1 && room.h >= 2 * room.hit - 1, JSON.stringify(room));
  await page.setViewportSize({ width: 420, height: 900 }); await sleep(150);
  await closeSheets(page);
  // 320 px with extra-large text
  await page.evaluate(() => localStorage.setItem('tourbook-prefs', JSON.stringify({ text: 'xlarge' })));
  await page.setViewportSize({ width: 320, height: 640 }); await page.reload(); await page.waitForSelector('#deck .dk-next'); await sleep(200);
  f = await newForm(page, 'show', 'New show');
  await box(f, 'actId').fill('A band with a rather long name indeed'); await box(f, 'venueId').fill('o'); await sleep(150);
  const narrow = await f.evaluate(form => { const s = form.closest('.sheet').getBoundingClientRect(); return [...form.querySelectorAll('.cb input, .cb-list, .cb-opt')].filter(el => el.offsetParent).every(el => el.getBoundingClientRect().right <= s.right + 0.5 && el.getBoundingClientRect().left >= s.left - 0.5); });
  const px = el => parseFloat(getComputedStyle(el).fontSize);
  const sized = await f.evaluate(form => { const px = el => parseFloat(getComputedStyle(el).fontSize), name = form.querySelector('[id$="-venueId-list"] .cb-name'), sub = form.querySelector('.cb-state');
    return { rem: px(document.documentElement), name: name ? px(name) : 0, line: sub ? px(sub) : 0 }; });
  await f.locator('button[type="submit"]').click(); q = sheetNamed(page, 'Add to your lists?'); await q.waitFor(); await sleep(150);
  sized.q = await q.locator('#bk-add-q').evaluate(px);
  sized.answers = await q.locator('.bk-add-answers .btn').evaluateAll(els => els.map(el => parseFloat(getComputedStyle(el).fontSize)));
  ok('extra-large text: an option’s name, the question “…aren’t in your lists yet. Add them?” and its answers are 1rem, so they grow with the lines under them (Settings → Text size)', sized.rem > 20 && sized.name === sized.rem && sized.q === sized.rem && sized.answers.length === 4 && sized.answers.every(x => x === sized.rem) && sized.line > 16, JSON.stringify(sized));
  const wrap = await q.evaluate(el => { const s = el.getBoundingClientRect(); return [...el.querySelectorAll('.bk-add-answers .btn, #bk-add-q')].every(b => b.getBoundingClientRect().right <= s.right + 0.5) && document.documentElement.scrollWidth <= innerWidth; });
  ok('at 320 px with extra-large text: no box or list wider than the sheet, the answers wrap, no sideways scroll', narrow && wrap && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await closeSheets(page);
  await page.evaluate(() => localStorage.removeItem('tourbook-prefs'));

  /* ---- 18. pure ---- */
  const pure = await page.evaluate(() => Promise.all([import('./js/model.js'), import('./js/search.js'), import('./js/combo.js')]).then(([m, se, c]) => {
    const items = [{ id: 'a', name: 'Owl Parliament', names: ['Owl Parliament', 'The Night Owls'] }, { id: 'b', name: 'The Night Owls', names: ['The Night Owls'] }, { id: 'c', name: 'Night Owls Two', names: ['Night Owls Two'] }];
    return {
      same: m.fold === se.fold && m.actNames === se.actNames,
      rank: c.rankMatches(items, 'night owls').map(r => r.item.id + (r.earlier ? '*' : '')),
      exact: c.exactOf(items, 'THE NIGHT OWLS').id, kept: c.exactOf(items, 'the night owls', 'a').id, none: c.exactOf(items, '') === null && c.exactOf(items, 'night') === null,
      key: c.boxKey('  Motörhead   Tribute ') === 'motorhead tribute',
    };
  }));
  ok('the box compares names with the search’s own fold and actNames (now the model’s)', pure.same);
  ok('rankMatches: a name now before an earlier name of the same rank; exactOf: the name now first, the one picked kept while it fits, nothing for nothing', JSON.stringify(pure.rank) === JSON.stringify(['c', 'b', 'a*']) && pure.exact === 'b' && pure.kept === 'a' && pure.none && pure.key, JSON.stringify(pure));

  ok('no errors in the console', errors.length === 0, errors.join(' | '));
  await browser.close();

  /* ---- 17. read-only (the on leg): the licence's sheet, no question ---- */
  if (LEG === 'on') {
    const ended = { on: true, statusAt: Date.now(), first: Date.now() - 31 * DAY, seen: Date.now() - HOUR };
    const ro = await open({ init: `try { localStorage.setItem('tourbook-licence', ${JSON.stringify(JSON.stringify(ended))}); } catch (e) {}` });
    await ro.page.waitForSelector('.sheet.licence-over', { timeout: 8000 }).catch(() => {});
    await closeSheets(ro.page);
    const g = await newForm(ro.page, 'show', 'New show');
    await box(g, 'actId').fill('Read Only Band');
    await g.locator('button[type="submit"]').click(); await sleep(500);
    const shown = await ro.page.$$eval('.sheet', s => s.map(x => x.getAttribute('aria-label')));
    ok('read-only (free days over): Add with a new band brings the licence’s sheet, no question, and nothing is stored', shown.includes('Read-only until there is a licence') && !shown.includes('Add to your lists?') && JSON.stringify(await counts(ro.page)) === JSON.stringify({ acts: 0, venues: 0, bookings: 0 }), shown.join(' | '));
    ok('no errors in the console (read-only)', ro.errors.length === 0, ro.errors.join(' | '));
    await ro.browser.close();
  }
})().catch(e => { console.log('FAIL 14-typed-names crashed — ' + e.message); process.exit(1); });
