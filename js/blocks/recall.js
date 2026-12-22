// Session recall (docs/layout.md; docs/developers.md, The thirty, 25): what each source went through on a studio session,
// so the same sound can be set up again. db.recalls { id, bookingId, songId, source, mic, pre, chain, settings, notes };
// a source's photos are files with of 'recall' (js/files.js). Deleting the session or the source takes them with it.
import { h, sheet, toast, uid } from '../util.js';
import { db, byId, upsert, patch, remove, update, subscribe } from '../store.js';
import { openForm } from '../form.js';
import { sheetTutorial } from '../tour.js';
import { moreButton } from '../more-menu.js';
import { venueOf } from '../model.js';
import { plural, docHead, docFoot, printDoc } from '../show-common.js';
import { filesOf, addFiles, fileStrip, fileUrl } from '../files.js';
import { dateText } from '../money-doc.js';
import { redrawIn } from './budget.js';
import { foldFields } from './travel.js';

const FEW = 8, TEXTS = ['source', 'mic', 'pre', 'settings', 'chain', 'notes'];
const SOURCES = ['Vocal', 'Backing vocal', 'Kick', 'Snare', 'Hi-hat', 'Toms', 'Overheads', 'Room', 'Bass DI', 'Bass amp', 'Electric guitar', 'Acoustic guitar', 'Piano', 'Keys', 'Strings', 'Brass'];
const str = v => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const line = v => v.replace(/\s*\n+\s*/g, ', ');
const made = r => Number(r.createdAt) || 0;
// A session's sources as text, whatever is stored, in the order they were noted.
const sourcesOf = id => db.recalls.filter(r => r.bookingId === id).sort((a, z) => made(a) - made(z))
  .map(r => ({ id: r.id, songId: str(r.songId), ...Object.fromEntries(TEXTS.map(k => [k, str(r[k])])) }));
const songTitle = id => { const s = id && byId('songs', id); return s ? str(s.title) || 'Untitled' : ''; };
const nameOf = r => r.source || 'Source';
const saysOf = r => [r.mic, r.pre, line(r.settings)].filter(Boolean).join(' · ');
const photosOf = r => filesOf('recall', r.id);
const all = new Set(); // the sessions whose long list is shown whole

/* ------------------------------- one source ------------------------------- */
// A new source's photos: picked now, kept once it is saved. An edited one's are kept as they are added.
function photoField(files) {
  const input = h('input', { type: 'file', id: 'rc-new-file', accept: 'image/*', multiple: true, hidden: true, tabindex: '-1' });
  const said = h('span', { class: 'small muted cr-new-name', id: 'rc-new-said', 'aria-live': 'polite' }, 'The knobs, the mic position');
  input.addEventListener('change', () => { files.push(...input.files); input.value = ''; if (files.length) said.textContent = plural(files.length, 'photo'); });
  return h('div', { class: 'actions cr-new' }, h('button', { type: 'button', class: 'btn ghost small', id: 'rc-new-btn', 'aria-describedby': 'rc-new-said', onclick: () => input.click() }, '📷 Add a photo'), said, input);
}
function liveStrip(id, form) {
  const box = h('div'), draw = () => box.replaceChildren(fileStrip('recall', id, { key: 'rc', noun: 'photo', pdf: false, label: 'Photos' }));
  draw();
  const off = subscribe(() => (form.isConnected ? redrawIn(box, draw) : off()));
  return box;
}
function songOptions(b, now) {
  const ids = [...(Array.isArray(b.songIds) ? b.songIds : []), ...(b.actId ? db.songs.filter(s => s.actId === b.actId).map(s => s.id) : []), now];
  return [...new Set(ids)].filter(songTitle).map(id => [id, songTitle(id)]);
}
const used = k => [...new Set(db.recalls.map(r => str(r[k])).filter(Boolean))].sort((a, z) => a.localeCompare(z));

