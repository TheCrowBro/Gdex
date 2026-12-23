// Tip jar QR code (js/tip-jar.js): My card and Merch → ⋯ More → Tip jar. The code read back from its pixels on the sheet,
// full screen, on the printed card and in the saved picture, so it is the link and nothing else; the link from the payment
// details or typed, https only; the screen kept on; A5, A6 and four to a page; roles; a backup edited by hand; 320 px.
const fs = require('fs');
const { open, ok, sleep, go, topSheet, moreTool, moreNames } = require('../helpers.cjs');
const S = '.sheet[aria-label="Tip jar"]', SHOTS = process.env.SHOTS;
const role = (page, id) => page.evaluate(x => import('./js/roles.js').then(m => m.setRole(x)), id).then(() => sleep(300));

// Reads a QR code from a picture's pixels: g(x, y) is true where dark. No repair of errors: a drawn code has none.
function readQr({ w, h, dark }, box = { x: 0, y: 0, w, h }) {
  const g = (x, y) => dark[y * w + x] === '1';
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) if (g(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let run = 0; while (g(x0 + run, y0 + 1)) run++; // the top of the first corner square: 7 modules
  const n = Math.round((x1 - x0 + 1) / (run / 7) / 4 - .25) * 4 + 1, cw = (x1 - x0 + 1) / n, ch = (y1 - y0 + 1) / n, v = (n - 17) / 4;
  const m = (r, c) => g(Math.floor(x0 + (c + .5) * cw), Math.floor(y0 + (r + .5) * ch));
  const quiet = Math.min(x0 - box.x, y0 - box.y, box.x + box.w - 1 - x1, box.y + box.h - 1 - y1) / cw;
  let f = 0; for (const [r, c] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]) f = f * 2 + (m(r, c) ? 1 : 0);
  f = (f ^ 0x5412) >> 10; const level = 'MLHQ'[f >> 3], mask = f & 7;
  const flip = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r * c) % 3 + (r + c) % 2) % 2][mask];
  if (v < 1 || v > 6) throw new Error(`version ${v}`);
  const mid = v > 1 ? n - 7 : -9; // one small square up to version 6
  const fixed = (r, c) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (Math.abs(r - mid) <= 2 && Math.abs(c - mid) <= 2);
  const bits = []; let up = true;
  for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < n; i++) for (const k of [c, c - 1]) { const r = up ? n - 1 - i : i; if (!fixed(r, k)) bits.push((m(r, k) ? 1 : 0) ^ (flip(r, k) ? 0 : 1)); } up = !up; }
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const [blocks, each] = { L: [[1, 19], [1, 34], [1, 55], [1, 80], [1, 108], [2, 68]], M: [[1, 16], [1, 28], [1, 44], [2, 32], [2, 43], [4, 27]] }[level][v - 1];
  const data = []; for (let b = 0; b < blocks; b++) for (let i = 0; i < each; i++) data.push(bytes[i * blocks + b]);
  const all = data.map(b => b.toString(2).padStart(8, '0')).join(''), at = (i, l) => parseInt(all.substr(i, l), 2);
  if (at(0, 4) !== 4) throw new Error('not bytes');
  return { text: Buffer.from(Array.from({ length: at(4, 8) }, (_, i) => at(12 + i * 8, 8))).toString('utf8'), quiet, level };
}
(async () => {
  const { browser, page, errors } = await open({ init: () => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; window.__wake = 0; try { Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__wake++; return { addEventListener() {}, release: async () => { window.__wake--; } }; } } }); } catch { /* as it is */ } } });
  const sh = page.locator(S), text = async (l = sh) => (await l.innerText()).replace(/\s+/g, ' ');
  // A PNG's pixels, dark or light, read by the browser.
  const pixels = async png => page.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let s = ''; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2] < 384 ? '1' : '0'; return { w: c.width, h: c.height, dark: s }; }, png.toString('base64'));
  const read = async (sel, box) => { try { return readQr(await pixels(typeof sel === 'string' ? await page.locator(sel).first().screenshot() : sel), box); } catch (e) { return { text: 'unread: ' + e.message }; } };
  const store = fn => page.evaluate(`import('./js/store.js').then(s => { s.update(${fn}); })`).then(() => sleep(250));
  const tip = () => page.evaluate(() => import('./js/store.js').then(s => s.db.billing.tip));
  const openTip = async () => { await go(page, 'card'); await moreTool(page, 'Tip jar'); await page.waitForSelector(S); await sleep(250); };
  const edit = async () => { await moreTool(page, 'Edit', S); await page.waitForSelector('.sheet[aria-label="Tip jar link"]'); };

  /* ---------------- where it is, and nothing set up ---------------- */
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.profile = { ...d.profile, name: 'Maya Brooks', business: 'Night Owls', phone: '+1 555 0141' }; d.merch.push({ id: 'm1', name: 'Shirt', price: 20 }); })));
  for (const [r, has] of [['producer', true], ['manager', true], ['band', true], ['solo', true], ['scout', false], ['audiophile', false], ['all', true]]) { await role(page, r); await go(page, 'card'); ok(`${r}: ${has ? 'under' : 'not under'} My card’s More`, (await moreNames(page)).includes('Tip jar') === has); }
  await go(page, 'merch'); ok('Merch has it too, beside the merch report', (await moreNames(page)).includes('Tip jar'));
  await openTip();
  ok('no link yet: one sentence and one button', (await sh.locator('.btn.primary').count()) === 1 && /tip you/.test(await text()) && !(await sh.locator('.qr, .more-btn').count()), await text());
  await page.click('#tj-add'); await sleep(150);
  ok('no payment details: no list to choose from', (await topSheet(page).locator('select').count()) === 0);
  for (const bad of ['http://ko-fi.com/owls', 'javascript:alert(1)', 'ko-fi', 'me@example.com', 'https://bank.example@evil.example/x']) { await topSheet(page).locator('[data-key=url]').fill(bad); await topSheet(page).locator('button[type=submit]').click(); await sleep(60); ok(`refused, with what was typed kept: ${bad}`, (await topSheet(page).locator('[data-key=url]').inputValue()) === bad && !(await tip())); }
  await topSheet(page).locator('[data-key=url]').fill('ko-fi.com/nightowls'); await topSheet(page).locator('button[type=submit]').click(); await page.waitForSelector(`${S} .qr svg`);
  ok('typed without https:// it is https', (await tip()).url === 'https://ko-fi.com/nightowls', JSON.stringify(await tip()));
  let q = await read(`${S} .qr svg`);
  ok('the code on the sheet reads back as the link', q.text === 'https://ko-fi.com/nightowls', q.text);
  ok('the name, the line and the site are with it; one filled button', /Night Owls.*Tips keep us on the road ko-fi\.com\/nightowls/.test(await text()) && (await sh.locator('.btn.primary').count()) === 1, await text());

  /* ---------------- the payment details as choices ---------------- */
  await store(d => { d.billing = { ...d.billing, paypal: '@nightowls', cashapp: '$owls', payLink: 'https://pay.example.com/{amount}', invoicePrefix: 'NO-', updatedAt: 1 }; });
  await edit();
  const opts = await topSheet(page).locator('select option').allInnerTexts();
  ok('PayPal and Cash App are choices, a page that needs an amount is not', opts.join('|') === 'PayPal (paypal.me/nightowls)|Cash App (cash.app/$owls)|Another link', opts.join('|'));
  await topSheet(page).locator('select').selectOption('paypal');
  ok('choosing one puts the typed link away', !(await topSheet(page).locator('[data-key=url]').isVisible()));
  await topSheet(page).locator('[data-key=line]').fill('Buy the van a new tyre'); await topSheet(page).locator('button[type=submit]').click(); await sleep(300);
  q = await read(`${S} .qr svg`);
  ok('the code is PayPal’s, with no amount', q.text === 'https://paypal.me/nightowls' && /Buy the van a new tyre paypal\.me\/nightowls/.test(await text()), q.text);
  ok('the rest of the billing details are as they were', await page.evaluate(() => import('./js/store.js').then(s => s.db.billing.invoicePrefix === 'NO-' && s.db.billing.cashapp === '$owls')));
  await store(d => { d.billing.paypal = 'thenightowls'; });
  q = await read(`${S} .qr svg`); ok('a PayPal name changed in Settings changes the code', q.text === 'https://paypal.me/thenightowls', q.text);

  /* ---------------- full screen ---------------- */
  if (SHOTS) for (const scheme of ['light', 'dark']) { await page.evaluate(x => { document.documentElement.dataset.theme = x; document.documentElement.dataset.scheme = x; }, scheme); await sleep(150); await page.screenshot({ path: `${SHOTS}/b26-${scheme}.png` }); }
  await page.click('#tj-big'); await page.waitForSelector('.cd-big svg'); await sleep(200);
  q = await read('.cd-big-code'); const words = await text(page.locator('.cd-big'));
  ok('full screen: the same link, the name, the line and the site', q.text === 'https://paypal.me/thenightowls' && /Night Owls Buy the van a new tyre paypal\.me\/thenightowls/.test(words), `${q.text} · ${words}`);
  ok('the screen is kept on', (await page.evaluate(() => window.__wake)) === 1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/b26-big.png` });
  await page.mouse.click(200, 200); await sleep(100);
  ok('a stray tap does not close it', (await page.locator('.cd-big').count()) === 1);
  await page.click('#cd-big-close'); await sleep(250);
  ok('✕ Close does, back to the sheet, and the screen may sleep', !(await page.locator('.cd-big').count()) && (await sh.count()) === 1 && (await page.evaluate(() => window.__wake)) === 0);
  await page.click('#tj-big'); await page.waitForSelector('.cd-big'); await page.goBack(); await sleep(250);
  ok('Back closes only the full screen', !(await page.locator('.cd-big').count()) && (await sh.count()) === 1);

  /* ---------------- on paper ---------------- */
  for (const [size, n, format, mm] of [['a5', 1, 'A4', [148, 210]], ['a6', 1, 'A4', [105, 148]], ['four', 4, 'A4'], ['four', 4, 'Letter']]) { // a PDF made ends the printing, as paper does
    await moreTool(page, 'Print a table card', S); await topSheet(page).locator('select').selectOption(size); await topSheet(page).locator('button[type=submit]').click();
    await page.waitForSelector('#print-root .tj-p-qr svg', { state: 'attached' }); await page.waitForFunction(() => window.__printed); await page.emulateMedia({ media: 'print' }); await sleep(100);
    q = await read('#print-root .tj-paper .tj-p-qr'); const count = await page.locator('#print-root .tj-paper').count(), fit = await page.$$eval('#print-root .tj-paper', els => els.every(e => e.scrollHeight <= e.clientHeight + 1));
    const said = await text(page.locator('#print-root .tj-paper').last());
    ok(`${size}, ${format}: ${n} on the page, each with the link’s code and words`, q.text === 'https://paypal.me/thenightowls' && q.level === 'M' && count === n && fit && /Night Owls.*tyre.*paypal\.me/.test(said), `${q.text} ${count} ${fit} ${said}`);
    const pdf = (await page.pdf({ format, preferCSSPageSize: true })).toString('latin1'), box = (/\/MediaBox \[([^\]]+)\]/.exec(pdf) || [])[1].split(/\s+/).map(Number), pages = (pdf.match(/\/Type \/Page\b(?!s)/g) || []).length;
    ok(`${size}: one sheet of paper${n > 1 ? ', ' + format : ''}`, pages === 1 && (!mm || mm.every((v, i) => Math.abs(box[2 + i] / 72 * 25.4 - v) < 1.5)), `${pages} · ${box}`);
    if (SHOTS) fs.writeFileSync(`${SHOTS}/b26-${size}-${format}.pdf`, Buffer.from(pdf, 'latin1'));
    await page.evaluate(() => { window.__printed = 0; dispatchEvent(new Event('afterprint')); }); await page.emulateMedia({ media: null });
  }

  /* ---------------- the picture ---------------- */
  const [dl] = await Promise.all([page.waitForEvent('download'), moreTool(page, 'Save picture', S)]); const png = fs.readFileSync(await dl.path());
  q = await read(png, { x: 0, y: 180, w: 1080, h: 930 });
  ok('Save picture: a 1080 × 1350 PNG named for the act, its code the link, with white round it', dl.suggestedFilename() === 'Tip jar - Night Owls.png' && png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350 && q.text === 'https://paypal.me/thenightowls' && q.quiet > 1.5, `${dl.suggestedFilename()} ${q.text} ${q.quiet}`);
  if (SHOTS) fs.writeFileSync(`${SHOTS}/b26-picture.png`, png);

  /* ---------------- odd data ---------------- */
  await page.waitForSelector('.toast', { state: 'detached' }); // it lies over the code
  await store(d => { d.billing = { tip: { url: 'https://tips.example.com/a/very/long/path/that/goes/on?x=1&name=Zo%C3%AB', line: 7 } }; });
  q = await read(`${S} .qr svg`); ok('a long link: the code holds all of it, the words only its site', q.text.endsWith('?x=1&name=Zo%C3%AB') && (await text(sh.locator('.tj-site'))) === 'tips.example.com', q.text);
  await store(d => { d.billing = { paypal: 9, tip: { url: 'javascript:alert(1)', line: {}, from: 'nothing' } }; });
  ok('a link edited by hand to something else is not drawn', !(await sh.locator('.qr').count()) && (await page.locator('#tj-add').count()) === 1);
  await store(d => { d.billing = { tip: 'x' }; }); ok('nor does junk break it', (await page.locator('#tj-add').count()) === 1);
  ok('its own walkthrough', await page.evaluate(() => import('./js/tour.js').then(m => { const s = m.sheetSteps('Tip jar'); return (typeof s === 'function' ? s() : s || []).length > 0; })));

  /* ---------------- small and large ---------------- */
  await store(d => { d.profile.business = 'The Extraordinarily Long Supercalifragilisticexpialidocious Travelling Orchestra'; d.billing = { tip: { url: 'https://an-unusually-long-site-name-for-tips.example.com/x', line: 'Sixty characters is quite a lot of words to put under a code' } }; });
  await page.setViewportSize({ width: 320, height: 640 }); await page.evaluate(() => { document.documentElement.dataset.text = 'xlarge'; }); await sleep(250);
  ok('320 px, extra-large text: no sideways scroll', await page.evaluate(s => { const b = document.querySelector(s + ' .sheet-body'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }, S));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/b26-320.png` });
  await page.click('#tj-big'); await page.waitForSelector('.cd-big svg'); await sleep(200);
  const fits = () => page.evaluate(() => [...document.querySelectorAll('.cd-big-code, .cd-big-close, .cd-big-name')].every(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; }));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/b26-big-320.png` });
  q = await read('.cd-big-code'); ok('…and full screen everything is on the screen, and still reads', (await fits()) && /an-unusually/.test(q.text), q.text);
  await page.setViewportSize({ width: 740, height: 360 }); await sleep(200);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/b26-big-side.png` });
  ok('a phone on its side too', await fits());
  await page.click('#cd-big-close'); await sleep(150);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
