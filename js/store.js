// The one database: a JSON object kept in this browser's localStorage, written once per burst of changes. It is sent
// nowhere by itself: a backup file (js/backup.js) moves it between devices, and Google Drive (js/sync.js) keeps it the
// same on every device the person links. Every change goes through update(), which asks the licence's gate, stamps the
// time, saves, and tells the page to redraw.
import { uid, ymd, offerUndo } from './util.js';

const KEY = 'tourbook-db-v1';
// Every list of records, in the order the backup file shows them.
// merch: the merch items (js/merch.js); merchlog: their stock-ins and sales, an add-only ledger (each entry its own record,
// so a merge of two devices keeps every sale made on either).
export const COLLECTIONS = ['bookings', 'acts', 'people', 'gear', 'kits', 'venues', 'songs', 'setlists', 'logs', 'shifts', 'insurance', 'merch', 'merchlog',
  // The thirty (docs/developers.md): tours; pitches to venues; trips (mileage); away (who can't make which dates); releases;
  // care (a log per item of gear); recalls (session settings); mixnotes; files (pictures and PDFs with a record, js/files.js).
  'tours', 'pitches', 'trips', 'away', 'releases', 'care', 'recalls', 'mixnotes', 'files',
  // The next thirty: docs (when a person's documents run out); cases (what is packed in what); loans (gear lent and borrowed).
  'docs', 'cases', 'loans'];
const blank = () => ({
  app: 'tourbook', version: 1, updatedAt: 0,
  profile: { name: '', business: '', role: '', phone: '', email: '', website: '', location: '', address: '', currency: '$', currencyCode: '', currencyCountry: '', bio: '', updatedAt: 0 }, // your currency: js/money-currency.js
  ...Object.fromEntries(COLLECTIONS.map(c => [c, []])),
  deleted: {},              // id -> time deleted: a merge with an older backup does not bring records back
  templates: {},            // the person's own checklist lines per booking kind (js/blocks/advance.js)
  billing: { updatedAt: 0 },// numbering, tax and payment details for quotes and invoices (js/money.js)
  priceList: { list: null, updatedAt: 0 }, // the person's rates, picked into quotes and invoices
});

export function normalise(raw) {
  const b = blank();
  const out = { ...b, ...(raw && typeof raw === 'object' ? raw : {}) };
  out.profile = { ...b.profile, ...(raw && raw.profile && typeof raw.profile === 'object' ? raw.profile : {}) };
  for (const c of COLLECTIONS) out[c] = Array.isArray(raw && raw[c]) ? raw[c].filter(x => x && typeof x === 'object' && x.id) : [];
  out.shifts = out.shifts.map(s => ({ ...s, breaks: Array.isArray(s.breaks) ? s.breaks : [] }));
  out.logs = out.logs.map(l => ({ ...l, takes: Array.isArray(l.takes) ? l.takes : [] }));
  // A booking's dates and names are text everywhere they are read (the calendar, every role's first page, compares and
  // splits them): from a backup, a number becomes text and anything else that is not text is left out.
  out.bookings = out.bookings.map(bk => {
    const x = { ...bk };
    for (const k of ['date', 'endDate']) if (k in x && typeof x[k] !== 'string') x[k] = '';
    for (const k of ['title', 'client', 'venueName', 'address']) if (k in x && typeof x[k] !== 'string') x[k] = Number.isFinite(x[k]) ? String(x[k]) : '';
    return x;
  });
  out.songs = out.songs.map(x => (x.splits == null || Array.isArray(x.splits) ? x : { ...x, splits: [] })); // a split sheet that is not a list
  out.deleted = Object.fromEntries(Object.entries(raw && raw.deleted && typeof raw.deleted === 'object' ? raw.deleted : {}).filter(([, t]) => Date.now() - t < 180 * 864e5));
  for (const k of ['templates', 'billing', 'priceList']) out[k] = raw && raw[k] && typeof raw[k] === 'object' ? raw[k] : b[k];
  out.app = 'tourbook';
  delete out.freeDaysFrom; // the free days' start a Drive copy or a backup file carries (js/sync.js, js/backup.js): never part of the database
  delete out.ticketFiles;  // the tickets' files a backup file carries (js/backup.js, js/tickets.js): they live in IndexedDB
  return out;
}

function load() {
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && typeof raw === 'object') return normalise(raw); } catch { /* fall through */ }
  return blank();
}

export let db = load();
// Another tab of Tourbook on this device wrote the database (a change, a sync, an Erase): this tab takes in what it wrote,
// so its own next change, which writes the database whole, does not put back what the other tab changed or erased.
// Nothing is written or sent from here: the other tab has already saved it.
try {
  addEventListener('storage', e => {
    if (e.key === BIN || e.key === KEY || e.key === null) bin = null; // what it deleted, read again when next asked for
    if (e.key !== KEY && e.key !== null) return;
    db = load();
    emit('sync');
  });
} catch { /* no window */ }
let rev = 0;
export const revision = () => rev;
export const serialize = () => JSON.stringify(db);
const subs = new Set();
// fn(reason): 'data' after a change, 'sync' when a copy from Google Drive was adopted. Returns an unsubscribe function.
export const subscribe = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = (reason = 'data') => subs.forEach(fn => { try { fn(reason); } catch (e) { console.error(e); } });
export const redraw = () => emit();

// The optional app lock (js/lock.js) can hold writes while the app is locked; they are written when it opens.
let sealed = false, dirty = false;
let bin = null, binDirty = false; // Recently deleted, once read (below)
export const isSealed = () => sealed;
export function setSealed(on) { if (on && writeQueued) writeNow(); sealed = !!on; if (!on && dirty) { dirty = false; persist(); } }

let writeQueued = false;
function writeNow() {
  writeQueued = false;
  if (sealed) { dirty = true; return; }
  const put = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); return null; } catch (e) { return e || new Error('full'); } };
  let failed = put();
  // Storage full: what was deleted makes room for what is kept, the oldest first.
  for (let n = failed ? binList().length : 0; failed && n > 0;) { n = writeBin(n >> 1); failed = put(); }
  if (failed) console.warn('Could not save (storage full?)', failed);
  if (binDirty) writeBin();
}
function persist() { rev++; if (sealed) { dirty = true; return; } if (!writeQueued) { writeQueued = true; queueMicrotask(writeNow); } }
export function flush() { rev++; writeNow(); }
// The licence (js/licence-state.js) installs the one write gate: a paid role used after its free days is read-only.
// fn({ form, quiet }) → true to allow. form: a form asks before closing (it stays open when refused); quiet: a side
// effect of something allowed (a day sheet marked sent), skipped without a word when refused. canChange({ form: false })
// for a change asked with no form (Remove the sample…, bringing a backup back), so the refusal says nothing about one.
let gate = null;
export const setGate = fn => { gate = typeof fn === 'function' ? fn : null; };
export const canChange = ({ form = true } = {}) => !gate || gate({ form }) !== false;
export const canChangeQuietly = () => !gate || gate({ quiet: true }) !== false;

// After every change made on this device (update, replaceAll, mergeIn), never after adopt(): js/sync.js copies the
// data to Google Drive from here. Returns an unsubscribe function.
const writeHooks = new Set();
export const afterWrite = fn => { writeHooks.add(fn); return () => writeHooks.delete(fn); };
const wrote = () => writeHooks.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

// Mutate the database inside fn(db). Saves and redraws. Returns true, or false when the licence refused the change
// (nothing was changed or saved).
export function update(fn, reason = 'data') {
  if (gate && gate() === false) return false;
  fn(db);
  db.updatedAt = Date.now();
  persist();
  emit(reason);
  wrote();
  return true;
}

// Insert or replace a record by id (a new id when it has none). Returns the stored record, or null when the licence
// refused the change.
export function upsert(list, item) {
  let stored = null;
  const done = update(d => {
    const arr = d[list];
    stored = { ...item, id: item.id || uid(), updatedAt: Date.now() };
    if (!stored.createdAt) stored.createdAt = stored.updatedAt;
    const i = arr.findIndex(x => x.id === stored.id);
    if (i >= 0) arr[i] = stored; else arr.push(stored);
  });
  return done ? stored : null;
}

