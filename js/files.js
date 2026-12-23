// Pictures and PDFs kept with a record: a booking's files, a cost's receipt, a session's photos, a piece of gear's photos.
// Each is a record of its own in db.files: { id, of: 'booking' | 'receipt' | 'recall' | 'gear', ownerId, name, type, size, at }
// so two devices merge them like any record, and a deleted one leaves a tombstone. The bytes travel exactly as the Audiophile's
// tickets do (js/tickets.js: IndexedDB under ticket:<id>, ticketFiles in a backup file, one file each in Google Drive):
// ticketIds() counts these too, so nothing else has to know about them. A file goes with its owner (js/store.js remove).
import * as store from './store.js';
import { h, uid, toast, announce } from './util.js';
import { prepareFile, storeFile, ticketUrl } from './tickets.js';
import { openTicket } from './ticket-view.js';

export const FILE_LIMITS = { perOwner: 8, all: 150, bytes: 40 * 1024 * 1024 };
const OFS = ['booking', 'receipt', 'recall', 'gear'];
const say = msg => { toast(msg); announce(msg); };
export const filesOf = (of, ownerId) => store.db.files.filter(f => f.of === of && f.ownerId === ownerId).sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));

// Files picked for a record, one by one, until one does not fit (said). Resolves the stored records.
export async function addFiles(of, ownerId, files, { noun = 'file' } = {}) {
  const done = [];
  if (!OFS.includes(of) || !ownerId || !store.canChange({ form: false })) return done;
  for (const file of [...(files || [])]) {
    if (filesOf(of, ownerId).length >= FILE_LIMITS.perOwner) { say(`That’s ${FILE_LIMITS.perOwner} files, as many as fit here. Delete one to add another.`); break; }
    if (store.db.files.length >= FILE_LIMITS.all) { say(`Tourbook keeps up to ${FILE_LIMITS.all} files in all. Delete some you no longer need, to add more.`); break; }
    const got = await prepareFile(file, noun);
    if (!got) continue;
    const used = store.db.files.reduce((n, f) => n + (Number(f.size) || 0), 0);
    if (used + got.blob.size > FILE_LIMITS.bytes) { say('Files can take up to 40 MB in all, and this one would go over. Delete some you no longer need, to make room.'); break; }
    const rec = { id: uid(), of, ownerId, name: got.name, type: got.type, size: got.blob.size, at: Date.now() };
    const stored = await storeFile(rec, got.blob, () => store.upsert('files', rec));
    if (!stored) break;
    done.push(rec);
  }
  if (done.length) say(done.length === 1 ? `Added “${done[0].name}”` : `${done.length} files added`);
  return done;
}
export function deleteFile(id, { ask = true } = {}) {
  const f = store.byId('files', id); if (!f) return false;
  if (ask && !confirm(`Delete “${f.name}”? It goes from your backups and Google Drive from now on. ${store.KEPT}`)) return false;
  if (store.remove('files', id) === false) return false;
  say('File deleted'); // its bytes stay while it is in Recently deleted (js/tickets.js)
  return true;
}
export const fileUrl = id => ticketUrl(id);
// "PDF · 1.2 MB · Added 22 Dec 2026", from what the record holds.
const sizeText = n => (n >= 1024 * 1024 ? `${Math.round((n / (1024 * 1024)) * 10) / 10} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
function aboutFile(f) {
  const n = Number(f.size), at = Number(f.at) > 0 ? new Date(Number(f.at)) : null;
  return [f.type === 'application/pdf' ? 'PDF' : 'Picture', n > 0 && sizeText(n), at && !isNaN(at) && `Added ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ');
}
export function openFile(f) {
  const cur = store.byId('files', f.id) || f;
  // The new name, or null when it is not stored (read-only: the licence's sheet says so; or the file is gone: said).
  const rename = name => {
    if (!store.canChange({ form: false })) return null;
    if (!store.byId('files', f.id)) { say('That file has been deleted.'); return null; }
    const done = store.patch('files', f.id, { name });
    if (done) say('File renamed');
    return done ? done.name : null;
  };
  return openTicket(cur, { title: 'File', about: aboutFile(cur), rename });
}
// The files of a record with Take a photo and Add a file: one row of thumbnails, two quiet buttons. pdf: false for photos
// only; key: a short id for the buttons (#<key>-photo-btn, #<key>-file-btn); empty: the line shown while there are none.
export function fileStrip(of, ownerId, { key, noun = 'file', pdf = true, empty = '', label = 'Files' } = {}) {
  const list = filesOf(of, ownerId), k = key || `fl-${of}`;
  const busy = h('p', { class: 'small muted fl-busy', 'aria-live': 'polite' });
  const pick = async input => { const picked = [...(input.files || [])]; input.value = ''; if (!picked.length) return; busy.textContent = 'Adding…'; try { await addFiles(of, ownerId, picked, { noun }); } finally { busy.textContent = ''; } };
  const photo = h('input', { type: 'file', id: k + '-photo', accept: 'image/*', capture: 'environment', hidden: true, tabindex: '-1', onchange: e => pick(e.target) });
  const file = h('input', { type: 'file', id: k + '-file', accept: pdf ? 'image/*,application/pdf,.pdf' : 'image/*', multiple: true, hidden: true, tabindex: '-1', onchange: e => pick(e.target) });
  const one = f => {
    const isPdf = f.type === 'application/pdf';
    const pic = isPdf ? h('span', { class: 'tk-pdf', 'aria-hidden': 'true' }, '📄', h('span', null, 'PDF')) : h('img', { class: 'tk-img', alt: '' });
    if (!isPdf) fileUrl(f.id).then(url => { if (url) pic.src = url; else pic.replaceWith(h('span', { class: 'tk-missing small muted' }, 'Not on this device yet')); }, () => {});
    return h('li', { class: 'tk-item' },
      h('button', { type: 'button', class: 'tk-thumb fl-thumb', 'data-id': f.id, 'data-fk': 'fl-' + f.id, 'aria-label': `Open ${f.name}`, onclick: () => openFile(f) }, pic, h('span', { class: 'tk-name' }, f.name)),
      h('button', { type: 'button', class: 'icon-btn tk-del fl-del', 'data-id': f.id, 'aria-label': `Delete ${f.name}`, title: 'Delete', onclick: () => deleteFile(f.id) }, '🗑'));
  };
  return h('div', { class: 'fl-box' },
    list.length ? h('ul', { class: 'tk-list fl-list', 'aria-label': label }, list.map(one)) : empty && h('p', { class: 'muted small' }, empty),
    list.length < FILE_LIMITS.perOwner && h('div', { class: 'actions fl-actions' },
      h('button', { type: 'button', class: 'btn ghost small', id: k + '-photo-btn', onclick: () => photo.click() }, '📷 Take a photo'),
      h('button', { type: 'button', class: 'btn ghost small', id: k + '-file-btn', onclick: () => file.click() }, pdf ? '🖼️ Add a file' : '🖼️ Add a picture')),
    photo, file, busy);
}
