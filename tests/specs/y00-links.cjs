// The next thirty's lists and links (js/store.js): a deleted person, item of gear or song leaves nothing behind that points at it.
const { open, ok } = require('../helpers.cjs');
(async () => {
  const { browser, page, errors } = await open({ sample: true });
  const got = await page.evaluate(() => import('./js/store.js').then(s => {
    const t = Date.now(), r = x => ({ createdAt: t, updatedAt: t, ...x });
    s.update(d => {
      d.people.push(r({ id: 'p1', name: 'Ana' }), r({ id: 'p2', name: 'Bo', standin: { on: true, songIds: ['g1', 'g2'] } }));
      d.songs.push(r({ id: 'g1', title: 'One', ready: { p1: 2, p2: 1 } }), r({ id: 'g2', title: 'Two' }));
      d.gear.push(r({ id: 'k1', name: 'Amp' }), r({ id: 'k2', name: 'Bass' }));
      d.docs.push(r({ id: 'd1', personId: 'p1', kind: 'passport' }), r({ id: 'd2', personId: 'p2' }));
      d.cases.push(r({ id: 'c1', name: 'Rack', gearIds: ['k1', 'k2'] }));
      d.loans.push(r({ id: 'l1', gearId: 'k1' }), r({ id: 'l2', gearId: 'k2', personId: 'p1' }));
      d.bookings.push(r({ id: 'b1', kind: 'rehearsal', date: '2027-01-02', calls: { p1: { at: '18:00' }, p2: {} }, rooms: [{ id: 'r', people: ['p1', 'p2'] }, 'junk'], buddies: [{ id: 'x', personId: 'p1' }], plan: [{ id: 'q', songId: 'g1' }], requests: [{ id: 'w', songId: 'g1' }] }));
    });
    s.remove('people', 'p1'); s.remove('gear', 'k1'); s.remove('songs', 'g1');
    const o = (l, id) => s.byId(l, id), b = o('bookings', 'b1');
    return { docs: s.db.docs.map(x => x.id), loans: s.db.loans.map(x => [x.id, x.personId, x.who]), tomb: !!(s.db.deleted.d1 && s.db.deleted.l1), cases: o('cases', 'c1').gearIds, standin: o('people', 'p2').standin, calls: Object.keys(b.calls), rooms: b.rooms[0].people, buddy: b.buddies[0], plan: b.plan[0], req: b.requests[0] };
  }));
  ok('a deleted person’s documents go, a loan and a buddy keep the name, and calls and rooms lose them', got.docs.join() === 'd2' && got.loans[0][1] === '' && got.loans[0][2] === 'Ana' && got.calls.join() === 'p2' && got.rooms.join() === 'p2' && got.buddy.name === 'Ana' && got.buddy.personId === '', JSON.stringify(got));
  ok('deleted gear leaves its case, and its loan goes with it', got.cases.join() === 'k2' && got.loans.length === 1 && got.tomb, JSON.stringify(got));
  ok('a deleted song leaves the stand-ins, and a plan and a request keep its title', got.standin.songIds.join() === 'g2' && got.standin.on && got.plan.title === 'One' && got.plan.songId === '' && got.req.title === 'One', JSON.stringify(got));
  const ready = await page.evaluate(() => import('./js/store.js').then(async s => { s.update(d => { d.people.push({ id: 'p3', name: 'Cy', updatedAt: 1 }); d.songs.find(x => x.id === 'g2').ready = { p3: 2, p2: 1 }; }); s.remove('people', 'p3'); return s.byId('songs', 'g2').ready; }));
  ok('a song forgets how well a deleted person knew it', JSON.stringify(ready) === '{"p2":1}', JSON.stringify(ready));
  ok('no errors in the console', !errors.length, errors.join(' | '));
  await browser.close();
})();