// Change some fields of a record. Returns the stored record, or null when there is no such record or the licence
// refused the change.
export function patch(list, id, fields) {
  const cur = byId(list, id);
  if (!cur) return null;
  return upsert(list, { ...cur, ...fields, id });
}

const without = (arr, id) => (Array.isArray(arr) ? arr.filter(x => x !== id) : []);
// Delete a record, and every reference to it elsewhere, so nothing points at a record that is gone. What went, and the
// links it cleared, are kept in Recently deleted (below); { keep: false } for a change taken back (an Undo, the sample).
export function remove(list, id, { keep = true } = {}) {
  let kept = null;
  const done = update(d => {
    const gone = byId(list, id), before = keep ? shot(d) : null;
    d[list] = d[list].filter(x => x.id !== id);
    d.deleted[id] = Date.now();
    detach(d, list, id, gone);
    if (before) kept = binWhat(before, d, { list, key: id });
  });
  if (done && kept) offerUndo(() => restore(kept));
  return done;
}
// Delete one entry inside a record: a booking's ticket, a time an act was seen, a log's take. Its tombstone keeps a merge
// from bringing it back; it is kept in Recently deleted as a record is.
export function removeEntry(list, id, field, entryId) {
  let kept = null;
  const done = update(d => {
    const r = byId(list, id); if (!r) return;
    const own = Array.isArray(r[field]) ? r[field] : [], item = own.find(x => x && x.id === entryId), before = shot(d), now = Date.now();
    r[field] = own.filter(x => x && x.id !== entryId); r.updatedAt = now;
    d.deleted[entryId] = now;
    if (item) kept = binWhat(before, d, { list: field, key: entryId, of: [list, id], item: JSON.parse(JSON.stringify(item)) });
  });
  if (done && kept) offerUndo(() => restore(kept));
  return done;
}
// Every reference to the record `id` of `list` taken out of d, and what only means something with it dropped.
function detach(d, list, id, gone) {
    const now = Date.now();
    const touch = r => { r.updatedAt = now; };
    if (list === 'people') {
      // Who's been paid (js/payouts.js), also on a show they were since taken off.
      d.bookings.forEach(b => {
        const paid = b.settlement && b.settlement.paid; if (!paid || typeof paid !== 'object' || !Object.hasOwn(paid, id)) return;
        const { [id]: was, ...rest } = paid; b.settlement = { ...b.settlement, paid: rest }; touch(b);
      });
      d.bookings.forEach(b => { if ((b.people || []).includes(id)) { b.people = without(b.people, id); if (b.settlement && b.settlement.shares) delete b.settlement.shares[id]; touch(b); } });
      d.acts.forEach(a => { if ((a.members || []).includes(id)) { a.members = without(a.members, id); touch(a); } });
      d.gear.forEach(g => { if (g.owner === id) { g.owner = ''; touch(g); } });
      d.gear.forEach(g => { if (g.paidBy === id) { g.paidBy = ''; touch(g); } }); // paid by: not known now
    }
    if (list === 'gear') {
      d.bookings.forEach(b => { if ((b.gear || []).includes(id)) { b.gear = without(b.gear, id); if (b.gearQty) delete b.gearQty[id]; touch(b); } });
      d.kits.forEach(k => { if ((k.items || []).includes(id)) { k.items = without(k.items, id); if (k.qty) delete k.qty[id]; touch(k); } });
    }
    // A show's "Didn’t go" goes with its act, as in an edit to another act: it is only ever an answer about an act.
    if (list === 'acts') for (const c of ['bookings', 'songs', 'setlists']) d[c].forEach(r => { if (r.actId === id) { r.actId = ''; if (c === 'bookings') delete r.went; touch(r); } });
    if (list === 'acts') d.gear.forEach(g => { if (g.actId === id) { g.actId = ''; touch(g); } }); // gear for that act: for none now
    if (list === 'acts') d.merch.forEach(m => { if (m.actId === id) { m.actId = ''; touch(m); } }); // its merch: in no act's inventory now
    // A merch item's stock-ins and sales go with it (each with a tombstone, so another device's copy goes too).
    if (list === 'merch') { d.merchlog.filter(e => e.itemId === id).forEach(e => { d.deleted[e.id] = now; }); d.merchlog = d.merchlog.filter(e => e.itemId !== id); }
    if (list === 'venues') d.acts.forEach(a => { let hit = false; (a.seen || []).forEach(x => { if (x.venueId === id) { x.venueId = ''; x.where = x.where || (gone && gone.name) || ''; hit = true; } }); if (hit) touch(a); }); // a sighting keeps the place's name
    if (list === 'venues') d.bookings.forEach(b => { if (b.venueId === id) { b.venueId = ''; b.venueName = b.venueName || (gone && gone.name) || ''; b.address = b.address || (gone && gone.address) || ''; touch(b); } });
    if (list === 'songs') {
      // A setlist keeps the song's title and length as its own, so the set still reads and times right.
      d.setlists.forEach(s => { let hit = false; (Array.isArray(s.items) ? s.items : []).forEach(it => { if (it && it.songId === id) { it.songId = ''; it.fromSong = true; it.title = it.title || (gone && gone.title) || ''; if (!(Number(it.duration) > 0) && gone && Number(gone.duration) > 0) it.duration = Number(gone.duration); hit = true; } }); if (hit) touch(s); });
      d.bookings.forEach(b => { if ((b.songIds || []).includes(id)) { b.songIds = without(b.songIds, id); touch(b); } });
      d.logs.forEach(l => { if (l.songId === id) { l.songId = ''; touch(l); } (l.takes || []).forEach(t => { if (t.songId === id) t.songId = ''; }); });
    }
    // A show whose setlist is deleted is no longer 'Setlist ready'.
    if (list === 'setlists') d.bookings.forEach(b => { if (b.setlistId === id) { b.setlistId = ''; if (b.checks && b.checks['show-setlist']) { b.checks = { ...b.checks }; delete b.checks['show-setlist']; } touch(b); } });
    if (list === 'kits') d.bookings.forEach(b => { if ((b.kits || []).includes(id)) { b.kits = without(b.kits, id); touch(b); } });
    // The thirty: what only means something on the record that goes, goes with it (a tombstone each); links elsewhere are cleared.
    const drop = (c, hit) => { d[c].filter(hit).forEach(r => { d.deleted[r.id] = now; if (c !== 'files') dropFilesOf(r.id); }); d[c] = d[c].filter(r => !hit(r)); };
    const dropFilesOf = ownerId => { d.files.filter(f => f.ownerId === ownerId).forEach(f => { d.deleted[f.id] = now; }); d.files = d.files.filter(f => f.ownerId !== ownerId); };
    const unlink = (c, k) => d[c].forEach(r => { if (r[k] === id) { r[k] = ''; touch(r); } });
    dropFilesOf(id);
    if (list === 'people') drop('away', r => r.personId === id);
    if (list === 'gear') drop('care', r => r.gearId === id);
    // The next thirty. A map keyed by the record, or a list naming it, loses that one entry.
    const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
    const unkey = (r, k) => { if (obj(r[k]) && Object.hasOwn(r[k], id)) { const { [id]: was, ...rest } = r[k]; r[k] = rest; touch(r); } };
    if (list === 'people') {
      drop('docs', r => r.personId === id);
      d.loans.forEach(r => { if (r.personId === id) { r.personId = ''; r.who = r.who || (gone && gone.name) || ''; touch(r); } }); // a loan keeps the name
      d.songs.forEach(r => unkey(r, 'ready'));
      d.bookings.forEach(b => {
        unkey(b, 'calls');
        if (Array.isArray(b.rooms) && b.rooms.some(x => obj(x) && (x.people || []).includes(id))) { b.rooms = b.rooms.map(x => (obj(x) ? { ...x, people: without(x.people, id) } : x)); touch(b); }
        if (Array.isArray(b.buddies) && b.buddies.some(x => obj(x) && x.personId === id)) { b.buddies = b.buddies.map(x => (obj(x) && x.personId === id ? { ...x, personId: '', name: x.name || (gone && gone.name) || '' } : x)); touch(b); }
      });
    }
    if (list === 'gear') {
      drop('loans', r => r.gearId === id);
      d.cases.forEach(c => { if ((c.gearIds || []).includes(id)) { c.gearIds = without(c.gearIds, id); touch(c); } });
    }
    if (list === 'songs') {
      d.people.forEach(p => { if (obj(p.standin) && (p.standin.songIds || []).includes(id)) { p.standin = { ...p.standin, songIds: without(p.standin.songIds, id) }; touch(p); } });
      d.bookings.forEach(b => {
        if (Array.isArray(b.plan) && b.plan.some(x => obj(x) && x.songId === id)) { b.plan = b.plan.map(x => (obj(x) && x.songId === id ? { ...x, songId: '', title: x.title || (gone && gone.title) || '' } : x)); touch(b); }
        if (Array.isArray(b.requests) && b.requests.some(x => obj(x) && x.songId === id)) { b.requests = b.requests.map(x => (obj(x) && x.songId === id ? { ...x, songId: '', title: x.title || (gone && gone.title) || '' } : x)); touch(b); }
      });
    }
    if (list === 'tours') { unlink('bookings', 'tourId'); unlink('trips', 'tourId'); }
    if (list === 'acts') for (const c of ['tours', 'pitches', 'releases', 'trips']) unlink(c, 'actId');
    if (list === 'venues') unlink('pitches', 'venueId');
    if (list === 'songs') unlink('recalls', 'songId');
    if (list === 'songs') d.releases.forEach(r => { if ((r.songIds || []).includes(id)) { r.songIds = without(r.songIds, id); touch(r); } });
    if (list === 'bookings') {
      drop('recalls', r => r.bookingId === id); drop('mixnotes', r => r.bookingId === id); unlink('trips', 'bookingId'); unlink('pitches', 'bookingId');
      (gone && Array.isArray(gone.budget) ? gone.budget : []).forEach(x => { if (x && x.id) dropFilesOf(x.id); }); // its costs' receipts
      // Take logs stand on their own in the Studio log; clock shifts only mean something on their booking, so they go
      // with it (a clock left running on it stops).
      d.logs.forEach(l => { if (l.bookingId === id) { l.bookingId = ''; touch(l); } });
      d.acts.forEach(a => { let hit = false; (a.seen || []).forEach(x => { if (x.bookingId === id) { x.bookingId = ''; hit = true; } }); if (hit) touch(a); }); // a sighting stays: you still saw them
      d.shifts.filter(x => x.bookingId === id).forEach(x => { d.deleted[x.id] = now; });
      d.shifts = d.shifts.filter(x => x.bookingId !== id);
      // Its tickets go with it, each with a tombstone, so their files go everywhere too (js/tickets.js, js/sync.js).
      (gone && Array.isArray(gone.tickets) ? gone.tickets : []).forEach(t => { if (t && t.id) d.deleted[t.id] = now; });
    }
}

