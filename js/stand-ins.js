// Stand-in list (docs/layout.md; docs/developers.md, The next thirty, 13): who can cover, what they play and the songs they
// know. People → ⋯ More, and Find a stand-in in a booking's line-up when someone on it is away (js/blocks/lineup.js).
// Kept on the person: person.standin = { on, plays, songIds: [], note }; off the list is on: false, so the songs wait there.
import { h, sheet, empty, toast, telUrl, fmtShort } from './util.js';
import { db, byId, upsert, patch, subscribe, upcoming, lastDay, personClash } from './store.js';
import { bookingTitle, venueOf, actName, fold, isLive } from './model.js';
import { plural, isoOk, sortByName } from './bookings-kit.js';
import { awayOn, awayFor, fmtSpan } from './away.js';
import { gateWork } from './licence-state.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Stand-ins', ADD = 'Add a stand-in', EDIT = 'Edit stand-in', SHORT = 5; // rows before "Show all"
const text = v => (typeof v === 'string' ? v.trim() : '');
const nameOf = p => text(p && p.name) || 'No name';
const firstName = p => nameOf(p).split(/\s+/)[0];
const songName = s => text(s.title) || 'Untitled';

/* ------------------------------- what is stored, read safely ------------------------------- */
const standin = p => { const s = p && p.standin && typeof p.standin === 'object' ? p.standin : {}; return { on: s.on === true, plays: text(s.plays), note: text(s.note), songIds: [...new Set(Array.isArray(s.songIds) ? s.songIds : [])].filter(id => byId('songs', id)) }; };
const list = () => sortByName(db.people.filter(p => standin(p).on));
const playsOf = p => standin(p).plays || text(p.instrument) || text(p.role);
const phoneOf = p => (/\d/.test(text(p.phone)) ? telUrl(p.phone).slice(4) : '');
const emailOf = p => { const e = text(p.email).replace(/[\s<>"]/g, ''); return e.includes('@') ? e : ''; };

/* ------------------------------- what is needed ------------------------------- */
// "b:id" a booking still to come, "a:id" an act, '' neither: { b, act, songs (the ones to know), of (how they are said) }.
// A booking's songs are its setlist's, else its act's.
function needOf(key) {
  const id = key.slice(2), b = key.startsWith('b:') ? byId('bookings', id) : null, act = byId('acts', b ? b.actId : key.startsWith('a:') ? id : '');
  if (!b && !act) return { key: '', songs: [] };
  const set = b && byId('setlists', b.setlistId), items = set && Array.isArray(set.items) ? set.items.filter(i => i && !i.isBreak && (i.songId || i.fromSong)) : [];
  // A song deleted from Songs is still in the set by its title, and still has to be known: nobody can tick it.
  if (items.length) return { key, b, act, songs: [...new Set(items.map(i => i.songId || 'title:' + fold(i.title)))], of: ' in the set' };
  const songs = act ? db.songs.filter(s => s.actId === act.id).map(s => s.id) : [];
  return { key, b, act, songs, of: songs.length === 1 ? ' song' : ' songs' };
}
const dayText = b => (lastDay(b) > b.date ? fmtSpan(b.date, lastDay(b)) : fmtShort(b.date));
// Free for the booking's days, or why not. '' while no day is asked about.
function dayOf(p, { b }) {
  if (!b || !isoOk(b.date) || !isLive(b)) return { free: null, why: '' };
  if (Array.isArray(b.people) && b.people.includes(p.id)) return { free: false, why: 'Already on the line-up' };
  const away = awayOn(p.id, b.date, lastDay(b))[0], other = personClash(b, p.id)[0];
  return away ? { free: false, why: `⚠ Away ${fmtSpan(away.from, away.to)}` } : other ? { free: false, why: `⚠ Booked: ${venueOf(other).name || bookingTitle(other)}` } : { free: true, why: '' };
}
// The stand-ins who answer the words typed (what they play, else their name), best first: free, then the most songs known.
function matching(words, need) {
  const ws = fold(words).split(/\s+/).filter(Boolean);
  return list().filter(p => { const hay = fold([playsOf(p), p.instrument, p.role, nameOf(p)].map(text).join(' ')); return ws.every(w => hay.includes(w)); })
    .map(p => { const ids = standin(p).songIds; return { p, ...dayOf(p, need), songs: ids.length, knows: need.songs.filter(id => ids.includes(id)).length }; })
    .sort((a, b) => Number(b.free === true) - Number(a.free === true) || (need.key ? b.knows - a.knows : 0));
}
function askText(p, { b }) {
  const act = actName(b.actId) || text(b.client), place = text(venueOf(b).name);
  return `Hi ${firstName(p)}, could you stand in${act ? ` with ${act}` : ''}${place ? ` at ${place}` : ''}${isoOk(b.date) ? ` on ${dayText(b)}` : ''}?`;
}
// What the one person away plays, in a word: "Keys, synth bass" is Keys.
function playsAway(b) {
  const l = awayFor(b), p = l.length === 1 ? l[0].person : null;
  return p ? (text(p.instrument) || text(p.role)).split(/[,/&]/)[0].trim() : '';
}

/* ------------------------------- the form ------------------------------- */
// p: the stand-in to edit, or nothing for a new one; plays: what a new one is needed for.
function editStandIn(p = null, plays = '') {
  const cur = standin(p), people = sortByName(db.people).map(x => ({ id: x.id, name: nameOf(x), group: 0, sub: standin(x).on ? 'On the list' : playsOf(x) }));
  // Acts by name, then the songs of none; each act's songs by title.
  const acts = new Map(sortByName(db.acts).map((a, i) => [a.id, [i, text(a.name) || 'Unnamed act']])), at = s => acts.get(s.actId) || [acts.size, 'Other songs'];
  const songs = db.songs.map(s => ({ value: s.id, label: songName(s), n: at(s)[0], group: at(s)[1] })).sort((a, b) => a.n - b.n || a.label.localeCompare(b.label));
  openForm({
    title: p ? EDIT : ADD, saveLabel: p ? 'Save' : 'Add',
    values: { plays: p ? playsOf(p) : plays, note: cur.note, songIds: cur.songIds, phone: '' },
    fields: [
      ...(p ? [] : [{ key: 'personId', textKey: 'name', label: 'Who', type: 'combo', items: people, words: { many: 'contacts', fresh: 'New. They’ll be added to People too.' }, placeholder: 'Type a name' }]),
      { key: 'phone', label: 'Phone', type: 'tel', placeholder: '+1 555 0100' },
      { key: 'plays', label: 'Plays', placeholder: 'Bass, backing vocals' },
      ...(songs.length ? [{ key: 'songIds', label: 'Songs they know', type: 'checks', options: songs }] : []),
      { key: 'note', label: 'Note', placeholder: 'e.g. Needs two weeks’ notice' },
    ],
    onReady: form => {
      const box = k => form.querySelector(`[data-key="${k}"]`), who = box('personId'), phone = box('phone').closest('.field');
      if (p) { form.prepend(h('p', { class: 'si-who' }, h('strong', null, nameOf(p)))); form.querySelector('.btn.danger').textContent = 'Take off'; }
      phone.hidden = !!(p && phoneOf(p));
      const checks = [...form.querySelectorAll('.checks input')], sub = h('span', { class: 'twirl-sub' });
      const count = () => { const n = checks.filter(c => c.checked).length; sub.textContent = n ? plural(n, 'song') : 'None ticked yet'; };
      if (songs.length) {
        const field = form.querySelector('.checks').closest('.field'), fold = h('details', { class: 'twirl ml-fold si-songs' }, h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, 'Songs they know'), sub)));
        field.before(fold); field.querySelector('label').remove(); fold.append(h('div', { class: 'twirl-body' }, field)); fold.addEventListener('change', count); count();
      }
      if (!who) return;
      who.required = true;
      // Two people of that name: a pick is asked for (the line under the box says so), never a third made.
      form.parentNode.addEventListener('submit', e => { if (e.target !== form || (who.value.trim() && !who.dataset.tied)) return; e.preventDefault(); e.stopPropagation(); who.focus(); }, true);
      // Someone in People: what is known of them is filled in, and never what the person has typed or ticked themselves.
      let filled = plays, ticked = [];
      who.addEventListener('combochange', () => {
        const x = byId('people', who.dataset.id), s = standin(x);
        phone.hidden = !!(x && phoneOf(x));
        if (['', filled].includes(box('plays').value.trim())) { filled = (x && playsOf(x)) || plays; box('plays').value = filled; }
        if (!box('note').value.trim() && s.note) box('note').value = s.note;
        const know = songs.map(o => s.songIds.includes(o.value) || !!(x && x.id && ((byId('songs', o.value) || {}).ready || {})[x.id] === 2)); // and the ones Song readiness says they know
        ticked.forEach(c => { c.checked = false; });
        ticked = checks.filter((c, i) => know[i] && !c.checked); ticked.forEach(c => { c.checked = true; }); count();
      });
    },
    onSave: v => {
      const old = byId('people', p ? p.id : v.personId);
      if (p && !old) return toast('That person was deleted meanwhile.');
      const rec = { standin: { on: true, plays: text(v.plays), songIds: Array.isArray(v.songIds) ? v.songIds : [], note: text(v.note) }, ...(text(v.phone) && !(old && phoneOf(old)) ? { phone: text(v.phone) } : {}) };
      const saved = old ? patch('people', old.id, rec) : text(v.name) && upsert('people', { name: text(v.name), group: 'session', instrument: text(v.plays), ...rec });
      if (saved) toast(p ? 'Saved' : `${firstName(saved)} is on your stand-in list`);
    },
    confirmDelete: `Take ${nameOf(p)} off your stand-in list? They stay in People.`,
    onDelete: p ? () => { const x = byId('people', p.id); if (x && patch('people', x.id, { standin: { ...x.standin, on: false } })) toast(`${firstName(x)} is off the list`); } : null,
  });
}