function editSource(b, r) {
  const songs = songOptions(b, r ? r.songId : ''), picked = [];
  openForm({
    title: r ? 'Edit source' : 'Add a source', saveLabel: r ? 'Save' : 'Add',
    values: r || Object.fromEntries(['songId', ...TEXTS].map(k => [k, ''])),
    fields: [
      { key: 'source', label: 'Source', required: true, placeholder: 'e.g. Vocal, Kick', list: [...new Set([...SOURCES, ...used('source')])] },
      { key: 'mic', label: 'Microphone', placeholder: 'e.g. U87', list: [...new Set([...db.gear.filter(g => g.category === 'Microphones').map(g => str(g.name)).filter(Boolean), ...used('mic')])] },
      { key: 'pre', label: 'Preamp', placeholder: 'e.g. 1073', list: used('pre') },
      { key: 'settings', label: 'Settings', type: 'textarea', rows: 2, placeholder: 'e.g. +35 dB, high-pass at 80' },
      { key: 'chain', label: 'After the preamp', placeholder: 'e.g. EQ, then an 1176' },
      songs.length > 0 && { key: 'songId', label: 'Song', type: 'select', options: [['', 'The whole session'], ...songs] },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 2, placeholder: 'Mic position, tuning, who played' },
    ].filter(Boolean),
    onReady: form => {
      form.querySelector('.form-actions').before(h('div', { class: 'field wide' }, h('span', { class: 'cr-label' }, 'Photos'), r ? liveStrip(r.id, form) : photoField(picked)));
      foldFields(form, ['chain', songs.length && 'songId', 'notes'].filter(Boolean), songs.length ? 'Chain, song, notes' : 'Chain, notes', r ? [r.chain, songTitle(r.songId), r.notes && 'notes'] : []);
    },
    onSave: async v => {
      if (!byId('bookings', b.id) || (r && !byId('recalls', r.id))) return toast('It was deleted meanwhile, so this was not saved.');
      const next = { songId: str(v.songId), ...Object.fromEntries(TEXTS.map(k => [k, str(v[k])])) };
      const kept = r ? patch('recalls', r.id, next) : upsert('recalls', { bookingId: b.id, ...next });
      if (!kept) return;
      toast(r ? 'Source saved' : `${next.source} noted`);
      if (picked.length) await addFiles('recall', kept.id, picked, { noun: 'photo' });
    },
    confirmDelete: () => { const n = photosOf(r).length; return `Delete ${nameOf(r)}${n ? ` and its ${n === 1 ? 'photo' : `${n} photos`}` : ''}? This can’t be undone.`; },
    onDelete: r ? () => { if (remove('recalls', r.id)) toast(`${nameOf(r)} deleted`); } : null,
  });
}

/* ------------------------------- copy from another session ------------------------------- */
const whose = b => str(b.actId) || str(b.client).toLowerCase();
const others = b => db.bookings.filter(x => x.id !== b.id && x.kind === 'session' && whose(x) === whose(b) && db.recalls.some(r => r.bookingId === x.id))
  .sort((a, z) => String(z.date || '').localeCompare(String(a.date || '')));
const same = (a, z) => TEXTS.every(k => a[k] === z[k]);

function copyHere(b, from) {
  const here = sourcesOf(b.id), on = Array.isArray(b.songIds) ? b.songIds : [];
  const fresh = sourcesOf(from.id).filter(r => !here.some(x => same(x, r)));
  if (!fresh.length) { toast('Those sources are already here.'); return true; }
  const now = Date.now(); // a millisecond apart, so they stay in their order on every device
  const done = update(d => fresh.forEach((r, i) => d.recalls.push({ ...r, id: uid(), bookingId: b.id, songId: on.includes(r.songId) ? r.songId : '', createdAt: now + i, updatedAt: now })));
  if (done) toast(`${plural(fresh.length, 'source')} copied`);
  return done;
}
function openCopy(id) {
  const box = h('div', { class: 'stack' });
  let whole = false, off = () => {}, close = () => {};
  const draw = () => {
    const b = byId('bookings', id); if (!b) return close();
    const list = others(b);
    box.replaceChildren(...[
      h('p', { class: 'muted small' }, list.length ? 'Tap a session to copy its sources here. Photos stay where they were taken.' : 'No other session has sources noted now.'),
      list.length > 0 && h('div', null, (whole ? list : list.slice(0, 5)).map(x => {
        const s = sourcesOf(x.id), where = str(venueOf(x).name);
        return h('button', { type: 'button', class: 'rc-row rc-from', 'data-fk': 'rc-from-' + x.id, onclick: () => { if (copyHere(byId('bookings', id) || b, x)) close(); } },
          h('span', { class: 'rc-text' }, h('strong', null, [dateText(x.date) || 'No date', str(x.title) || where].filter(Boolean).join(' · ')), h('span', { class: 'small muted rc-says' }, `${plural(s.length, 'source')}: ${s.map(nameOf).join(', ')}`)));
      })),
      !whole && list.length > 5 && h('button', { type: 'button', class: 'btn ghost small', id: 'rc-from-all', onclick: () => { whole = true; redrawIn(box, draw); } }, `Show all (${list.length})`),
    ].filter(Boolean));
  };
  draw();
  ({ close } = sheet('Copy from another session', box, { onClose: () => off() }));
  off = subscribe(() => redrawIn(box, draw));
}