/* ------------------------------- recently deleted ------------------------------- */
// What remove() and removeEntry() took out, kept on this device only (localStorage `tourbook-trash`): never in a backup file
// or Google Drive. Newest first, 30 days, 100 entries, about 1 MB, and 40 MB of files (their bytes stay in IndexedDB while
// their entry is here: js/tickets.js asks binFiles()). js/trash.js lists it. An entry:
//   { id, at, list, key,             what was deleted: its list (or 'tickets', 'seen', 'takes') and its id
//     recs: [[list, record, place]], the record first, then what went with it
//     links: [[list, id, was, is]],  each other record it was cleared from: the fields that changed, before and after
//     dead: [id],                    tombstones of entries inside the records
//     of: [list, id], item }         an entry inside a record: the record it was in, and the entry
export const KEPT_DAYS = 30;
const BIN = 'tourbook-trash', BIN_DAYS = KEPT_DAYS, BIN_MOST = 100, BIN_SIZE = 1e6, BIN_FILES = 40 * 1024 * 1024;
export const KEPT = 'You can put it back for up to 30 days: Settings, Backups, Recently deleted.'; // said where a deletion asks
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const inTime = e => Math.abs(Date.now() - e.at) < BIN_DAYS * 864e5;
const goodEntry = e => isObj(e) && !!e.id && !!e.key && typeof e.list === 'string' && Number(e.at) > 0
  && (Array.isArray(e.of) ? COLLECTIONS.includes(e.of[0]) && !!e.of[1] && isObj(e.item) : COLLECTIONS.includes(e.list) && Array.isArray(e.recs) && e.recs.length > 0);
const goodParts = e => ({ ...e, recs: (Array.isArray(e.recs) ? e.recs : []).filter(x => Array.isArray(x) && COLLECTIONS.includes(x[0]) && isObj(x[1]) && x[1].id),
  links: (Array.isArray(e.links) ? e.links : []).filter(x => Array.isArray(x) && COLLECTIONS.includes(x[0]) && isObj(x[2]) && isObj(x[3])), dead: Array.isArray(e.dead) ? e.dead : [] });
