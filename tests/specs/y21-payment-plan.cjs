// Payment plans (js/payment-plan.js): an invoice split into dated parts or a deposit and the rest, adding up exactly; the
// row, Money's overdue figures, the reminder, the document and the client's page all go by the next unpaid part.
const { open, ok, sleep, go, moreTool, moreNames, BASE } = require('../helpers.cjs');
const S = '.sheet[aria-label="Split into payments"]', BOX = '#blk-money', ID = 'pp-1';
(async () => {
  const { browser, ctx, page, errors } = await open();
  const day = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const put = inv => page.evaluate(([ID, inv, date]) => import('./js/store.js').then(s => { s.upsert('bookings', { ...(s.byId('bookings', ID) || { id: ID, kind: 'other', title: 'Jingle', date, status: 'confirmed', contact: { name: 'Ana Reid', email: 'ana@example.com' } }), invoice: inv }); }), [ID, inv, day(40)]);
  const inv = () => page.evaluate(ID => import('./js/store.js').then(s => s.byId('bookings', ID).invoice), ID);
  const base = { number: 'INV-0001', status: 'sent', issued: day(-1), due: day(10), lines: [{ id: 'l1', desc: 'Jingle', qty: 1, unit: 'each', price: 1000 }], taxRate: 0, taxName: 'Tax', notes: '', payments: [] };
  const show = async () => { await page.evaluate(id => import('./js/pages/bookings.js').then(m => m.openBooking(id, { box: 'money' })), ID); await page.waitForSelector(BOX + ' .mn-doc'); await sleep(300); };
  const line = () => page.locator(BOX + ' summary').first().innerText();
  const call = (fn, ...a) => page.evaluate(([fn, a]) => Promise.all([import('./js/money-doc.js'), import('./js/payment-plan.js'), import('./js/money.js')]).then(([d, p, m]) => ({ ...m, ...d, ...p })[fn](...a)), [fn, a]);
  const text = () => page.locator(S).innerText();
  const letter = async () => decodeURIComponent(await call('mailtoFor', ID, 'invoice'));

  /* ---------------- the sums ---------------- */
  const cases = [[1000, '3'], [100.01, '4'], [0.05, '2'], [333.33, 'deposit', 30], [1234.56, 'deposit', 33.3], [200, '3']];
  for (const c of cases) { const s = await call('splitTotal', ...c); ok(`${c.join(' ')}: adds up to the penny`, Math.round(s.reduce((t, a) => t + a, 0) * 100) === Math.round(c[0] * 100), s.join(' + ')); }
  ok('the last part takes the pennies', (await call('splitTotal', 1000, '3')).join() === '333.33,333.33,333.34');
  ok('yen stay whole', (await call('splitTotal', 1000, '3', 50, true)).join() === '333,333,334');

  /* ---------------- no plan: as before ---------------- */
  await put(base); await show();
  const before = await page.locator(BOX).innerText();
  ok('without a plan nothing on the box speaks of parts', !/[Pp]art \d|plan/.test(before) && /\$1,000 due/.test(await line()), await line());
  const plain = await call('snapshot', { id: ID, kind: 'other', invoice: base }, 'invoice');
  ok('…nor in what the client gets', !('plan' in plain) && !/plan|[Pp]art \d/i.test(await call('docText', plain)));
  ok('one new row in the invoice’s More', (await moreNames(page, BOX)).includes('Split into payments'));

  /* ---------------- splitting it ---------------- */
  await moreTool(page, 'Split into payments', BOX); await page.waitForSelector(S);
  ok('the answer first, one filled button, at most five boxes', /^\s*\$1,000 in 2 parts/m.test(await text()) && (await page.locator(S + ' .btn.primary').count()) === 1 && (await page.locator(S + ' input:visible, ' + S + ' select').count()) <= 5, await text());
  await page.selectOption('#pl-mode', '4');
  ok('four parts: five boxes at most', (await page.locator(S + ' input:visible, ' + S + ' select').count()) === 5);
  await page.selectOption('#pl-mode', '3');
  ok('the first part starts at the invoice’s due date', (await page.inputValue('#pl-day-1')) === day(10));
  await page.fill('#pl-day-1', day(5)); await page.fill('#pl-day-2', day(3)); await page.fill('#pl-day-3', day(60));
  await page.click('#pl-save'); await sleep(200);
  ok('dates out of order are not saved', (await page.locator(S).count()) === 1 && !(await inv()).plan);
  await page.fill('#pl-day-2', day(35)); await page.click('#pl-save'); await sleep(400);
  let i = await inv();
  ok('kept on the invoice: three dated parts', JSON.stringify(i.plan.map(p => [p.due, p.amount])) === JSON.stringify([[day(5), 333.33], [day(35), 333.33], [day(60), 333.34]]) && i.plan.every(p => p.id) && i.due === day(10), JSON.stringify(i.plan));
  ok('the closed row says which part is next', /Part 1 of 3 due/.test(await line()), await line());

  /* ---------------- payments fill the parts in order ---------------- */
  await page.click('#mn-pay'); await page.waitForSelector('.sheet [data-key=amount]');
  ok('recording a payment starts at the part due', (await page.inputValue('.sheet [data-key=amount]')) === '333.33');
  await page.fill('.sheet [data-key=amount]', '433.33'); await page.click('.sheet .btn.primary'); await sleep(400);
  ok('part 1 paid and some of part 2: part 2 is next', /Part 2 of 3 due/.test(await line()), await line());
  ok('…and asks for what is left of it', (await call('askFor', await inv())) === 233.33 && (await call('dueOf', await inv())) === day(35));
  await go(page, 'money');
  const card = () => page.locator('.mn-unpaid').innerText(), stat = id => page.locator('#mn-stat-' + id + ' b').innerText();
  ok('Money’s row says it too', /Part 2 of 3 due .* · \$233\.33 to pay/.test(await card()), await card());
  ok('…with the whole balance still owed and nothing overdue', (await stat('unpaid')) === '$566.67' && (await stat('overdue')) === '$0', `${await stat('unpaid')} ${await stat('overdue')}`);

  /* ---------------- overdue: only the parts past their date ---------------- */
  const plan = [{ id: 'a', due: day(-20), amount: 400 }, { id: 'b', due: day(-2), amount: 300 }, { id: 'c', due: day(30), amount: 300 }];
  await put({ ...base, due: day(-30), plan, payments: [{ id: 'p', date: day(-20), amount: 400, method: 'Cash' }] }); await go(page, 'money');
  ok('only the part past its date is overdue', (await stat('overdue')) === '$300' && (await stat('unpaid')) === '$600' && /Overdue/.test(await card()), `${await stat('overdue')} ${await stat('unpaid')}`);
  ok('the reminder asks for that part', /Reminder: invoice INV-0001 – \$300\.00 due/.test(await letter()) && /part 2 of 3 of invoice INV-0001/.test(await letter()));
  await put({ ...base, plan }); await go(page, 'money');
  ok('two parts late: both', (await stat('overdue')) === '$700');
  await put({ ...base, due: day(-30), plan: plan.map((p, n) => ({ ...p, due: day(10 + n) })) }); await go(page, 'money');
  ok('an old due date does not make a plan overdue', (await stat('overdue')) === '$0');

  /* ---------------- the document and the client's page ---------------- */
  await put({ ...base, plan, payments: [{ id: 'p', date: day(-20), amount: 400, method: 'Cash' }] });
  await page.evaluate(() => import('./js/money.js').then(m => m.setBilling({ paypal: 'anareid' }))); await show();
  await moreTool(page, 'Preview', BOX); await page.waitForSelector('.mn-paper .plan-sec');
  const doc = await page.locator('.mn-paper .plan-sec').innerText();
  ok('the document shows the schedule, with what is paid', /Payment plan/i.test(doc) && (await page.locator('.mn-paper .plan-sec tbody tr').count()) === 3 && /\$400\.00/.test(doc) && (doc.match(/paid/g) || []).length === 1, doc);
  await page.keyboard.press('Escape'); await sleep(200);
  const url = await page.evaluate(ID => import('./js/money.js').then(m => m.shareLink(ID, 'invoice')), ID);
  const client = await ctx.newPage(); client.on('pageerror', e => errors.push(e.message));
  await client.goto(BASE + 'invoice.html' + url.slice(url.indexOf('#'))); await client.waitForSelector('.plan-sec');
  ok('the client’s page asks for the part due', /\$300\.00 due, was due/.test(await client.locator('#bar').innerText()) && /Pay \$300\.00/.test(await client.locator('#bar').innerText()), await client.locator('#bar').innerText());
  ok('…and so does the Pay button', /\/300\.00USD$/.test(await client.locator('[data-pay=paypal]').getAttribute('href')));
  await client.close();
  ok('the text has it too', /Payment plan:\nPart 1, due .*\$400\.00 \(paid\)\nPart 2/.test(await call('docTextFor', ID, 'invoice')), await call('docTextFor', ID, 'invoice'));

  /* ---------------- the total changes ---------------- */
  await put({ ...base, plan: [{ id: 'a', due: day(5), amount: 300 }, { id: 'b', due: day(30), amount: 700 }], lines: [{ ...base.lines[0], price: 1200 }] }); await show();
  const redo = page.locator('#mn-plan-redo');
  ok('a changed total is said, with a way to redo it', /now \$1,200.*\$1,000/.test(await redo.innerText()), await redo.innerText());
  ok('meanwhile the parts still add up', (await call('planOf', await inv())).parts.map(p => p.amount).join() === '300,900');
  await redo.click(); await page.waitForSelector(S);
  ok('it opens as it was split: a 30% deposit', (await page.inputValue('#pl-mode')) === 'deposit' && (await page.inputValue('#pl-pct')) === '30' && /\$360/.test(await text()) && /\$840/.test(await text()), await text());
  await page.fill('#pl-pct', '0'); await page.click('#pl-save'); await sleep(200);
  ok('a deposit of nothing is not saved', (await page.locator(S).count()) === 1);
  await page.fill('#pl-pct', '25');
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(() => false))); await page.click('#pl-save'); await sleep(200);
  ok('refused by the licence: the sheet stays', (await page.locator(S).count()) === 1 && (await inv()).plan[0].amount === 300);
  await page.evaluate(() => import('./js/store.js').then(s => s.setGate(null))); await page.click('#pl-save'); await sleep(400);
  i = await inv();
  ok('redone: the same dates, the new amounts, the line gone', i.plan.map(p => p.amount).join() === '300,900' && i.plan[0].due === day(5) && i.plan[0].id === 'a' && (await redo.count()) === 0, JSON.stringify(i.plan));

  /* ---------------- editing, taking it off, paid ---------------- */
  await page.click('#mn-edit-invoice'); await page.waitForSelector('#mn-ed-due');
  ok('the editor’s due date is the plan’s', await page.locator('#mn-ed-due').isDisabled());
  await page.click('.mn-editor .btn.primary'); await sleep(300);
  ok('saving the editor keeps the plan and the invoice’s own date', (await inv()).plan.length === 2 && (await inv()).due === day(10));
  await moreTool(page, 'Split into payments', BOX); await page.click('#pl-remove'); await sleep(400);
  ok('Remove: one payment again, due as before', !('plan' in (await inv())) && !/Part \d/.test(await line()) && (await call('dueOf', await inv())) === day(10));
  await put({ ...base, plan, status: 'paid' }); await show();
  ok('paid: no part is due, and there is nothing to split', /paid/.test(await line()) && !(await moreNames(page, BOX)).includes('Split into payments'));

  /* ---------------- odd data ---------------- */
  for (const bad of ['x', {}, [null, 3, 'a'], [{ due: 'soon', amount: 'lots' }, { due: day(3), amount: 5 }], [{ due: day(3), amount: -5 }, { due: 4, amount: 5 }]]) {
    await put({ ...base, plan: bad }); await sleep(80);
    if (!/\$1,000 due/.test(await line())) ok('a plan edited by hand is left out', false, JSON.stringify(bad) + ' ' + await line());
  }
  await moreTool(page, 'Split into payments', BOX); await page.waitForSelector(S);
  ok('a backup edited by hand breaks nothing', (await page.inputValue('#pl-mode')) === '2');
  await page.evaluate(ID => import('./js/store.js').then(s => s.remove('bookings', ID)), ID); await sleep(300);
  ok('the booking deleted meanwhile: the sheet closes', (await page.locator(S).count()) === 0);

  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})().catch(e => { console.log('FAIL the spec ran to its end — ' + e.message); process.exit(1); });
