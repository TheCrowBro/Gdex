// Audiophile tickets (the owner's list of 27 November, item 3: "Audiophiles can upload their ticket to the show they're
// seeing within the booking"; "Yes to audiophile tickets", in backups and Google Drive). On a gig's page the Audiophile
// has a Tickets box: Take a photo, Add a file (a picture or a PDF), thumbnails, the viewer, delete. The booking keeps
// tickets: [{ id, name, type, size, at }]; the bytes live in IndexedDB under ticket:<id>. Pictures are made smaller
// (1600 px, at most 450 KB), PDFs up to 3 MB, at most 6 on a gig, 30 and 15 MB in all. Backup files carry ticketFiles;
// Google Drive keeps one file per ticket. Duplicating a gig leaves its tickets behind, deleting a gig takes its files,
// and no other role ever sees the box.
const { open, ok, sleep } = require('../helpers.cjs');
const { chromium } = require('playwright');
const { fakeDrive, device, connect, closeSheets, syncOn, until, waitCloud } = require('./90-drive.cjs');

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LEG = process.env.TOURBOOK_LICENCE === 'on' ? 'on' : 'off';
const role = (page, id) => page.evaluate(r => import('./js/roles.js').then(m => m.setRole(r)), id);
const openB = async (page, id) => { await page.evaluate(b => import('./js/pages/bookings.js').then(m => m.openBooking(b)), id); await page.waitForSelector('.bk-page .bk-hero'); await sleep(250); };
const ticketsOf = (page, id) => page.evaluate(b => import('./js/store.js').then(s => JSON.parse(JSON.stringify((s.byId('bookings', b) || {}).tickets || []))), id);
const kvKeys = page => page.evaluate(() => import('./js/kv.js').then(k => k.kv('readonly', s => s.getAllKeys())).then(keys => keys.filter(x => String(x).startsWith('ticket:')).sort()));
const kvFile = (page, id) => page.evaluate(i => import('./js/kv.js').then(k => k.kvGet('ticket:' + i)).then(v => v ? { type: v.type, size: v.bytes.byteLength, head: [...new Uint8Array(v.bytes.slice(0, 4))] } : null), id);
const summary = page => page.locator('#blk-tickets > summary .blk-sum').innerText().catch(() => '');
const openBox = async page => { if (!(await page.locator('#blk-tickets[open]').count())) await page.click('#blk-tickets > summary'); await sleep(200); };
const toastSeen = (page, re) => page.waitForFunction(r => [...document.querySelectorAll('.toast')].some(t => new RegExp(r).test(t.textContent)), re.source, { timeout: 8000 }).then(() => true, () => false);
// A photo the camera might give: big, noisy, so it has to be made smaller (made in the page, as a JPEG).
const bigPhoto = page => page.evaluate(() => new Promise(res => {
  const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const g = c.getContext('2d');
  for (let y = 0; y < c.height; y += 8) for (let x = 0; x < c.width; x += 8) { g.fillStyle = `rgb(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0})`; g.fillRect(x, y, 8, 8); }
  c.toBlob(b => b.arrayBuffer().then(a => { let s = ''; const u = new Uint8Array(a); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); res(btoa(s)); }), 'image/jpeg', 0.95);
})).then(b64 => ({ name: 'IMG_2041.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }));
const smallPng = name => ({ name, mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') });
const pdf = (name, size = 900) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n% e-ticket\n'), Buffer.alloc(Math.max(0, size - 20), 0x20)]) });

(async () => {
  const { browser, page, errors } = await open({ sample: true });

  /* ---------------- no other role sees the box ---------------- */
  for (const id of ['all', 'producer', 'manager', 'band', 'solo', 'scout']) {
    await role(page, id); await openB(page, 's-show1');
    const where = await page.evaluate(() => import('./js/blocks/index.js').then(b => ({ shown: b.blocksFor('show').map(x => x.id), folded: b.foldedFor('show').map(x => x.id) })));
    ok(`${id}: no Tickets box on a show, nor under More boxes`, (await page.locator('#blk-tickets').count()) === 0 && !where.shown.includes('tickets') && !where.folded.includes('tickets'), JSON.stringify(where));
  }
  const R = await page.evaluate(() => import('./js/roles.js').then(r => { r.setRole('audiophile'); return { shown: r.ticketsShown(), block: r.blockShown('tickets'), folded: r.blockFolded('tickets'), aud: r.roleOf('audiophile') }; }));
  ok('the Audiophile has tickets (and still no money, every working box under More boxes)', R.shown && R.block && !R.folded && R.aud.tickets === true && R.aud.money === false && R.aud.hide.includes('deal'));
  ok('…and only the Audiophile', await page.evaluate(() => import('./js/roles.js').then(r => ['all', 'producer', 'manager', 'band', 'solo', 'scout'].every(id => r.roleOf(id === 'all' ? 'all' : id).tickets !== true))));

  /* ---------------- the box on a gig ---------------- */
  await page.reload(); await page.waitForSelector('#deck .dk-next');
  await openB(page, 's-show1');
  ok('an Audiophile’s gig has a Tickets box, among its boxes', (await page.locator('.bk-blocks #blk-tickets').count()) === 1);
  ok('…which says “No ticket yet” while closed', (await summary(page)) === 'No ticket yet', await summary(page));
  await openBox(page);
  ok('…open: Take a photo (the camera) and Add a file (a picture or a PDF)', /Take a photo/.test(await page.locator('#tk-photo-btn').innerText()) && /Add a file/.test(await page.locator('#tk-file-btn').innerText())
    && (await page.getAttribute('#tk-photo', 'capture')) === 'environment' && (await page.getAttribute('#tk-photo', 'accept')) === 'image/*' && /application\/pdf/.test(await page.getAttribute('#tk-file', 'accept')));
  ok('…and says where tickets are kept', /backups/.test(await page.locator('#blk-tickets .blk-body').innerText()));

  // A photo: made smaller.
  await page.setInputFiles('#tk-photo', await bigPhoto(page));
  await until(async () => (await ticketsOf(page, 's-show1')).length === 1);
  let T = await ticketsOf(page, 's-show1');
  const photo = T[0] || {};
  const f1 = await kvFile(page, photo.id);
  const dims = await page.evaluate(id => import('./js/kv.js').then(k => k.kvGet('ticket:' + id)).then(v => createImageBitmap(new Blob([v.bytes], { type: v.type }))).then(b => [b.width, b.height]), photo.id);
  ok('a photo becomes a ticket: { id, name, type, size, at } on the booking', photo.id && photo.name === 'IMG_2041.jpg' && photo.type === 'image/jpeg' && photo.size > 0 && photo.at > 0 && same(Object.keys(photo).sort(), ['at', 'id', 'name', 'size', 'type']), JSON.stringify(photo));
  ok('…its picture in IndexedDB under ticket:<id>, a JPEG of at most 450 KB', f1 && f1.type === 'image/jpeg' && f1.size <= 450 * 1024 && f1.size === photo.size && f1.head[0] === 0xff && f1.head[1] === 0xd8, JSON.stringify(f1));
  ok('…at most 1600 px on its long side', Math.max(...dims) <= 1600 && Math.max(...dims) >= 1000, dims.join('×'));
  ok('…nothing of it in the database but the record', !/data:|base64/.test(await page.evaluate(() => import('./js/store.js').then(s => s.serialize()))));
  ok('…and the box says 1 ticket, with its thumbnail', (await summary(page)) === '1 ticket' && (await page.locator('#blk-tickets .tk-item img.tk-img[src^="blob:"]').count()) === 1, await summary(page));

  // A PDF.
  await page.setInputFiles('#tk-file', pdf('E-ticket.pdf'));
  await until(async () => (await ticketsOf(page, 's-show1')).length === 2);
  T = await ticketsOf(page, 's-show1');
  const doc = T.find(t => t.type === 'application/pdf') || {};
  ok('a PDF is kept as it is', doc.name === 'E-ticket.pdf' && (await kvFile(page, doc.id) || {}).size === 900, JSON.stringify(doc));
  await sleep(300);
  ok('…2 tickets; the PDF has a PDF tile', (await summary(page)) === '2 tickets' && (await page.locator('#blk-tickets .tk-item .tk-pdf').count()) === 1, await summary(page));

  // What is refused.
  await page.setInputFiles('#tk-file', pdf('Huge.pdf', 3 * 1024 * 1024 + 10));
  ok('a PDF over 3 MB is refused, and says so', await toastSeen(page, /over 3 MB/) && (await ticketsOf(page, 's-show1')).length === 2);
  await page.setInputFiles('#tk-file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  ok('a file that is neither a picture nor a PDF is refused', await toastSeen(page, /isn’t a picture or a PDF/) && (await ticketsOf(page, 's-show1')).length === 2);
  await page.setInputFiles('#tk-file', ['a', 'b', 'c', 'd', 'e'].map(n => smallPng(`Seat ${n}.png`)));
  await until(async () => (await ticketsOf(page, 's-show1')).length === 6);
  ok('at most 6 on a gig: of five more, four come in and the box says why the last did not', (await ticketsOf(page, 's-show1')).length === 6 && await toastSeen(page, /up to 6 tickets/));
  await sleep(300);
  ok('…and the 6 are listed', (await page.locator('#blk-tickets .tk-item').count()) === 6 && (await summary(page)) === '6 tickets');
  // 30 in all, 15 MB in all (records seeded on other bookings).
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { const b = d.bookings.find(x => x.id === 's-past'); b.tickets = Array.from({ length: 6 }, (_, i) => ({ id: 'seed-a' + i, name: 'Old ' + i, type: 'image/jpeg', size: 1000, at: 1 })); b.updatedAt = Date.now();
    const rest = d.bookings.filter(x => !['s-past', 's-show1'].includes(x.id)).slice(0, 3); rest.forEach((r, j) => { r.tickets = Array.from({ length: 6 }, (_, i) => ({ id: `seed-${j}-${i}`, name: 'Old', type: 'image/jpeg', size: 1000, at: 1 })); r.updatedAt = Date.now(); }); })));
  const other = await page.evaluate(() => import('./js/store.js').then(s => { const d = new Date(); d.setDate(d.getDate() + 20); return s.upsert('bookings', { kind: 'show', status: 'confirmed', title: 'Another gig', date: d.toISOString().slice(0, 10) }).id; }));
  await openB(page, other); await openBox(page);
  await page.setInputFiles('#tk-file', smallPng('One too many.png'));
  ok('at most 30 in all: the 31st is refused, and the box says why', await toastSeen(page, /up to 30 tickets/) && (await ticketsOf(page, other)).length === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { d.bookings.forEach(b => { if ((b.tickets || []).some(t => String(t.id).startsWith('seed-'))) { b.tickets = b.tickets.filter(t => !String(t.id).startsWith('seed-')); b.updatedAt = Date.now(); } }); const b = d.bookings.find(x => x.id === 's-past'); b.tickets = [{ id: 'seed-big', name: 'Big', type: 'application/pdf', size: 15 * 1024 * 1024 - 1500, at: 1 }]; })));
  await sleep(300);
  await page.setInputFiles('#tk-file', pdf('Just over.pdf', 2000));
  ok('at most 15 MB in all: one that would go over is refused, and the box says why', await toastSeen(page, /15 MB/) && (await ticketsOf(page, other)).length === 0);
  await page.evaluate(() => import('./js/store.js').then(s => s.update(d => { const b = d.bookings.find(x => x.id === 's-past'); b.tickets = []; b.updatedAt = Date.now(); })));
  ok('the seeded records’ ids never had files, and none were made', (await kvKeys(page)).every(k => !k.includes('seed')));

  /* ---------------- the viewer ---------------- */
  await openB(page, 's-show1'); await openBox(page);
  await page.click(`#blk-tickets .tk-thumb[data-id="${photo.id}"]`);
  await page.waitForSelector('.sheet .tk-view');
  ok('tapping a ticket opens it full screen, named', (await page.locator('.sheet .tk-view img.tk-view-img[src^="blob:"]').count()) === 1 && (await page.getAttribute('.sheet:has(.tk-view)', 'aria-label')) === 'Ticket' && (await page.locator('.tk-view .tk-view-name').innerText()) === 'IMG_2041.jpg'
    && await page.evaluate(() => { const r = document.querySelector('.sheet:has(.tk-view)').getBoundingClientRect(); return r.width >= innerWidth - 2 && r.height >= innerHeight - 2; }));
  ok('…pinch-zoom friendly, with a zoom button', /pinch-zoom|manipulation/.test(await page.$eval('.tk-view-img', e => getComputedStyle(e).touchAction + ' ' + getComputedStyle(e.parentElement).touchAction)) && (await page.locator('.tk-view .tk-zoom').count()) === 1);
  await page.click('.tk-view .tk-zoom'); await sleep(100);
  ok('…Zoom in shows it full size, Fit to screen puts it back', (await page.locator('.tk-view.tk-zoomed').count()) === 1 && /Fit/.test(await page.locator('.tk-view .tk-zoom').innerText()));
  await page.keyboard.press('Escape'); await sleep(250);
  ok('Escape closes it, and the focus goes back to the ticket', (await page.locator('.sheet .tk-view').count()) === 0 && (await page.evaluate(() => document.activeElement && document.activeElement.dataset.id)) === photo.id);
  await page.click(`#blk-tickets .tk-thumb[data-id="${doc.id}"]`);
  await page.waitForSelector('.sheet .tk-view');
  ok('a PDF opens with Open the PDF and Save a copy', (await page.locator('.tk-view .tk-open').count()) === 1 && (await page.locator('.tk-view .tk-save').count()) === 1);
  // (Headless Chromium has no PDF viewer: the new tab is asked for, and its address checked.)
  await page.evaluate(() => { window.__opened = []; window.open = (u, t) => { window.__opened.push([String(u), t]); return {}; }; });
  await page.click('.tk-view .tk-open');
  const opened = await page.evaluate(() => window.__opened);
  const isPdf = opened.length === 1 && opened[0][0] === await page.evaluate(id => import('./js/tickets.js').then(t => t.ticketUrl(id)), doc.id); // the PDF's own file
  ok('…Open the PDF opens it in a new tab', opened.length === 1 && /^blob:/.test(opened[0][0]) && opened[0][1] === '_blank' && isPdf, JSON.stringify(opened));
  await page.keyboard.press('Escape'); await sleep(200);

  /* ---------------- delete ---------------- */
  const seat = (await ticketsOf(page, 's-show1')).find(t => t.name === 'Seat a.png');
  await page.click(`#blk-tickets .tk-del[data-id="${seat.id}"]`); // the confirm is accepted
  await until(async () => !(await ticketsOf(page, 's-show1')).some(t => t.id === seat.id));
  // Its file waits with it in Recently deleted (y30-trash), and goes when that is emptied.
  const waits = (await kvKeys(page)).includes('ticket:' + seat.id); await page.evaluate(() => import('./js/store.js').then(s => s.emptyBin())); await sleep(300);
  ok('deleting a ticket (after a confirm) removes it, and its file once Recently deleted is emptied', waits && !(await kvKeys(page)).includes('ticket:' + seat.id) && (await ticketsOf(page, 's-show1')).length === 5);
  ok('…and leaves a tombstone, so it stays deleted everywhere', await page.evaluate(id => import('./js/store.js').then(s => s.db.deleted[id] > 0), seat.id));

  /* ---------------- duplicate, delete a gig ---------------- */
  const copyId = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/pages/bookings.js')]).then(([s, b]) => { const d = new Date(); d.setDate(d.getDate() + 40); const iso = d.toISOString().slice(0, 10); return s.upsert('bookings', b.copyOf(s.byId('bookings', 's-show1'), iso)).id; }));
  ok('a duplicated gig has no tickets of its own', (await ticketsOf(page, copyId)).length === 0);
  const keysBefore = await kvKeys(page);
  await page.evaluate(id => import('./js/store.js').then(s => s.remove('bookings', id)), copyId); await sleep(400);
  ok('…and deleting the copy keeps the original’s files', same(await kvKeys(page), keysBefore) && keysBefore.length === 5, keysBefore.join(','));

  /* ---------------- backups ---------------- */
  await page.evaluate(() => { window.__file = { text: '', writes: 0 }; window.showSaveFilePicker = async () => ({ name: 'tourbook-db.json', createWritable: async () => ({ write: async t => { window.__file.text = String(t); window.__file.writes++; }, close: async () => {}, abort: async () => {} }) }); });
  await page.evaluate(() => import('./js/backup.js').then(b => b.linkFile()));
  await until(() => page.evaluate(() => window.__file.writes > 0));
  const reads0 = await page.evaluate(() => import('./js/tickets.js').then(t => t.ticketReads()));
  const linked = await page.evaluate(() => JSON.parse(window.__file.text));
  ok('the copy kept in a file carries every ticket’s file (ticketFiles: id → base64 and type)', same(Object.keys(linked.ticketFiles || {}).sort(), keysBefore.map(k => k.slice(7)).sort()) && Object.values(linked.ticketFiles).every(f => f.type && typeof f.data === 'string' && f.data.length > 10));
  const w0 = await page.evaluate(() => window.__file.writes);
  await page.evaluate(() => import('./js/store.js').then(s => s.patch('bookings', 's-show1', { notes: 'Row F, seat 12' })));
  await until(() => page.evaluate(w => window.__file.writes > w, w0));
  ok('…and an edit writes it again without reading the pictures again', (await page.evaluate(() => import('./js/tickets.js').then(t => t.ticketReads()))) === reads0 && /Row F/.test(await page.evaluate(() => window.__file.text)) && Object.keys(JSON.parse(await page.evaluate(() => window.__file.text)).ticketFiles).length === 5);
  const gone = (await ticketsOf(page, 's-show1')).find(t => t.name === 'Seat b.png');
  const w1 = await page.evaluate(() => window.__file.writes);
  await page.evaluate(([id]) => import('./js/tickets.js').then(t => t.deleteTicket('s-show1', id, { ask: false })), [gone.id]);
  await until(() => page.evaluate(w => window.__file.writes > w, w1));
  ok('…and a deleted ticket’s file leaves it', !(gone.id in (JSON.parse(await page.evaluate(() => window.__file.text)).ticketFiles || {})));
  await page.evaluate(() => import('./js/backup.js').then(b => b.unlinkFile()));
  // A backup saved by hand reads the files afresh.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => import('./js/backup.js').then(b => b.exportBackup()))]);
  const saved = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
  const ids4 = (await ticketsOf(page, 's-show1')).map(t => t.id).sort();
  ok('Save a backup carries ticketFiles, read afresh', same(Object.keys(saved.ticketFiles || {}).sort(), ids4) && (await page.evaluate(() => import('./js/tickets.js').then(t => t.ticketReads()))) > reads0);
  ok('…the database part is the database: no ticketFiles inside it', !('ticketFiles' in (await page.evaluate(() => import('./js/store.js').then(s => JSON.parse(s.serialize()))))));
  // Erase removes ticket files.
  await page.evaluate(() => import('./js/store.js').then(s => s.eraseAll())); await sleep(500);
  ok('Erase this device removes the ticket files', (await kvKeys(page)).length === 0);
  // Bring the backup back.
  await page.evaluate(t => import('./js/backup.js').then(b => { b.importBackup(new File([t], 'tourbook-backup.json', { type: 'application/json' })); }), JSON.stringify(saved));
  await page.waitForSelector('.sheet[aria-label="Bring back a backup"] .se-imp-merge');
  await page.click('.sheet[aria-label="Bring back a backup"] .se-imp-merge');
  await until(async () => (await kvKeys(page)).length === 4);
  const back = await kvFile(page, photo.id);
  ok('bringing the backup back puts every ticket’s file back, byte for byte', same((await kvKeys(page)).map(k => k.slice(7)).sort(), ids4) && back && back.size === photo.size && back.head[0] === 0xff, JSON.stringify(back));
  ok('…and the database holds no ticketFiles', !('ticketFiles' in (await page.evaluate(() => import('./js/store.js').then(s => JSON.parse(s.serialize()))))));
  // A file with ticketFiles for a ticket it does not list: left out.
  await page.evaluate(() => import('./js/backup.js').then(b => { b.importBackup(new File([JSON.stringify({ app: 'tourbook', bookings: [], songs: [], ticketFiles: { stray: { type: 'image/png', data: 'iVBORw0KGgo=' } } })], 'x.json')); }));
  await page.waitForSelector('.sheet[aria-label="Bring back a backup"] .se-imp-merge');
  await page.click('.sheet[aria-label="Bring back a backup"] .se-imp-merge'); await sleep(500);
  ok('…a file in ticketFiles that no ticket lists is not kept', !(await kvKeys(page)).includes('ticket:stray'));
  await openB(page, 's-show1'); await openBox(page);
  await until(async () => (await page.locator('#blk-tickets .tk-item img.tk-img[src^="blob:"]').count()) >= 3);
  ok('…and the box shows them again', (await page.locator('#blk-tickets .tk-item').count()) === 4);

  /* ---------------- deleting the gig ---------------- */
  const tids = (await ticketsOf(page, 's-show1')).map(t => t.id);
  await page.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 's-show1'))); await sleep(500);
  await page.evaluate(() => import('./js/store.js').then(s => s.emptyBin())); await sleep(300);
  ok('deleting a gig removes its ticket files once Recently deleted is emptied, and tombstones each ticket', (await kvKeys(page)).length === 0 && await page.evaluate(ids => import('./js/store.js').then(s => ids.every(id => s.db.deleted[id] > 0)), tids));

  /* ---------------- the licence leg ---------------- */
  if (LEG === 'on') ok('licences on: the Audiophile adds tickets freely (it is free for personal use)', await page.evaluate(() => import('./js/licence-state.js').then(l => l.canWrite() !== false)));

  /* ---------------- merge, entry by entry ---------------- */
  const m = await page.evaluate(() => import('./js/store.js').then(s => {
    const T = Date.now() - 60000, base = s.normalise({});
    const db = (u, ids, deleted = {}) => ({ ...base, deleted, bookings: [{ id: 'x-gig', kind: 'show', date: '2026-12-01', updatedAt: T + u, tickets: ids.map(id => ({ id, name: id, type: 'image/jpeg', size: 1, at: T })) }] });
    const ids = d => d.bookings[0].tickets.map(t => t.id).join();
    return { join: ids(s.mergeDb(db(10, ['t1', 't2']), db(20, ['t1', 't3']))), dead: ids(s.mergeDb(db(10, ['t1', 't2']), db(20, ['t1'], { t2: T + 15 }))) };
  }));
  ok('Google Drive’s merge joins two devices’ tickets on one gig, and a deleted one stays deleted', m.join === 't1,t3,t2' && m.dead === 't1', JSON.stringify(m));

  ok('no errors in the console', errors.length === 0, errors.join(' | '));
  await browser.close();

  /* ---------------- Google Drive ---------------- */
  const b2 = await chromium.launch();
  const D = fakeDrive();
  const A = await device(b2, D, { who: 'A', sample: true, seed: { 'tourbook-role': 'audiophile' } });
  const pa = A.page;
  await connect(pa); await waitCloud(pa, 'synced'); await closeSheets(pa);
  await openB(pa, 's-show1'); await openBox(pa);
  await pa.setInputFiles('#tk-file', [pdf('Gig.pdf'), smallPng('Wristband.png')]);
  await until(async () => (await ticketsOf(pa, 's-show1')).length === 2);
  const at = await ticketsOf(pa, 's-show1');
  const named = () => D.files.map(f => f.name).filter(n => n.startsWith('tourbook-ticket-')).sort();
  ok('Google Drive: one file per ticket in the hidden folder, tourbook-ticket-<id>.json', await until(() => same(named(), at.map(t => `tourbook-ticket-${t.id}.json`).sort())), named().join(','));
  const one = D.files.find(f => f.name === `tourbook-ticket-${at[0].id}.json`);
  const body = one ? JSON.parse(one.body) : {};
  ok('…holding the ticket and its bytes, and not in the shared copy', body.id === at[0].id && body.type === at[0].type && typeof body.data === 'string' && !/"data"/.test((D.files.find(f => f.name === 'tourbook-db.json') || {}).body || ''));
  const posts = D.log.filter(l => l.method === 'POST' && /tourbook-ticket-/.test(l.name)).length;
  await syncOn(pa); await syncOn(pa);
  ok('…each uploaded once: later syncs send none again', D.log.filter(l => l.method === 'POST' && /tourbook-ticket-/.test(l.name)).length === posts && posts === 2, String(posts));
  const B = await device(b2, D, { who: 'B', seed: { 'tourbook-role': 'audiophile' } });
  const pb = B.page;
  await connect(pb); await waitCloud(pb, 'synced'); await closeSheets(pb);
  ok('a new device downloads the tickets it lacks', await until(async () => same(await kvKeys(pb), at.map(t => 'ticket:' + t.id).sort())), (await kvKeys(pb)).join(','));
  ok('…byte for byte', (await kvFile(pb, at[0].id) || {}).size === (await kvFile(pa, at[0].id) || {}).size);
  await openB(pb, 's-show1'); await openBox(pb);
  ok('…and shows them', (await pb.locator('#blk-tickets .tk-item').count()) === 2);
  await pa.evaluate(id => import('./js/tickets.js').then(t => t.deleteTicket('s-show1', id, { ask: false })), at[0].id);
  ok('deleting a ticket deletes its Drive file', await until(() => !named().includes(`tourbook-ticket-${at[0].id}.json`)));
  await syncOn(pb);
  ok('…and the other device drops its file at its next sync', await until(async () => !(await kvKeys(pb)).includes('ticket:' + at[0].id)));
  await pa.evaluate(() => import('./js/store.js').then(s => s.remove('bookings', 's-show1')));
  ok('deleting the gig deletes the rest from Drive', await until(() => named().length === 0));
  ok('no errors in the console (Google Drive)', A.errors.length === 0 && B.errors.length === 0, [...A.errors, ...B.errors].join(' | '));
  await b2.close();
})().catch(e => { console.log('FAIL 57-tickets crashed — ' + e.message); process.exit(1); });