function binList() {
  if (!bin) {
    let raw = null; try { raw = JSON.parse(localStorage.getItem(BIN)); } catch { /* unreadable: nothing kept */ }
    const all = Array.isArray(raw) ? raw.filter(goodEntry).map(goodParts).filter(e => e.of || (e.recs[0] && e.recs[0][1].id === e.key)) : [];
    bin = all.filter(inTime);
    if (bin.length !== all.length && !sealed) writeBin(); // over 30 days: gone from the device too
  } else if (!bin.every(inTime)) { bin = bin.filter(inTime); binDirty = true; if (!sealed) writeBin(); }
  return bin;
}
// The newest n written; fewer when storage is full (all of it stays in memory, so Undo still works). Returns how many.
function writeBin(n = bin.length) {
  binDirty = false;
  for (;;) {
    try { if (n > 0) localStorage.setItem(BIN, JSON.stringify(bin.slice(0, n))); else localStorage.removeItem(BIN); return n; } catch { if (n <= 0) return 0; n >>= 1; }
  }
}
// The files an entry holds: [[id, bytes]].
const filesIn = e => [...(e.list === 'tickets' && e.of ? [e.item] : []), ...e.recs.flatMap(([c, r]) => (c === 'files' ? [r] : c === 'bookings' && Array.isArray(r.tickets) ? r.tickets : []))].filter(f => f && f.id).map(f => [f.id, Number(f.size) || 0]);
export const binFiles = () => new Set(binList().flatMap(filesIn).map(f => f[0]));
// Every record as text, to see afterwards what a deletion changed.
const shot = d => ({ dead: { ...d.deleted }, rows: COLLECTIONS.flatMap(c => d[c].map((r, i) => [c, r.id, i, JSON.stringify(r)])) });
// The fields of a record that differ: [before, after], or null. A field one of them lacks is left out of it.
function changed(was, is) {
  const a = {}, b = {};
  for (const k of new Set([...Object.keys(was), ...Object.keys(is)])) if (k !== 'updatedAt' && JSON.stringify(was[k]) !== JSON.stringify(is[k])) { if (was[k] !== undefined) a[k] = was[k]; if (is[k] !== undefined) b[k] = is[k]; }
  return Object.keys(a).length || Object.keys(b).length ? [a, b] : null;
}
// What went between the shot and now, put in the bin. Returns its id there, or null when nothing went (or it is too big to keep).
function binWhat(before, d, what) {
  const now = new Map(COLLECTIONS.map(c => [c, new Map(d[c].map(r => [r.id, r]))])), recs = [], links = [];
  const rows = [], gone = new Set([what.key]);
  for (const row of before.rows) if (now.get(row[0]).has(row[1])) rows.push(row); else { gone.add(row[1]); recs.push([row[0], JSON.parse(row[3]), row[2]]); }
  for (const [c, id, , text] of rows) {
    if (![...gone].some(g => text.includes(JSON.stringify(g)))) continue;
    const diff = changed(JSON.parse(text), JSON.parse(JSON.stringify(now.get(c).get(id)))); if (diff) links.push([c, id, ...diff]);
  }
  if (!recs.length && !what.item) return null;
  recs.sort((x, y) => (y[1].id === what.key && y[0] === what.list) - (x[1].id === what.key && x[0] === what.list));
  const e = { id: uid(), at: Date.now(), ...what, recs, links, dead: Object.keys(d.deleted).filter(id => d.deleted[id] !== before.dead[id] && !recs.some(x => x[1].id === id)) };
  bin = [e, ...binList().filter(x => x.key !== e.key || x.list !== e.list)].slice(0, BIN_MOST);
  let size = 0, files = 0, first = true;
  bin = bin.filter(x => {
    size += JSON.stringify(x).length; if (size > BIN_SIZE) return false;
    const own = filesIn(x).reduce((n, f) => n + f[1], 0), fits = first || !own || files + own <= BIN_FILES;
    first = false; if (fits) files += own; return fits;
  });
  binDirty = true;
  return bin.includes(e) ? e.id : null;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// One change taken back in a value that may have changed since: where it is still as the deletion left it, it goes back to
// what it was; a list gets back what it lost, at its old place; anything the person has changed since stays theirs.
function takeBack(was, is, cur) {
  if (same(was, is)) return cur;
  if (same(cur, is)) return was;
  if (Array.isArray(was) && Array.isArray(is) && Array.isArray(cur)) {
    const key = x => (isObj(x) ? x.id : x), find = (l, k) => (k === undefined ? undefined : l.find(x => key(x) === k));
    const out = cur.map(x => { const k = key(x), w = isObj(x) ? find(was, k) : undefined, i = w && find(is, k); return w && i ? takeBack(w, i, x) : x; });
    was.forEach((x, n) => { const k = key(x); if (k !== undefined && find(is, k) === undefined && find(out, k) === undefined) out.splice(Math.min(n, out.length), 0, x); });
    return out;
  }
  if (isObj(was) && isObj(is) && isObj(cur)) return takeBackFields(was, is, cur);
  return cur;
}
// "Didn’t go" is an answer about its act, and "Setlist ready" about its setlist: neither comes back once that is another one.
const WITH = { went: 'actId', checks: 'setlistId' };
function takeBackFields(was, is, cur) {
  const out = { ...cur };
  for (const k of new Set([...Object.keys(was), ...Object.keys(is)])) {
    const w = WITH[k]; if (w && w in was && !same(cur[w], is[w])) continue;
    const v = takeBack(was[k], is[k], cur[k]); if (v === undefined) delete out[k]; else out[k] = v;
  }
  return out;
}
const costIds = d => d.bookings.flatMap(b => (Array.isArray(b.budget) ? b.budget : []).map(x => x && x.id));
const isBack = e => (e.of ? (() => { const r = byId(...e.of); return !!r && Array.isArray(r[e.list]) && r[e.list].some(x => x && x.id === e.key); })() : !!byId(e.list, e.key));
// The entries, newest first; not one that is back already (a backup brought in, a sync).
export const deletedList = () => binList().filter(e => !isBack(e));
// The records of an entry as they can go back now. What they name may have been deleted since: those links are cleared as
// its deletion would have, and noted for when it comes back itself (late). recs is null when the record itself only means
// something with one that is gone (a shift without its booking, a file without its record).
function ready(e) {
  const mini = { ...Object.fromEntries(COLLECTIONS.map(c => [c, []])), deleted: {} }, late = [], places = new Map();
  for (const [c, r, i] of e.recs) if (!byId(c, r.id)) { mini[c].push(JSON.parse(JSON.stringify(r))); places.set(r, i); }
  const live = new Set([...COLLECTIONS.flatMap(c => db[c].map(r => r.id)), ...costIds(db)]), named = new Set();
  (function walk(v, k) { if (typeof v === 'string') { if (k === 'id') live.add(v); else named.add(v); } else if (Array.isArray(v)) v.forEach(x => walk(x)); else if (isObj(v)) for (const [n, x] of Object.entries(v)) { named.add(n); walk(x, n); } })(COLLECTIONS.map(c => mini[c]));
  for (const id of named) {
    const home = binList().find(x => x !== e && x.recs.some(y => y[1].id === id)), rec = home && home.recs.find(y => y[1].id === id)[1];
    if (live.has(id) || !(home || Object.hasOwn(db.deleted, id) || /^(?=.*\d)[a-z0-9]{9,14}$/.test(id))) continue; // the last: an id as uid() makes them
    const before = COLLECTIONS.flatMap(c => mini[c].map(r => [c, r, JSON.stringify(r)]));
    for (const c of COLLECTIONS) detach(mini, c, id, rec);
    if (home) for (const [c, r, text] of before) if (mini[c].includes(r)) { const diff = changed(JSON.parse(text), JSON.parse(JSON.stringify(r))); if (diff) late.push([home, [c, r.id, ...diff]]); }
  }
  // A note on a deliverable that has gone from its booking.
  const jobs = b => (b && Array.isArray(b.deliverables) ? b.deliverables : []);
  mini.mixnotes = mini.mixnotes.filter(n => !n.itemId || jobs(byId('bookings', n.bookingId) || mini.bookings.find(b => b.id === n.bookingId)).some(x => x && x.id === n.itemId));
  const recs = e.recs.map(([c, r, i]) => [c, mini[c].find(x => x.id === r.id), i]).filter(x => x[1]);
  return { recs: recs.length && recs[0][1].id === e.key ? recs : null, late };
}
// Put back what was deleted, with its links and everything that went with it. The tombstones go and every record touched is
// stamped now (after its deletion, whatever the clock did), so a sync and a merge keep it. Returns 'ok'; 'owner' when
// what it was part of is gone (nothing changed); 'gone' when it is not in the bin any more, or is back; null when the
// licence refused.
export function restore(binId) {
  const e = deletedList().find(x => x.id === binId);
  if (!e) return 'gone';
  const { recs, late } = e.of ? { recs: byId(...e.of) ? [] : null, late: [] } : ready(e);
  if (!recs) return 'owner';
  const done = update(d => {
    const ids = [...recs.map(x => x[1].id), ...e.dead], now = Math.max(Date.now(), ...ids.map(id => (Number(d.deleted[id]) || 0) + 1));
    for (const id of ids) delete d.deleted[id];
    for (const [c, r, i] of recs) d[c].splice(Math.min(Number.isInteger(i) && i >= 0 ? i : d[c].length, d[c].length), 0, { ...r, updatedAt: now });
    for (const [c, id, was, is] of e.links) {
      const i = d[c].findIndex(r => r.id === id);
      if (i >= 0) d[c][i] = { ...takeBackFields(was, is, d[c][i]), updatedAt: now };
      else for (const x of binList()) for (const y of x.recs) if (y[0] === c && y[1].id === id) y[1] = takeBackFields(was, is, y[1]); // deleted since: linked for when it comes back
    }
    for (const [home, link] of late) home.links.push(link);
    bin = binList().filter(x => x !== e); binDirty = true;
  });
  return done ? 'ok' : null;
}
export function emptyBin() { bin = []; writeBin(); emit(); }

export const byId = (list, id) => (id && Array.isArray(db[list]) ? db[list].find(x => x.id === id) : undefined) || null;

/* ------------------------------- bookings ------------------------------- */
export const lastDay = b => (b.endDate && b.endDate > b.date ? b.endDate : b.date);
export const covers = (b, date) => !!b.date && b.date <= date && date <= lastDay(b);
export const overlaps = (a, b) => !!a.date && !!b.date && a.date <= lastDay(b) && b.date <= lastDay(a);
export const activeBookings = () => db.bookings.filter(b => b.status !== 'cancelled');
// The order of a day: by the time the band plays. A show's playing time is its on-stage time; with none, doors, then
// soundcheck, then load-in (so a show with any time still sorts by it); a session, rehearsal or diary entry sorts by
// its start. A show's times run on the night clock: minutes after midnight, and a time before 06:00 belongs to the
// night before (+1440), so a 00:30 set comes after the evening's shows. That rule is for shows only: a session,
// rehearsal or diary entry at 05:15 is that morning, the start of its day. A booking with no time goes last in its day.
// 'HH:MM' or 'H:MM' → minutes on the night clock; null when it is not a time of day.
export const nightMin = t => {
  const m = typeof t === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(t) : null;
  if (!m) return null;
  const hh = Number(m[1]), mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  const min = hh * 60 + mm;
  return min < 360 ? min + 1440 : min;
};
const PLAY_FIELDS = ['setTime', 'doors', 'soundcheck', 'loadIn'];
// Which of its times a booking sorts by ('' when it has none).
export const playField = b => (!b ? '' : b.kind === 'show' ? PLAY_FIELDS.find(k => nightMin(b[k]) != null) || '' : nightMin(b.start) != null ? 'start' : '');
// That time as stored, or ''.
export const playTime = b => { const k = playField(b); return k ? b[k] : ''; };
// The minutes it sorts by: a show's on the night clock; anything else's on the plain clock (05:15 is 315, that morning).
export const playKey = b => { const n = nightMin(playTime(b)); return n == null || (b && b.kind === 'show') ? n : n % 1440; };
const NO_TIME = 1e9; // after every time of the night
const dateOf = b => (b && typeof b.date === 'string' ? b.date : '');
// Within a day: the order the bands play, a booking with no time last. Each comparator gives exactly 0 for a tie, so
// the stored order stands.
export const byPlay = (a, b) => (playKey(a) ?? NO_TIME) - (playKey(b) ?? NO_TIME);
// Soonest day first (no date first of all), and inside a day the order the bands play.
export const byDayPlay = (a, b) => dateOf(a).localeCompare(dateOf(b)) || byPlay(a, b);
// Newest day first, and inside a day still the order the bands play.
export const byDayPlayDesc = (a, b) => dateOf(b).localeCompare(dateOf(a)) || byPlay(a, b);
// The bookings on a day, in the order the bands play.
export const bookingsOn = date => db.bookings.filter(b => covers(b, date)).sort(byPlay);
// Upcoming (today on), soonest first.
export const upcoming = (from = ymd(new Date())) => activeBookings().filter(b => b.date && lastDay(b) >= from).sort(byDayPlay);
export const personBookings = id => activeBookings().filter(b => (b.people || []).includes(id)).sort(byDayPlay);
export const gearBookings = id => activeBookings().filter(b => (b.gear || []).includes(id)).sort(byDayPlay);
// Other live bookings on overlapping days that need the same person, in the order the bands play (byDayPlay), so a
// clash line names them as the day runs. A cancelled booking clashes with nothing.
export const personClash = (booking, personId) => (booking.status === 'cancelled' ? [] : activeBookings().filter(b => b.id !== booking.id && overlaps(b, booking) && (b.people || []).includes(personId)).sort(byDayPlay));

/* ------------------------------- gear ------------------------------- */
export const qtyOf = g => Math.max(1, Math.floor(Number(g && g.qty)) || 1);
export const usedQty = (owner, gearId) => Math.max(1, Math.floor(Number(owner && owner.gearQty && owner.gearQty[gearId])) || 1);
// How many of an item a stage pack holds (packs keep counts in kit.qty; bookings in booking.gearQty).
export const packQty = (kit, gearId) => Math.max(1, Math.floor(Number(kit && kit.qty && kit.qty[gearId])) || 1);
export const unitValue = g => Number(g && g.value) || 0;
export const totalValue = g => unitValue(g) * qtyOf(g);
// True when this booking alone needs more of the item than are owned (after 'How many' was lowered, say).
export const gearShort = (booking, gearId) => { const g = byId('gear', gearId); return !!g && usedQty(booking, gearId) > qtyOf(g); };
// Other live bookings on overlapping days that use the same item, when together they need more than are owned, in
// the order the bands play.
export const gearClash = (booking, gearId) => {
  if (booking.status === 'cancelled') return [];
  const g = byId('gear', gearId);
  const others = activeBookings().filter(b => b.id !== booking.id && overlaps(b, booking) && (b.gear || []).includes(gearId)).sort(byDayPlay); // in playing order, as personClash
  const need = usedQty(booking, gearId) + others.reduce((s, b) => s + usedQty(b, gearId), 0);
  return need > qtyOf(g) ? others : [];
};

/* ------------------------------- whole database ------------------------------- */
// The ids of a database's times seen (acts[].seen[].id), takes (logs[].takes[].id) and tickets (bookings[].tickets[].id): entries inside a record, which
// Google Drive's merge joins one by one, so a removed one needs a tombstone of its own in db.deleted.
const entryIds = d => {
  const ids = new Set();
  for (const a of d.acts || []) for (const e of Array.isArray(a.seen) ? a.seen : []) if (e && e.id) ids.add(e.id);
  for (const l of d.logs || []) for (const t of Array.isArray(l.takes) ? l.takes : []) if (t && t.id) ids.add(t.id);
  for (const b of d.bookings || []) for (const t of Array.isArray(b.tickets) ? b.tickets : []) if (t && t.id) ids.add(t.id);
  return ids;
};
// This device's data becomes the backup's. With { everywhere: true } (Google Drive linked: "Replace this device's
// data" from a file or a daily copy), every device connected follows: every record in the backup is stamped now, and
// every record, time seen and take on this device that the backup lacks gets a tombstone, so the next sync does not
// bring the old ones back from the other devices.
export function replaceAll(data, { everywhere = false } = {}) {
  const before = db;
  db = normalise(data);
  if (everywhere) {
    const now = Date.now();
    for (const c of COLLECTIONS) {
      const kept = new Set(db[c].map(r => r.id));
      for (const r of db[c]) r.updatedAt = now;
      for (const r of before[c] || []) if (r && r.id && !kept.has(r.id)) db.deleted[r.id] = now;
    }
    const keptEntries = entryIds(db);
    for (const id of entryIds(before)) if (!keptEntries.has(id)) db.deleted[id] = now;
    for (const k of ['templates', 'billing', 'priceList', 'profile']) db[k] = { ...db[k], updatedAt: now };
  }
  db.updatedAt = Date.now(); persist(); emit(); wrote();
}
export const exportJSON = () => JSON.stringify(db, null, 2);

const ts = r => Number(r && r.updatedAt) || 0;
// The newer copy. Two copies of the same time that differ (changed in the same millisecond on two devices, or never
// stamped) go the same way on every device, to the one whose JSON sorts last: otherwise each device keeps its own and
// writes it back to Google Drive at every sync, for ever.
const newer = (x, y) => {
  const d = ts(y) - ts(x);
  if (d) return d > 0 ? y : x;
  if (x === y) return x;
  return JSON.stringify(y) > JSON.stringify(x) ? y : x;
};
const buried = (dead, id) => Object.prototype.hasOwnProperty.call(dead, id);
// The two lists people fill on two devices at once, an act's times seen and a take log's takes, are joined entry by
// entry: the newer copy of the record wins, and gets every entry of the older copy that it lacks and that was not
// deleted (a removed entry leaves a tombstone of its own in db.deleted). An entry of the newer copy deleted after that
// copy's last change goes, as a record does. The records themselves are never changed in place: a joined one is new.
const joinEntries = key => (x, y, dead) => {
  const win = newer(x, y), lose = win === x ? y : x;
  const own = Array.isArray(win[key]) ? win[key] : [];
  const have = new Set(own.map(e => e && e.id).filter(Boolean));
  const add = (Array.isArray(lose[key]) ? lose[key] : []).filter(e => e && e.id && !have.has(e.id) && !buried(dead, e.id));
  const keep = own.filter(e => !(e && e.id && dead[e.id] > ts(win)));
  return add.length || keep.length !== own.length ? { ...win, [key]: [...keep, ...add] } : win;
};
// A gig's tickets (the Audiophile's, js/tickets.js) are joined the same way: a ticket added on each of two devices stays.
const JOIN = { acts: joinEntries('seen'), logs: joinEntries('takes'), bookings: joinEntries('tickets') };
function mergeList(a, b, dead, mergeOne = newer) {
  const m = new Map(); (a || []).forEach(x => m.set(x.id, x));
  (b || []).forEach(y => { const x = m.get(y.id); m.set(y.id, x ? mergeOne(x, y, dead) : y); });
  return [...m.values()].filter(x => !(dead[x.id] > ts(x)));
}
// Two copies into one: each record follows its newer copy (times seen and takes joined entry by entry), and a deletion
// wins over an older copy of the record.
export function mergeDb(local, remote) {
  const a = normalise(local), b = normalise(remote);
  const dead = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted || {})) dead[id] = Math.max(dead[id] || 0, t);
  const out = { ...a, deleted: dead };
  for (const c of COLLECTIONS) out[c] = mergeList(a[c], b[c], dead, JOIN[c]);
  for (const k of ['templates', 'billing', 'priceList']) out[k] = newer(a[k], b[k]);
  // The mileage rate is joined by its own time, so a rate set on a new device never brings its empty bank details with it.
  const miles = [a, b].map(d => d.billing.mileage).filter(m => m && typeof m === 'object').sort((x, y) => (+y.at || 0) - (+x.at || 0))[0];
  if (miles) out.billing = { ...out.billing, mileage: miles };
  // A profile someone filled in always beats an empty one or the sample's stand-in, whatever their times; between two
  // filled-in profiles the newer wins. An empty one and the sample's stand-in carry no time of their own (the sample
  // and Remove the sample leave it as it was), so between those two the stand-in stays while the sample does: on
  // every device alike, and gone everywhere once the sample is removed. Picking a currency gives either one a time;
  // then the newer wins, and Remove the sample gives the cleared one a newer time still, so it is gone everywhere too.
  const empty = p => !p || !['name', 'business', 'role', 'phone', 'email', 'website', 'address', 'location', 'bio'].some(k => String(p[k] || '').trim());
  const standIn = p => empty(p) || (p.name === SAMPLE_PROFILE.name && p.business === SAMPLE_PROFILE.business);
  const [pa, pb] = [a.profile, b.profile];
  if (standIn(pa) !== standIn(pb)) out.profile = standIn(pa) ? pb : pa;
  else if (standIn(pa) && ts(pa) === ts(pb) && empty(pa) !== empty(pb)) {
    const sample = COLLECTIONS.some(c => out[c].some(r => r && r.sample));
    out.profile = empty(pa) === !sample ? pa : pb;
  } else out.profile = newer(pa, pb);
  // A currency a new device only guessed (js/money-currency.js startCurrency) gives way to the other side's, when that side
  // has anything of its own; of two guesses, every device takes the same one.
  const guess = p => !!(p && p.currencyGuess), cur = p => ({ currency: p.currency, currencyCode: p.currencyCode, currencyCountry: p.currencyCountry });
  if (guess(pa) || guess(pb)) {
    const [g, s, sd] = guess(pa) ? [pa, pb, b] : [pb, pa, a];
    const own = !guess(s) && (s.currencyCode || (s.currency || '$') !== '$' || !empty(s) || COLLECTIONS.some(c => sd[c].length));
    const { currencyGuess: _, ...rest } = out.profile, first = guess(s) && String(s.currencyCode) < String(g.currencyCode) ? s : g;
    out.profile = own ? { ...rest, ...cur(s) } : { ...rest, ...cur(first), currencyGuess: true };
  }
  out.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return out;
}
// The records a backup or a daily copy holds that were deleted on this device after that copy's version of them: a merge
// leaves them out (the deletion is newer). [{ c, r }]
export function deletedSince(data) {
  const d = normalise(data), out = [];
  for (const c of COLLECTIONS) for (const r of d[c]) if (db.deleted[r.id] > ts(r) && !db[c].some(x => x.id === r.id)) out.push({ c, r });
  return out;
}
// A backup file or a daily copy merged into this device. With { revive: true } the records it holds that were deleted
// here since (deletedSince) come back too: stamped now, so the other devices connected to Google Drive take them back
// as well (their tombstones are older). Returns how many came back.
export function mergeIn(remote, { revive = false } = {}) {
  let src = remote, back = 0;
  const dead = revive ? deletedSince(remote) : [];
  if (dead.length) {
    const ids = new Set(dead.map(x => x.r.id)), now = Date.now();
    src = normalise(remote);
    for (const c of COLLECTIONS) src[c] = src[c].map(r => (ids.has(r.id) ? { ...r, updatedAt: now } : r));
    for (const id of ids) delete db.deleted[id];
    back = ids.size;
  }
  db = mergeDb(db, src); db.updatedAt = Date.now(); persist(); emit(); wrote();
  return back;
}
// A merged copy from Google Drive (js/sync.js) becomes this device's data as it is: no new updatedAt and no afterWrite,
// so it is never pushed straight back. It does not ask the licence's gate: sync keeps flowing in a read-only role.
export function adopt(data) { db = normalise(data); persist(); emit('sync'); }