/* ------------------------------- the recall sheet ------------------------------- */
const COLS = [['source', 'Source'], ['mic', 'Mic'], ['pre', 'Preamp'], ['settings', 'Settings'], ['chain', 'Chain'], ['song', 'Song'], ['notes', 'Notes']];
async function printRecall(id) {
  const b = byId('bookings', id); if (!b) return;
  const list = sourcesOf(id).map(r => ({ ...r, song: songTitle(r.songId) })), cols = COLS.filter(([k]) => k === 'source' || list.some(r => r[k])), pics = [];
  for (const r of list) for (const f of photosOf(r)) {
    const url = await fileUrl(f.id).catch(() => null); if (!url) continue;
    const img = h('img', { src: url, alt: `${nameOf(r)}: ${f.name}` });
    try { await img.decode(); pics.push(h('figure', null, img, h('figcaption', null, nameOf(r)))); } catch { /* a picture this browser cannot draw */ }
  }
  printDoc(h('div', { class: 'cs-doc' }, docHead(b, 'RECALL SHEET'),
    h('table', null, h('thead', null, h('tr', null, cols.map(([, label]) => h('th', { scope: 'col' }, label)))),
      h('tbody', null, list.map(r => h('tr', null, cols.map(([k]) => h('td', { class: 'cs-pre' }, k === 'source' ? h('b', null, nameOf(r)) : r[k])))))),
    pics.length > 0 && h('div', { class: 'rc-pics' }, pics), docFoot()),
  '#print-root tr{break-inside:avoid}#print-root .rc-pics{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}#print-root .rc-pics figure{margin:0;break-inside:avoid}#print-root .rc-pics img{display:block;max-width:100%;max-height:90mm}#print-root .rc-pics figcaption{font-size:12px;color:#444;margin-top:3px}');
}

/* ------------------------------- the box ------------------------------- */
function row(b, r) {
  const says = saysOf(r), song = songTitle(r.songId), n = photosOf(r).length;
  return h('button', { type: 'button', class: 'rc-row', 'data-fk': 'rc-' + r.id, onclick: () => editSource(b, r) },
    h('span', { class: 'rc-text' }, h('span', null, h('strong', null, nameOf(r)), song && h('span', { class: 'small muted' }, ` · ${song}`)), says && h('span', { class: 'small muted rc-says' }, says)),
    n > 0 && h('span', { class: 'small muted' }, h('span', { 'aria-hidden': 'true' }, `📷 ${n}`), h('span', { class: 'sr-only' }, plural(n, 'photo'))));
}

export default {
  id: 'recall', title: 'Session recall', icon: '🎚️', order: 37, kinds: ['session'],
  summary(b) { const n = sourcesOf(b.id).length; return n ? `${plural(n, 'source')} noted` : 'Nothing noted yet'; },
  render(b) {
    const list = sourcesOf(b.id), whole = all.has(b.id) || list.length <= FEW + 1, rest = h('div', null), now = () => byId('bookings', b.id) || b;
    const more = moreButton([
      { ico: '⧉', label: 'Copy from another session', sub: 'The sources you noted last time', id: 'rc-copy', show: others(b).length > 0, onclick: () => openCopy(b.id) },
      { ico: '🖨️', label: 'Print recall sheet', sub: 'Every source and its photos', id: 'rc-print', show: list.length > 0, onclick: () => printRecall(b.id) },
    ], { name: 'More recall tools', fk: 'rc-more' });
    if (more) more.classList.add('small');
    if (!whole) rest.append(h('button', { type: 'button', class: 'btn ghost small', id: 'rc-all', onclick: () => {
      all.add(b.id);
      const added = list.slice(FEW).map(r => row(b, r)); rest.replaceChildren(...added); added[0].focus({ preventScroll: true });
    } }, `Show all (${list.length})`));
    return h('div', { class: 'stack rc-box' },
      list.length ? h('div', null, (whole ? list : list.slice(0, FEW)).map(r => row(b, r)), rest)
        : h('p', { class: 'muted small' }, 'Note each source’s mic, preamp and settings, to get the same sound again.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', id: 'rc-add', 'data-fk': 'rc-add', onclick: () => editSource(now(), null) }, '+ Source'), more));
  },
  tutorial: b => [
    { title: 'Session recall', text: 'What each source went through: its mic, preamp and settings. Tap one to change it or add photos.', target: ['#blk-recall .rc-row', '#rc-add', '#blk-recall'] },
    (sourcesOf(b.id).length > 0 || others(b).length > 0) && { title: 'Copy or print', text: 'Under More: bring the sources over from another session with the same act, or print this one’s.', target: ['#blk-recall .more-btn', '#blk-recall'] },
  ].filter(Boolean),
};

const STEPS = [
  { title: 'The source', text: 'What you recorded, its mic and preamp, and the settings as you would read them off the desk.', target: ['[data-key=source]'] },
  { title: 'Photos', text: 'A photo of the knobs or the mic position is often the quickest note.', target: ['#rc-new-btn', '#rc-photo-btn', '.fl-box'] },
  { title: 'More details', text: 'What came after the preamp, the song it was for, and anything else.', target: ['.tv-fold > summary'] },
];
sheetTutorial('Add a source', STEPS); sheetTutorial('Edit source', STEPS);
sheetTutorial('Copy from another session', [{ title: 'Start from last time', text: 'Sessions with the same act, the newest first. Tap one to copy its sources here; any already here are left out.', target: ['.rc-from', '.sheet-body'] }]);
