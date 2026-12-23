// Import contacts (docs/layout.md; docs/developers.md, The thirty: 28): people from a contacts file (.vcf), a spreadsheet
// (.csv) or, where the browser has it, the phone's own list, from People's ⋯ More. The file is read here and sent nowhere.
// One sheet, a step at a time: choose → the columns, only when a spreadsheet's can't be told → a list with ticks. New ones
// start ticked; someone already here (the same email, phone or name) is folded, unticked, and a tick only fills in what is
// blank. One store.update, and Undo.
import * as store from './store.js';
import { h, sheet, toast, announce, uid } from './util.js';
import { PEOPLE_GROUPS } from './model.js';
import { haptic } from './a11y.js';
import { sheetTutorial } from './tour.js';

export const MOST = 500;
const TITLE = 'Import contacts', SHORT = 8, FIND = 12, MOST_READ = 5000, MOST_BYTES = 80e6;
const str = v => (typeof v === 'string' ? v : v == null ? '' : String(v));
const flat = v => str(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim(); // one line, without a phone's hidden marks
const plural = (n, one = 'person', many = 'people') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const isMail = s => /^[^\s@]+@[^\s@]+$/.test(s);
const isTel = s => /^[+(\d][\d\s().\/+\-–]*(?:(?:x|ext\.?|#)\s*\d+)?$/i.test(s) && s.replace(/\D/g, '').length >= 7 && !/^\d{4}-\d\d-\d\d|^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/.test(s); // never a date
const once = list => [...new Map(list.filter(Boolean).map(x => [x.toLowerCase(), x])).values()];

// One contact, whatever it came from: { name, phone, email, company, role, instrument, notes, tels, mails } (every number and
// address, for finding who is here already; the ones after the first go into the notes). Null when there is nobody in it.
function tidy(c) {
  const mails = once((c.emails || []).map(x => flat(x).replace(/^mailto:/i, '')).filter(isMail)).map(x => x.slice(0, 200));
  const tels = once((c.phones || []).map(x => flat(x).replace(/^tel:/i, '')).filter(x => x.replace(/\D/g, '').length >= 3 && !/\de\+\d/i.test(x))).map(x => x.slice(0, 40)); // 4.47E+11: a number a spreadsheet has spoiled
  const company = flat(c.company).slice(0, 120), name = flat(c.name).slice(0, 120) || company || mails[0] || tels[0] || '';
  if (!name) return null;
  const role = flat(c.role).slice(0, 80);
  let notes = str(c.notes).replace(/\r\n?/g, '\n').trim(), instrument = flat(c.instrument).slice(0, 120);
  const own = !instrument && notes.match(/^Instruments: (.+?)(?:\. (Acts: .*))?$/); // Tourbook's own contact cards say it this way
  if (own) { instrument = own[1]; notes = own[2] || ''; }
  const rest = [tels.length > 1 && `Other phone: ${tels.slice(1).join(', ')}`, mails.length > 1 && `Other email: ${mails.slice(1).join(', ')}`];
  return { name, phone: tels[0] || '', email: mails[0] || '', company: company === name ? '' : company, role, instrument, notes: [notes.slice(0, 2000), ...rest].filter(Boolean).join('\n'), tels, mails };
}

/* ------------------------------- a contacts file (vCard 2.1, 3 and 4) ------------------------------- */
const utf8 = bytes => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); } };
function unquote(v, charset) {
  const out = [];
  for (let i = 0; i < v.length; i++) {
    const hex = v[i] === '=' && /^[0-9a-f]{2}$/i.test(v.slice(i + 1, i + 3));
    if (hex) { out.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; } else for (const b of new TextEncoder().encode(v[i])) out.push(b);
  }
  const bytes = Uint8Array.from(out);
  try { if (charset && !/^utf-?8$/i.test(charset)) return new TextDecoder(charset).decode(bytes); } catch { /* a character set nobody knows: read as UTF-8 */ }
  return utf8(bytes);
}
const plain = s => s.replace(/\\(n|[^n])/gi, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
const parts = v => v.replace(/\\[\\;]/g, x => (x === '\\;' ? '\u0001' : x)).split(';').map(x => plain(x.replace(/\u0001/g, ';')).trim()); // "Moss;Jo;;;"
// The file's lines with folded ones and quoted-printable's soft breaks joined; a picture's are left out.
function unfold(text) {
  const out = []; let soft = false, old = false;
  for (const l of text.split(/\r\n|\r|\n/)) {
    const mark = /^(BEGIN|END):VCARD/i.test(l), at = out.length - 1;
    if (soft && !mark) { out[at] = out[at].slice(0, -1) + l; soft = l.endsWith('='); continue; }
    soft = false;
    if (/^[ \t]/.test(l) && at >= 0) { if (l.trim() && !/^(?:[\w-]+\.)?(PHOTO|LOGO|SOUND|KEY)\b/i.test(out[at])) out[at] += old ? l : l.slice(1); continue; } // 2.1 folds at a space and keeps it
    if (/^VERSION:/i.test(l)) old = /2\.1/.test(l);
    out.push(l); soft = /^[^:]*QUOTED-PRINTABLE/i.test(l) && l.endsWith('=');
  }
  return out;
}
export function readVcf(text) {
  const list = []; let c = null, inner = 0;
  const done = () => { if (c && !c.group) { const t = tidy({ ...c, name: c.fn && !(isMail(c.fn) && c.n) ? c.fn : c.n || c.fn, phones: c.tel.sort((a, b) => a[0] - b[0]).map(x => x[1]), emails: c.mail.sort((a, b) => a[0] - b[0]).map(x => x[1]) }); if (t) list.push(t); } c = null; };
  for (const line of unfold(text)) {
    if (list.length >= MOST_READ) break;
    if (/^BEGIN:VCARD/i.test(line)) { if (inner === 1) { inner = 2; continue; } done(); c = { tel: [], mail: [] }; continue; }
    if (/^END:VCARD/i.test(line)) { if (inner === 2) { inner = 0; continue; } done(); inner = 0; continue; }
    if (!c || inner === 2) continue; // between cards, or a card inside this one (2.1's AGENT)
    const m = line.match(/^((?:[^:"]|"[^"]*")+):(.*)$/s); if (!m) continue;
    const [prop, ...ps] = m[1].match(/(?:[^;"]|"[^"]*")+/g) || [], key = str(prop).replace(/^.*\./, '').trim().toUpperCase(), p = ps.join(';').toUpperCase();
    if (/BASE64|ENCODING=B\b/.test(p)) continue;
    const v = /QUOTED-PRINTABLE/.test(p) ? unquote(m[2], (p.match(/CHARSET="?([\w-]+)/) || [])[1]) : m[2], pref = /\bPREF\b/.test(p);
    if (key === 'AGENT') inner = v.trim() ? 0 : 1;
    else if (key === 'FN') c.fn ||= plain(v).trim();
    else if (key === 'N') { const n = parts(v); c.n ||= [n[1], n[2], n[0], n[4]].filter(Boolean).join(' '); }
    else if (key === 'ORG') c.company ||= parts(v).find(Boolean);
    else if (key === 'TITLE') c.role = plain(v);
    else if (key === 'ROLE') c.role ||= plain(v);
    else if (key === 'NOTE') c.notes = [c.notes, plain(v).trim()].filter(Boolean).join('\n');
    else if (key === 'TEL') { if (!/FAX|PAGER/.test(p)) c.tel.push([(/CELL|MOBILE|IPHONE/.test(p) ? 0 : 2) + (pref ? 0 : 1), plain(v).replace(/;ext=/i, ' x').replace(/;.*$/, '')]); }
    else if (key === 'EMAIL') c.mail.push([pref ? 0 : 1, plain(v)]);
    else if (/^(X-ADDRESSBOOKSERVER-)?KIND$/.test(key)) c.group = /^group$/i.test(v.trim()); // a phone's own list of people, not a person
  }
  done();
  return list;
}

/* ------------------------------- a spreadsheet (.csv) ------------------------------- */
export function csvRows(text) {
  const sep = text.match(/^sep=(.)\r?\n/i); if (sep) text = text.slice(sep[0].length); // Excel's own first line
  const first = text.split(/[\r\n]/).find(l => l.trim()) || '', bare = first.replace(/"[^"]*"/g, '');
  const by = sep ? sep[1] : [',', ';', '\t'].map(d => [d, bare.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', quoted = false;
  const endRow = () => { row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = ''; };
  for (let i = 0; i < text.length && rows.length <= MOST_READ; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"' && !cell.trim()) { cell = ''; quoted = true; }
    else if (ch === by) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}
const words = s => flat(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
const HEAD = { // in the order they are looked for; Google's, Outlook's and Apple's own names, and what people type
  name: [/^(full|display|contact|person|artist)? ?name$/, /^(contact|person|who)$/],
  first: [/^(first|given|fore) ?name$/, /^first$/], middle: [/^(middle|additional) name$/], last: [/^(last|family|sur) ?name$/, /^last$/],
  company: [/^(company|business|agency)( name)?$/, /^organi[sz]ation( 1)?( name)?$/, /^(label|venue|studio)$/],
  role: [/^(job title|role)$/, /^organi[sz]ation( 1)? title$/, /^(position|job|occupation|profession)$/, /^title$/], instrument: [/^instruments?$/], notes: [/^(notes?|comments?)$/],
};
const SIDE = /\b(type|label|display|fax|pager|telex|callback|opt)\b/;
// What a table's columns hold: { map, rows (without the headings), heads, sure }, or null when nobody can be in it. Not
// sure: no column of names, or a phone or email that only its look gives away; then the person picks.
export function readTable(all) {
  if (!all.length) return null;
  const heads = all[0].map(words), wide = Math.max(...all.slice(0, 50).map(r => r.length)), find = tests => { for (const t of tests) { const i = heads.findIndex(x => t.test(x)); if (i >= 0) return i; } return -1; };
  const map = Object.fromEntries(Object.entries(HEAD).map(([k, tests]) => [k, find(tests)]));
  const cols = re => heads.flatMap((x, i) => (re.test(x) && !SIDE.test(x) ? [i] : []));
  map.emails = cols(/\be ?mail\b/);
  map.phones = cols(/\b(phone|telephone|tel|mobile|cell|cellphone)\b/).sort((a, b) => /mobile|cell/.test(heads[b]) - /mobile|cell/.test(heads[a]));
  map.kinds = Object.fromEntries(map.phones.map(i => [i, heads.findIndex(x => SIDE.test(x) && x.replace(SIDE, '').trim() === heads[i].replace(/ value$/, ''))])); // "Phone 1 - Label" beside "Phone 1 - Value"
  const known = map.name >= 0 || map.first >= 0 || map.last >= 0, any = known || map.emails.length || map.phones.length;
  const headed = any || !all[0].some(x => isMail(flat(x)) || isTel(flat(x))), rows = headed ? all.slice(1) : all, some = rows.slice(0, 50);
  const looks = is => Array.from({ length: wide }, (_, i) => i).filter(i => { const v = some.map(r => flat(r[i])).filter(Boolean); return v.length && v.filter(is).length * 2 > v.length; });
  let guess = false;
  if (!map.emails.length) map.emails = looks(isMail).slice(0, 1);
  if (!map.phones.length) { map.phones = looks(isTel).filter(i => !/\b(id|fax|date|birthday|zip|postcode|account)\b/.test(heads[i] || '') || !headed).slice(0, 1); guess = map.phones.length > 0; }
  if (!rows.length || !(any || map.emails.length || map.phones.length)) return null;
  if (!known) map.name = Array.from({ length: wide }, (_, i) => i).find(i => !map.emails.includes(i) && !map.phones.includes(i) && some.some(r => /\p{L}/u.test(flat(r[i])))) ?? -1;
  return { map, rows, heads: Array.from({ length: wide }, (_, i) => (headed && flat(all[0][i])) || `Column ${i + 1}`), sure: known && !guess };
}
export function fromTable({ map, rows }) {
  const at = (r, i) => (i >= 0 ? str(r[i]) : ''), many = (r, i) => at(r, i).split(' ::: '); // Google puts two numbers in one box this way
  const all = rows.map(r => {
    const phones = map.phones.map(i => { const kind = at(r, map.kinds?.[i] ?? -1); return /fax|pager/i.test(kind) ? null : [/mobile|cell/i.test(kind) ? 0 : 1, many(r, i)]; }).filter(Boolean).sort((a, b) => a[0] - b[0]).flatMap(x => x[1]);
    const role = at(r, map.role);
    return tidy({ name: at(r, map.name).trim() || [map.first, map.middle, map.last].map(i => at(r, i).trim()).filter(Boolean).join(' '), company: at(r, map.company), role: /^(mrs?|ms|miss|mx|dr)\.?$/i.test(role.trim()) ? '' : role,
      instrument: at(r, map.instrument), notes: at(r, map.notes), phones, emails: map.emails.flatMap(i => many(r, i)) });
  });
  return all.filter(Boolean);
}

/* ------------------------------- the file ------------------------------- */
const KIND = 'Try a .vcf from your contacts app, or a .csv from a spreadsheet.';
const sorry = m => { throw Object.assign(new Error(m), { kind: true }); };
// Resolves { list } (contacts) or { table } (a spreadsheet); rejects with a sentence to show (kind: true).
export async function readFile(file) {
  if (file.size > MOST_BYTES) sorry('That file is too big to read here. Export fewer contacts, or leave their photos out.');
  const bytes = new Uint8Array(await file.arrayBuffer()), sign = String.fromCharCode(...bytes.slice(0, 5));
  if (!bytes.length) sorry(`That file is empty. ${KIND}`);
  if (sign.startsWith('PK') && /\.(xlsx|xlsm|ods|numbers)$/i.test(file.name || '')) sorry('That’s a workbook. Save it as CSV first, then choose that file here.');
  const wide = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] && !bytes[1] && bytes.length > 3), text = (wide ? new TextDecoder('utf-16le').decode(bytes) : bytes[0] === 0xfe && bytes[1] === 0xff ? new TextDecoder('utf-16be').decode(bytes) : utf8(bytes)).replace(/^\ufeff/, '');
  if (/^BEGIN:VCARD/im.test(text)) { const list = readVcf(text); if (list.length) return { list }; }
  else if (!text.includes('\u0000') && !/^\s*[{<[]|^%PDF/.test(text)) { const table = readTable(csvRows(text)); if (table) return { table }; }
  return sorry(`No contacts in that file. ${KIND}`);
}

/* ------------------------------- who is here already ------------------------------- */
const nameKey = s => flat(s).normalize('NFC').toLowerCase();
function digits(s) {
  const t = str(s).replace(/\(0\)/, '').replace(/\s*(x|ext\.?|#)\s*\d+\s*$/i, ''), abroad = /^\s*(\+|00)/.test(t);
  return { d: t.replace(/\D/g, '').replace(/^0+/, ''), abroad };
}
// The same number with and without its country's code ("+44 7700 900123", "07700 900123"), or as typed.
export function samePhone(x, y) {
  const a = digits(x), b = digits(y);
  if (a.d.length < 5 || b.d.length < 5) return false;
  if (a.d === b.d) return true;
  const [long, short] = a.d.length > b.d.length ? [a, b] : [b, a];
  return short.d.length >= 8 && !short.abroad && long.d.length - short.d.length <= 3 && long.d.endsWith(short.d) && (long.abroad || (long.d.length === 11 && long.d[0] === '1'));
}
const put = (m, k, v) => { if (!k) return; if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); };
const tail = s => digits(s).d.slice(-5);
// Finds a person for a contact: the same email first, then phone, then name.
export function finder(people) {
  const mail = new Map(), tel = new Map(), name = new Map();
  for (const p of people) { put(mail, flat(p.email).toLowerCase(), p); put(tel, tail(p.phone), p); put(name, nameKey(p.name), p); }
  return c => c.mails.map(x => mail.get(x.toLowerCase())?.[0]).find(Boolean) || c.tels.map(x => (tel.get(tail(x)) || []).find(p => samePhone(p.phone, x))).find(Boolean) || name.get(nameKey(c.name))?.[0] || null;
}
const FILL = [['phone', 'phone'], ['email', 'email'], ['company', 'company'], ['role', 'role'], ['instrument', 'instruments'], ['notes', 'notes']];
export const gaps = (c, p) => FILL.filter(([k]) => c[k] && !flat(p[k])).map(([k]) => k);
// The same person twice in the file (one name, and an email or phone in common or none to tell them apart) is one.
export function joinTwins(list) {
  const seen = new Map(), out = [];
  for (const c of list) {
    const bare = x => !x.mails.length && !x.tels.length;
    const twin = (seen.get(nameKey(c.name)) || []).find(x => bare(x) || bare(c) || x.mails.some(m => c.mails.some(n => n.toLowerCase() === m.toLowerCase())) || x.tels.some(t => c.tels.some(u => samePhone(t, u))));
    if (!twin) { out.push(c); put(seen, nameKey(c.name), c); continue; }
    for (const k of gaps(c, twin)) twin[k] = c[k];
    twin.mails = once([...twin.mails, ...c.mails]); twin.tels = once([...twin.tels, ...c.tels]);
  }
  return out;
}

/* ------------------------------- saving, and Undo ------------------------------- */
function save(fresh, fills, group) {
  const now = Date.now(), pick = c => ({ name: c.name, group, role: c.role, instrument: c.instrument, company: c.company, phone: c.phone, email: c.email, rate: '', rateUnit: 'day', notes: c.notes });
  const made = fresh.map(c => ({ id: uid(), ...pick(c), createdAt: now, updatedAt: now })), filled = [];
  const done = store.update(d => {
    d.people.push(...made);
    for (const { c, id } of fills) {
      const p = d.people.find(x => x.id === id), keys = p ? gaps(c, p) : []; if (!keys.length) continue;
      const was = Object.fromEntries(keys.map(k => [k, p[k]]));
      for (const k of keys) p[k] = c[k];
      p.updatedAt = now; filled.push({ id, was, put: Object.fromEntries(keys.map(k => [k, c[k]])) });
    }
  });
  return done ? { ids: made.map(p => p.id), filled } : null;
}
function undo({ ids, filled }) {
  const d = store.db, used = new Set([...d.bookings.flatMap(b => b.people || []), ...d.acts.flatMap(a => a.members || []), ...d.gear.flatMap(g => [g.owner, g.paidBy]), ...(d.away || []).map(a => a.personId)]);
  const gone = new Set(ids.filter(id => store.byId('people', id))), now = Date.now();
  const done = store.update(x => {
    x.people = x.people.filter(p => !gone.has(p.id) || used.has(p.id));
    for (const id of gone) if (!used.has(id)) x.deleted[id] = now;
    for (const f of filled) { const p = x.people.find(q => q.id === f.id); if (!p) continue; for (const [k, v] of Object.entries(f.put)) if (p[k] === v) { if (f.was[k] === undefined) delete p[k]; else p[k] = f.was[k]; } p.updatedAt = now; }
  });
  if (!done) return;
  for (const id of gone) if (used.has(id)) store.remove('people', id, { keep: false }); // put on a booking or in an act since: taken off it as any delete does
  toast('Undone');
}
// A message with Undo, as Repeat's: ten seconds, longer while it is pointed at or focused.
function undoToast(text, fn) {
  document.querySelector('.rp-toast')?.remove();
  let timer = 0;
  const go = () => { clearTimeout(timer); el.remove(); }, wait = () => { clearTimeout(timer); timer = setTimeout(go, 10000); }, stay = () => clearTimeout(timer);
  const el = h('div', { class: 'toast rp-toast', onpointerenter: stay, onpointerleave: wait, onfocusin: stay, onfocusout: wait },
    h('span', null, text), h('button', { type: 'button', id: 'ci-undo', onclick: () => { go(); fn(); document.querySelector('.pp-page .more-btn')?.focus({ preventScroll: true }); } }, 'Undo'));
  document.body.append(el); announce(`${text}. Undo is at the end of the page.`); wait();
}

/* ------------------------------- the sheet ------------------------------- */
const phoneList = () => (navigator.contacts && typeof navigator.contacts.select === 'function' ? navigator.contacts : null);
export function openContactsImport() {
  const body = h('div', { class: 'stack ci' });
  let table = null, again = () => {};
  const off = store.subscribe(() => again()), { el, close } = sheet(TITLE, body, { onClose: () => off(), dismissOnBackdrop: false });
  const show = (...kids) => { again = () => {}; body.replaceChildren(...kids.filter(Boolean)); el.scrollTop = 0; body.scrollTop = 0; if (!el.contains(document.activeElement)) el.focus({ preventScroll: true }); };

  /* ---- choose ---- */
  function choose() {
    table = null;
    const wrong = h('p', { class: 'warn', id: 'ci-wrong', role: 'alert', hidden: true }), phone = phoneList();
    const say = m => { wrong.textContent = m; wrong.hidden = !m; };
    const input = h('input', { type: 'file', id: 'ci-file', accept: '.vcf,.vcard,.csv,.tsv,.txt,text/vcard,text/x-vcard,text/csv,text/tab-separated-values', hidden: true, tabindex: '-1', onchange: async () => {
      const f = input.files[0]; input.value = ''; if (!f) return;
      say('');
      try {
        const got = await readFile(f); if (!input.isConnected) return;
        if (got.table) { table = got.table; if (table.sure && fromTable(table).length) review(fromTable(table)); else columns(); } else review(got.list);
      } catch (e) { if (!e.kind) console.warn(e); say(e.kind ? e.message : 'That file could not be read. Choose it again, or try another.'); }
    } });
    const fromPhone = async () => {
      say('');
      try {
        const got = await phone.select(['name', 'email', 'tel'], { multiple: true });
        const list = (got || []).map(c => tidy({ name: (c.name || []).find(x => str(x).trim()), emails: c.email, phones: c.tel })).filter(Boolean);
        if (list.length && input.isConnected) review(list);
      } catch (e) { if (e.name !== 'AbortError') say('Your phone’s contacts could not be opened. Choose a file instead.'); }
    };
    const how = [['iPhone', 'Contacts › Lists, hold a list, then Export.'], ['Android or Gmail', 'contacts.google.com › Export.'], ['Outlook', 'People › Manage contacts › Export contacts.'], ['A spreadsheet', 'Save it as CSV, with a heading over each column.']];
    show(h('p', null, 'Bring people in from your contacts or a spreadsheet, then tick who to keep.'),
      phone && h('button', { type: 'button', class: 'btn primary', id: 'ci-phone', onclick: fromPhone }, 'Pick from my phone'),
      h('button', { type: 'button', class: 'btn ' + (phone ? 'ghost' : 'primary'), id: 'ci-choose', onclick: () => input.click() }, 'Choose a file'), input, wrong,
      h('p', { class: 'muted small' }, 'It is read on this device and sent nowhere.'),
      h('details', { class: 'twirl' }, h('summary', null, h('span', { class: 'twirl-name' }, 'How to get the file')), h('div', { class: 'twirl-body' }, how.map(([k, v]) => h('div', { class: 'small' }, h('b', null, k), h('br'), v)))));
  }

  /* ---- the columns, when they can't be told ---- */
  function columns() {
    const { map, rows, heads } = table, eg = i => { const v = rows.map(r => flat(r[i])).find(Boolean) || ''; return v && heads[i] !== v ? ` (${v.length > 22 ? v.slice(0, 21) + '…' : v})` : ''; };
    const start = { name: map.name >= 0 ? map.name : map.first, last: map.name >= 0 ? -1 : map.last, phone: map.phones[0] ?? -1, email: map.emails[0] ?? -1, company: map.company, role: map.role }, box = {};
    if (start.name < 0) { start.name = start.last; start.last = -1; }
    const field = (k, label) => h('div', { class: 'field wide' }, h('label', { for: 'ci-c-' + k }, label), box[k] = h('select', { id: 'ci-c-' + k, onchange: () => draw() }, h('option', { value: '-1' }, 'Not in the file'), heads.map((x, i) => h('option', { value: String(i), selected: i === start[k] }, x + eg(i)))));
    const first = h('p', { id: 'ci-first', role: 'status' });
    const list = () => {
      const at = k => Number(box[k].value), apart = at('last') >= 0, one = i => (i >= 0 ? [i] : []);
      // A choice left as it was keeps what was read beside it (a second number, a middle name).
      const keep = (k, was) => (at(k) === start[k] ? was : one(at(k))), names = at('name') === start.name && at('last') === start.last;
      return fromTable({ rows, map: { ...map, ...(names ? {} : { name: apart ? -1 : at('name'), first: apart ? at('name') : -1, middle: -1, last: at('last') }), phones: keep('phone', map.phones), emails: keep('email', map.emails), company: at('company'), role: at('role') } });
    };
    const draw = () => { const c = list()[0]; first.replaceChildren(...(c ? [h('span', { class: 'muted small' }, 'The first one reads '), h('strong', null, c.name), about(c) && ', ' + about(c)].filter(Boolean) : ['Pick the column with the names.'])); };
    const form = h('form', { class: 'form', novalidate: true, onsubmit: e => { e.preventDefault(); const l = list(); if (Number(box.name.value) < 0 || !l.length) return toast('Pick the column with the names'); review(l); } },
      h('p', { class: 'field wide' }, h('strong', null, 'Which column is which?')),
      field('name', 'Name'), field('last', 'Last name, if it is apart'), field('phone', 'Phone'), field('email', 'Email'),
      h('details', { class: 'twirl field wide' }, h('summary', null, h('span', { class: 'twirl-name' }, 'Company and role')), h('div', { class: 'twirl-body' }, field('company', 'Company'), field('role', 'Role'))),
      h('div', { class: 'field wide' }, first),
      h('div', { class: 'form-actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'ci-back', onclick: choose }, 'Back'), h('span', { class: 'spacer' }), h('button', { type: 'submit', class: 'btn primary', id: 'ci-next' }, 'Continue')));
    show(form); draw();
  }

  /* ---- who to bring in ---- */
  const about = c => [c.role || c.instrument, c.company, c.phone, c.email].filter(Boolean).slice(0, 2).join(' · ');
  function review(found) {
    const list = joinTwins(found).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), ticks = new Map();
    let rows = [], fresh = [], here = [], all = false, allHere = false, q = '';
    const read = () => {
      const who = finder(store.db.people);
      rows = list.map(c => { const p = who(c); return { c, p, adds: p ? gaps(c, p) : [] }; });
      fresh = rows.filter(r => !r.p); here = rows.filter(r => r.p).sort((a, b) => (b.adds.length > 0) - (a.adds.length > 0));
      fresh.forEach((r, i) => { r.start = i < MOST; });
    };
    const on = r => (r.p && !r.adds.length ? false : ticks.has(r.c) ? ticks.get(r.c) : !!r.start), picked = () => rows.filter(on);
    const setAll = (some, to) => { let n = picked().length; for (const r of some) { if (to && !on(r)) { if (n >= MOST) break; n++; } ticks.set(r.c, to); } };
    const row = r => {
      const box = h('input', { type: 'checkbox', checked: on(r), disabled: !!r.p && !r.adds.length, onchange: () => {
        if (box.checked && picked().length >= MOST) { box.checked = false; return toast(`${MOST} is the most at once`); }
        ticks.set(r.c, box.checked); foot();
      } });
      const as = r.p && nameKey(r.p.name) !== nameKey(r.c.name) ? `Here as ${flat(r.p.name) || 'No name'}. ` : '';
      return h('label', { class: 'check ci-row' }, box, h('span', null, r.c.name, h('em', null, r.p ? as + (r.adds.length ? `Adds ${r.adds.map(k => FILL.find(f => f[0] === k)[1]).join(', ')}` : 'Nothing to add') : about(r.c))));
    };
    const more = (id, n, fn) => h('button', { type: 'button', class: 'btn ghost small', id, onclick: fn }, `Show all (${n.toLocaleString()})`);
    const sum = h('p', { id: 'ci-sum', role: 'status' }), note = h('p', { class: 'muted small', id: 'ci-note' });
    const group = h('select', { id: 'ci-group' }, PEOPLE_GROUPS.map(([v, l]) => h('option', { value: v, selected: v === 'contact' }, l))), as = h('div', { class: 'field' }, h('label', { for: 'ci-group' }, 'Add them as'), group);
    const find = h('input', { class: 'search', type: 'search', id: 'ci-find', placeholder: 'Find a name', 'aria-label': 'Find a name in the file', autocomplete: 'off', oninput: () => { q = nameKey(find.value); fill(); foot(); } });
    const news = h('div', { id: 'ci-new' }), old = h('div', { class: 'twirl-body' }), oldSay = h('span', { class: 'twirl-sub' }), oldName = h('span', { class: 'twirl-name' });
    const fold = h('details', { class: 'twirl', id: 'ci-here' }, h('summary', null, h('span', null, oldName, oldSay)), old);
    const go = h('button', { type: 'submit', class: 'btn primary', id: 'ci-save' }), flip = h('button', { type: 'button', class: 'btn ghost small', id: 'ci-all', onclick: () => { const some = match(); setAll(some, !some.every(on)); fill(); foot(); } });
    const match = () => (q ? fresh.filter(r => nameKey(`${r.c.name} ${r.c.company} ${r.c.role}`).includes(q)) : fresh);
    const fill = () => {
      const some = match(), few = all || q ? some : some.slice(0, SHORT);
      news.replaceChildren(...few.map(row), ...(some.length > few.length ? [more('ci-more', some.length, () => { all = true; fill(); news.querySelectorAll('input')[SHORT]?.focus({ preventScroll: true }); })] : []), ...(some.length ? [] : [h('p', { class: 'muted' }, 'No one matches.')]));
      const can = here.filter(r => r.adds.length), few2 = allHere ? here : here.slice(0, SHORT);
      oldName.textContent = `Already here (${here.length.toLocaleString()})`;
      oldSay.textContent = can.length ? `${plural(can.length)} can be filled in` : 'Nothing to add';
      old.replaceChildren(...(can.length ? [h('button', { type: 'button', class: 'btn ghost small', id: 'ci-fill', onclick: () => { setAll(can, true); fill(); foot(); document.getElementById('ci-fill')?.focus({ preventScroll: true }); } }, 'Fill in what’s missing')] : []), ...few2.map(row),
        ...(here.length > few2.length ? [more('ci-more-here', here.length, () => { allHere = true; fill(); old.querySelectorAll('input')[SHORT]?.focus({ preventScroll: true }); })] : []));
    };
    const foot = () => {
      const now = picked(), add = now.filter(r => !r.p).length, fills = now.length - add, some = match();
      go.textContent = add && fills ? `Add ${add.toLocaleString()}, fill in ${fills.toLocaleString()}` : fills ? `Fill in ${plural(fills)}` : add ? `Add ${plural(add)}` : 'Add';
      flip.textContent = some.length && some.every(on) ? 'Untick all' : 'Tick all'; flip.hidden = some.length < 2 || (some.filter(r => !on(r)).length && now.length >= MOST);
    };
    const draw = () => {
      read();
      sum.replaceChildren(h('strong', null, fresh.length ? `${plural(fresh.length)} to add` : 'No one new'), here.length ? `, ${here.length.toLocaleString()} already here` : '');
      note.hidden = fresh.length <= MOST; note.textContent = `${MOST} is the most at once. Choose the file again for the rest.`;
      as.hidden = news.hidden = !fresh.length; find.hidden = fresh.length <= FIND; fold.hidden = !here.length;
      fill(); foot();
      go.hidden = !fresh.length && !here.some(r => r.adds.length);
    };
    draw(); if (!fresh.length) fold.open = true;
    show(h('form', { class: 'stack ci-form', novalidate: true, onsubmit: e => {
      e.preventDefault();
      const now = picked(); if (!now.length) return toast('Tick at least one person');
      if (!store.canChange()) return; // read-only: the sheet stays, and the licence's sheet says why
      again = () => {};
      const did = save(now.filter(r => !r.p).map(r => r.c), now.filter(r => r.p).map(r => ({ c: r.c, id: r.p.id })), group.value);
      if (!did) { again = draw; return; }
      close(); haptic();
      undoToast([did.ids.length && `${plural(did.ids.length)} added`, did.filled.length && `${did.filled.length} filled in`].filter(Boolean).join(', ') || 'Nothing to change', () => undo(did));
    } }, h('div', { class: 'ci-top' }, sum, flip), note, as, find, news, fold,
      h('div', { class: 'form-actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'ci-back', onclick: () => (table ? columns() : choose()) }, 'Back'), h('span', { class: 'spacer' }), go)));
    again = () => { if (body.isConnected) { const id = body.contains(document.activeElement) ? document.activeElement.id : ''; draw(); if (id) document.getElementById(id)?.focus({ preventScroll: true }); } };
  }
  choose();
}
sheetTutorial(TITLE, () => (document.getElementById('ci-save') ? [
  { title: 'Who comes in', text: 'The ticked people are added. Untick anyone you don’t want.', target: ['#ci-new'] },
  { title: 'Their group', text: 'All of them go into this group. You can change anyone later.', target: ['#ci-group'] },
  { title: 'Already here', text: 'Matched by email, phone or name. Tick one to fill in only what is blank; nothing you have is changed.', target: ['#ci-here'] },
] : document.getElementById('ci-next') ? [
  { title: 'The columns', text: 'Say which column holds what. The line under them shows how the first person reads.', target: ['#ci-c-name'] },
] : [
  { title: 'Choose a file', text: 'A contacts file (.vcf) or a spreadsheet saved as CSV. You see everyone before anything is added.', target: ['#ci-choose'] },
  { title: 'Getting one', text: 'Where to find Export on an iPhone, in Google Contacts and in Outlook.', target: ['.ci .twirl'] },
]));