// Wipe this device's copy (preferences such as the theme stay).
export function eraseAll() {
  db = blank(); db.updatedAt = Date.now();
  sealed = false; dirty = false;
  bin = []; binDirty = false; // Recently deleted goes too (its key below), and its files with it (js/tickets.js)
  flush(); emit();
  // Display preferences (the theme, the calendar's view), and the licence's own: the free-day count and the website
  // sign-in (tourbook-licence), and the terms agreed (tourbook-terms). IndexedDB is not touched, so its licence-days copy stays.
  const KEEP = new Set(['tourbook-prefs', 'tourbook-cal-view', 'tourbook-licence', 'tourbook-terms']);
  try { const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); keys.filter(k => k && k.startsWith('tourbook-') && k !== KEY && !KEEP.has(k)).forEach(k => localStorage.removeItem(k)); } catch { /* blocked storage */ }
  // From Gdex (decisions §19, js/from-gdex.js): the old gdex-… copy of everything Erase removes goes too, the old
  // database included (gdex-db-v1), so "removes everything Tourbook keeps on this device" holds for the old names.
  // The kept four keep their old copies, as Tourbook's own are kept.
  try { const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); keys.filter(k => k && k.startsWith('gdex-') && k.length > 5 && !KEEP.has('tourbook-' + k.slice(5))).forEach(k => localStorage.removeItem(k)); } catch { /* blocked storage */ }
}

