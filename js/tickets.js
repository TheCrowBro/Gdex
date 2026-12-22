// Audiophile tickets (the owner's list of 27 November, item 3: "Audiophiles can upload their ticket to the show they're
// seeing within the booking"). The booking keeps the list, tickets: [{ id, name, type, size, at }], in the database; the
// file itself (a photo made smaller, or a PDF as it is) lives in IndexedDB (js/kv.js) under ticket:<id> as
// { type, bytes: ArrayBuffer, at }, so the database stays small. Backup files carry the files as ticketFiles
// (js/backup.js), and Google Drive keeps one file per ticket (js/sync.js). A ticket's file goes when its ticket goes
// from the database, however it went (deleted here, its gig deleted, a sync, a backup brought back, Erase).
import * as store from './store.js';
import { kv, kvGet, kvSet } from './kv.js';
import { uid, toast, announce } from './util.js';

export const LIMITS = { perGig: 6, all: 30, bytes: 15 * 1024 * 1024, image: 450 * 1024, side: 1600, pdf: 3 * 1024 * 1024 };
const KEY = id => 'ticket:' + id;
const PREFIX = 'ticket:';
// A ticket id as Tourbook makes them (util.js uid): it also names the ticket's file in Google Drive.
export const goodId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
const isTicket = t => !!t && typeof t === 'object' && goodId(t.id);
export const ticketsOf = b => (b && Array.isArray(b.tickets) ? b.tickets.filter(isTicket) : []);
export function ticketIds(d = store.db) { const s = new Set(); for (const b of (d && d.bookings) || []) for (const t of ticketsOf(b)) s.add(t.id); for (const f of (d && d.files) || []) if (isTicket(f)) s.add(f.id); return s; } // db.files: js/files.js
const allTickets = (d = store.db) => ((d && d.bookings) || []).flatMap(ticketsOf);
const say = msg => { toast(msg); announce(msg); };
const mb = n => `${Math.round((n / (1024 * 1024)) * 10) / 10} MB`;

/* ------------------------------- the files ------------------------------- */
let reads = 0; // files read from IndexedDB this visit (the backup file's writer keeps the ones it has read: 57-tickets checks)
export const ticketReads = () => reads;
// { type, bytes, at } or null.
export async function readTicket(id) {
  if (!goodId(id)) return null;
  reads++;
  const v = await kvGet(KEY(id));
  return v && v.bytes instanceof ArrayBuffer && typeof v.type === 'string' ? v : null;
}
export const hasTicket = id => kvGet(KEY(id)).then(v => !!(v && v.bytes), () => false);
export const putTicket = (id, { type, bytes }) => kvSet(KEY(id), { type, bytes, at: Date.now() });
const dropFile = id => kv('readwrite', s => s.delete(KEY(id))).catch(() => {});

