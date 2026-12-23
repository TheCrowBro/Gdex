// Pictures and PDFs kept with a record (js/files.js): added, shown, in a backup and back from it, joined between two
// devices, and gone (with a tombstone, and from IndexedDB) with the file or its owner, a cost's receipts included.
const { open, ok, sleep } = require('../helpers.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64').toString('base64');
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const r = await page.evaluate(async b64 => {
    const F = await import('./js/files.js'), T = await import('./js/tickets.js'), s = await import('./js/store.js'), B = await import('./js/backup.js'), K = await import('./js/kv.js');
    const f = (n, t = 'image/png') => new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], n, { type: t });
    const kept = async id => !!(await K.kvGet('ticket:' + id)), out = {};
    s.patch('bookings', 's-show1', { budget: [{ id: 'bg-x', cat: 'Travel', desc: 'Van', amount: 5 }] });
    const [a] = await F.addFiles('booking', 's-show1', [f('stage.png')]), [c] = await F.addFiles('receipt', 'bg-x', [f('fuel.png')]), [g] = await F.addFiles('gear', s.db.gear[0].id, [f('guitar.png')]);
    out.added = !!(a && c && g) && F.filesOf('booking', 's-show1').length === 1 && await kept(a.id) && a.type === 'image/jpeg';
    out.refused = (await F.addFiles('booking', 's-show1', [f('x.txt', 'text/plain')])).length === 0 && (await F.addFiles('nothing', 'x', [f('a.png')])).length === 0;
    const files = await T.ticketFiles(); out.backup = !!(files[a.id] && files[c.id] && files[g.id]);
    const text = s.exportJSON(); out.json = JSON.parse(text).files.length === 3;
    const other = JSON.parse(text); other.files.push({ id: 'zz9', of: 'booking', ownerId: 's-show1', name: 'other.jpg', type: 'image/jpeg', size: 3, at: 1, updatedAt: 1 });
    out.merge = s.mergeDb(s.db, other).files.length === 4;
    F.deleteFile(g.id, { ask: false }); s.emptyBin(); await new Promise(z => setTimeout(z, 150));
    out.deleted = !s.byId('files', g.id) && s.db.deleted[g.id] > 0 && !(await kept(g.id));
    const names = B.countText(B.countsOf(s.db)); out.named = /2 files/.test(names);
    s.remove('bookings', 's-show1'); s.emptyBin(); await new Promise(z => setTimeout(z, 150));
    out.gone = s.db.files.length === 0 && s.db.deleted[a.id] > 0 && s.db.deleted[c.id] > 0 && !(await kept(a.id)) && !(await kept(c.id));
    await T.restoreTicketFiles(files); out.noStray = !(await kept(a.id));
    s.replaceAll(JSON.parse(text)); await T.restoreTicketFiles(files); out.back = await kept(a.id) && await kept(c.id) && !!(await F.fileUrl(a.id));
    return out;
  }, png);
  for (const [k, name] of Object.entries({ added: 'a file is added to a booking, a cost and a piece of gear, made a small JPEG', refused: 'what is not a picture or a PDF is refused', backup: 'a backup carries the bytes', json: '…and the records', merge: 'a file added on another device joins in', deleted: 'a deleted file leaves a tombstone, and its bytes go once Recently deleted is emptied', named: 'the backup’s counts name them', gone: 'a deleted booking takes its files and its costs’ receipts, the same way', noStray: 'bytes with no record are not brought back', back: 'a backup brought back has its files again' })) ok(name, r[k] === true, JSON.stringify(r[k]));
  await page.evaluate(() => { const g = window; return Promise.all([import('./js/files.js'), import('./js/util.js')]).then(([F, U]) => { g.sh = U.sheet('Test', F.fileStrip('booking', 's-show1', { key: 'fx', label: 'Files' })); }); });
  await sleep(400); await page.click('.fl-thumb'); await sleep(400);
  ok('a thumbnail opens the file in a sheet named File', await page.locator('.sheet[aria-label="File"] .tk-view-img').isVisible());
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