/* ------------------------------- sample ------------------------------- */
// The stand-in profile the sample fills in when there is none (Settings → Remove the sample clears it again).
export const SAMPLE_PROFILE = { name: 'Sample Producer', business: 'Sample Sound', role: 'Producer' };
// A small band and a producer's week, dated around today, so every page has something to show: the tests' fixture,
// with fixed ids to reach for. Settings no longer offers it; a device with sample records on it can remove them there.
// Records already present are left alone. On the day it is loaded no sample show is waiting for "Did you see them?":
// the past show is in the act's log and the others are still to come.
export function loadSample() {
  const day = n => ymd(new Date(Date.now() + n * 864e5));
  const at = (n, hh, mm = 0) => { const d = new Date(Date.now() + n * 864e5); d.setHours(hh, mm, 0, 0); return d.getTime(); };
  const now = Date.now();
  const S = {
    people: [
      { id: 's-maya', name: 'Maya Brooks', group: 'band', role: 'Vocals', instrument: 'Vocals, rhythm guitar', phone: '+1 555 0141', email: 'maya@example.com', notes: 'Sample record. Vocal mic: own Beta 58.' },
      { id: 's-leo', name: 'Leo Grant', group: 'band', role: 'Bass', instrument: 'Bass', phone: '+1 555 0142', email: 'leo@example.com' },
      { id: 's-priya', name: 'Priya Shah', group: 'band', role: 'Drums', instrument: 'Drums', phone: '+1 555 0143', email: 'priya@example.com', notes: 'Left-handed kit.' },
      { id: 's-jonah', name: 'Jonah Reyes', group: 'band', role: 'Keys', instrument: 'Keys, synth bass', phone: '+1 555 0144', email: 'jonah@example.com' },
      { id: 's-sable', name: 'Sable', group: 'band', role: 'Vocals', instrument: 'Vocals', email: 'sable@example.com', notes: 'Artist, in production for the EP.' },
      { id: 's-marcus', name: 'Marcus Bell', group: 'session', role: 'Session musician', instrument: 'Guitar', phone: '+1 555 0150', email: 'marcus@example.com', rate: 180, rateUnit: 'day' },
      { id: 's-dee', name: 'Dee Okafor', group: 'crew', role: 'FOH engineer', phone: '+1 555 0160', email: 'dee@example.com', rate: 200, rateUnit: 'day' },
      { id: 's-tom', name: 'Tom Hale', group: 'crew', role: 'Tour manager', phone: '+1 555 0161', email: 'tom@example.com' },
      { id: 's-rosa', name: 'Rosa Lind', group: 'contact', role: 'Promoter', company: 'Lantern Live', phone: '+1 555 0170', email: 'rosa@example.com' },
      { id: 's-ivy', name: 'Ivy Chen', group: 'contact', role: 'Booking agent', company: 'Northline Agency', phone: '+1 555 0171', email: 'ivy@example.com' },
    ],
    acts: [
      { id: 's-owls', name: 'The Night Owls', genre: 'Indie rock', color: '#ff5c8a', members: ['s-maya', 's-leo', 's-priya', 's-jonah'], email: 'band@example.com', bio: 'Four-piece indie rock from the harbour side. Sample act.',
        links: 'Website: https://example.com/nightowls\nSpotify: https://open.spotify.com/artist/example\nInstagram: https://instagram.com/example',
        inputList: [
          { id: 'in1', ch: 1, source: 'Kick', mic: 'Beta 91 / D112', stand: 'Short boom' }, { id: 'in2', ch: 2, source: 'Snare', mic: 'SM57', stand: 'Short boom' },
          { id: 'in3', ch: 3, source: 'Overhead L', mic: 'Condenser', stand: 'Tall boom' }, { id: 'in4', ch: 4, source: 'Overhead R', mic: 'Condenser', stand: 'Tall boom' },
          { id: 'in5', ch: 5, source: 'Bass DI', mic: 'DI', stand: '' }, { id: 'in6', ch: 6, source: 'Guitar amp', mic: 'SM57', stand: 'Short boom' },
          { id: 'in7', ch: 7, source: 'Keys L', mic: 'DI', stand: '' }, { id: 'in8', ch: 8, source: 'Keys R', mic: 'DI', stand: '' },
          { id: 'in9', ch: 9, source: 'Lead vocal', mic: 'Beta 58 (own)', stand: 'Tall boom' }, { id: 'in10', ch: 10, source: 'Backing vocal', mic: 'SM58', stand: 'Tall boom' },
        ],
        riderTech: '4 monitor mixes. Drum riser if available.', riderHospitality: 'Water, 8 towels, hot food for 6.',
        seen: [
          { id: 'sn1', date: day(-10), venueId: 's-lantern', bookingId: 's-past', rating: 86, notes: 'Tightest they have sounded. Lanterns went down well.' },
          { id: 'sn2', date: day(-38), where: 'The Crown, Bristol', rating: 78, notes: 'Muddy sound; the new bassist settling in.' },
          { id: 'sn3', date: day(-80), venueId: 's-harbour', rating: 71 },
        ] },
      { id: 's-sablea', name: 'Sable', genre: 'Alt R&B', color: '#22d3ee', members: ['s-sable'], bio: 'Solo artist; debut EP in production. Sample act.',
        seen: [{ id: 'sn4', date: day(-24), where: 'Open mic, The Bell', rating: 90, notes: 'Signed her for the EP the week after.' }] },
    ],
    venues: [
      { id: 's-lantern', kind: 'venue', name: 'The Lantern Rooms', address: '12 Quay Street, Harbourtown', geo: { lat: 51.5072, lon: -0.1276 }, capacity: 350, stage: '6m × 4m', pa: 'd&b, Midas M32 at FOH', backline: 'Drum kit shell pack, bass cab', loadIn: 'Rear door on Ship Lane, 2 steps', parking: '2 spaces behind the venue', curfew: '23:00', noiseLimit: 98, contact: 'Rosa Lind', phone: '+1 555 0170', email: 'rosa@example.com', notes: 'Sample venue.',
        rules: { proCameras: 'no', compacts: 'yes', phones: 'yes', flash: 'no', earplugs: 'yes' } }, // house rules: amber on its shows, "Pro cameras ✗ · 1 more"
      { id: 's-harbour', kind: 'venue', name: 'Harbour Hall', address: '1 Pier Road, Harbourtown', capacity: 900, curfew: '23:30', noiseLimit: 102, stage: '10m × 7m',
        rules: { proCameras: 'yes', compacts: 'yes', phones: 'yes', age: 'all', reentry: 'yes' } }, // green: "No restrictions"
      { id: 's-greenfield', kind: 'festival', name: 'Greenfield Festival', address: 'Greenfield Park', capacity: 5000, curfew: '22:30', noiseLimit: 95, notes: 'Outdoor. Changeovers are 15 minutes, strict.' },
      { id: 's-echo', kind: 'studio', name: 'Echo Chamber Studios', address: '4 Mill Yard, Harbourtown', rate: 45, rateUnit: 'hour', backline: 'Rhodes, upright piano, drum kit, amps', notes: 'Live room fits a five-piece.' },
      { id: 's-basement', kind: 'rehearsal', name: 'Basement Rehearsal Rooms', address: '88 Canal Street', rate: 15, rateUnit: 'hour' },
    ],
    gear: [
      { id: 's-tele', name: 'Telecaster', category: 'Guitars', make: 'Fender', model: 'Player Telecaster', serial: 'MX21000001', value: 800, owner: 's-maya' },
      { id: 's-pbass', name: 'P-Bass', category: 'Basses', make: 'Fender', model: 'Precision Bass', serial: 'MX19000002', value: 900, owner: 's-leo' },
      { id: 's-hotrod', name: 'Hot Rod Deluxe', category: 'Amps & cabs', make: 'Fender', model: 'Hot Rod Deluxe IV', serial: 'B-1234567', value: 750 },
      { id: 's-nord', name: 'Nord Stage 3', category: 'Keys & synths', make: 'Nord', model: 'Stage 3 88', serial: 'NS3-0042', value: 3800, owner: 's-jonah' },
      { id: 's-kit', name: 'Drum kit', category: 'Drums & percussion', make: 'Gretsch', model: 'Catalina Club', value: 1100, owner: 's-priya' },
      { id: 's-sm58', name: 'SM58', category: 'Microphones', make: 'Shure', model: 'SM58', value: 99, qty: 4 },
      { id: 's-sm57', name: 'SM57', category: 'Microphones', make: 'Shure', model: 'SM57', value: 99, qty: 3 },
      { id: 's-di', name: 'DI box', category: 'DI & interfaces', make: 'Radial', model: 'ProDI', value: 99, qty: 4 },
      { id: 's-apollo', name: 'Apollo Twin', category: 'DI & interfaces', make: 'Universal Audio', model: 'Apollo Twin X', serial: 'UA-778899', value: 1100 },
      { id: 's-mbp', name: 'MacBook Pro', category: 'Computers & software', make: 'Apple', model: 'MacBook Pro 14', serial: 'C02XXXXXX', value: 2200 },
    ],
    kits: [
      { id: 's-clubpack', name: 'Club show pack', items: ['s-tele', 's-pbass', 's-hotrod', 's-nord', 's-sm58', 's-di'], qty: { 's-sm58': 2, 's-di': 3 } },
      { id: 's-studiopack', name: 'Studio pack', items: ['s-apollo', 's-mbp', 's-sm57'], qty: {} },
    ],
    songs: [
      ['s-song1', 'Harbour Lights', 'A minor', 128, 214], ['s-song2', 'Paper Moon', 'C major', 96, 241], ['s-song3', 'Low Tide', 'E minor', 82, 268],
      ['s-song4', 'Static Hearts', 'G major', 140, 189], ['s-song5', 'Northbound', 'D major', 118, 232], ['s-song6', 'Ghost Signal', 'F♯/G♭ minor', 104, 255],
      ['s-song7', 'Lanterns', 'B♭ major', 122, 203], ['s-song8', 'Last Ferry Home', 'A major', 76, 297],
    ].map(([id, title, key, bpm, duration]) => ({ id, title, actId: 's-owls', key: key.replace('B♭', 'A♯/B♭'), bpm, duration, status: 'released' })).concat([
      { id: 's-sable1', title: 'Glasshouse', actId: 's-sablea', key: 'C♯/D♭ minor', bpm: 88, duration: 201, status: 'mixing', splits: [{ id: 'sp1', name: 'Sable', role: 'Writer', share: 50, pro: 'ASCAP' }, { id: 'sp2', name: 'You (producer)', role: 'Producer', share: 50, pro: 'BMI' }] },
      { id: 's-sable2', title: 'Undertow', actId: 's-sablea', key: 'F minor', bpm: 72, duration: 0, status: 'recording' },
    ]),
    setlists: [
      { id: 's-clubset', name: 'Club set', actId: 's-owls', gap: 20, items: [
        { id: 'i1', songId: 's-song4' }, { id: 'i2', songId: 's-song1' }, { id: 'i3', songId: 's-song5', segue: true }, { id: 'i4', songId: 's-song7' },
        { id: 'i5', songId: 's-song2' }, { id: 'i6', songId: 's-song6' }, { id: 'i7', songId: 's-song3' }, { id: 'i8', songId: 's-song8', encore: true }] },
    ],
    bookings: [
      { id: 's-show1', kind: 'show', status: 'confirmed', actId: 's-owls', date: day(5), venueId: 's-lantern', loadIn: '17:00', soundcheck: '18:00', doors: '19:30', setTime: '21:15', setLength: 45, curfew: '23:00',
        contact: { name: 'Rosa Lind', role: 'Promoter', phone: '+1 555 0170', email: 'rosa@example.com' },
        deal: { type: 'versus', fee: 250, pct: 70, ticketPrice: 12, capacity: 350, expenses: 300, deposit: 100, depositPaid: true },
        runningOrder: [{ id: 'r1', act: 'Doors', time: '19:30', length: 0 }, { id: 'r2', act: 'Paper Kites (support)', time: '20:15', length: 35 }, { id: 'r3', act: 'The Night Owls', time: '21:15', length: 45, ours: true }],
        guestList: [{ id: 'g1', name: 'Ivy Chen', plus: 1, note: 'Agent' }, { id: 'g2', name: 'Sam (photographer)', plus: 0 }], guestCap: 6,
        hospitality: 'Rider: water, hot food for 6, 8 drinks tokens.', accommodation: 'Seaview Inn, 2 rooms, booked by the promoter', parking: '2 spaces behind the venue',
        setlistId: 's-clubset', people: ['s-maya', 's-leo', 's-priya', 's-jonah', 's-dee'], gear: ['s-tele', 's-pbass', 's-hotrod', 's-nord', 's-sm58', 's-di'], gearQty: { 's-sm58': 2, 's-di': 3 },
        checks: { 'show-contract': true, 'show-deposit': true }, budget: [{ id: 'bg1', cat: 'Travel', desc: 'Van hire + fuel', amount: 120 }], notes: 'Sample show.' },
      { id: 's-show2', kind: 'show', status: 'offer', actId: 's-owls', date: day(19), venueId: 's-harbour', doors: '19:00', setTime: '21:00', setLength: 60, curfew: '23:30',
        contact: { name: 'Ivy Chen', role: 'Booking agent', phone: '+1 555 0171', email: 'ivy@example.com' }, deal: { type: 'guarantee', fee: 800, ticketPrice: 18, capacity: 900, deposit: 400 }, people: ['s-maya', 's-leo', 's-priya', 's-jonah'] },
      { id: 's-fest', kind: 'show', status: 'hold', actId: 's-owls', date: day(40), endDate: day(41), venueId: 's-greenfield', setTime: '16:30', setLength: 30, deal: { type: 'guarantee', fee: 1500 } },
      { id: 's-past', kind: 'show', status: 'done', actId: 's-owls', date: day(-10), venueId: 's-lantern', doors: '19:30', setTime: '21:00', setLength: 45, curfew: '23:00',
        deal: { type: 'versus', fee: 250, pct: 70, ticketPrice: 12, capacity: 350, expenses: 300, deposit: 100, depositPaid: true },
        settlement: { tickets: 214, comps: 12, merch: [{ id: 'm1', item: 'T-shirt', start: 40, end: 29, price: 20 }, { id: 'm2', item: 'Vinyl', start: 15, end: 9, price: 25 }], costs: [{ id: 'c1', desc: 'Strings & sticks', amount: 35 }], received: 1338 },
        people: ['s-maya', 's-leo', 's-priya', 's-jonah'], setlistId: 's-clubset' },
      { id: 's-sess1', kind: 'session', status: 'confirmed', actId: 's-sablea', date: day(2), venueId: 's-echo', start: '10:00', end: '18:00', rate: 45, rateUnit: 'hour', songIds: ['s-sable2'],
        people: ['s-sable', 's-marcus'], gear: ['s-apollo', 's-mbp'], deliverables: [{ id: 'd1', t: 'Rough mix of Undertow', due: day(4), done: false }, { id: 'd2', t: 'Stems for the mix engineer', due: day(9), done: false }], notes: 'Vocals and guitar overdubs.' },
      { id: 's-sess0', kind: 'session', status: 'done', actId: 's-sablea', date: day(-3), venueId: 's-echo', start: '11:00', end: '17:00', rate: 45, rateUnit: 'hour', songIds: ['s-sable1'], people: ['s-sable'],
        deliverables: [{ id: 'd3', t: 'Comp lead vocal', done: true }] },
      { id: 's-reh', kind: 'rehearsal', status: 'confirmed', actId: 's-owls', date: day(3), venueId: 's-basement', start: '19:00', end: '22:00', people: ['s-maya', 's-leo', 's-priya', 's-jonah'], setlistId: 's-clubset' },
    ],
    logs: [
      { id: 's-log1', bookingId: 's-sess0', date: day(-3), title: 'Glasshouse vocals', songId: 's-sable1', startedAt: at(-3, 11), takes: [
        { id: 't1', n: 1, songId: 's-sable1', at: at(-3, 11, 20), rating: 'maybe', text: 'Pitchy in the bridge' },
        { id: 't2', n: 2, songId: 's-sable1', at: at(-3, 11, 31), rating: 'keep', text: 'Great verse 1 + chorus' },
        { id: 't3', n: 3, songId: 's-sable1', at: at(-3, 11, 44), rating: 'keep', text: 'Use the bridge from this one' }] },
    ],
    shifts: [{ id: 's-shift1', bookingId: 's-sess0', start: at(-3, 11), end: at(-3, 17, 15), breaks: [{ start: at(-3, 13, 30), end: at(-3, 14) }] }],
    // Merch for the Night Owls: what came in, no sales yet (a show's settlement in the sample stays as it was).
    merch: [
      { id: 's-tee', actId: 's-owls', name: 'T-shirt', preset: 'tshirt', price: 20, sizes: true },
      { id: 's-lp', actId: 's-owls', name: 'Vinyl LP', preset: 'vinyl', price: 25, sizes: false },
      { id: 's-tote', actId: 's-owls', name: 'Tote bag', preset: 'tote', price: 12, sizes: false },
    ],
    merchlog: [['S', 6], ['M', 12], ['L', 12], ['XL', 6], ['XXL', 2]].map(([size, qty]) => ({ id: 's-in-tee-' + size, itemId: 's-tee', size, qty, kind: 'in', at: now }))
      .concat([{ id: 's-in-lp', itemId: 's-lp', qty: 15, kind: 'in', at: now }, { id: 's-in-tote', itemId: 's-tote', qty: 3, kind: 'in', at: now }]),
    insurance: [
      { id: 's-ins1', type: 'Instruments & equipment', provider: 'Sample Music Insurance', policy: 'MI-20481', cover: 12000, premium: 210, renewal: day(75) },
      { id: 's-ins2', type: 'Public liability', provider: 'Sample Music Insurance', policy: 'PL-55120', cover: 5000000, premium: 95, renewal: day(20), notes: 'Venues ask for this certificate.' },
    ],
  };
  update(d => {
    for (const [list, recs] of Object.entries(S)) for (const r of recs) if (!d[list].some(x => x.id === r.id)) d[list].push({ ...r, sample: true, createdAt: now, updatedAt: now });
    // House rules came to the sample later. A sample venue already on the device gets them when it never had the
    // fields (the venue form always stores all three, so a venue whose rules were cleared by hand is left alone). It is
    // stamped, and its loading time moves on with it: the rules are the sample's own change, and Remove the sample…
    // counts only the person's (a record changed more than 2 s after it was loaded).
    for (const r of S.venues) {
      const x = r.rules && d.venues.find(v => v.id === r.id);
      if (x && x.sample && x.rules === undefined && x.rulesNote === undefined && x.rulesTone === undefined) {
        const gap = Number(x.updatedAt) - Number(x.createdAt);
        x.rules = { ...r.rules }; x.updatedAt = now; x.createdAt = now - (gap > 0 ? gap : 0);
      }
    }
    if (!d.profile.name) d.profile = { ...d.profile, ...SAMPLE_PROFILE }; // its time is left as it was, so it never wins a merge with a real profile
  });
}