export function toB64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}
export function fromB64(text) {
  const s = atob(String(text)), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
export const goodType = t => TYPES.includes(t);

// Every ticket's file for a backup: { id: { type, data (base64) } }. With a cache (a Map by ticket id: the copy kept in a
// file, written after every change), a file already read is not read again, and the ids gone are dropped from it. A
// file not on this device (not downloaded from Google Drive yet) is left out.
export async function ticketFiles({ cache = null } = {}) {
  const ids = ticketIds(), out = {};
  if (cache) for (const id of [...cache.keys()]) if (!ids.has(id)) cache.delete(id);
  for (const id of ids) {
    let f = cache && cache.get(id);
    if (!f) {
      const v = await readTicket(id).catch(() => null);
      if (!v) continue;
      f = { type: v.type, data: toB64(v.bytes) };
      if (cache) cache.set(id, f);
    }
    out[id] = f;
  }
  return out;
}
// A backup brought back: the files of the tickets now in the database go back into IndexedDB (a file no ticket lists, or
// one that isn't a picture or a PDF, is left out). Returns how many.
export async function restoreTicketFiles(files) {
  if (!files || typeof files !== 'object' || Array.isArray(files)) return 0;
  const ids = ticketIds();
  let n = 0;
  for (const [id, f] of Object.entries(files)) {
    if (!ids.has(id) || !f || !goodType(f.type) || typeof f.data !== 'string') continue;
    try { await putTicket(id, { type: f.type, bytes: fromB64(f.data) }); n++; } catch (e) { console.warn('A ticket could not be brought back', e); }
  }
  if (n) store.redraw();
  return n;
}

/* ------------------------------- thumbnails ------------------------------- */
const URLS = new Map(); // ticket id → a blob: address of its file, for this visit
export async function ticketUrl(id) {
  if (URLS.has(id)) return URLS.get(id);
  const v = await readTicket(id).catch(() => null);
  if (!v) return null;
  const url = URL.createObjectURL(new Blob([v.bytes], { type: v.type }));
  URLS.set(id, url);
  return url;
}
const forget = id => { const u = URLS.get(id); if (u) { URLS.delete(id); setTimeout(() => URL.revokeObjectURL(u), 1000); } };

/* ------------------------------- a ticket's file goes with its ticket ------------------------------- */
const pending = new Set(); // files written here whose ticket is not in the database yet
let known = ticketIds();
store.subscribe(() => {
  const now = ticketIds();
  for (const id of known) if (!now.has(id) && !pending.has(id)) { dropFile(id); forget(id); }
  known = now;
});
// Once a visit: a file whose ticket is in no booking (left by a tab closed half way, or a sync while Tourbook was shut)
// is removed, unless it is under a minute old (another tab may be adding it).
async function sweep() {
  try {
    const keys = await kv('readonly', s => s.getAllKeys());
    const ids = ticketIds();
    for (const k of keys || []) {
      const id = String(k).startsWith(PREFIX) ? String(k).slice(PREFIX.length) : null;
      if (id === null || ids.has(id) || pending.has(id)) continue;
      const v = await kvGet(k);
      if (!v || !(Date.now() - (Number(v.at) || 0) < 60000)) await kv('readwrite', s => s.delete(k));
    }
  } catch { /* no IndexedDB here: nothing kept */ }
}
setTimeout(sweep, 4000);

/* ------------------------------- adding ------------------------------- */
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
const isImage = f => /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || '');
const decode = async file => {
  if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(file); } catch { /* try an <img> */ } }
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
};
const toBlob = (c, q) => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('no picture'))), 'image/jpeg', q));
// A picture made smaller: at most 1600 px on its long side, a JPEG of at most 450 KB (smaller still when it has to be).
async function shrink(file) {
  const pic = await decode(file);
  const w0 = pic.width || pic.naturalWidth, h0 = pic.height || pic.naturalHeight;
  if (!(w0 > 0 && h0 > 0)) throw new Error('empty picture');
  let scale = Math.min(1, LIMITS.side / Math.max(w0, h0));
  try {
    for (let round = 0; round < 6; round++, scale *= 0.75) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * scale)); c.height = Math.max(1, Math.round(h0 * scale));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // a see-through PNG on white, not black
      g.drawImage(pic, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.72, 0.6]) { const b = await toBlob(c, q); if (b.size <= LIMITS.image) return b; }
    }
  } finally { if (pic.close) pic.close(); }
  throw new Error('too big');
}
const cleanName = (f, pdf, noun = 'ticket') => String(f.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80) || (pdf ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)}.pdf` : 'Photo');

// One file onto a booking. Resolves the stored ticket, null (refused: said), or 'stop' (nothing more fits: said).
async function addOne(bookingId, file) {
  const b = store.byId('bookings', bookingId);
  if (!b) return 'stop';
  if (ticketsOf(b).length >= LIMITS.perGig) { say(`A gig holds up to ${LIMITS.perGig} tickets. Delete one to add another.`); return 'stop'; }
  const all = allTickets();
  if (all.length >= LIMITS.all) { say(`Tourbook keeps up to ${LIMITS.all} tickets in all. Delete the tickets of gigs you’ve been to, to add more.`); return 'stop'; }
  const got = await prepareFile(file, 'ticket');
  if (!got) return null;
  const used = all.reduce((n, t) => n + (Number(t.size) || 0), 0);
  if (used + got.blob.size > LIMITS.bytes) { say(`Tickets can take up to 15 MB in all, and this one would go over. Delete the tickets of gigs you’ve been to, to make room.`); return 'stop'; }
  const rec = { id: uid(), name: got.name, type: got.type, size: got.blob.size, at: Date.now() };
  return (await storeFile(rec, got.blob, () => store.update(d => {
    const x = d.bookings.find(r => r.id === bookingId);
    if (!x) return;
    x.tickets = [...ticketsOf(x), rec]; x.updatedAt = Date.now();
  }))) ? rec : 'stop';
}
// A picked file made ready to keep: { blob, name, type } (a picture made smaller, a PDF as it is), or null (refused: said).
// noun: what it is to the person ('ticket', 'receipt', 'photo', 'file').
export async function prepareFile(file, noun = 'file') {
  const ticket = noun === 'ticket', pdf = isPdf(file);
  if (!pdf && !isImage(file)) { say(`“${cleanName(file)}” isn’t a picture or a PDF. ${ticket ? 'Add a photo of the ticket, or the e-ticket’s PDF.' : 'Add a photo or a PDF.'}`); return null; }
  let blob;
  if (pdf) {
    if (file.size > LIMITS.pdf) { say(`That PDF is over 3 MB (${mb(file.size)}). Save a smaller copy${ticket ? ' of the ticket' : ''}, or take a photo of it.`); return null; }
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...head) !== '%PDF-') { say(`“${cleanName(file, true, noun)}” isn’t a picture or a PDF Tourbook can open.`); return null; }
    blob = file;
  } else {
    try { blob = await shrink(file); } catch { say(`That picture couldn’t be opened. Try a JPEG or PNG${ticket ? ', or the e-ticket’s PDF' : ''}.`); return null; }
  }
  return { blob, name: cleanName(file, pdf, noun), type: pdf ? 'application/pdf' : 'image/jpeg' };
}
// The bytes into IndexedDB, then the record through write() (false or null when refused). Resolves whether both are kept;
// neither is when one could not be.
export async function storeFile(rec, blob, write) {
  pending.add(rec.id);
  try {
    try { await putTicket(rec.id, { type: rec.type, bytes: await blob.arrayBuffer() }); }
    catch { say(`${rec.of ? 'Files' : 'Tickets'} are kept in this browser’s storage, which can’t be used here (a private window, or storage full).`); return false; }
    const done = write();
    if (done === false || done === null || !ticketIds().has(rec.id)) { await dropFile(rec.id); return false; }
    return true;
  } finally { pending.delete(rec.id); }
}
export const dropStored = id => { forget(id); return dropFile(id); };
// Files picked for a booking (a photo, or files: pictures and PDFs), one by one, until one does not fit. Resolves how
// many came in.
export async function addTickets(bookingId, files) {
  const list = [...(files || [])];
  if (!list.length || !store.canChange({ form: false })) return 0;
  let added = 0;
  for (const f of list) {
    const r = await addOne(bookingId, f);
    if (r === 'stop') break;
    if (r) added++;
  }
  if (added) say(added === 1 ? 'Ticket added' : `${added} tickets added`);
  return added;
}

/* ------------------------------- deleting ------------------------------- */
// A ticket off its booking, with a tombstone so it stays deleted on every device (its file goes with it: above).
export function deleteTicket(bookingId, ticketId, { ask = true } = {}) {
  const b = store.byId('bookings', bookingId);
  const t = ticketsOf(b).find(x => x.id === ticketId);
  if (!t) return false;
  if (ask && !confirm(`Delete the ticket “${t.name}”? It goes from this gig and from your backups and Google Drive from now on. This can’t be undone.`)) return false;
  const done = store.update(d => {
    const x = d.bookings.find(r => r.id === bookingId);
    if (!x) return;
    const now = Date.now();
    x.tickets = ticketsOf(x).filter(r => r.id !== ticketId); x.updatedAt = now;
    d.deleted[ticketId] = now;
  });
  if (done === false) return false;
  say('Ticket deleted');
  return true;
}
