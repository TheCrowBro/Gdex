// Recently deleted (js/store.js, js/trash.js): what is deleted comes back with its links, a merge keeps it, its files come
// back too, Undo on the message, the list in Settings, and what never happens: in a backup, past 30 days, after an Erase,
// in the way of a save when storage is full.
const { open, ok, sleep, go } = require('../helpers.cjs');
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const st = fn => page.evaluate(`import('./js/store.js').then(s => (${fn})(s))`); // as text: the page's own rules allow no eval

  // Every kind of record, one at a time: deleted and put back, the whole database is as it was (but for the times).
  const seeded = await st(s => {
    const t = Date.now() - 9e5, r = x => ({ createdAt: t, updatedAt: t, ...x });
    s.update(d => {
      d.people.push(r({ id: 'p1', name: 'Ana' }), r({ id: 'p2', name: 'Bo', standin: { on: true, songIds: ['sng1', 'sng2'] } }));
      d.acts.push(r({ id: 'a1', name: 'Moths', members: ['p1', 'p2'], seen: [{ id: 'e1', date: '2026-01-02', venueId: 'v1', where: '', bookingId: 'b1' }] }));
      d.venues.push(r({ id: 'v1', name: 'Club', address: '1 Road' }));
      d.songs.push(r({ id: 'sng1', title: 'One', duration: 200, actId: 'a1', ready: { p1: 2, p2: 1 } }), r({ id: 'sng2', title: 'Two', actId: 'a1' }));
      d.setlists.push(r({ id: 'l1', name: 'Set', actId: 'a1', items: [{ id: 'i1', songId: 'sng1' }, { id: 'i2', songId: 'sng2' }] }));
      d.gear.push(r({ id: 'k1', name: 'Amp', owner: 'p1', paidBy: 'p1', actId: 'a1' }), r({ id: 'k2', name: 'Bass' }));
      d.kits.push(r({ id: 'kt', name: 'Pack', items: ['k1', 'k2'], qty: { k1: 1 } }));
      d.tours.push(r({ id: 'tour1', name: 'Tour', actId: 'a1' }));
      d.bookings.push(r({ id: 'b1', kind: 'show', date: '2027-01-02', actId: 'a1', went: 'no', venueId: 'v1', tourId: 'tour1', setlistId: 'l1', checks: { 'show-setlist': true, x: true }, people: ['p1', 'p2'], gear: ['k1', 'k2'], gearQty: { k1: 2 }, kits: ['kt'], songIds: ['sng1', 'sng2'],
        settlement: { shares: { p1: 3, p2: 1 }, paid: { p1: { at: '2027-01-03' } } }, budget: [{ id: 'c1', amount: 5 }], tickets: [{ id: 'tk', name: 'T', size: 9 }], deliverables: [{ id: 'dl', t: 'Mix' }],
        calls: { p1: { at: '18:00' }, p2: { at: '19:00' } }, rooms: [{ id: 'rm', people: ['p1', 'p2'] }], buddies: [{ id: 'bu', personId: 'p1' }], plan: [{ id: 'pl', songId: 'sng1' }], requests: [{ id: 'rq', songId: 'sng1' }] }));
      d.logs.push(r({ id: 'lg', bookingId: 'b1', songId: 'sng1', takes: [{ id: 'tt', n: 1, songId: 'sng1' }, { id: 'tu', n: 2, songId: 'sng2' }] }));
      d.shifts.push(r({ id: 'sh', bookingId: 'b1', breaks: [] })); d.insurance.push(r({ id: 'in', type: 'Van' }));
      d.merch.push(r({ id: 'm1', name: 'Shirt', actId: 'a1' })); d.merchlog.push(r({ id: 'ml', itemId: 'm1', kind: 'sale' }));
      d.pitches.push(r({ id: 'pi', actId: 'a1', venueId: 'v1', bookingId: 'b1' })); d.trips.push(r({ id: 'tr', actId: 'a1', tourId: 'tour1', bookingId: 'b1' }));
      d.away.push(r({ id: 'aw', personId: 'p1', from: '2027-02-01' })); d.releases.push(r({ id: 're', actId: 'a1', songIds: ['sng1', 'sng2'] }));
      d.care.push(r({ id: 'ca', gearId: 'k1' })); d.recalls.push(r({ id: 'rc', bookingId: 'b1', songId: 'sng1', source: 'Vox' })); d.mixnotes.push(r({ id: 'mx', bookingId: 'b1', itemId: 'dl' }));
      d.files.push(r({ id: 'f1', of: 'receipt', ownerId: 'c1', size: 9 }), r({ id: 'f2', of: 'recall', ownerId: 'rc', size: 9 }), r({ id: 'f3', of: 'gear', ownerId: 'k1', size: 9 }), r({ id: 'f4', of: 'booking', ownerId: 'b1', size: 9 }));
      d.docs.push(r({ id: 'd1', personId: 'p1' })); d.cases.push(r({ id: 'cs', gearIds: ['k1', 'k2'] })); d.loans.push(r({ id: 'ln', gearId: 'k1' }), r({ id: 'lo', gearId: 'k2', personId: 'p1' }));
    });
    window.pic = () => { const f = o => (Array.isArray(o) ? o.map(f) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).filter(k => k !== 'updatedAt').sort().map(k => [k, f(o[k])])) : o); return Object.fromEntries(s.COLLECTIONS.map(c => [c, f(JSON.parse(JSON.stringify(s.db[c])))])); };
    return s.COLLECTIONS.filter(c => !s.db[c].length);
  });
  ok('the fixture has a record in every list', !seeded.length, seeded.join());
  const each = await st(s => {
    const was = window.pic(), bad = [], lists = [];
    const mine = { bookings: 'b1', acts: 'a1', people: 'p1', gear: 'k1', kits: 'kt', venues: 'v1', songs: 'sng1', setlists: 'l1', logs: 'lg', shifts: 'sh', insurance: 'in', merch: 'm1', merchlog: 'ml', tours: 'tour1', pitches: 'pi', trips: 'tr', away: 'aw', releases: 're', care: 'ca', recalls: 'rc', mixnotes: 'mx', files: 'f1', docs: 'd1', cases: 'cs', loans: 'ln' };
    for (const c of s.COLLECTIONS) {
      const id = mine[c]; s.remove(c, id); lists.push(c);
      const changed = JSON.stringify(window.pic()) !== JSON.stringify(was), got = s.restore(s.deletedList()[0].id), now = window.pic();
      const off = s.COLLECTIONS.filter(x => JSON.stringify(now[x]) !== JSON.stringify(was[x]));
      if (!changed || got !== 'ok' || off.length || s.db.deleted[id]) bad.push(`${c}: ${got} ${off.map(x => x + JSON.stringify(now[x].filter((r, i) => JSON.stringify(r) !== JSON.stringify(was[x][i])))).join(' ')}`);
    }
    for (const [l, id, f, x] of [['bookings', 'b1', 'tickets', 'tk'], ['acts', 'a1', 'seen', 'e1'], ['logs', 'lg', 'takes', 'tt']]) {
      s.removeEntry(l, id, f, x); const gone = !s.byId(l, id)[f].some(y => y.id === x) && !!s.db.deleted[x], got = s.restore(s.deletedList()[0].id);
      if (!gone || got !== 'ok' || s.db.deleted[x] || JSON.stringify(window.pic()) !== JSON.stringify(was)) bad.push(`${f}: ${got}`);
    }
    return { bad, n: lists.length, all: s.COLLECTIONS.length, left: s.deletedList().length };
  });
  ok('every kind of record, a ticket, a time seen and a take come back with every link they had', !each.bad.length && each.n === each.all && !each.left, each.bad.join(' || ').slice(0, 1500));

  // Two that point at each other, in both orders, both ways round.
  const pairs = await st(s => {
    const was = JSON.stringify(window.pic()), bad = [], ids = { bookings: 'b1', people: 'p1', gear: 'k1', songs: 'sng1', acts: 'a1', venues: 'v1', setlists: 'l1', tours: 'tour1' }, ks = Object.keys(ids);
    const back = c => s.restore(s.deletedList().find(e => e.key === ids[c]).id);
    const sorted = () => { const p = window.pic(); for (const c in p) p[c].sort((a, b) => (a.id < b.id ? -1 : 1)); return JSON.stringify(p, (k, v) => (Array.isArray(v) && v.every(x => typeof x === 'string') ? [...v].sort() : v)); };
    const want = sorted();
    for (const x of ks) for (const y of ks) if (x !== y) for (const order of [[x, y], [y, x]]) {
      s.remove(x, ids[x]); s.remove(y, ids[y]);
      const first = back(order[0]); const dangling = s.COLLECTIONS.flatMap(c => s.db[c]).map(r => JSON.stringify(r)).find(r => r.includes(`"${ids[order[1]]}"`));
      const second = back(order[1]);
      if (first !== 'ok' || second !== 'ok' || dangling || sorted() !== want) bad.push(`${x},${y} back ${order.join()}: ${first} ${second}${dangling ? ' dangling in ' + dangling : ''}`);
    }
    return { bad, was: was.length };
  });
  ok('two linked records deleted come back in either order, linked again, and nothing points at one still gone', !pairs.bad.length, pairs.bad.slice(0, 6).join(' || '));

  // What the person changed since stays.
  const later = await st(s => {
    s.remove('people', 'p1'); s.remove('acts', 'a1');
    s.update(d => { const b = d.bookings.find(x => x.id === 'b1'); b.people = [...b.people, 'zz']; b.actId = 's-owls'; b.calls.p2 = { at: '20:00' }; d.gear.find(g => g.id === 'k1').owner = 'p2'; });
    for (const k of ['a1', 'p1']) s.restore(s.deletedList().find(e => e.key === k).id);
    const b = s.byId('bookings', 'b1'), o = { people: b.people, act: b.actId, went: b.went, calls: b.calls, owner: s.byId('gear', 'k1').owner };
    s.update(d => { const x = d.bookings.find(r => r.id === 'b1'); x.people = ['p1', 'p2']; x.actId = 'a1'; x.went = 'no'; d.gear.find(g => g.id === 'k1').owner = 'p1'; });
    return o;
  });
  ok('a link changed since the deletion is left alone, and a list only gets back what it lost', later.people.join() === 'p1,p2,zz' && later.act === 's-owls' && later.went === undefined && later.calls.p2.at === '20:00' && later.calls.p1.at === '18:00' && later.owner === 'p2', JSON.stringify(later));

  // A part whose whole is gone.
  const part = await st(s => {
    s.remove('shifts', 'sh'); s.remove('files', 'f4'); s.remove('bookings', 'b1');
    const id = k => s.deletedList().find(e => e.key === k).id, a = [s.restore(id('sh')), s.restore(id('f4')), s.db.shifts.some(x => x.id === 'sh')];
    a.push(s.restore(id('b1')), s.restore(id('sh')), s.restore(id('f4'))); return a.join();
  });
  ok('a part of something deleted waits for it', part === 'owner,owner,false,ok,ok,ok', part);

  // Google Drive's merge: another device that took the deletion, or an old copy of the record, does not undo the restore.
  const sync = await st(s => {
    const copy = () => JSON.parse(s.serialize()), old = copy(), out = {};
    s.remove('bookings', 'b1'); s.removeEntry('acts', 'a1', 'seen', 'e1'); const gone = copy(); gone.deleted.b1 += 5000; s.db.deleted.b1 += 5000; // the other clock is ahead
    for (const e of s.deletedList()) s.restore(e.id);
    for (const [n, r] of [['gone', gone], ['old', old]]) for (const [m, x] of [['here', s.mergeDb(copy(), r)], ['there', s.mergeDb(r, copy())]]) {
      const b = x.bookings.find(y => y.id === 'b1'), a = x.acts.find(y => y.id === 'a1');
      out[n + m] = !!b && b.tickets.length === 1 && x.shifts.some(y => y.id === 'sh') && x.files.filter(f => ['f1', 'f2', 'f4'].includes(f.id)).length === 3 && a.seen.length === 1 && a.seen[0].bookingId === 'b1';
    }
    const m = s.mergeDb(s.mergeDb(gone, copy()), gone); out.again = m.bookings.some(y => y.id === 'b1'); return out;
  });
  ok('a restore outlives a merge with a device that took the deletion, and with an old copy, either way round', Object.values(sync).every(Boolean), JSON.stringify(sync));

  // Never in a backup; survives a reload; 30 days, 100, about 1 MB.
  await st(s => { s.remove('insurance', 'in'); }); await sleep(50);
  const priv = await page.evaluate(() => import('./js/store.js').then(s => ({ key: !!localStorage.getItem('tourbook-trash'), out: /"recs"|trash/.test(s.exportJSON() + localStorage.getItem('tourbook-db-v1')) })));
  await page.reload(); await page.waitForSelector('#deck .dk-next');
  ok('it is kept on the device only, and is there after a reload', priv.key && !priv.out && await st(s => s.deletedList()[0].key === 'in'));
  const caps = await st(async s => {
    const wait = () => new Promise(r => setTimeout(r, 20)), n = () => JSON.parse(localStorage.getItem('tourbook-trash') || '[]');
    s.update(d => { for (let i = 0; i < 105; i++) d.trips.push({ id: 'zt' + i, updatedAt: 1 }); for (let i = 0; i < 4; i++) d.songs.push({ id: 'zs' + i, title: 'Z', lyrics: 'x'.repeat(4e5), updatedAt: 1 }); });
    const t = performance.now(); for (let i = 0; i < 105; i++) s.remove('trips', 'zt' + i); const ms = Math.round(performance.now() - t); await wait(); const many = n();
    for (let i = 0; i < 4; i++) s.remove('songs', 'zs' + i); await wait(); const big = n();
    const real = Date.now; Date.now = () => real() + 29 * 864e5; const d29 = s.deletedList().length; Date.now = () => real() + 31 * 864e5; const d31 = s.deletedList().length, disk = localStorage.getItem('tourbook-trash'); Date.now = real;
    return { ms, many: many.length, first: many[0].key, big: big.map(e => e.key).join(), d29, d31, disk };
  });
  ok('the newest 100, about 1 MB, for 30 days', caps.many === 100 && caps.first === 'zt104' && caps.big === 'zs3,zs2' && caps.d29 === 2 && caps.d31 === 0 && caps.disk === null, JSON.stringify(caps));

  // Storage full: a deletion and a save always go through; the oldest of the bin makes room.
  const full = await st(async s => {
    const wait = () => new Promise(r => setTimeout(r, 20)), base = n => { let u = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); u += k.length + localStorage.getItem(k).length; } return u; };
    s.update(d => { d.songs.push({ id: 'y1', title: 'Y', lyrics: 'x'.repeat(3e5), updatedAt: 1 }, { id: 'y2', title: 'Y2', updatedAt: 1 }); }); await wait();
    s.remove('songs', 'y1'); await wait(); const kept = JSON.parse(localStorage.getItem('tourbook-trash')).length;
    const set = Storage.prototype.setItem, limit = base() + 1000;
    Storage.prototype.setItem = function (k, v) { const old = (this.getItem(k) || '').length; if (base() - old + String(v).length > limit) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    const said = []; const warn = console.warn; console.warn = (...a) => said.push(a[0]);
    s.update(d => { d.songs.push({ id: 'y3', title: 'Y3', lyrics: 'z'.repeat(1e5), updatedAt: 1 }); }); await wait();
    const db1 = JSON.parse(localStorage.getItem('tourbook-db-v1')).songs.some(x => x.id === 'y3'), bin1 = localStorage.getItem('tourbook-trash');
    Storage.prototype.setItem = function (k, v) { if (k === 'tourbook-trash') throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
    const gone = s.remove('songs', 'y2'); await wait(); const db2 = !JSON.parse(localStorage.getItem('tourbook-db-v1')).songs.some(x => x.id === 'y2');
    const undo = s.restore(s.deletedList()[0].id); await wait();
    Storage.prototype.setItem = set; console.warn = warn;
    return { kept, db1, bin1, gone, db2, undo, said };
  });
  ok('storage full never stops a deletion or a save: the bin makes room, and Undo still works', full.kept === 1 && full.db1 && full.bin1 === null && full.gone && full.db2 && full.undo === 'ok' && !full.said.length, JSON.stringify(full));

  // A picture's bytes wait with it, and go when the bin is emptied.
  const bytes = () => page.evaluate(() => import('./js/kv.js').then(k => k.kvGet('ticket:px')).then(v => !!(v && v.bytes)));
  await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/tickets.js')]).then(async ([s, t]) => { const r = { id: 'px', of: 'gear', ownerId: 'k1', name: 'Amp.jpg', type: 'image/jpeg', size: 3 }; await t.storeFile(r, new Blob(['abc']), () => s.upsert('files', r)); s.remove('gear', 'k1'); }));
  await sleep(150); const waits = await bytes();
  await st(s => s.restore(s.deletedList()[0].id)); await sleep(150);
  ok('a deleted item’s photo comes back with it', waits && await bytes() && await st(s => !!s.byId('files', 'px')));
  await page.evaluate(() => import('./js/files.js').then(f => f.deleteFile('px', { ask: false }))); await sleep(150);
  const still = await bytes(); await st(s => s.emptyBin()); await sleep(150);
  ok('…and goes for good when the bin is emptied', still && !(await bytes()) && await page.evaluate(() => localStorage.getItem('tourbook-trash') === null));

  // On screen: Undo on the message.
  await go(page, 'songs'); await page.evaluate(() => { document.querySelectorAll('.toast').forEach(t => t.remove()); return Promise.all([import('./js/store.js'), import('./js/util.js')]).then(([s, u]) => { s.remove('songs', 'sng1'); u.toast('“One” deleted'); }); });
  ok('the message of a deletion has Undo', (await page.locator('.un-toast').innerText()).replace(/\s+/g, ' ') === '“One” deleted Undo');
  await page.click('#undo-btn'); await sleep(200);
  ok('Undo puts it back, on its setlist too, and says so', await st(s => !!s.byId('songs', 'sng1') && s.byId('setlists', 'l1').items[0].songId === 'sng1') && /Put back/.test(await page.locator('.toast').last().innerText()) && !(await page.locator('.un-toast').count()));
  const none = await page.evaluate(() => Promise.all([import('./js/store.js'), import('./js/util.js')]).then(async ([s, u]) => { const id = s.upsert('trips', { from: 'a' }).id; s.remove('trips', id, { keep: false }); u.toast('Undone'); const a = document.querySelectorAll('.un-toast').length; s.remove('trips', 'tr'); await new Promise(r => setTimeout(r, 20)); u.toast('Later'); return [a, document.querySelectorAll('.un-toast').length, s.deletedList().length].join(); }));
  ok('a change taken back is not kept, and a later message has no Undo', none === '0,0,1', none);
  await st(s => { s.remove('bookings', 'b1'); s.remove('people', 'p2'); });

  // The list.
  await go(page, 'settings'); await page.evaluate(() => { const d = document.querySelector('#se-backups'); d.open = true; });
  ok('Settings → Backups has its one row', (await page.locator('#se-backups #se-trash').innerText()) === 'Recently deleted (3)…');
  await page.click('#se-trash'); const sh = page.locator('.sheet[aria-label="Recently deleted"]'); await sh.waitFor();
  const rows = await sh.locator('.un-row').allInnerTexts();
  ok('newest first: what it was, and when', rows.length === 3 && /^Bo\nPerson · deleted today/.test(rows[0]) && /^Moths @ Club\nShow · .*2027 · deleted today|^Moths @ Club\nShow · .* · deleted today/.test(rows[1]), JSON.stringify(rows));
  await sh.locator('.un-back').nth(1).click(); await sleep(200);
  ok('Restore puts it back and leaves the list, with the focus on the next', await st(s => !!s.byId('bookings', 'b1')) && (await sh.locator('.un-row').count()) === 2 && await page.evaluate(() => document.activeElement.classList.contains('un-back')));
  await page.evaluate(() => { window.__c = []; window.confirm = m => { window.__c.push(m); return window.__c.length > 1; }; });
  await sh.locator('#un-empty').click(); const stay = await sh.locator('.un-row').count(); await sh.locator('#un-empty').click(); await sleep(150);
  ok('Empty now asks, then says what the list is for', stay === 2 && /all 2 for good/.test(await page.evaluate(() => window.__c[0])) && /waits here for 30 days/.test(await sh.innerText()));
  // A hand-edited one breaks nothing.
  await page.evaluate(() => localStorage.setItem('tourbook-trash', JSON.stringify([null, 5, { id: 1 }, { id: 'q', at: Date.now(), list: 'songs', key: 'q', recs: [['songs', null]] }, { id: 'r', at: Date.now(), list: 'nope', key: 'r', recs: [] }, { id: 'o', at: Date.now(), list: 'songs', key: 'o', recs: [['songs', { id: 'o', title: { a: 1 } }]], links: 'x' }])));
  await page.reload(); await page.waitForSelector('#deck .dk-next'); await page.evaluate(() => import('./js/trash.js').then(m => m.openTrash())); await sleep(200);
  ok('a damaged bin still opens', (await page.locator('.un-row').count()) === 1 && /^Song/.test(await page.locator('.un-row').innerText()));
  // Erase.
  const erased = await st(async s => { s.eraseAll(); await new Promise(r => setTimeout(r, 30)); return { key: localStorage.getItem('tourbook-trash'), n: s.deletedList().length }; });
  ok('Erase this device removes it', erased.key === null && erased.n === 0, JSON.stringify(erased));
  // Read-only: the licence's gate refuses a restore, and nothing changes.
  const ro = await st(s => { s.upsert('songs', { id: 'ro', title: 'R' }); s.remove('songs', 'ro'); s.setGate(() => false); return [s.remove('songs', 'x'), s.restore(s.deletedList()[0].id), !!s.byId('songs', 'ro'), s.deletedList().length].join(); });
  ok('read-only: a restore is refused and changes nothing', ro === 'false,,false,1', ro);
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
