// House rules on a venue: the House rules part of the venue form (four groups, seventeen rules, three states with one
// tap, a tick-box in each button, the keyboard, what Save stores and Cancel does not), the chip on a show's card and on the venue's card (green,
// amber or red, with its words for a screen reader), the full rules on the venue's sheet and on the show's page, the
// levels reached through the form, free text shown as text, the bookings that carry no rules, backups and junk, that
// nothing about house rules leaves in a day sheet or a calendar file, every role, 320px with extra-large text in light
// and dark, every theme's contrast, the walkthroughs, and the keyboard alone (nothing in focus under the form's Save bar,
// where the focus is after Save and after the sheet closes). The model's own sums are checked in 07-groundwork.
const { open, ok, sleep, go, toMonth, menuRow } = require('../helpers.cjs');

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const flat = s => String(s).replace(/\s*\n\s*/g, ' / ');
const sheetOf = t => `.sheet[aria-label="${t}"]`;
const sheetTitle = page => page.evaluate(() => { const all = document.querySelectorAll('.sheet[aria-label]'); return all.length ? all[all.length - 1].getAttribute('aria-label') : ''; });
// The store and the model, kept on the page for the checks (again after every reload).
const hook = page => page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/model.js'), import('./js/pages/venues.js'), import('./js/venues-rules.js')]).then(([s, m, v, r]) => { window.__s = s; window.__m = m; window.__v = v; window.__r = r; }));
const rec = (page, list, id) => page.evaluate(([l, i]) => { const r = window.__s.byId(l, i); return r ? JSON.parse(JSON.stringify(r)) : null; }, [list, id]);
const put = async (page, list, r) => { await page.evaluate(([l, x]) => { window.__s.upsert(l, x); }, [list, r]); await sleep(200); };
const dayFromNow = (page, n) => page.evaluate(n => import('./js/util.js').then(u => { const d = new Date(); d.setDate(d.getDate() + n); return u.ymd(d); }), n);
// A show's page; its house rules are a one-line fold (#bk-rules), opened here so the full rules can be read (its open
// state is then remembered on the device for every show, as a person's would be).
const openB = async (page, id, { unfold = true } = {}) => {
  await page.evaluate(x => import('./js/pages/bookings.js').then(m => m.openBooking(x)), id); await page.waitForSelector('.bk-page'); await sleep(350);
  if (unfold && (await page.locator('#bk-rules:not([open])').count())) { await page.click('#bk-rules > summary'); await sleep(200); }
};
const setRole = async (page, id) => { await page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id); await sleep(400); };
const wide = page => page.evaluate(() => document.documentElement.scrollWidth);
// To the calendar with Coming up under it (Bookings keeps an open booking open within a visit).
const toCal = async page => { await go(page, 'bookings'); await toMonth(page); await page.waitForSelector('.bk-agenda .bk-card'); };
// Tap like a person: bring it to the middle of the sheet (clear of the form's Save bar), then click.
const tap = async (page, sel) => { await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await sleep(40); await page.click(sel); };

// A chip as drawn: its colour, what it shows, what a screen reader hears, and what it is made of. null when there is none.
const chip = (page, sel) => page.evaluate(s => {
  const c = document.querySelector(s + ' .vn-chip'); if (!c) return null;
  const shown = c.querySelector(':scope > [aria-hidden=true]'), said = c.querySelector(':scope > .sr-only');
  return { level: ['ok', 'some', 'strict'].filter(l => c.classList.contains('vn-chip-' + l)).join(), label: shown ? shown.textContent : '', spoken: said ? said.textContent : '', tag: c.tagName, kids: c.children.length, controls: c.querySelectorAll('button, a, input, select').length };
}, sel);
const chips = (page, sel) => page.locator(sel + ' .vn-chip').count();
// The full rules as drawn: the head line, the chip and the rows of the list.
const full = (page, sel) => page.evaluate(s => {
  const r = document.querySelector(s + ' .vn-rules'); if (!r) return null;
  const head = r.querySelector('.vn-rules-head strong'), dl = r.querySelector('dl.vn-rules-list');
  return { show: r.classList.contains('vn-rules-show'), head: head ? head.textContent : '', headShown: !!head && head.offsetParent !== null, chips: r.querySelectorAll('.vn-chip').length,
    rows: dl ? [...dl.querySelectorAll('dt')].map(dt => [dt.textContent, dt.nextElementSibling.textContent]) : null, controls: r.querySelectorAll('button, a, input, select, textarea').length, marked: r.querySelectorAll('b, i, em, script').length };
}, sel);

// Small words read at 4.5:1 or better: for each selector, the words of the first one on screen against the colour painted
// behind them (flat colours laid over each other up the page), in the light scheme of every theme at standard contrast.
// Gives the lowest ratio and its theme, or null when nothing on screen matches.
const inkLow = (page, sels) => page.evaluate(sels => import('./js/a11y.js').then(({ PALETTES }) => {
  const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const behind = el => { const chain = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); chain.push(c); if (c[3] === 1) break; } return chain.reduceRight((c, top) => over(top, c), [255, 255, 255, 1]); };
  const root = document.documentElement, was = { ...root.dataset }, out = {};
  for (const sel of sels) {
    const el = [...document.querySelectorAll(sel)].find(e => e.getClientRects().length && e.textContent.trim());
    if (!el) { out[sel] = null; continue; }
    let low = 99, where = '';
    for (const p of PALETTES) {
      Object.assign(root.dataset, { palette: p.id, scheme: 'light', contrast: 'normal' });
      const bg = behind(el), fg = over(rgba(getComputedStyle(el).color), bg), x = lum(fg), y = lum(bg), r = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      if (r < low) { low = r; where = p.name; }
    }
    out[sel] = [Math.round(low * 100) / 100, where];
  }
  Object.assign(root.dataset, was);
  return out;
}), sels);
/* ------------------------------- the form's part ------------------------------- */
const FORM = { add: sheetOf('Add venue'), edit: sheetOf('Edit venue') };
// Which answer a rule shows: 'yes', 'no' or '' (a pick-list: its value).
const shows = (page, id) => page.evaluate(id => {
  const row = [...document.querySelectorAll('.sheet .vn-rule')].filter(r => r.dataset.rule === id).pop();
  const sel = row.querySelector('select'); if (sel) return sel.value;
  return [...row.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.id.split('-').pop()).join('+');
}, id);
const press = (page, id, ans) => tap(page, `#vn-rule-${id}-${ans}`);
const pick = async (page, id, value) => { await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), '#vn-rule-' + id); await page.selectOption('#vn-rule-' + id, value); };
const openEdit = async (page, id) => { await page.evaluate(i => { window.__v.editVenue({ id: i }); }, id); await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250); };
const saveForm = async (page, which = 'edit') => { await page.click(FORM[which] + ' button[type=submit]'); await sleep(300); };
// Edit a venue's rules through its form: clear every answer, then set the ones given, the note and How strict.
async function setRules(page, id, { answers = {}, note = '', tone = '' } = {}) {
  await openEdit(page, id);
  const all = await page.evaluate(() => window.__m.HOUSE_RULES.map(r => [r.id, r.kind]));
  for (const [rule, kind] of all) {
    const want = answers[rule] || '', now = await shows(page, rule);
    if (now === want) continue;
    if (kind === 'pick') await pick(page, rule, want);
    else await press(page, rule, want || now); // a tap on the pressed one clears it
  }
  await page.fill(FORM.edit + ' [data-key=rulesNote]', note);
  await page.selectOption(FORM.edit + ' [data-key=rulesTone]', tone);
  await saveForm(page);
}
// Tab from the noise limit down the House rules part of an open venue form, to How strict: where the focus stopped
// (a rule's button or list by its id, a box by its key), and which of those stops were under the form's Save bar.
async function tabDown(page, form) {
  await page.focus(form + ' [data-key=noiseLimit]');
  const stops = [], under = [];
  for (let i = 0; i < 34; i++) {
    await page.keyboard.press('Tab'); await sleep(30);
    const at = await page.evaluate(sel => { const a = document.activeElement, b = a.getBoundingClientRect(), bar = document.querySelector(sel + ' .form-actions').getBoundingClientRect(), body = a.closest('.sheet-body').getBoundingClientRect(); return { id: a.dataset.key || a.id || a.tagName, clear: b.bottom <= bar.top + 0.5 && b.top >= body.top - 0.5 }; }, form);
    stops.push(at.id); if (!at.clear) under.push(at.id);
  }
  return { stops, under };
}
// The titles a walkthrough shows, stepping through it to the end.
async function tourTitles(page) {
  const out = [];
  await page.waitForSelector('.tour-card h2');
  for (let i = 0; i < 60 && await page.locator('.tour-card').count(); i++) { out.push({ title: await page.textContent('#tour-title'), text: await page.textContent('.tour-card .tour-body p') }); await page.click('.tour-actions .btn.primary'); await sleep(450); }
  if (await page.locator('.tour-card').count()) { await page.keyboard.press('Escape'); await sleep(200); }
  return out;
}