/* ------------------------------- the sheet ------------------------------- */
function row({ p, free, why, songs, knows }, need) {
  const tel = phoneOf(p), mail = emailOf(p), ask = need.b ? askText(p, need) : '', q = encodeURIComponent(ask);
  const know = need.songs.length ? `Knows ${knows} of ${need.songs.length}${need.of}` : !need.key && songs ? plural(songs, 'song') : '';
  return h('div', { class: 'card card-row pt-row si-row' },
    h('button', { type: 'button', class: 'pt-open', 'data-fk': 'si-' + p.id, onclick: () => editStandIn(byId('people', p.id)) },
      h('span', { class: 'aw-top' }, h('strong', null, nameOf(p)), free && h('span', { class: 'pill' }, 'Free')),
      h('span', { class: 'muted small' }, [playsOf(p), know].filter(Boolean).join(' · ')),
      why && h('span', { class: 'small ' + (why.startsWith('⚠') ? 'aw-booked' : 'muted') }, why)),
    tel && h('a', { class: 'icon-btn', href: 'tel:' + tel, 'aria-label': `Call ${nameOf(p)}` }, '📞'),
    tel && h('a', { class: 'icon-btn', href: 'sms:' + tel + (ask ? '?&body=' + q : ''), 'aria-label': `Text ${nameOf(p)}` }, '💬'),
    !tel && mail && h('a', { class: 'icon-btn', href: 'mailto:' + mail + (ask ? '?body=' + q : ''), 'aria-label': `Email ${nameOf(p)}` }, '✉'));
}
function answer(found, need, words) {
  if (!found.length) return `No stand-in matches “${words}”.`;
  if (need.b && isoOk(need.b.date) && isLive(need.b)) {
    const free = found.filter(x => x.free), when = `on ${dayText(need.b)}`;
    return !free.length ? `Nobody is free ${when}.` : free.length === 1 ? `${firstName(free[0].p)} is free ${when}.` : `${free.length} people are free ${when}.`;
  }
  return `${plural(found.length, 'person', 'people')} can cover.`;
}