const all = []; // every console error of every browser below
(async () => {
  /* ======================= an empty Tourbook: the form, the owner's example, the levels ======================= */
  {
    const { browser, page, errors } = await open({ tab: 'venues' });
    const warns = []; page.on('console', m => { if (m.type() === 'warning' && /house rules/i.test(m.text())) warns.push(m.text()); });
    await page.waitForSelector('#page .vn-head');
    await hook(page);
    const M = await page.evaluate(() => ({ groups: window.__m.RULE_GROUPS, rules: window.__m.HOUSE_RULES.map(r => ({ id: r.id, group: r.group, kind: r.kind, label: r.label, icon: r.icon, options: r.options || null })), tones: window.__m.RULE_TONES }));

    /* ---------------- the block in the form ---------------- */
    await page.click('#vn-first');
    await page.waitForSelector(FORM.add + ' .vn-rules-edit');
    const order = await page.$$eval(FORM.add + ' form > *', els => els.map(f => (f.classList.contains('vn-rules-edit') ? 'HOUSE RULES' : (f.querySelector('[data-key]') || { dataset: {} }).dataset.key || (f.querySelector('.place') ? 'geo' : f.className))));
    const at = order.indexOf('noiseLimit');
    ok('the House rules block is in the form after the noise limit, then Other house rules and How strict', at > 0 && same(order.slice(at, at + 5), ['noiseLimit', 'HOUSE RULES', 'rulesNote', 'rulesTone', 'stage']), order.join(' '));
    const F = await page.evaluate(sel => {
      const ed = document.querySelector(sel + ' .vn-rules-edit');
      return {
        cls: ed.className, title: ed.querySelector(':scope > .vn-rules-title').textContent, hint: ed.querySelector(':scope > small.muted').textContent,
        groups: [...ed.querySelectorAll(':scope > fieldset.vn-rules-group')].map(f => ({ legend: f.querySelector(':scope > legend').textContent, rules: [...f.querySelectorAll(':scope > .vn-rule')].map(r => r.dataset.rule) })),
        rules: [...ed.querySelectorAll('.vn-rule')].map(r => {
          const sel = r.querySelector('select'), name = r.querySelector(':scope > .vn-rule-name');
          return { id: r.dataset.rule, role: r.getAttribute('role'), label: r.getAttribute('aria-label'), name: name.textContent.trim(), icon: (name.querySelector('[aria-hidden=true]') || {}).textContent || '',
            btns: [...r.querySelectorAll('button')].map(b => { const box = b.querySelector('.vn-rule-mark'); return { id: b.id, type: b.type, pressed: b.getAttribute('aria-pressed'), words: b.querySelector('.vn-rule-says').textContent, mark: box.textContent, markHidden: box.getAttribute('aria-hidden'), markShown: getComputedStyle(box.firstElementChild).visibility !== 'hidden', box: box.getBoundingClientRect().width >= 10 && parseFloat(getComputedStyle(box).borderTopWidth) >= 1 }; }),
            sel: sel ? { id: sel.id, label: sel.getAttribute('aria-label'), value: sel.value, opts: [...sel.options].map(o => [o.value, o.textContent]) } : null };
        }),
      };
    }, FORM.add);
    ok('…a wide field titled House rules that says how to answer', /\bfield\b/.test(F.cls) && /\bwide\b/.test(F.cls) && F.title === 'House rules' && F.hint === 'Tap what you know, and tap again to clear it. Rules left alone stay off the card.', F.hint);
    ok('…with the four groups by name, in order', same(F.groups.map(g => g.legend), M.groups.map(g => g[1])) && F.groups.length === 4, F.groups.map(g => g.legend).join(' | '));
    ok('…and the seventeen rules, each in its group', F.rules.length === 17 && same(F.groups.map(g => g.rules), M.groups.map(g => M.rules.filter(r => r.group === g[0]).map(r => r.id))), F.groups.map(g => g.rules.length).join('+'));
    ok('each rule is a group named by its label, with its picture kept from a screen reader', F.rules.every((r, i) => r.role === 'group' && r.label === M.rules[i].label && r.name === `${M.rules[i].icon} ${M.rules[i].label}` && r.icon === M.rules[i].icon), JSON.stringify(F.rules.filter((r, i) => r.label !== M.rules[i].label || r.name !== `${M.rules[i].icon} ${M.rules[i].label}`).map(r => [r.label, r.name])));
    const pairs = F.rules.filter((r, i) => M.rules[i].kind !== 'pick'), lists = F.rules.filter((r, i) => M.rules[i].kind === 'pick');
    ok('a permission has Allowed and Not allowed, a fact Yes and No: plain buttons, none pressed at first', pairs.length === 15 && pairs.every(r => { const k = M.rules.find(x => x.id === r.id).kind, w = k === 'allow' ? ['Allowed', 'Not allowed'] : ['Yes', 'No'];
      return r.btns.length === 2 && r.btns[0].id === `vn-rule-${r.id}-yes` && r.btns[1].id === `vn-rule-${r.id}-no` && r.btns.every((b, j) => b.type === 'button' && b.pressed === 'false' && b.words === w[j]); }), JSON.stringify(pairs.find(r => r.btns.some(b => b.pressed !== 'false')) || ''));
    ok('…each with a tick-box that is empty until it is pressed, kept from a screen reader', pairs.every(r => r.btns.every((b, j) => b.box && !b.markShown && b.markHidden === 'true' && b.mark === '✓✕'[j])), JSON.stringify(pairs.find(r => r.btns.some(b => !b.box || b.markShown)) || ''));
    ok('the age limit and seated-or-standing are short lists that start on Don’t know', lists.length === 2 && lists.every(r => { const m = M.rules.find(x => x.id === r.id); return r.sel && r.sel.id === 'vn-rule-' + r.id && r.sel.label === m.label && r.sel.value === '' && same(r.sel.opts, [['', 'Don’t know'], ...m.options]) && r.btns.length === 0; }), JSON.stringify(lists.map(r => r.sel)));
    ok('How strict offers Automatic, Relaxed, Some rules and Strict, on Automatic', same(await page.$$eval(FORM.add + ' [data-key=rulesTone] option', os => os.map(o => [o.value, o.textContent])), M.tones) && (await page.inputValue(FORM.add + ' [data-key=rulesTone]')) === '');
    ok('…and its label and the note’s say what they are for', (await page.locator(FORM.add + ' .field', { hasText: 'How strict' }).locator('label').innerText()) === 'How strict' && /green, amber or red/.test(await page.locator(FORM.add + ' .field', { hasText: 'How strict' }).innerText())
      && (await page.locator(FORM.add + ' label', { hasText: 'Other house rules' }).count()) === 1 && (await page.getAttribute(FORM.add + ' [data-key=rulesNote]', 'placeholder')) === 'e.g. No re-entry after 11pm. Coats in the cloakroom.');

    /* ---------------- three states with one tap ---------------- */
    await press(page, 'proCameras', 'yes');
    ok('a tap on Allowed presses it', (await shows(page, 'proCameras')) === 'yes');
    const mark = id => page.$eval('#' + id, b => ({ shown: getComputedStyle(b.querySelector('.vn-rule-mark > span')).visibility !== 'hidden', mark: b.querySelector('.vn-rule-mark').textContent }));
    // Every size in the block: a press must change none of them (the tick-box is always there).
    const sizes = sel => page.evaluate(s => JSON.stringify([...document.querySelectorAll(s + ' .vn-rules-edit, ' + s + ' .vn-rule, ' + s + ' .vn-rule-btn, ' + s + ' .vn-rule-says')].map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; })), sel);
    const atRest = await sizes(FORM.add);
    ok('…and its box shows a tick', same(await mark('vn-rule-proCameras-yes'), { shown: true, mark: '✓' }) && !(await mark('vn-rule-proCameras-no')).shown);
    ok('…with nothing on the form changing size', (await sizes(FORM.add)) === atRest);
    await press(page, 'proCameras', 'no');
    ok('a tap on Not allowed moves the press', (await shows(page, 'proCameras')) === 'no');
    ok('…and its box shows a cross, the tick gone, the sizes as they were', same(await mark('vn-rule-proCameras-no'), { shown: true, mark: '✕' }) && !(await mark('vn-rule-proCameras-yes')).shown && (await sizes(FORM.add)) === atRest);
    await press(page, 'proCameras', 'no');
    ok('a tap on the pressed one clears it: Don’t know again, both boxes empty', (await shows(page, 'proCameras')) === '' && !(await mark('vn-rule-proCameras-no')).shown && !(await mark('vn-rule-proCameras-yes')).shown);
    ok('the form stays as it was drawn (the answers live in the block)', (await sheetTitle(page)) === 'Add venue' && (await page.locator(FORM.add + ' .vn-rule').count()) === 17);

    /* ---------------- keyboard ---------------- */
    await page.focus('#vn-rule-phones-yes');
    await page.keyboard.press('Space');
    ok('Space presses the button in focus, and the focus stays', (await shows(page, 'phones')) === 'yes' && (await page.evaluate(() => document.activeElement.id)) === 'vn-rule-phones-yes');
    await page.keyboard.press('Space');
    ok('Space again clears it', (await shows(page, 'phones')) === '' && (await page.evaluate(() => document.activeElement.id)) === 'vn-rule-phones-yes');
    await page.keyboard.press('Enter');
    ok('Enter presses it too, without sending the form', (await shows(page, 'phones')) === 'yes' && (await sheetTitle(page)) === 'Add venue' && (await page.evaluate(() => window.__s.db.venues.length)) === 0);
    await page.keyboard.press('Tab');
    ok('Tab goes on to Not allowed', (await page.evaluate(() => document.activeElement.id)) === 'vn-rule-phones-no');
    await page.keyboard.press('Tab');
    ok('…and then to the next rule', (await page.evaluate(() => document.activeElement.id)) === 'vn-rule-video-yes');

    /* ---------------- the owner's example: The Church, no pro cameras, phones and point-and-shoots fine ---------------- */
    await page.fill(FORM.add + ' [data-key=name]', 'The Church');
    await press(page, 'proCameras', 'no');
    await press(page, 'compacts', 'yes');
    await pick(page, 'age', '21');
    await pick(page, 'age', ''); // back to Don’t know
    await press(page, 'cashOnly', 'yes'); await press(page, 'cashOnly', 'yes'); // answered, then cleared
    await saveForm(page, 'add');
    const churchId = await page.evaluate(() => (window.__s.db.venues.find(v => v.name === 'The Church') || {}).id);
    let church = await rec(page, 'venues', churchId);
    ok('Save stores only the answers that are known, in the rules’ order', !!church && JSON.stringify(church.rules) === '{"proCameras":"no","compacts":"yes","phones":"yes"}', JSON.stringify(church && church.rules));
    ok('…a rule left alone, or answered and cleared again, is not in it', !!church && !('video' in church.rules) && !('age' in church.rules) && !('cashOnly' in church.rules));
    ok('…with an empty note and Automatic', !!church && church.rulesNote === '' && church.rulesTone === '');
    const want = { level: 'some', label: '📷 Pro cameras ✗', spoken: 'House rules: Pro cameras not allowed', tag: 'SPAN', kids: 2, controls: 0 };
    ok('The Church’s card has an amber chip: “📷 Pro cameras ✗”', same(await chip(page, '#vn-' + churchId), want), JSON.stringify(await chip(page, '#vn-' + churchId)));
    const cardLines = await page.$$eval(`#vn-${churchId} > *`, els => els.map(e => e.className.split(' ').find(c => c.startsWith('vn-')) || e.className));
    ok('…on a line of its own on the card', cardLines.includes('vn-chip') && cardLines.indexOf('vn-chip') > cardLines.indexOf('vn-card-top') && (await page.$eval(`#vn-${churchId} .vn-chip`, c => !c.closest('.vn-fact') && !c.closest('.vn-facts'))), cardLines.join(' '));
    const D3 = await dayFromNow(page, 3), D4 = await dayFromNow(page, 4), D6 = await dayFromNow(page, 6), D9 = await dayFromNow(page, 9), PAST = await dayFromNow(page, -4);
    await put(page, 'acts', { id: 'cw', name: 'Chelsea Wolfe', color: '#8a5cff' });
    await put(page, 'bookings', { id: 'cw1', kind: 'show', status: 'confirmed', actId: 'cw', date: D3, venueId: churchId, doors: '19:00', setTime: '20:00', setLength: 75 });
    await toCal(page);
    ok('Chelsea Wolfe’s show at The Church carries the chip on its card', same(await chip(page, '.bk-agenda .bk-card[data-id="cw1"]'), want), JSON.stringify(await chip(page, '.bk-agenda .bk-card[data-id="cw1"]')));
    await page.mouse.move(1, 1); await sleep(300); // the pointer off the card, so its hover border doesn't read as the edge
    const edge = await page.$eval('.bk-agenda .bk-card[data-id="cw1"]', c => ({ edge: getComputedStyle(c).borderLeftColor, tag: c.tagName, direct: !!c.querySelector('.bk-card-main > .vn-chip') }));
    ok('…the card’s left edge is still the act’s colour, and the chip is a line of the card (a span in a button)', edge.edge === 'rgb(138, 92, 255)' && edge.tag === 'BUTTON' && edge.direct, JSON.stringify(edge));
    await openB(page, 'cw1', { unfold: false });
    ok('the show’s page has the rules as a closed one-line fold, the chip on it', (await page.locator('.bk-hero details#bk-rules:not([open])').count()) === 1 && same(await chip(page, '#bk-rules > summary'), want));
    await page.click('#bk-rules > summary'); await sleep(200);
    let f = await full(page, '.bk-hero');
    ok('the show’s page has the rules in full: not allowed, allowed', !!f && f.show && f.head === 'House rules at The Church' && f.headShown && f.chips === 1 && same(f.rows, [['Not allowed', 'Pro cameras'], ['Allowed', 'Point-and-shoots · Phones']]), JSON.stringify(f));
    ok('…with the same chip, and nothing to press inside', same(await chip(page, '.bk-hero .vn-rules'), want) && f.controls === 0);

    /* ---------------- editing: what shows, Cancel, Save ---------------- */
    await go(page, 'venues');
    await page.click('#vn-' + churchId);
    await page.waitForSelector('.vn-sheet');
    await page.click('#vn-edit');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    const state = async ids => { const out = {}; for (const id of ids) out[id] = await shows(page, id); return out; };
    ok('Edit shows the stored answers pressed and the rest on Don’t know', same(await state(['proCameras', 'compacts', 'phones', 'video', 'age', 'cashOnly', 'floor']), { proCameras: 'no', compacts: 'yes', phones: 'yes', video: '', age: '', cashOnly: '', floor: '' }), JSON.stringify(await state(['proCameras', 'compacts', 'phones', 'video', 'age', 'cashOnly', 'floor'])));
    const change = async () => {
      await pick(page, 'age', '18'); await press(page, 'idNeeded', 'yes'); await pick(page, 'floor', 'both'); await press(page, 'earplugs', 'no');
      await page.fill(FORM.edit + ' [data-key=rulesNote]', '  Coats in the cloakroom.\nNo re-entry after 11pm.  ');
    };
    await change();
    await page.selectOption(FORM.edit + ' [data-key=rulesTone]', 'strict');
    await page.locator(FORM.edit + ' .form-actions .btn', { hasText: 'Cancel' }).click(); await sleep(250);
    ok('Cancel stores nothing', same(await rec(page, 'venues', churchId), church) && (await page.locator(FORM.edit).count()) === 0);
    await page.click('#vn-edit');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    ok('…and the form opens again on what is stored', same(await state(['age', 'idNeeded', 'floor', 'earplugs']), { age: '', idNeeded: '', floor: '', earplugs: '' }) && (await page.inputValue(FORM.edit + ' [data-key=rulesNote]')) === '' && (await page.inputValue(FORM.edit + ' [data-key=rulesTone]')) === '');
    await change();
    await saveForm(page);
    church = await rec(page, 'venues', churchId);
    ok('Save stores the lists’ choices and the facts beside the permissions', JSON.stringify(church.rules) === '{"proCameras":"no","compacts":"yes","phones":"yes","age":"18","idNeeded":"yes","floor":"both","earplugs":"no"}', JSON.stringify(church.rules));
    ok('…and the note, trimmed, with its lines kept', church.rulesNote === 'Coats in the cloakroom.\nNo re-entry after 11pm.' && church.rulesTone === '' && church.name === 'The Church');
    const more = { level: 'some', label: '📷 Pro cameras ✗ · 3 more', spoken: 'House rules: Pro cameras not allowed, and 3 more', tag: 'SPAN', kids: 2, controls: 0 };
    ok('the open sheet follows the edit: the chip counts the age limit, the ID and the note', same(await chip(page, '.vn-sheet .vn-rules-sec'), more), JSON.stringify(await chip(page, '.vn-sheet .vn-rules-sec')));
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('…and the sheet lists them all, naming what the chip counted (the age limit and the ID under Restricted, the pick with its rule’s name), the note last with its lines', !!f && !f.show && same(f.rows, [['Not allowed', 'Pro cameras'], ['Restricted', 'Age limit: 18+ · ID needed'], ['Allowed', 'Point-and-shoots · Phones'], ['Good to know', 'Seated or standing: Seated and standing · Earplugs not needed'], ['Other rules', 'Coats in the cloakroom.\nNo re-entry after 11pm.']]), JSON.stringify(f));
    ok('the note keeps its line breaks on screen', (await page.$eval('.vn-sheet .vn-rules-list dd:last-child', d => getComputedStyle(d).whiteSpace)) === 'pre-wrap');
    await page.click('#vn-edit');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    await page.fill(FORM.edit + ' [data-key=capacity]', '400');
    await saveForm(page);
    const kept = await rec(page, 'venues', churchId);
    ok('saving another field of the venue keeps its house rules as they were', kept.capacity === 400 && JSON.stringify(kept.rules) === JSON.stringify(church.rules) && kept.rulesNote === church.rulesNote && kept.rulesTone === '', JSON.stringify([kept.capacity, kept.rules]));
    const sec = await page.evaluate(() => { const s = document.querySelector('.vn-sheet .vn-rules-sec'); return { tag: s.tagName, h3: s.querySelector(':scope > h3').textContent, after: s.previousElementSibling.className, said: s.querySelectorAll('h3').length + [...s.querySelectorAll('.vn-rules-head strong')].filter(x => x.offsetParent !== null).length }; });
    ok('the sheet’s House rules section comes after Details, and says “House rules” once', sec.tag === 'SECTION' && sec.h3 === 'House rules' && /vn-details/.test(sec.after) && sec.said === 1, JSON.stringify(sec));
    await page.keyboard.press('Escape'); await sleep(200);

    /* ---------------- a venue with no rules ---------------- */
    await page.click('#vn-add');
    await page.waitForSelector(FORM.add + ' .vn-rules-edit');
    await page.fill(FORM.add + ' [data-key=name]', 'Plain Hall');
    await saveForm(page, 'add');
    const plainId = await page.evaluate(() => (window.__s.db.venues.find(v => v.name === 'Plain Hall') || {}).id);
    const plain = await rec(page, 'venues', plainId);
    ok('a venue saved with nothing answered still stores all three fields, empty', !!plain && same(plain.rules, {}) && !Array.isArray(plain.rules) && plain.rulesNote === '' && plain.rulesTone === '', JSON.stringify(plain));
    await put(page, 'venues', { id: 'never', kind: 'venue', name: 'Never Asked' }); // as stored before house rules existed
    await put(page, 'bookings', { id: 'pl1', kind: 'show', status: 'confirmed', actId: 'cw', date: D4, venueId: plainId, setTime: '21:00' });
    ok('no rules: no chip on the venue’s card', (await chips(page, '#vn-' + plainId)) === 0 && (await chips(page, '#vn-never')) === 0 && (await page.locator('#page .vn-chip').count()) === 1);
    await page.click('#vn-' + plainId);
    await page.waitForSelector('.vn-sheet');
    ok('…its sheet says none are noted yet, and what Edit adds', (await page.locator('.vn-sheet .vn-rules-sec p.muted.small').innerText()) === 'No house rules noted yet. ✎ Edit adds them.' && (await page.locator('.vn-sheet .vn-rules').count()) === 0 && (await chips(page, '.vn-sheet')) === 0);
    await page.keyboard.press('Escape'); await sleep(200);
    await toCal(page);
    ok('…no chip on a show there', (await page.locator('.bk-agenda .bk-card[data-id="pl1"]').count()) === 1 && (await chips(page, '.bk-agenda .bk-card[data-id="pl1"]')) === 0);
    await openB(page, 'pl1');
    ok('…and nothing about rules on the show’s page', (await page.locator('.bk-page .vn-rules, .bk-page .vn-chip').count()) === 0);
    await menuRow(page, 'helpBtn');
    let tour = await tourTitles(page);
    ok('the booking’s walkthrough skips House rules when the venue has none', tour.length > 3 && tour.some(s => s.title === 'Times') && !tour.some(s => s.title === 'House rules'), tour.map(s => s.title).join(', '));
    await openB(page, 'cw1');
    await menuRow(page, 'helpBtn');
    tour = await tourTitles(page);
    const ti = tour.findIndex(s => s.title === 'House rules');
    ok('…and shows it, after Times, when the venue has some', ti > 0 && tour[ti - 1].title === 'Times' && /The rules apply to every show there; edit the venue to change them\./.test(tour[ti].text), tour.map(s => s.title).join(', '));

    /* ---------------- the levels, through the form ---------------- */
    await put(page, 'venues', { id: 'club9', kind: 'venue', name: 'Club 9' });
    await put(page, 'bookings', { id: 'c91', kind: 'show', status: 'hold', actId: 'cw', date: D6, venueId: 'club9', setTime: '00:30', setLength: 60 });
    await go(page, 'venues');
    const level = async opts => { await setRules(page, 'club9', opts); const c = await chip(page, '#vn-club9'); return c ? [c.level, c.label, c.spoken] : null; };
    let got = await level({ answers: { phones: 'no' } });
    ok('phones Not allowed: red', same(got, ['strict', '📱 Phones ✗', 'House rules: Phones not allowed']), JSON.stringify(got));
    got = await level({ answers: { proCameras: 'no', compacts: 'no', phones: 'yes' } });
    ok('pro cameras and point-and-shoots Not allowed: red, “No cameras”', same(got, ['strict', '📷 No cameras', 'House rules: No cameras']), JSON.stringify(got));
    got = await level({ answers: { proCameras: 'no', compacts: 'no', phones: 'no', bags: 'no' } });
    ok('…with phones too: “No phones or cameras”, and the rest counted', same(got, ['strict', '📵 No phones or cameras · 1 more', 'House rules: No phones or cameras, and 1 more']), JSON.stringify(got));
    got = await level({ answers: { proCameras: 'no', compacts: 'yes', phones: 'yes' } });
    ok('pro cameras only: amber (phones and point-and-shoots are fine)', same(got, ['some', '📷 Pro cameras ✗', 'House rules: Pro cameras not allowed']), JSON.stringify(got));
    got = await level({ answers: { phones: 'yes', age: 'all', cashOnly: 'no', earplugs: 'yes', floor: 'standing' } });
    ok('answers that restrict nothing: green, “No restrictions”', same(got, ['ok', 'No restrictions', 'House rules: No restrictions']), JSON.stringify(got));
    got = await level({ answers: { age: '21' } });
    ok('an age limit alone: amber, in its own words', same(got, ['some', '🔞 21+', 'House rules: Age limit 21+']), JSON.stringify(got));
    const NOTE = 'Ask at the door about cameras, it changes show by show';
    got = await level({ note: NOTE });
    ok('a note only: amber, with the start of the note', same(got, ['some', '📝 Ask at the door about…', 'House rules: Note: Ask at the door about…']), JSON.stringify(got));
    ok('…stored with no answers', same((await rec(page, 'venues', 'club9')).rules, {}) && (await rec(page, 'venues', 'club9')).rulesNote === NOTE);
    got = await level({ answers: { phones: 'yes' }, note: NOTE });
    ok('phones Allowed and a note: amber too, the chip showing the start of the note', same(got, ['some', '📝 Ask at the door about…', 'House rules: Note: Ask at the door about…']), JSON.stringify(got));
    await toCal(page);
    ok('…on the show’s card as well', same(await chip(page, '.bk-agenda .bk-card[data-id="c91"]'), { level: 'some', label: '📝 Ask at the door about…', spoken: 'House rules: Note: Ask at the door about…', tag: 'SPAN', kids: 2, controls: 0 }));
    await openB(page, 'c91');
    f = await full(page, '.bk-hero');
    ok('…and the whole note under Other rules on the show’s page', !!f && f.head === 'House rules at Club 9' && same(f.rows, [['Allowed', 'Phones'], ['Other rules', NOTE]]), JSON.stringify(f));
    await go(page, 'venues');
    got = await level({ answers: { phones: 'yes' }, tone: 'strict' });
    ok('How strict set to Strict on a venue with nothing restricted: red, “Strict”, said to be set that way', same(got, ['strict', 'Strict', 'House rules, set to strict']) && (await rec(page, 'venues', 'club9')).rulesTone === 'strict', JSON.stringify(got));
    got = await level({ answers: { phones: 'yes' }, tone: 'some' });
    ok('…to Some rules: amber, “Some rules”', same(got, ['some', 'Some rules', 'House rules, set to some rules']), JSON.stringify(got));
    got = await level({ answers: { proCameras: 'no', flash: 'no' }, tone: 'relaxed' });
    ok('Relaxed on a restricted venue: green, with the same words shown, and spoken words that say it was set relaxed', same(got, ['ok', '📷 Pro cameras ✗ · 1 more', 'House rules, set to relaxed: Pro cameras not allowed, and 1 more']), JSON.stringify(got));
    // The colour set by hand is the person's own judgement: the full rules say it in words, on the venue's sheet and on the show's page.
    await page.click('#vn-club9'); await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('…its sheet says so in words: How strict, Relaxed, set by hand, after the rules', !!f && same(f.rows, [['Not allowed', 'Pro cameras · Flash'], ['How strict', 'Relaxed, set by hand']]), JSON.stringify(f));
    await page.keyboard.press('Escape'); await sleep(200);
    await openB(page, 'c91');
    f = await full(page, '.bk-hero');
    ok('…and so does the show’s page', !!f && same(f.rows, [['Not allowed', 'Pro cameras · Flash'], ['How strict', 'Relaxed, set by hand']]) && (await chip(page, '.bk-hero .vn-rules')).spoken === 'House rules, set to relaxed: Pro cameras not allowed, and 1 more', JSON.stringify(f));
    await go(page, 'venues');
    await openEdit(page, 'club9');
    ok('the form shows the colour that was set by hand', (await page.inputValue(FORM.edit + ' [data-key=rulesTone]')) === 'relaxed');
    await page.locator(FORM.edit + ' .form-actions .btn', { hasText: 'Cancel' }).click(); await sleep(200);
    got = await level({ answers: { proCameras: 'no', flash: 'no' } });
    ok('…and Automatic works it out again: amber', same(got, ['some', '📷 Pro cameras ✗ · 1 more', 'House rules: Pro cameras not allowed, and 1 more']) && (await rec(page, 'venues', 'club9')).rulesTone === '', JSON.stringify(got));
    await page.click('#vn-club9'); await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('…with no How strict row in the full rules', !!f && same(f.rows, [['Not allowed', 'Pro cameras · Flash']]), JSON.stringify(f));
    await page.keyboard.press('Escape'); await sleep(200);
    got = await level({ tone: 'strict' });
    await page.click('#vn-club9'); await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('a colour set by hand and nothing else: the chip, and under it only How strict, Strict, set by hand', same(got, ['strict', 'Strict', 'House rules, set to strict']) && !!f && f.chips === 1 && same(f.rows, [['How strict', 'Strict, set by hand']]), JSON.stringify([got, f]));
    await page.keyboard.press('Escape'); await sleep(200);

    /* ---------------- free text is text ---------------- */
    const RAW = '<b>No bags</b> after 11';
    got = await level({ note: RAW });
    ok('a note typed with markup shows those characters on the chip', same(got, ['some', '📝 ' + RAW, 'House rules: Note: ' + RAW]), JSON.stringify(got));
    await page.click('#vn-club9'); await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('…and in the full rules, and adds no element', !!f && same(f.rows, [['Other rules', RAW]]) && f.marked === 0 && (await page.locator('.vn-chip b, .vn-rules b, .vn-card b').count()) === 0, JSON.stringify(f));
    await page.keyboard.press('Escape'); await sleep(200);

    /* ---------------- junk in the stored fields ---------------- */
    await page.evaluate(() => window.__s.update(d => {
      d.venues.push({ id: 'j-text', kind: 'venue', name: 'Junk Text', rules: 'no cameras', rulesNote: 7, rulesTone: 'loud' });
      d.venues.push({ id: 'j-list', kind: 'venue', name: 'Junk List', rules: ['no'], rulesNote: null });
      d.venues.push({ id: 'j-part', kind: 'venue', name: 'Junk Part', rules: { nope: 'yes', phones: 'maybe', age: '16', bags: 'no' }, rulesTone: 'loud' });
      for (const [id, v] of [['jb1', 'j-text'], ['jb2', 'j-list'], ['jb3', 'j-part']]) d.bookings.push({ id, kind: 'show', status: 'confirmed', actId: 'cw', date: d.bookings.find(b => b.id === 'cw1').date, venueId: v });
    }));
    await sleep(300);
    ok('rules that are not a set of answers draw no chip', (await chips(page, '#vn-j-text')) === 0 && (await chips(page, '#vn-j-list')) === 0 && (await page.locator('#vn-j-text').count()) === 1);
    ok('an unknown rule and an unknown answer are left out: the chip is for what is known', same(await chip(page, '#vn-j-part'), { level: 'some', label: '🎒 Bags ✗', spoken: 'House rules: Bags not allowed', tag: 'SPAN', kids: 2, controls: 0 }), JSON.stringify(await chip(page, '#vn-j-part')));
    await toCal(page);
    ok('…and their shows’ cards follow', (await chips(page, '.bk-agenda .bk-card[data-id="jb1"]')) === 0 && (await chips(page, '.bk-agenda .bk-card[data-id="jb2"]')) === 0 && (await chips(page, '.bk-agenda .bk-card[data-id="jb3"]')) === 1);
    await openB(page, 'jb1');
    ok('…a show at such a venue opens with no rules', (await page.locator('.bk-hero').count()) === 1 && (await page.locator('.bk-page .vn-rules').count()) === 0);
    await go(page, 'venues');
    await openEdit(page, 'j-text');
    ok('the form opens on junk as on nothing: no answer, no note, Automatic', (await page.locator(FORM.edit + ' .vn-rule-btn[aria-pressed=true]').count()) === 0 && (await page.inputValue(FORM.edit + ' [data-key=rulesNote]')) === '' && (await page.inputValue(FORM.edit + ' [data-key=rulesTone]')) === '');
    await saveForm(page);
    const cleaned = await rec(page, 'venues', 'j-text');
    ok('…and Save stores it clean', same(cleaned.rules, {}) && cleaned.rulesNote === '' && cleaned.rulesTone === '', JSON.stringify([cleaned.rules, cleaned.rulesNote, cleaned.rulesTone]));
    await openEdit(page, 'j-part');
    ok('a venue with some junk shows what is known', (await shows(page, 'bags')) === 'no' && (await shows(page, 'phones')) === '' && (await shows(page, 'age')) === '' && (await page.inputValue(FORM.edit + ' [data-key=rulesTone]')) === '');
    await saveForm(page);
    ok('…and Save replaces the rules this build knows with what the form shows, and keeps a rule it does not know as it was stored', JSON.stringify((await rec(page, 'venues', 'j-part')).rules) === '{"nope":"yes","bags":"no"}' && (await rec(page, 'venues', 'j-part')).rulesTone === '', JSON.stringify((await rec(page, 'venues', 'j-part')).rules));
    // A venue from a newer Tourbook (or a backup edited by hand), with rules this build has never heard of.
    await page.evaluate(() => window.__s.update(d => { d.venues.push({ id: 'j-new', kind: 'venue', name: 'Newer Rules', rules: { drones: 'no', proCameras: 'no', lasers: { level: 2 } }, rulesNote: '', rulesTone: '' }); }));
    await sleep(250);
    await openEdit(page, 'j-new');
    await press(page, 'phones', 'yes');
    await page.fill(FORM.edit + ' [data-key=capacity]', '250');
    await saveForm(page);
    const newer = await rec(page, 'venues', 'j-new');
    ok('saving a venue keeps the answers to rules this build does not know: only the known rules are replaced by the form', same(newer.rules, { drones: 'no', lasers: { level: 2 }, proCameras: 'no', phones: 'yes' }) && newer.capacity === 250, JSON.stringify(newer.rules));
    ok('…and the chip still reads only what this build knows', same((c => c && [c.level, c.label])(await chip(page, '#vn-j-new')), ['some', '📷 Pro cameras ✗']), JSON.stringify(await chip(page, '#vn-j-new')));
    await openEdit(page, 'j-new');
    await press(page, 'proCameras', 'no'); // a tap on the pressed one clears it
    await saveForm(page);
    ok('…also when the known answers are all cleared', same((await rec(page, 'venues', 'j-new')).rules, { drones: 'no', lasers: { level: 2 }, phones: 'yes' }), JSON.stringify((await rec(page, 'venues', 'j-new')).rules));
    await page.evaluate(() => { window.__s.remove('venues', 'j-new'); }); await sleep(250);

    await page.evaluate(() => window.__s.update(d => { d.venues.push({ id: 'j-note', kind: 'venue', name: 'Junk Note', rules: {}, rulesNote: 12345, rulesTone: '' }); }));
    await sleep(300);
    await page.fill('#vn-search', '12345'); await sleep(200);
    ok('search does not read a stored note that is not text (it shows nowhere)', (await page.locator('#page .vn-card').count()) === 0 && (await page.locator('#vn-clear').count()) === 1 && (await chips(page, '#page')) === 0);
    await page.fill('#vn-search', 'junk note'); await sleep(200);
    ok('…while the venue is still found by its name', (await page.locator('#page .vn-card').count()) === 1 && (await page.locator('#vn-j-note').count()) === 1);
    await page.fill('#vn-search', ''); await sleep(200);
    await page.evaluate(() => { window.__s.remove('venues', 'j-note'); }); await sleep(250);

    /* ---------------- a backup, there and back ---------------- */
    await setRules(page, 'club9', { answers: { phones: 'no', age: '21', strobes: 'yes' }, note: 'Pouches at the door.', tone: 'some' });
    const before = await rec(page, 'venues', 'club9');
    const back = await page.evaluate(() => { const s = window.__s, json = s.exportJSON(); s.replaceAll({ venues: [], bookings: [], acts: [] }); const gone = s.db.venues.length; s.replaceAll(JSON.parse(json)); return { gone, json: json.length }; });
    await sleep(300);
    const after = await rec(page, 'venues', 'club9');
    ok('a backup round trip keeps the answers, the note and the colour', back.gone === 0 && !!after && same(after.rules, before.rules) && after.rulesNote === 'Pouches at the door.' && after.rulesTone === 'some', JSON.stringify(after && [after.rules, after.rulesNote, after.rulesTone]));
    ok('…and the chip comes back with them', same((c => c && [c.level, c.label])(await chip(page, '#vn-club9')), ['some', '📱 Phones ✗ · 3 more']), JSON.stringify(await chip(page, '#vn-club9')));
    const merged = await page.evaluate(() => { const s = window.__s, copy = JSON.parse(s.exportJSON()); const v = copy.venues.find(x => x.id === 'club9'); v.rules = { phones: 'yes' }; v.rulesNote = ''; v.rulesTone = ''; v.updatedAt = Date.now() + 5000; s.mergeIn(copy); return JSON.parse(JSON.stringify(s.byId('venues', 'club9'))); });
    await sleep(300);
    ok('merging a newer copy of the venue brings its rules with it', same(merged.rules, { phones: 'yes' }) && merged.rulesNote === '' && same((c => c && [c.level, c.label])(await chip(page, '#vn-club9')), ['ok', 'No restrictions']));

    ok('no house-rules fault was logged along the way', warns.length === 0, warns.join(' | '));
    ok('no errors in the console (the form and the levels)', errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  /* ======================= the sample: cards, sheets, the show's page, who carries rules ======================= */
  {
    const { browser, page, errors } = await open({ sample: true });
    const warns = []; page.on('console', m => { if (m.type() === 'warning' && /house rules/i.test(m.text())) warns.push(m.text()); });
    await page.waitForSelector('.bk-agenda .bk-card');
    await hook(page);
    const LANTERN = { level: 'some', label: '📷 Pro cameras ✗ · 1 more', spoken: 'House rules: Pro cameras not allowed, and 1 more', tag: 'SPAN', kids: 2, controls: 0 };
    const HARBOUR = { level: 'ok', label: 'No restrictions', spoken: 'House rules: No restrictions', tag: 'SPAN', kids: 2, controls: 0 };
    const card = id => `.bk-agenda .bk-card[data-id="${id}"]`;

    /* ---------------- Coming up ---------------- */
    ok('the Lantern Rooms show’s card has an amber chip reading “📷 Pro cameras ✗ · 1 more”, with its spoken words', same(await chip(page, card('s-show1')), LANTERN), JSON.stringify(await chip(page, card('s-show1'))));
    ok('Harbour Hall’s has a green “No restrictions”', same(await chip(page, card('s-show2')), HARBOUR), JSON.stringify(await chip(page, card('s-show2'))));
    const look = await page.evaluate(() => {
      const probe = document.createElement('i'); document.body.append(probe);
      const token = t => { probe.style.color = `var(${t})`; return getComputedStyle(probe).color; };
      const of = id => { const c = document.querySelector(`.bk-agenda .bk-card[data-id="${id}"]`), chip = c.querySelector('.vn-chip'), dot = getComputedStyle(chip, '::before'), cs = getComputedStyle(chip);
        return { edge: getComputedStyle(c).borderLeftColor, dot: dot.backgroundColor, dotSize: [dot.width, dot.height, dot.borderTopLeftRadius], words: cs.color, round: parseFloat(cs.borderTopLeftRadius) > 100, border: cs.borderTopWidth + ' ' + cs.borderTopStyle,
          text: chip.querySelector('[aria-hidden=true]').textContent, name: /Lantern|Harbour/.test(chip.textContent), line: chip.parentElement.classList.contains('bk-card-main'), inButton: !!chip.closest('button.bk-card') }; };
      const out = { a: of('s-show1'), b: of('s-show2'), amber: token('--amber'), ok: token('--ok'), text: token('--text') };
      probe.remove(); return out;
    });
    ok('the card’s left edge is still the act’s colour', look.a.edge === 'rgb(255, 92, 138)' && look.b.edge === 'rgb(255, 92, 138)', look.a.edge);
    ok('the chip has a round dot of its colour before the words: amber, green', look.a.dot === look.amber && look.b.dot === look.ok && look.amber !== look.ok && same(look.a.dotSize, ['8px', '8px', '50%']), JSON.stringify([look.a.dot, look.amber, look.b.dot, look.ok, look.a.dotSize]));
    ok('…its words in the text colour, in a round outline', look.a.words === look.text && look.a.round && look.a.border === '1px solid', JSON.stringify([look.a.words, look.a.border]));
    ok('…it never holds the venue’s name, and sits in the card as one of its lines', !look.a.name && !look.b.name && look.a.line && look.b.line && look.a.inButton);
    ok('the card is still counted once by its venue’s name', (await page.locator('.bk-agenda .bk-card', { hasText: 'Lantern Rooms' }).count()) === 1);
    const named = await page.locator(card('s-show1')).ariaSnapshot();
    ok('a screen reader hears the rule as part of the card’s name, in words', /House rules: Pro cameras not allowed, and 1 more/.test(named) && !/✗/.test(named), named.split('\n')[0]);
    ok('a session, a rehearsal and a show at a venue with no rules have no chip', (await chips(page, card('s-sess1'))) === 0 && (await chips(page, card('s-reh'))) === 0 && (await chips(page, card('s-fest'))) === 0 && (await page.locator(card('s-fest')).count()) === 1);
    ok('two chips in Coming up, one a card', (await page.locator('.bk-agenda .vn-chip').count()) === 2);

    /* ---------------- the show's page ---------------- */
    await openB(page, 's-show1');
    let f = await full(page, '.bk-hero');
    ok('the show’s page lists Not allowed, Allowed and Good to know', !!f && f.show && same(f.rows, [['Not allowed', 'Pro cameras · Flash'], ['Allowed', 'Point-and-shoots · Phones'], ['Good to know', 'Earplugs advised']]), JSON.stringify(f));
    ok('…headed “House rules at The Lantern Rooms”, with the chip', f.head === 'House rules at The Lantern Rooms' && f.headShown && same(await chip(page, '.bk-hero .vn-rules'), LANTERN));
    ok('…and the page’s header carries the act’s colour on its left edge, as the card does', (await page.evaluate(() => getComputedStyle(document.querySelector('.bk-hero')).borderLeftColor)) === 'rgb(255, 92, 138)', await page.evaluate(() => getComputedStyle(document.querySelector('.bk-hero')).borderLeftColor));
    const where = await page.evaluate(() => { const r = document.querySelector('.bk-hero #bk-rules'), kids = [...r.parentElement.children]; const i = kids.indexOf(r); return { parent: r.parentElement.className, before: kids.slice(0, i).map(k => k.className).filter(c => /bk-venue/.test(c)), after: kids.slice(i + 1).map(k => k.className) }; });
    ok('…under the venue and its checks, above the act', /bk-hero/.test(where.parent) && where.before.includes('bk-venue') && where.before.some(c => /bk-venue-info/.test(c)) && /bk-act-row/.test(where.after[0] || ''), JSON.stringify(where));
    ok('…with no control inside (the header is press-and-hold)', f.controls === 0);
    ok('the venue’s own checks are as they were: one line for this show', (await page.evaluate(() => window.__v.venueWarnings(window.__s.byId('bookings', 's-show1')).length)) === 1);
    await openB(page, 's-past');
    f = await full(page, '.bk-hero');
    ok('a past show there has them too', !!f && f.head === 'House rules at The Lantern Rooms' && f.rows.length === 3 && (await page.evaluate(() => !!window.__r.rulesChip(window.__s.byId('bookings', 's-past')))));
    await openB(page, 's-sess1');
    ok('a session’s page has none', (await page.locator('.bk-hero').count()) === 1 && (await page.locator('.bk-page .vn-rules, .bk-page .vn-chip').count()) === 0);

    /* ---------------- the venues: cards and sheets ---------------- */
    await go(page, 'venues'); await page.waitForSelector('#vn-s-lantern');
    ok('the venue cards show the same chips', same(await chip(page, '#vn-s-lantern'), LANTERN) && same(await chip(page, '#vn-s-harbour'), HARBOUR), JSON.stringify([await chip(page, '#vn-s-lantern'), await chip(page, '#vn-s-harbour')]));
    ok('…and venues with no rules none', (await chips(page, '#vn-s-echo')) === 0 && (await chips(page, '#vn-s-greenfield')) === 0 && (await chips(page, '#vn-s-basement')) === 0);
    const line = await page.$eval('#vn-s-lantern .vn-chip', c => ({ prev: c.previousElementSibling.className, next: c.nextElementSibling.className, own: c.getBoundingClientRect().top >= c.previousElementSibling.getBoundingClientRect().bottom - 1 && c.getBoundingClientRect().bottom <= c.nextElementSibling.getBoundingClientRect().top + 1, direct: c.parentElement.id }));
    ok('…on a line of its own between the facts and the next booking', /vn-facts/.test(line.prev) && /vn-next/.test(line.next) && line.own && line.direct === 'vn-s-lantern', JSON.stringify(line));
    const vname = await page.locator('#vn-s-lantern').ariaSnapshot();
    ok('…read out in words with the card', /House rules: Pro cameras not allowed, and 1 more/.test(vname), vname.split('\n')[0]);
    await page.click('#vn-s-lantern');
    await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('the Lantern Rooms’ sheet has the chip and the same lists', !!f && !f.show && same(await chip(page, '.vn-sheet .vn-rules-sec'), LANTERN) && same(f.rows, [['Not allowed', 'Pro cameras · Flash'], ['Allowed', 'Point-and-shoots · Phones'], ['Good to know', 'Earplugs advised']]), JSON.stringify(f));
    await page.click('.sheet .sheet-help');
    let tour = await tourTitles(page);
    let ti = tour.findIndex(s => s.title === 'House rules');
    ok('the venue sheet’s walkthrough has a House rules step after What to know', ti > 0 && tour[ti - 1].title === 'What to know' && /They appear on every show here\./.test(tour[ti].text), tour.map(s => s.title).join(', '));
    await page.keyboard.press('Escape'); await sleep(200);
    await page.click('#vn-s-harbour');
    await page.waitForSelector('.vn-sheet');
    f = await full(page, '.vn-sheet .vn-rules-sec');
    ok('Harbour Hall’s sheet: green, what is allowed and what to know', same(await chip(page, '.vn-sheet .vn-rules-sec'), HARBOUR) && same(f.rows, [['Allowed', 'Pro cameras · Point-and-shoots · Phones · Re-entry'], ['Good to know', 'Age limit: All ages']]), JSON.stringify(f));
    await page.keyboard.press('Escape'); await sleep(200);
    const pageTour = await page.evaluate(() => import('./js/pages/venues.js').then(m => m.venues.tutorial().find(s => s.title === 'A place').text));
    ok('the venues page’s walkthrough mentions the house rules on a card', /house rules and your next booking there/.test(pageTour), pageTour);

    /* ---------------- the form's walkthrough ---------------- */
    await page.click('#vn-add');
    await page.waitForSelector(FORM.add + ' .vn-rules-edit');
    await page.click(FORM.add + ' .sheet-help');
    tour = await tourTitles(page);
    ti = tour.findIndex(s => s.title === 'House rules');
    ok('the form’s walkthrough has a House rules step that names How strict', ti > 0 && /How strict sets the colour by hand/.test(tour[ti].text) && tour[ti - 1].title === 'Curfew and limits', tour.map(s => s.title).join(', '));
    await page.keyboard.press('Escape'); await sleep(200);

    /* ---------------- which bookings carry rules ---------------- */
    const D2 = await dayFromNow(page, 2), D7 = await dayFromNow(page, 7), D8 = await dayFromNow(page, 8);
    await page.evaluate(([d2, d7, d8]) => {
      const s = window.__s;
      s.patch('venues', 's-echo', { rules: { smoking: 'no', outsideFood: 'no' }, rulesNote: '', rulesTone: '' });
      s.patch('venues', 's-basement', { rules: {}, rulesNote: 'Shoes off in the live room', rulesTone: '' });
      s.upsert('bookings', { id: 'r-noact', kind: 'show', status: 'confirmed', title: 'Open mic', date: d2, venueId: 's-lantern', setTime: '20:00' });
      s.upsert('bookings', { id: 'r-hold', kind: 'show', status: 'hold', actId: 's-owls', date: d2, venueId: 's-harbour' });
      s.upsert('bookings', { id: 'r-offer', kind: 'show', status: 'offer', actId: 's-owls', date: d7, venueId: 's-harbour' });
      s.upsert('bookings', { id: 'r-two', kind: 'show', status: 'confirmed', actId: 's-owls', date: d7, endDate: d8, venueId: 's-lantern', setTime: '18:00' });
      s.upsert('bookings', { id: 'r-studio', kind: 'show', status: 'confirmed', actId: 's-owls', title: 'Live in the studio', date: d8, venueId: 's-echo', setTime: '19:00' });
      s.upsert('bookings', { id: 'r-other', kind: 'other', status: 'confirmed', title: 'Photo shoot', date: d8, venueId: 's-lantern', start: '10:00' });
      s.upsert('bookings', { id: 'r-typed', kind: 'show', status: 'confirmed', actId: 's-owls', date: d8, venueName: 'A Friend’s Barn', setTime: '20:00' });
      s.upsert('bookings', { id: 'r-off', kind: 'show', status: 'cancelled', actId: 's-owls', date: d8, venueId: 's-lantern', setTime: '21:00' });
    }, [D2, D7, D8]);
    await sleep(300);
    const has = id => page.evaluate(i => { const b = window.__s.byId('bookings', i), c = window.__r.rulesChip(b); return c ? c.querySelector('[aria-hidden=true]').textContent : ''; }, id);
    ok('a show with no act still carries the venue’s rules', (await has('r-noact')) === LANTERN.label);
    ok('a hold and an offer carry them', (await has('r-hold')) === 'No restrictions' && (await has('r-offer')) === 'No restrictions');
    ok('a show at a saved studio with rules carries them: the kind of place makes no difference', (await has('r-studio')) === '🥤 Outside food or drink ✗ · 1 more');
    ok('a session there, a rehearsal at a room with rules, and something else at a venue with rules carry none', (await has('s-sess1')) === '' && (await has('s-reh')) === '' && (await has('r-other')) === '');
    ok('a show at a typed venue, and a cancelled show, carry none', (await has('r-typed')) === '' && (await has('r-off')) === '');
    ok('…while those venues’ own cards show their rules', (await chip(page, '#vn-s-echo')).label === '🥤 Outside food or drink ✗ · 1 more' && (await chip(page, '#vn-s-basement')).label === '📝 Shoes off in the live room');
    await toCal(page);
    await page.evaluate(() => { const m = document.getElementById('bk-agenda-more'); if (m) m.click(); }); await sleep(250);
    const onCards = await page.$$eval('.bk-agenda .bk-card[data-id]', cs => Object.fromEntries(cs.map(c => [c.dataset.id, c.querySelectorAll('.vn-chip').length])));
    const expectCards = { 'r-noact': 1, 'r-hold': 1, 'r-offer': 1, 'r-two': 1, 'r-studio': 1, 's-show1': 1, 's-show2': 1, 'r-other': 0, 'r-typed': 0, 's-sess1': 0, 's-reh': 0 };
    ok('the cards say the same: one chip on each show at a venue with rules, a show over two days included', Object.entries(expectCards).every(([id, n]) => !(id in onCards) || onCards[id] === n) && ['r-noact', 'r-hold', 'r-two', 'r-studio', 's-show1', 'r-typed', 's-sess1'].every(id => id in onCards), JSON.stringify(onCards));
    await openB(page, 'r-off');
    ok('a cancelled show’s page has no rules', (await page.locator('.bk-hero').count()) === 1 && (await page.locator('.bk-page .vn-rules').count()) === 0);
    await openB(page, 'r-typed');
    ok('a typed venue: no rules on the page', (await page.locator('.bk-page .vn-rules').count()) === 0);
    await page.evaluate(() => { window.__s.patch('bookings', 'r-typed', { venueId: 's-lantern', venueName: '' }); }); await sleep(300);
    ok('…until a saved venue is picked: then they show, at the next redraw', (await full(page, '.bk-hero') || {}).head === 'House rules at The Lantern Rooms');
    await page.evaluate(() => { window.__s.patch('bookings', 'r-typed', { venueId: '', venueName: 'A Friend’s Barn' }); }); await sleep(300);
    ok('…and go again when the venue is typed instead', (await page.locator('.bk-page .vn-rules').count()) === 0 && (await page.locator('.bk-hero').count()) === 1);
    await openB(page, 'r-two');
    ok('a show over two days has one set of rules on its page', (await page.locator('.bk-page .vn-rules').count()) === 1 && (await page.locator('.bk-page #bk-rules').count()) === 1 && (await page.locator('.bk-page .vn-rules .vn-chip').count()) === 1);

    /* ---------------- nothing leaves ---------------- */
    await page.evaluate(() => { window.__s.patch('venues', 's-lantern', { rulesNote: 'No zebras in the pit' }); }); await sleep(250);
    const out = await page.evaluate(async () => {
      const d = await import('./js/daysheet.js'), i = await import('./js/ics.js'), doc = await import('./js/daysheet-doc.js');
      const b = window.__s.byId('bookings', 's-show1'), all = Object.fromEntries(d.PARTS.map(p => [p[0], true])), data = d.daySheetData(b, all);
      return { rules: !!window.__m.rulesLevel(window.__s.byId('venues', 's-lantern')), data: JSON.stringify(data), link: JSON.stringify(doc.toLink(data)), text: d.daySheetText(b, all), html: d.daySheetHtml(b, all), ics: i.bookingIcs(b), all: i.allIcs(window.__s.db.bookings), venue: /Lantern Rooms/.test(d.daySheetText(b, all)) };
    });
    const RULE_WORDS = /zebra|pro cameras|point-and-shoot|flash|earplug|house rule|not allowed|rulesNote|rulesTone|proCameras/i;
    ok('the day sheet of that show holds none of the rule words: its data, its link, its text, its page', out.rules && out.venue && !RULE_WORDS.test(out.data) && !RULE_WORDS.test(out.link) && !RULE_WORDS.test(out.text) && !RULE_WORDS.test(out.html), [out.data, out.link, out.text, out.html].map(x => (x.match(RULE_WORDS) || [''])[0]).join('|'));
    ok('…nor does its calendar file, or the whole calendar’s', /BEGIN:VEVENT/.test(out.ics) && !RULE_WORDS.test(out.ics) && !RULE_WORDS.test(out.all), (out.ics.match(RULE_WORDS) || [''])[0]);
    await go(page, 'venues'); await page.waitForSelector('#vn-search');
    await page.fill('#vn-search', 'zebra'); await sleep(200);
    ok('search finds the venue by a word in its written rules', (await page.locator('#page .vn-card').count()) === 1 && (await page.locator('#vn-s-lantern').count()) === 1);
    // …and by its ticked rules: a permission by "no phones" / "phones not allowed" or "phones allowed", a fact or a
    // pick by its words. The sample's two venues with rules allow phones; The Lantern Rooms does not allow pro cameras.
    await put(page, 'venues', { id: 'strict9', kind: 'venue', name: 'The Vault', rules: { phones: 'no', cashOnly: 'yes', age: '21', strobes: 'yes' }, rulesNote: '', rulesTone: '' });
    await put(page, 'venues', { id: 'calm', kind: 'venue', name: 'The Snug', rules: { strobes: 'no', cashOnly: 'no' }, rulesNote: '', rulesTone: '' });
    const found = async q => { await page.fill('#vn-search', q); await sleep(150); return (await page.$$eval('#page .vn-card', els => els.map(e => e.dataset.id))).sort(); };
    const S = {};
    for (const q of ['no phones', 'Phones not allowed', 'phones allowed', 'cash only', '21+', 'age limit 21+', 'strobe', 'no strobe', 'cards taken', 'no pro cameras', 'pro cameras allowed']) S[q] = await found(q);
    ok('venue search finds ticked rules: “no phones” and “phones not allowed” find the venue that forbids phones, “phones allowed” the ones that allow them',
      same(S['no phones'], ['strict9']) && same(S['Phones not allowed'], ['strict9']) && same(S['phones allowed'], ['s-harbour', 's-lantern']), JSON.stringify(S));
    ok('…a fact or a pick by its words (“cash only”, “21+”, “strobe”), never a venue whose answer is the opposite (“no strobe”, “cards taken”)',
      same(S['cash only'], ['strict9']) && same(S['21+'], ['strict9']) && same(S['age limit 21+'], ['strict9']) && same(S.strobe, ['strict9']) && same(S['no strobe'], ['calm']) && same(S['cards taken'], ['calm']), JSON.stringify(S));
    ok('…and a camera rule the same way', same(S['no pro cameras'], ['s-lantern']) && same(S['pro cameras allowed'], ['s-harbour']), JSON.stringify(S));
    await page.fill('#vn-search', ''); await sleep(200);
    await page.evaluate(() => { window.__s.remove('venues', 'strict9'); window.__s.remove('venues', 'calm'); }); await sleep(250);

    /* ---------------- every role ---------------- */
    const MONEY = /\$|\bpaid\b|\bpay\b|\bmoney\b|\bfees?\b|\bdeal\b|settle|invoice|deposit/i;
    for (const id of ['producer', 'manager', 'band', 'solo', 'scout', 'audiophile', 'all']) {
      await setRole(page, id);
      await toCal(page);
      const c1 = await chip(page, card('s-show1')), c2 = await chip(page, card('s-show2'));
      await go(page, 'venues'); await page.waitForSelector('#vn-s-lantern');
      const v1 = await chip(page, '#vn-s-lantern');
      const want1 = { ...LANTERN, label: '📷 Pro cameras ✗ · 2 more', spoken: 'House rules: Pro cameras not allowed, and 2 more' }; // the note added above counts as one more
      ok(`${id}: the chip is on the show’s card and on the venue’s, the same for every role`, same(c1, want1) && same(c2, HARBOUR) && same(v1, want1), JSON.stringify([c1, c2, v1]));
      if (!['scout', 'band'].includes(id)) continue;
      const money = await page.evaluate(() => import('./js/roles.js').then(r => r.moneyShown()));
      await openB(page, 's-show1');
      const onPage = await page.locator('.bk-hero .vn-rules').innerText();
      await go(page, 'venues');
      await page.click('#vn-s-lantern'); await page.waitForSelector('.vn-sheet');
      const onSheet = await page.locator('.vn-sheet .vn-rules-sec').innerText();
      await page.click('#vn-edit'); await page.waitForSelector(FORM.edit + ' .vn-rules-edit');
      const inForm = await page.locator(FORM.edit + ' .vn-rules-edit').innerText(), n = await page.locator(FORM.edit + ' .vn-rule').count();
      const rest = await page.locator(FORM.edit + ' .field', { hasText: 'house rules' }).allInnerTexts();
      ok(`${id} (money ${money ? 'on' : 'off'}): the rules in full on the show’s page and the sheet, the whole block in the form, and no word about money in any of it`, (id === 'scout' ? !money : money) && /Not allowed/.test(onPage) && /Pro cameras · Flash/.test(onSheet) && n === 17 && ![onPage, onSheet, inForm, ...rest].some(t => MONEY.test(t)), flat([onPage, onSheet].join(' ')).slice(0, 160));
      await page.keyboard.press('Escape'); await sleep(150); await page.keyboard.press('Escape'); await sleep(150);
    }
    await setRole(page, 'all');

    /* ---------------- clearing the rules by hand, and the sample loaded again ---------------- */
    await go(page, 'venues');
    await setRules(page, 's-lantern', {});
    const cleared = await rec(page, 'venues', 's-lantern');
    ok('every answer tapped off and the note emptied: the venue has no rules', same(cleared.rules, {}) && cleared.rulesNote === '' && cleared.rulesTone === '' && (await chips(page, '#vn-s-lantern')) === 0);
    await page.evaluate(() => window.__s.update(d => { const h = d.venues.find(v => v.id === 's-harbour'); delete h.rules; delete h.rulesNote; delete h.rulesTone; })); // as a sample venue loaded before house rules existed
    await sleep(200);
    await go(page, 'settings'); await page.waitForSelector('#se-sample');
    if (!(await page.$eval('#se-sample', d => d.open))) { await page.evaluate(() => document.getElementById('se-sample-sum').scrollIntoView({ block: 'center' })); await page.click('#se-sample-sum'); await sleep(200); }
    // Settings no longer loads the sample: it is loaded again here as the tests' fixture (store.loadSample()), as a
    // device that loaded it before house rules existed had it.
    ok('Settings offers no way to load the sample again, only to remove it', (await page.locator('#se-sample-load').count()) === 0 && (await page.locator('#se-sample-remove').count()) === 1);
    // How many sample records Remove the sample… says the person changed: its question read, then answered No.
    const changedSaid = () => page.evaluate(() => { const real = window.confirm; let said = ''; window.confirm = m => { said = m; return false; }; try { document.getElementById('se-sample-remove').click(); } finally { window.confirm = real; } return said; })
      .then(m => ({ said: m, n: Number((/ (\d+) of them changed after loading/.exec(m) || [0, 0])[1]) }));
    const changedBefore = await changedSaid();
    await page.evaluate(() => window.__s.loadSample()); await sleep(400);
    const changedAfter = await changedSaid();
    ok('…and loading it again counts as no change of the person’s when Remove the sample… asks (the rules are the sample’s own)', /^Remove the \d+ sample records\?/.test(changedAfter.said) && changedAfter.n === changedBefore.n, `${changedBefore.said} → ${changedAfter.said}`);
    const again = await rec(page, 'venues', 's-lantern'), fresh = await rec(page, 'venues', 's-harbour');
    ok('loading the sample again leaves the rules cleared by hand cleared', same(again.rules, {}) && again.rulesNote === '' && again.rulesTone === '', JSON.stringify(again.rules));
    ok('…and gives its rules to the sample venue that never had any', same(fresh.rules, { proCameras: 'yes', compacts: 'yes', phones: 'yes', age: 'all', reentry: 'yes' }), JSON.stringify(fresh.rules));
    await toCal(page);
    ok('…so the Lantern Rooms show has no chip and Harbour Hall’s is back', (await chips(page, card('s-show1'))) === 0 && same(await chip(page, card('s-show2')), HARBOUR));
    await openB(page, 's-show1');
    ok('…and the show’s page no rules', (await page.locator('.bk-page .vn-rules').count()) === 0);

    /* ---------------- the venue deleted ---------------- */
    await page.evaluate(() => { window.__s.remove('venues', 's-harbour'); }); await sleep(300);
    const kept = await rec(page, 'bookings', 's-show2');
    await openB(page, 's-show2');
    ok('after the venue is deleted the show keeps its name, and the rules go', kept.venueId === '' && kept.venueName === 'Harbour Hall' && (await page.locator('.bk-page .vn-rules, .bk-page .vn-chip').count()) === 0 && /Harbour Hall/.test(await page.locator('.bk-hero').innerText()));
    ok('…and the chip with them', (await has('s-show2')) === '' && (await has('r-hold')) === '');

    ok('no house-rules fault was logged along the way', warns.length === 0, warns.join(' | '));
    ok('no errors in the console (the sample)', errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  /* ======================= 320px, extra-large text and buttons, light and dark ======================= */
  for (const [scheme, menu] of [['light', 'record'], ['dark', 'tape']]) {
    const prefs = `try { localStorage.setItem('tourbook-prefs', ${JSON.stringify(JSON.stringify({ text: 'xlarge', targets: 'large', scheme, menu }))}); } catch (e) { /* ignore */ }`;
    const { browser, page, errors } = await open({ sample: true, viewport: { width: 320, height: 700 }, init: prefs });
    await page.waitForSelector('.bk-agenda .bk-card');
    await hook(page);
    const D3 = await dayFromNow(page, 3);
    await page.evaluate(d3 => {
      const s = window.__s;
      s.upsert('venues', { id: 'club9', kind: 'venue', name: 'Club 9 at the Old Customs House', address: '9 Dock Street', rules: { proCameras: 'no', compacts: 'no', phones: 'no', age: '21', idNeeded: 'yes', cashOnly: 'yes', bags: 'no', strobes: 'yes', floor: 'both', moshing: 'no', outsideFood: 'no' }, rulesNote: 'Phones go in a sealed pouch at the door.\nNo re-entry after 11pm. Coats in the cloakroom, cash only. Supercalifragilisticexpialidocious-and-then-some.', rulesTone: '' });
      s.upsert('bookings', { id: 'c91', kind: 'show', status: 'confirmed', actId: 's-owls', date: d3, venueId: 'club9', setTime: '23:30', setLength: 60 });
      s.upsert('venues', { id: 'church9', kind: 'venue', name: 'The Church', address: '3 Abbey Lane', rules: { proCameras: 'no' }, rulesNote: '', rulesTone: '' }); // one rule: “📷 Pro cameras ✗”
      s.upsert('bookings', { id: 'c92', kind: 'show', status: 'confirmed', actId: 's-sablea', date: d3, venueId: 'church9', setTime: '21:00', setLength: 60 });
      s.patch('venues', 's-greenfield', { rules: {}, rulesNote: 'Wellingtons-and-waterproofs-strongly-recommended whatever the forecast says', rulesTone: '' });
    }, D3);
    await sleep(300);
    const is = await page.evaluate(() => ({ scheme: document.documentElement.dataset.scheme, text: document.documentElement.dataset.text, hit: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hit')), rem: parseFloat(getComputedStyle(document.documentElement).fontSize) }));
    ok(`${scheme}, 320px: extra-large text and large buttons are on`, is.scheme === scheme && is.text === 'xlarge' && is.hit >= 54 && is.rem > 20, JSON.stringify(is));
    // Every chip on screen stays inside the card (or box) it is in, and wraps instead of pushing it wider.
    const inside = sel => page.evaluate(s => [...document.querySelectorAll(s + ' .vn-chip')].map(c => { const box = c.closest('.card, .vn-rules, .sheet-body'), a = c.getBoundingClientRect(), b = box.getBoundingClientRect(); return a.width > 0 && a.left >= b.left - 0.5 && a.right <= b.right + 0.5; }), sel);
    let fit = await inside('.bk-agenda');
    ok(`${scheme}, 320px: the calendar does not scroll sideways, and each chip stays inside its card`, (await wide(page)) <= 320 && fit.length >= 3 && fit.every(Boolean), `${await wide(page)} ${fit.join()}`);
    // A rule's ✗ stays on the line of the word it marks: on a line of its own it would read as part of “· 1 more”.
    const crossAlone = sel => page.evaluate(s => [...document.querySelectorAll(s + ' .vn-chip > [aria-hidden=true]')].flatMap(span => {
      const at = [], walk = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) for (let i = 0; i < n.textContent.length; i++) at.push([n, i]);
      const flat = at.map(([n, i]) => n.textContent[i]).join(''), k = flat.indexOf(' ✗');
      if (k < 1) return [];
      const top = j => { const r = document.createRange(); r.setStart(at[j][0], at[j][1]); r.setEnd(at[j][0], at[j][1] + 1); return r.getBoundingClientRect().top; };
      return Math.abs(top(k - 1) - top(k + 1)) < 2 ? [] : [flat];
    }), sel);
    const crossed = await page.evaluate(() => document.querySelectorAll('.bk-agenda .vn-chip').length && [...document.querySelectorAll('.bk-agenda .vn-chip')].filter(c => c.textContent.includes('✗')).length);
    ok(`${scheme}, 320px: on Coming up a rule’s ✗ is on the same line as its word`, crossed >= 1 && (await crossAlone('.bk-agenda')).length === 0, `${crossed} ${(await crossAlone('.bk-agenda')).join(' | ')}`);
    // A chip's icon never sits alone on a line (“📷” over “Pro cameras ✗”): the chips whose first line is only the icon.
    const iconAlone = sel => page.evaluate(s => [...document.querySelectorAll(s + ' .vn-chip > [aria-hidden=true]')].flatMap(span => {
      const r = document.createRange(), lines = [], walk = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) for (let i = 0; i < n.length; i++) {
        r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getBoundingClientRect(); if (!b.width || !n.data[i].trim()) continue;
        const y = b.top + b.height / 2; let l = lines.find(x => Math.abs(x.y - y) < 6); if (!l) lines.push(l = { y, t: '' }); l.t += n.data[i];
      }
      lines.sort((p, q) => p.y - q.y);
      return lines.length > 1 && /^\p{Extended_Pictographic}\uFE0F?$/u.test(lines[0].t) ? [lines.map(x => x.t).join(' / ')] : [];
    }), sel);
    ok(`${scheme}, 320px: on Coming up a chip never leaves its icon alone on a line (“📷 Pro cameras ✗” at The Church among them)`, (await page.locator('.bk-agenda .bk-card[data-id="c92"] .vn-chip').count()) === 1 && (await iconAlone('.bk-agenda')).length === 0, (await iconAlone('.bk-agenda')).join(' | '));
    // The Week is day squares, with no room for a chip: a square says the rules in its spoken name, in the model's words.
    await page.click('#bk-view-week'); await sleep(250);
    const sq92 = `.bk-cal-week .bk-day[data-date="${D3}"]`;
    for (let i = 0; i < 3 && !(await page.locator(sq92).count()); i++) { await page.click('[aria-label="Next week"]'); await sleep(150); }
    const wk = await page.evaluate(([sel, ids]) => import('./js/model.js').then(m => ({ said: document.querySelector(sel).getAttribute('aria-label'), want: ids.map(id => m.rulesChipText(m.showRulesVenue(window.__s.byId('bookings', id))).spoken), chips: document.querySelectorAll('.bk-cal-panel .vn-chip').length })), [sq92, ['c91', 'c92']]);
    ok(`${scheme}, 320px: in the Week the day’s square says each show’s house rules in its spoken name (The Church’s “Pro cameras not allowed” among them), and draws no chip`, wk.want.every(w => w && wk.said.includes(w)) && wk.said.includes('House rules: Pro cameras not allowed') && wk.chips === 0 && (await wide(page)) <= 320, JSON.stringify(wk));
    await page.click('#bk-view-month'); await sleep(250);
    await openB(page, 'c91');
    fit = await inside('.bk-hero');
    const box = await page.evaluate(() => { const r = document.querySelector('.bk-hero .vn-rules'), h = document.querySelector('.bk-hero'), a = r.getBoundingClientRect(), b = h.getBoundingClientRect(); return { in: a.left >= b.left && a.right <= b.right, over: r.scrollWidth > r.clientWidth + 1, dd: [...r.querySelectorAll('dd')].every(d => d.scrollWidth <= d.clientWidth + 1), size: parseFloat(getComputedStyle(r.querySelector('dd')).fontSize), rem: parseFloat(getComputedStyle(document.documentElement).fontSize) }; });
    ok(`${scheme}, 320px: a show’s page with long rules does not scroll sideways, and the rules stay in the header`, (await wide(page)) <= 320 && fit.length === 2 && fit.every(Boolean) && box.in && !box.over && box.dd, `${await wide(page)} ${JSON.stringify(box)}`);
    ok(`${scheme}, 320px: the rules follow the Text size setting`, Math.abs(box.size - box.rem) < 0.5, JSON.stringify(box));
    await openB(page, 's-show1');
    ok(`${scheme}, 320px: the page of the sample show does not scroll sideways`, (await wide(page)) <= 320 && (await page.locator('.bk-hero .vn-rules').count()) === 1, String(await wide(page)));
    // Words broken in two (a name squeezed beside its status): none, on the page's name or on a Coming up card's.
    const brokenIn = sel => page.$$eval(sel, ts => ts.flatMap(t => { const out = [], walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); for (let n; (n = walk.nextNode());) { const re = /\S+/g; for (let m; (m = re.exec(n.textContent));) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (r.getClientRects().length > 1) out.push(m[0]); } } return out; }));
    ok(`${scheme}, 320px: …and its name is not broken inside a word: the status sits under it`, (await brokenIn('.bk-title')).length === 0 && await page.evaluate(() => document.querySelector('.bk-status').getBoundingClientRect().top >= document.querySelector('.bk-title').getBoundingClientRect().bottom - 1), (await brokenIn('.bk-title')).join(' '));
    await go(page, 'venues'); await page.waitForSelector('#vn-club9');
    fit = await inside('#page');
    ok(`${scheme}, 320px: the venue list does not scroll sideways, with each chip inside its card`, (await wide(page)) <= 320 && fit.length === 5 && fit.every(Boolean), `${await wide(page)} ${fit.join()}`);
    ok(`${scheme}, 320px: …and on the venue cards a rule’s ✗ is on the same line as its word`, (await crossAlone('#page')).length === 0, (await crossAlone('#page')).join(' | '));
    await page.click('#vn-club9'); await page.waitForSelector('.vn-sheet');
    const sheetFit = () => page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-body')].pop(); return [b.scrollWidth, b.clientWidth]; });
    let sf = await sheetFit();
    fit = await inside('.vn-sheet');
    ok(`${scheme}, 320px: the venue’s sheet does not scroll sideways, in the page or in itself`, (await wide(page)) <= 320 && sf[0] <= sf[1] && fit.length === 1 && fit[0], `${await wide(page)} ${sf.join('/')}`);
    await page.keyboard.press('Escape'); await sleep(200);
    await page.click('#vn-add'); await page.waitForSelector(FORM.add + ' .vn-rules-edit'); await sleep(250);
    for (const [id, ans] of [['proCameras', 'no'], ['phones', 'yes'], ['cashOnly', 'yes']]) await press(page, id, ans);
    sf = await sheetFit();
    const rows = await page.evaluate(sel => [...document.querySelectorAll(sel + ' .vn-rule')].map(r => {
      const name = r.querySelector('.vn-rule-name').getBoundingClientRect(), b = [...r.querySelectorAll('button, select')].map(x => x.getBoundingClientRect()), ed = r.closest('.vn-rules-edit').getBoundingClientRect();
      return { id: r.dataset.rule, under: b.every(x => x.top >= name.bottom - 1), beside: b.length < 2 || (Math.abs(b[0].top - b[1].top) < 1 && b[0].right <= b[1].left), tall: Math.min(...b.map(x => x.height)), in: b.every(x => x.left >= ed.left - 0.5 && x.right <= ed.right + 0.5),
        whole: [...r.querySelectorAll('button')].every(x => x.scrollWidth <= x.clientWidth + 1 && x.querySelector('.vn-rule-says').scrollWidth <= x.querySelector('.vn-rule-says').clientWidth + 1) && (b.length < 2 || Math.abs(b[0].height - b[1].height) < 1) };
    }), FORM.add);
    ok(`${scheme}, 320px: in the form each rule’s name has its own line, with the two buttons side by side under it`, rows.length === 17 && rows.every(r => r.under && r.beside && r.in), JSON.stringify(rows.filter(r => !(r.under && r.beside && r.in))));
    ok(`${scheme}, 320px: …each button as tall as a large button, its words inside it, the two the same height`, rows.every(r => r.tall >= is.hit - 0.5 && r.whole), JSON.stringify(rows.filter(r => !(r.tall >= is.hit - 0.5 && r.whole))));
    const sizes = () => page.evaluate(s => JSON.stringify([...document.querySelectorAll(s + ' .vn-rules-edit, ' + s + ' .vn-rule, ' + s + ' .vn-rule-btn, ' + s + ' .vn-rule-says')].map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; })), FORM.add);
    const was = await sizes();
    await page.evaluate(s => document.querySelectorAll(s + ' .vn-rule-no').forEach(b => { if (b.getAttribute('aria-pressed') !== 'true') b.click(); }), FORM.add);
    const allNo = await sizes();
    await page.evaluate(s => document.querySelectorAll(s + ' .vn-rule-yes').forEach(b => b.click()), FORM.add);
    ok(`${scheme}, 320px: …and pressing every button changes no size: nothing on the form jumps`, was === allNo && allNo === (await sizes()) && (await page.locator(FORM.add + ' .vn-rule-btn[aria-pressed=true]').count()) === 15);
    ok(`${scheme}, 320px: the form does not scroll sideways, in the page or in itself`, (await wide(page)) <= 320 && sf[0] <= sf[1], `${await wide(page)} ${sf.join('/')}`);
    await page.keyboard.press('Escape'); await sleep(200);
    await openEdit(page, 'club9');
    const widths = await page.evaluate(sel => { const w = s => Math.round(document.querySelector(sel + ' ' + s).getBoundingClientRect().width); return { block: w('.vn-rules-edit'), field: w('[data-key=name]') }; }, FORM.edit);
    ok(`${scheme}, 320px: in the Edit form the block is no wider than the other fields`, (await wide(page)) <= 320 && widths.block <= widths.field, JSON.stringify(widths));
    const ef = await sheetFit(), bar = await page.evaluate(sel => { const f = document.querySelector(sel + ' .form-actions').getBoundingClientRect(); return [...document.querySelectorAll(sel + ' .form-actions .btn')].map(x => { const r = x.getBoundingClientRect(); return [x.textContent, r.left >= f.left - 0.5 && r.right <= f.right + 0.5, Math.round(r.height)]; }); }, FORM.edit);
    ok(`${scheme}, 320px: …and the Edit form does not scroll sideways in itself: Delete, Cancel and Save share its last row`, ef[0] <= ef[1] && bar.length === 3 && bar.every(x => x[1] && x[2] >= 44), `${ef.join('/')} ${JSON.stringify(bar)}`);
    const tabbed = await tabDown(page, FORM.edit);
    ok(`${scheme}, 320px: with the keyboard, no button, list or box reached with Tab is under the Save bar`, tabbed.stops.length === 34 && tabbed.stops[33] === 'rulesTone' && tabbed.under.length === 0, tabbed.under.join(' ') || tabbed.stops.slice(-2).join(' '));
    await page.keyboard.press('Escape'); await sleep(200);
    ok(`no errors in the console (320px, ${scheme})`, errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  /* ======================= every theme: the words can be read; high contrast; forced colours ======================= */
  {
    const { browser, page, errors } = await open({ sample: true, tab: 'venues' });
    await page.waitForSelector('#vn-s-lantern');
    await hook(page);
    await page.evaluate(() => { const s = window.__s; s.upsert('venues', { id: 'red', kind: 'venue', name: 'Red Room', rules: { phones: 'no' }, rulesNote: '', rulesTone: '' }); });
    await sleep(250);
    await openEdit(page, 's-lantern');
    await press(page, 'cashOnly', 'yes');
    const themes = await page.evaluate(async () => {
      const { PALETTES } = await import('./js/a11y.js');
      const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
      const rgb = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data]; };
      const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const root = document.documentElement, was = { ...root.dataset }, out = [];
      const pair = el => { const cs = getComputedStyle(el); return { text: cs.color, back: cs.backgroundColor, solid: rgb(cs.backgroundColor)[3] === 255 }; };
      const main = document.createElement('i'); main.style.cssText = 'color: var(--accent-ink); background: var(--accent)'; document.body.append(main); // the theme's own pressed look
      for (const p of PALETTES) for (const scheme of ['light', 'dark']) {
        root.dataset.palette = p.id; root.dataset.scheme = scheme;
        const row = { theme: `${p.id} ${scheme}`, chips: {}, dots: {} };
        for (const [k, sel] of [['some', '#vn-s-lantern .vn-chip'], ['ok', '#vn-s-harbour .vn-chip'], ['strict', '#vn-red .vn-chip']]) {
          const c = document.querySelector(sel), x = pair(c);
          row.chips[k] = x.solid ? ratio(x.text, x.back) : 0;
          row.dots[k] = ratio(getComputedStyle(c, '::before').backgroundColor, x.back); // the dot against the chip's own tint
        }
        const yes = pair(document.getElementById('vn-rule-compacts-yes')), no = pair(document.getElementById('vn-rule-proCameras-no')), off = pair(document.getElementById('vn-rule-video-yes')), fact = pair(document.getElementById('vn-rule-cashOnly-yes')), prim = pair(main);
        const tick = id => { const b = document.querySelector('#' + id + ' .vn-rule-mark'), x = pair(b); return Math.min(ratio(x.text, x.back), ratio(x.back, getComputedStyle(b.parentElement).backgroundColor)); }; // the mark in its box, and the box on its button
        const empty = (b => ratio(getComputedStyle(b).borderTopColor, getComputedStyle(b.parentElement).backgroundColor))(document.querySelector('#vn-rule-video-yes .vn-rule-mark'));
        Object.assign(row, { yes: ratio(yes.text, yes.back), no: ratio(no.text, no.back), off: ratio(off.text, off.back), factAsMain: fact.text === prim.text && fact.back === prim.back, differ: new Set([yes.back, no.back, off.back, fact.back]).size === 4,
          ticks: Math.min(tick('vn-rule-compacts-yes'), tick('vn-rule-proCameras-no'), tick('vn-rule-cashOnly-yes')), empty });
        out.push(row);
      }
      main.remove();
      Object.keys(root.dataset).forEach(k => { if (!(k in was)) delete root.dataset[k]; }); Object.assign(root.dataset, was);
      return out;
    });
    const low = themes.filter(t => Math.min(t.chips.some, t.chips.ok, t.chips.strict) < 7);
    ok('in every theme, light and dark, the chip’s words stand clear of its colour (7:1 or better)', themes.length >= 20 && low.length === 0, low.map(t => `${t.theme} ${Object.values(t.chips).map(n => n.toFixed(1)).join('/')}`).join(' | ') || `${themes.length} themes, lowest ${Math.min(...themes.flatMap(t => Object.values(t.chips))).toFixed(1)}`);
    const faint = themes.filter(t => Math.min(t.dots.some, t.dots.ok, t.dots.strict) < 3);
    ok('…and its dot shows against it (3:1 or better)', faint.length === 0, faint.map(t => `${t.theme} ${Object.values(t.dots).map(n => n.toFixed(1)).join('/')}`).join(' | ') || `lowest ${Math.min(...themes.flatMap(t => Object.values(t.dots))).toFixed(1)}`);
    const dim = themes.filter(t => Math.min(t.yes, t.no, t.off) < 7);
    ok('…a pressed Allowed, a pressed Not allowed and a button at rest keep their words clear too', dim.length === 0, dim.map(t => `${t.theme} ${[t.yes, t.no, t.off].map(n => n.toFixed(1)).join('/')}`).join(' | '));
    ok('…a fact’s pressed answer takes the theme’s own pressed look, and the four looks differ', themes.every(t => t.factAsMain && t.differ), themes.filter(t => !(t.factAsMain && t.differ)).map(t => t.theme).join(', '));
    const pale = themes.filter(t => t.ticks < 3 || t.empty < 3);
    ok('…a ticked box, its mark and an empty box all show against what is behind them (3:1 or better)', pale.length === 0, pale.map(t => `${t.theme} ${t.ticks.toFixed(1)}/${t.empty.toFixed(1)}`).join(' | ') || `lowest ${Math.min(...themes.map(t => Math.min(t.ticks, t.empty))).toFixed(1)}`);
    const pressedLook = await page.evaluate(() => { const b = id => { const cs = getComputedStyle(document.getElementById(id)); return cs.boxShadow !== 'none' && cs.borderTopColor; }; return { yes: b('vn-rule-compacts-yes'), no: b('vn-rule-proCameras-no'), off: getComputedStyle(document.getElementById('vn-rule-video-yes')).boxShadow }; });
    ok('a pressed button has a thicker edge as well as its mark (not colour alone)', !!pressedLook.yes && !!pressedLook.no && pressedLook.off === 'none', JSON.stringify(pressedLook));
    const hc = await page.evaluate(() => { const root = document.documentElement, was = root.dataset.contrast; root.dataset.contrast = 'high'; const out = { chip: getComputedStyle(document.querySelector('#vn-s-lantern .vn-chip')).borderTopWidth, btn: getComputedStyle(document.getElementById('vn-rule-video-yes')).borderTopWidth }; if (was === undefined) delete root.dataset.contrast; else root.dataset.contrast = was; return out; });
    ok('high contrast: a 2px edge on the chip and on the buttons', hc.chip === '2px' && hc.btn === '2px', JSON.stringify(hc));
    await page.emulateMedia({ forcedColors: 'active' });
    const fc = await page.evaluate(() => { const c = getComputedStyle(document.querySelector('#vn-s-lantern .vn-chip')), on = getComputedStyle(document.getElementById('vn-rule-proCameras-no')), off = getComputedStyle(document.getElementById('vn-rule-video-yes')); const box = id => { const m = document.querySelector('#' + id + ' .vn-rule-mark'); return `${getComputedStyle(m).borderTopStyle} ${getComputedStyle(m.firstElementChild).visibility}`; }; return { chip: `${c.borderTopWidth} ${c.borderTopStyle}`, on: on.borderTopWidth, off: off.borderTopWidth, pressed: box('vn-rule-proCameras-no'), rest: box('vn-rule-video-yes') }; });
    ok('forced colours: the chip keeps a solid edge; a pressed button has a thicker one and its box ticked, one at rest an empty box', fc.chip === '1px solid' && fc.on === '3px' && fc.off === '1px' && fc.pressed === 'solid visible' && fc.rest === 'solid hidden', JSON.stringify(fc));
    const fcEdge = await page.evaluate(() => ['vn-rule-proCameras-no', 'vn-rule-compacts-yes', 'vn-rule-cashOnly-yes', 'vn-rule-video-yes'].map(id => { const c = getComputedStyle(document.getElementById(id)); return `${c.borderTopWidth} ${c.borderTopColor}`; }));
    ok('forced colours: every pressed button has the same edge, a permission and a fact alike', fcEdge[0] === fcEdge[1] && fcEdge[1] === fcEdge[2] && fcEdge[2] !== fcEdge[3], fcEdge.join(' | '));
    await page.emulateMedia({ forcedColors: 'none' });
    await page.keyboard.press('Escape'); await sleep(200);
    // The small words that name the rows of the full rules (Not allowed, Allowed, Good to know) on a show's page, whose box is the panel colour.
    await openB(page, 's-show1');
    const terms = await inkLow(page, ['.bk-hero .vn-rules-list dt']);
    ok('in every light theme the full rules’ row names on a show’s page read at 4.5:1 or better', Object.values(terms).every(t => t && t[0] >= 4.5), JSON.stringify(terms));
    ok('no errors in the console (themes)', errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  /* ======================= a laptop: the rule's name beside its buttons ======================= */
  {
    const { browser, page, errors } = await open({ sample: true, tab: 'venues', viewport: { width: 1100, height: 800 } });
    await page.waitForSelector('#vn-s-lantern');
    await hook(page);
    await openEdit(page, 's-lantern');
    const rows = await page.evaluate(sel => [...document.querySelectorAll(sel + ' .vn-rule')].map(r => { const n = r.querySelector('.vn-rule-name').getBoundingClientRect(), b = [...r.querySelectorAll('button, select')].map(x => x.getBoundingClientRect()); return b.every(x => x.left >= n.right - 1 && x.top < n.bottom && x.bottom > n.top) && (b.length < 2 || b[0].right <= b[1].left); }), FORM.edit);
    const cols = await page.evaluate(sel => [...new Set([...document.querySelectorAll(sel + ' .vn-rule')].map(r => Math.round([...r.querySelectorAll('button, select')].pop().getBoundingClientRect().right)))], FORM.edit);
    ok('on a wide screen each rule’s buttons sit beside its name, in line down the block', rows.length === 17 && rows.every(Boolean) && cols.length === 1, `${rows.filter(Boolean).length} ${cols.join()}`);
    ok('…and nothing scrolls sideways', (await wide(page)) <= 1100 && (await page.evaluate(() => { const b = [...document.querySelectorAll('.sheet-body')].pop(); return b.scrollWidth <= b.clientWidth; })));
    await page.keyboard.press('Escape'); await sleep(200);
    ok('no errors in the console (a wide screen)', errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  /* ======================= the keyboard alone: the Save bar, and where the focus is after each step ======================= */
  {
    const { browser, page, errors } = await open({ sample: true, tab: 'venues' });
    await page.waitForSelector('#vn-s-lantern');
    await hook(page);
    const focused = () => page.evaluate(() => { const a = document.activeElement; return { id: a.id || a.tagName, sheet: (a.closest('.sheet') || { getAttribute: () => '' }).getAttribute('aria-label') }; });
    await page.focus('#vn-s-lantern'); await page.keyboard.press('Enter');
    await page.waitForSelector('.vn-sheet'); await sleep(250);
    const opened = await focused();
    ok('Enter on a venue’s card opens its sheet with the focus in it (a screen reader is told the sheet’s name)', opened.sheet === 'The Lantern Rooms', JSON.stringify(opened));
    await page.focus('#vn-edit'); await page.keyboard.press('Enter');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    const order = await page.evaluate(() => window.__m.HOUSE_RULES.flatMap(r => (r.kind === 'pick' ? ['vn-rule-' + r.id] : [`vn-rule-${r.id}-yes`, `vn-rule-${r.id}-no`])));
    const tabbed = await tabDown(page, FORM.edit);
    ok('Tab goes from the noise limit down every rule in order, then to Other house rules and How strict', same(tabbed.stops, [...order, 'rulesNote', 'rulesTone']), tabbed.stops.filter((x, i) => x !== [...order, 'rulesNote', 'rulesTone'][i]).join(' '));
    ok('…and nothing it stops on is under the form’s Save bar', tabbed.under.length === 0, tabbed.under.join(' '));
    await page.focus('#vn-rule-video-no'); await page.keyboard.press('Space');
    await page.focus(FORM.edit + ' button[type=submit]'); await page.keyboard.press('Enter'); await sleep(400);
    let at = await focused();
    ok('after Save the focus is back on Edit in the venue’s sheet, which was drawn again', at.id === 'vn-edit' && at.sheet === 'The Lantern Rooms' && /Pro cameras · Video · Flash/.test(await page.locator('.vn-sheet .vn-rules-sec').innerText()), JSON.stringify(at));
    if (at.id !== 'vn-edit') await page.focus('#vn-edit'); // already failed above: carry on with the rest
    await page.keyboard.press('Enter');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    ok('Enter there opens the form again, on what was saved', (await shows(page, 'video')) === 'no');
    await page.keyboard.press('Escape'); await sleep(250);
    at = await focused();
    ok('Escape leaves the form with the focus on Edit', at.id === 'vn-edit' && (await page.locator(FORM.edit).count()) === 0, JSON.stringify(at));
    await page.keyboard.press('Escape'); await sleep(300);
    at = await focused();
    ok('…and Escape again closes the sheet with the focus on the venue’s card, drawn again since the edit', at.id === 'vn-s-lantern' && (await page.locator('.vn-sheet').count()) === 0 && same((c => c && c.label)(await chip(page, '#vn-s-lantern')), '📷 Pro cameras ✗ · 2 more'), JSON.stringify(at));

    /* ---------------- from a show's page: Details, Edit, Save, then close ---------------- */
    await openB(page, 's-show1');
    await page.focus('.bk-venue [data-fk="bk-venue-details"]'); await page.keyboard.press('Enter');
    await page.waitForSelector('.vn-sheet'); await sleep(250);
    const fromShow = await focused();
    ok('Enter on Details on a show’s page opens the venue’s sheet with the focus in it', fromShow.sheet === 'The Lantern Rooms', JSON.stringify(fromShow));
    await page.focus('#vn-edit'); await page.keyboard.press('Enter');
    await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    await page.focus('#vn-rule-bags-no'); await page.keyboard.press('Space');
    await page.focus(FORM.edit + ' button[type=submit]'); await page.keyboard.press('Enter'); await sleep(400);
    at = await focused();
    ok('from a show’s page (Details, Edit, Save): the focus is back on Edit in the venue’s sheet', at.id === 'vn-edit' && at.sheet === 'The Lantern Rooms', JSON.stringify(at));
    await page.keyboard.press('Escape'); await sleep(350);
    const back = await page.evaluate(() => { const a = document.activeElement; return { fk: a.dataset.fk || a.tagName, label: a.getAttribute('aria-label'), sheets: document.querySelectorAll('.sheet').length }; });
    ok('…and closing the sheet gives the focus back to Details on the show’s page, which was drawn again under it', back.fk === 'bk-venue-details' && back.label === 'Venue details: The Lantern Rooms' && back.sheets === 0 && /Not allowed\s+Pro cameras · Video · Flash · Bags/.test(await page.locator('.bk-hero .vn-rules').innerText()), JSON.stringify(back));
    await go(page, 'venues'); await page.waitForSelector('#vn-s-lantern');

    /* ---------------- the form's walkthrough points at one rule ---------------- */
    await page.click('#vn-s-lantern');
    await page.waitForSelector('.vn-sheet'); await sleep(250);
    await page.click('#vn-edit'); await page.waitForSelector(FORM.edit + ' .vn-rules-edit'); await sleep(250);
    await page.click(FORM.edit + ' .sheet-help');
    await page.waitForSelector('.tour-card h2');
    let step = null;
    for (let i = 0; i < 12 && await page.locator('.tour-card').count(); i++) {
      if ((await page.textContent('#tour-title')) === 'House rules') {
        await sleep(500); // the spotlight moves into place
        step = await page.evaluate(sel => {
          const card = document.querySelector('.tour-card'), c = card.getBoundingClientRect(), spot = document.querySelector('.tour-spot').getBoundingClientRect(), row = document.querySelector(sel + ' .vn-rule').getBoundingClientRect(), title = document.querySelector(sel + ' .vn-rules-title').getBoundingClientRect(), words = card.querySelector('.tour-body');
          return { whole: !card.classList.contains('tour-docked') && words.scrollHeight <= words.clientHeight + 1 && c.top >= 0 && c.bottom <= innerHeight, onRule: spot.top <= row.top && spot.bottom >= row.bottom && spot.height < row.height + 40,
            title: title.top >= 0 && title.bottom <= innerHeight && (title.bottom <= c.top || title.top >= c.bottom), clear: c.top >= row.bottom || c.bottom <= row.top };
        }, FORM.edit);
      }
      await page.click('.tour-actions .btn.primary'); await sleep(450);
    }
    if (await page.locator('.tour-card').count()) { await page.keyboard.press('Escape'); await sleep(200); }
    ok('the form walkthrough’s House rules step points at one rule with its two buttons, the block’s title in view', !!step && step.onRule && step.title && step.clear, JSON.stringify(step));
    ok('…and its words show whole (the card is not cut short over a block taller than the screen)', !!step && step.whole, JSON.stringify(step));
    await page.keyboard.press('Escape'); await sleep(200); await page.keyboard.press('Escape'); await sleep(200);
    /* ---------------- Delete in a venue's form: the focus is not lost ---------------- */
    // The place's own form: "Edit venue", or "Edit studio" for a studio (Echo Chamber Studios).
    const delVenue = async (form = FORM.edit) => { await page.focus('#vn-edit'); await page.keyboard.press('Enter'); await page.waitForSelector(form + ' .vn-rules-edit'); await sleep(250); await page.focus(form + ' .form-actions .btn.danger'); await page.keyboard.press('Enter'); await sleep(600); };
    const focusNow = () => page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, id: a.id, head: a.hasAttribute('data-view-head'), sheets: document.querySelectorAll('.sheet').length }; });
    await go(page, 'venues'); await page.waitForSelector('#vn-s-echo');
    await page.focus('#vn-s-echo'); await page.keyboard.press('Enter'); await page.waitForSelector('.vn-sheet'); await sleep(250);
    await delVenue(sheetOf('Edit studio'));
    let lost = await focusNow();
    ok('Delete in a venue’s form (a studio’s, “Edit studio”), from the Venues page: the venue is gone and the focus is on the page, not lost', lost.id === 'page' && lost.sheets === 0 && (await page.locator('#vn-s-echo').count()) === 0, JSON.stringify(lost));
    await page.keyboard.press('Tab');
    ok('…so the next Tab carries on in the page, not from Skip to content', await page.evaluate(() => !!document.activeElement.closest('#page')));
    await openB(page, 's-show2');
    await page.focus('.bk-venue [data-fk="bk-venue-details"]'); await page.keyboard.press('Enter'); await page.waitForSelector('.vn-sheet'); await sleep(250);
    await delVenue();
    lost = await focusNow();
    ok('…and from a show’s page (Details, Edit, Delete): the focus is on the show’s title, the Details button gone with the venue', lost.head && lost.sheets === 0 && (await page.locator('.bk-page .bk-title').count()) === 1 && (await page.locator('.bk-venue [data-fk="bk-venue-details"]').count()) === 0, JSON.stringify(lost));
    ok('no errors in the console (the keyboard)', errors.length === 0, errors.slice(0, 5).join(' | ')); all.push(...errors);
    await browser.close();
  }

  ok('no errors in the console', all.length === 0, all.slice(0, 5).join(' | '));
})().catch(e => { console.log('FAIL house rules crashed — ' + e.message); process.exit(1); });