// ctx: { bookingId } from a booking's line-up: that booking picked, and what the one person away plays typed.
export const openStandIns = ctx => gateWork(() => standInsSheet(ctx || {}));
function standInsSheet({ bookingId = '' }) {
  const from = byId('bookings', bookingId), role = from ? playsAway(from) : '';
  let key = from ? 'b:' + from.id : '', words = role, every = false, unsub = null, queued = false;
  const body = h('div', { class: 'si aw' });
  sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const add = () => h('button', { type: 'button', class: 'btn primary', id: 'si-add', 'data-fk': 'si-add', onclick: () => editStandIn(null, role) }, '+ Stand-in');
  const say = h('p', { class: 'aw-answer', role: 'status' }), out = h('div', { class: 'aw' });
  // Only the answer and the rows are drawn again while someone types.
  function results() {
    const need = needOf(key), found = matching(words, need);
    say.textContent = answer(found, need, words.trim());
    out.replaceChildren(...[
      found.length > 0 && h('div', { class: 'list' }, (every ? found : found.slice(0, SHORT)).map(x => row(x, need))),
      !every && found.length > SHORT && h('button', { type: 'button', class: 'btn ghost small', id: 'si-all', onclick: () => { every = true; results(); out.querySelectorAll('.pt-open')[SHORT]?.focus({ preventScroll: true }); } }, `Show all (${found.length})`),
      !found.length && h('button', { type: 'button', class: 'btn ghost small', id: 'si-every', onclick: () => { words = ''; draw(); body.querySelector('#si-q').focus({ preventScroll: true }); } }, 'Show everyone'),
    ].filter(Boolean));
  }
  function draw() {
    queued = false; key = needOf(key).key;
    const a = document.activeElement, had = a && body.contains(a) ? a.dataset.fk || a.id : '', caret = had === 'si-q' ? a.selectionStart : null;
    if (!list().length) body.replaceChildren(empty('List who can cover when someone can’t play, and find the right one for a show.', add()));
    else {
      const coming = upcoming().filter(b => isoOk(b.date)), acts = sortByName(db.acts), sel = byId('bookings', key.slice(2));
      if (key.startsWith('b:') && !coming.includes(sel)) coming.unshift(sel);
      const opt = (v, l) => h('option', { value: v, selected: v === key }, l);
      body.replaceChildren(...[
        h('div', { class: 'aw-head' }, say, add()),
        h('div', { class: 'si-need' },
          h('input', { class: 'search', id: 'si-q', type: 'search', value: words, placeholder: 'Bass, keys, a name…', 'aria-label': 'What they play, or a name', autocomplete: 'off', oninput: e => { words = e.target.value; every = false; results(); } }),
          (coming.length > 0 || acts.length > 0) && h('select', { id: 'si-for', 'aria-label': 'For a show or an act', onchange: e => { key = e.target.value; every = false; results(); } }, opt('', 'For any show or act'),
            coming.length > 0 && h('optgroup', { label: 'Coming up' }, coming.map(b => opt('b:' + b.id, [isoOk(b.date) && fmtShort(b.date), bookingTitle(b)].filter(Boolean).join(' · ')))),
            acts.length > 0 && h('optgroup', { label: 'Acts' }, acts.map(x => opt('a:' + x.id, text(x.name) || 'Unnamed act'))))),
        out]);
      results();
    }
    if (!had) return;
    const el = body.querySelector(`[data-fk="${CSS.escape(had)}"], #${CSS.escape(had)}`) || body.querySelector('#si-add'); el?.focus({ preventScroll: true });
    if (caret != null && el.id === 'si-q') el.setSelectionRange(caret, caret);
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Stand-ins', text: 'Who can cover. Pick a show and it says who is free that day.', target: ['.si .aw-answer', '.si .empty'] },
  { title: 'What you need', text: 'Type what they play, and pick the show or the act. The best matches come first, with how many of the songs they know.', target: ['.si-need'] },
  { title: 'Get in touch', text: 'Call or text from the list. For a show, the message is written for you. Tap a name to change what they play or know.', target: ['.si .list'] },
  { title: 'Add one', text: 'Pick someone from People, or type a new name.', target: ['#si-add'] },
]);
const steps = [{ title: 'Songs they know', text: 'Tick the songs they can play. The list then says how much of a set they know.', target: ['.si-songs'] }];
sheetTutorial(ADD, steps);
sheetTutorial(EDIT, steps);
