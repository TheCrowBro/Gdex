// Pitches (docs/layout.md; docs/developers.md, The thirty): the venues asked for a show, and who to chase. Opened from
// Bookings → ⋯ More, or from the calendar's one line when something is due. A record (db.pitches): { id, venueId,
// venueName, actId, actName, contact, email, stage, sentAt, chaseOn, notes, bookingId }. The names are kept beside the ids,
// so a pitch still says where and who when the venue or the act is deleted. When a pitch is due is decided in one
// place, js/bookings-kit.js pitchDue, which the calendar reads without fetching this file.
import { h, sheet, closeSheets, empty, toast, todayISO, fmtShort } from './util.js';
import { db, byId, upsert, patch, remove, subscribe } from './store.js';
import * as model from './model.js';
import { openForm } from './form.js';
import { sheetTutorial } from './tour.js';
import { actWord } from './roles.js';
import { gateWork } from './licence-state.js';
import { isoOk, addDays, capital, plural, sortByName, pitchStage, pitchDue, PITCH_STAGES } from './bookings-kit.js';

const LIST = 'Pitches', ONE = 'Pitch', NEW = 'New pitch', EDIT = 'Edit pitch';
const CHASE_DAYS = 10; // how long a sent pitch is left before it is due for a chase
const SHORT = 5; // rows in a group before "Show all"
const str = x => (typeof x === 'string' ? x.trim() : '');
const venueOf = p => str((byId('venues', p.venueId) || {}).name) || str(p.venueName) || 'Unnamed venue';
const actOf = p => str((byId('acts', p.actId) || {}).name) || str(p.actName);
const day = x => (isoOk(x) ? fmtShort(x) : '');

// "The Night Owls · sent Sat, Dec 12", and what comes next.
const aboutLine = p => [actOf(p), day(p.sentAt) && `${actOf(p) ? 'sent' : 'Sent'} ${day(p.sentAt)}`].filter(Boolean).join(' · ');
function nextLine(p) {
  const s = pitchStage(p), when = day(p.chaseOn);
  if (s === 'booked') return byId('bookings', p.bookingId) ? 'On your calendar' : 'No booking made yet';
  if (s === 'no') return '';
  const verb = s === 'todo' ? 'Send' : s === 'replied' ? 'Answer' : 'Chase';
  if (!when) return s === 'todo' ? 'Not sent yet' : s === 'replied' ? 'They replied' : 'No chase date';
  return p.chaseOn === todayISO() ? `${verb} today` : p.chaseOn < todayISO() ? `${verb} was due ${when}` : `${verb} on ${when}`;
}

/* ------------------------------- moving a pitch on ------------------------------- */
const later = () => addDays(todayISO(), CHASE_DAYS);
function move(id, stage) {
  const p = byId('pitches', id); if (!p) return false;
  if (stage === 'booked') { book(p); return false; } // it is Booked once the booking is saved
  const set = { stage };
  if (stage === 'sent') { set.sentAt = todayISO(); if (!(isoOk(p.chaseOn) && p.chaseOn > todayISO())) set.chaseOn = later(); }
  if (!patch('pitches', id, set)) return false; // refused by the licence, which says so
  toast(stage === 'sent' ? `Sent. Chase on ${day(set.chaseOn || p.chaseOn)}` : stage === 'replied' ? 'They replied' : stage === 'no' ? 'Marked as a no' : 'Back to To send');
  return true;
}
function chased(id) {
  if (patch('pitches', id, { chaseOn: later() })) toast(`Chased. Next on ${day(later())}`);
}
// Booked: the booking it became, or a new one with the venue, act and contact filled in. The pitch is Booked, and
// linked, only when that booking is saved; a form that is cancelled leaves it as it was.
const book = p => gateWork(() => import('./pages/bookings.js').then(m => {
  closeSheets();
  if (byId('bookings', p.bookingId)) { if (pitchStage(p) !== 'booked') patch('pitches', p.id, { stage: 'booked' }); return m.openBooking(p.bookingId); }
  return m.newBooking({ kind: 'show', blankAct: true, venueId: p.venueId, actId: p.actId, venueName: byId('venues', p.venueId) ? '' : str(p.venueName), client: byId('acts', p.actId) ? '' : str(p.actName),
    ...(str(p.contact) || str(p.email) ? { contact: { name: str(p.contact), role: '', phone: '', email: str(p.email) } } : {}) },
  { onSaved: b => patch('pitches', p.id, { stage: 'booked', bookingId: b.id }) });
}, e => { console.error(e); toast('That could not be loaded. Check the connection and try again.'); }));

/* ------------------------------- the email ------------------------------- */
// A short first draft in the person's own email app: the first ask, a nudge once it is sent, or an answer to a reply.
export function pitchEmail(p) {
  const s = pitchStage(p), act = actOf(p), a = byId('acts', p.actId) || {}, me = db.profile || {}, venue = venueOf(p);
  const what = act ? `${act} at ${venue}` : `a show at ${venue}`;
  const links = str(a.links).split('\n').map(x => x.trim()).filter(x => /https?:\/\//i.test(x)).slice(0, 3);
  const body = [`Hi ${str(p.contact).split(/\s+/)[0] || 'there'},`, '',
    ...(s === 'replied' ? [`Thanks for getting back to me about ${what}.`, '', 'Which dates would suit you?']
      : s === 'sent' ? [`I wrote${day(p.sentAt) ? ` on ${day(p.sentAt)}` : ''} about ${what}, and wanted to check it reached you.`, '', 'Do you have any dates coming up that could work?']
        : [act ? `I’m writing about ${act}${str(a.genre) ? ` (${str(a.genre)})` : ''}. We’d love to play ${venue}.` : `We’d love to play ${venue}.`, ...(links.length ? ['', ...links] : []), '', 'Do you have any dates coming up that could work?']),
    '', 'Thanks,', ...[me.name, me.business, me.phone].map(str).filter(Boolean)].join('\n');
  return { to: str(p.email), subject: `${s === 'todo' || s === 'no' || s === 'booked' ? '' : 'Re: '}${act ? `${act} at ${venue}` : `A show at ${venue}`}`, body };
}
const mailto = ({ to, subject, body }) => 'mailto:' + encodeURIComponent(to).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));

/* ------------------------------- new / edit ------------------------------- */
const items = (list, word) => sortByName(db[list]).map(x => ({ id: x.id, name: x.name || `Unnamed ${word}`, names: list === 'acts' ? model.actNames(x) : [x.name || ''], group: 0, sub: list === 'venues' ? str(x.address).split('\n')[0] : '' }));
function editPitch(p = {}) {
  const isNew = !p.id, word = actWord();
  const values = { ...p, stage: pitchStage(p), actId: isNew && db.acts.length === 1 ? db.acts[0].id : p.actId || '' };
  openForm({
    title: isNew ? NEW : EDIT, values, saveLabel: isNew ? 'Add' : 'Save', confirmDelete: 'Delete this pitch?',
    fields: [
      { key: 'venueId', textKey: 'venueName', label: 'Venue', type: 'combo', items: () => items('venues', 'venue'), words: { many: 'venues', fresh: 'Not in your venues. Kept as typed.' }, placeholder: 'Type a name' },
      { key: 'actId', textKey: 'actName', label: capital(word), type: 'combo', items: () => items('acts', word), words: { many: word + 's', fresh: `Not in your ${word}s. Kept as typed.` }, placeholder: 'Type a name' },
      { key: 'contact', label: 'Contact', placeholder: 'Who books it', list: sortByName(db.people).map(x => x.name).filter(Boolean) },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'chaseOn', label: 'Chase on', type: 'date', hint: `Blank: ${CHASE_DAYS} days after you send it.` },
      { key: 'stage', label: 'Where it is', type: 'select', options: PITCH_STAGES },
      { key: 'sentAt', label: 'Sent on', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'textarea', rows: 3 },
    ],
    onReady: form => {
      const ctl = k => form.querySelector(`[data-key="${k}"]`), venue = ctl('venueId');
      venue.required = true;
      const fill = () => { const v = byId('venues', venue.dataset.id); if (v && !ctl('contact').value && !ctl('email').value) { ctl('contact').value = str(v.contact); ctl('email').value = str(v.email); } };
      venue.addEventListener('combochange', fill);
      const more = h('details', { class: 'twirl field wide' }, h('summary', null, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '📝'), h('span', null, h('span', { class: 'twirl-name' }, 'More details'), h('span', { class: 'twirl-sub' }, 'Where it is, when you sent it, notes'))),
        h('div', { class: 'twirl-body' }, ['stage', 'sentAt', 'notes'].map(k => ctl(k).closest('.field'))));
      form.querySelector('.form-actions').before(more);
    },
    onSave: v => {
      const rec = { ...v, contact: str(v.contact), email: str(v.email), notes: str(v.notes) };
      const venue = byId('venues', rec.venueId), act = byId('acts', rec.actId);
      if (venue) rec.venueName = venue.name || '';
      if (act) rec.actName = act.name || '';
      const who = rec.contact && !rec.email && db.people.find(x => str(x.name).toLowerCase() === rec.contact.toLowerCase());
      if (who) rec.email = str(who.email);
      if (rec.stage === 'sent') { if (!isoOk(rec.sentAt)) rec.sentAt = todayISO(); if (!isoOk(rec.chaseOn)) rec.chaseOn = addDays(rec.sentAt, CHASE_DAYS); }
      if (upsert('pitches', rec)) toast(isNew ? 'Pitch added' : 'Saved');
    },
    onDelete: isNew ? null : () => { if (remove('pitches', p.id) !== false) toast('Pitch deleted'); },
  });
}

/* ------------------------------- a sheet drawn again when the data changes ------------------------------- */
// draw() gives the sheet's content, or null when there is nothing left to show (it closes). The focus stays on the
// control with the same id, else goes to the sheet, unless another sheet is open over it.
function live(title, draw) {
  const box = h('div', { class: 'stack pt' }, draw());
  let el = null, close = () => {};
  const again = () => {
    const next = draw(); if (!next) return close();
    const had = box.contains(document.activeElement) ? document.activeElement.id : null;
    box.replaceChildren(...next.filter(Boolean));
    if (had != null) (document.getElementById(had) || el).focus({ preventScroll: true });
  };
  const off = subscribe(again);
  ({ el, close } = sheet(title, box, { onClose: () => {
    off();
    // The row that opened it may be in a closed fold now: the focus goes to the sheet under this one, never nowhere.
    if (document.activeElement === document.body) [...document.querySelectorAll('.sheet')].pop()?.focus({ preventScroll: true });
  } }));
  return { again, close };
}

/* ------------------------------- one pitch ------------------------------- */
function openPitch(id) {
  const view = live(ONE, () => {
    const p = byId('pitches', id); if (!p) return null;
    const s = pitchStage(p), linked = !!byId('bookings', p.bookingId), who = [str(p.contact), str(p.email)].filter(Boolean).join(' · ');
    return [
      h('div', null, h('h2', null, venueOf(p)), aboutLine(p) && h('p', { class: 'muted pt-line' }, aboutLine(p)), nextLine(p) && h('p', { class: 'pt-line' }, nextLine(p))),
      s === 'booked' ? h('button', { type: 'button', class: 'btn primary', id: 'pt-booking', onclick: () => book(p) }, linked ? 'Open the booking' : 'Make the booking')
        : s !== 'no' && h('a', { class: 'btn primary', id: 'pt-email', href: mailto(pitchEmail(p)) }, s === 'sent' ? '✉ Write a reminder' : '✉ Write the email'),
      who && h('p', { class: 'muted small pt-line' }, who),
      h('div', null, h('h3', { id: 'pt-stage-h' }, 'Where it is'), h('div', { class: 'chips pt-stages', role: 'group', 'aria-labelledby': 'pt-stage-h' }, PITCH_STAGES.map(([k, label]) => h('button', {
        type: 'button', class: 'chip' + (k === s ? ' on' : ''), id: 'pt-to-' + k, 'aria-pressed': String(k === s), onclick: () => { if (k !== s && move(id, k)) view.close(); } }, label)))),
      str(p.notes) && h('p', { class: 'prewrap pt-line' }, str(p.notes)),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost small', id: 'pt-edit', 'data-fk': 'pt-edit', onclick: () => editPitch(byId('pitches', id)) }, '✎ Edit')),
    ];
  });
}

/* ------------------------------- the list ------------------------------- */
// The one button on a row is its next step; everything else is a tap on the row away.
const STEP = { todo: ['Sent', p => move(p.id, 'sent')], sent: ['Replied', p => move(p.id, 'replied')], replied: ['Booked', p => move(p.id, 'booked')] };
function row(p) {
  const s = pitchStage(p), step = s === 'sent' && pitchDue(p) ? ['Chased', () => chased(p.id)] : STEP[s], line = nextLine(p);
  return h('div', { class: 'card card-row pt-row', 'data-id': p.id },
    h('button', { type: 'button', class: 'pt-open', id: 'pt-' + p.id, 'data-fk': 'pt-' + p.id, onclick: () => openPitch(p.id) },
      h('strong', null, venueOf(p)), aboutLine(p) && h('span', { class: 'muted small' }, aboutLine(p)), line && h('span', { class: 'small' }, line)),
    step && h('button', { type: 'button', class: 'btn ghost small', id: 'pt-go-' + p.id, 'aria-label': `${step[0]}: ${venueOf(p)}`, onclick: () => step[1](p) }, step[0]));
}
const chaseFirst = (a, b) => (isoOk(a.chaseOn) ? a.chaseOn : '9999').localeCompare(isoOk(b.chaseOn) ? b.chaseOn : '9999') || venueOf(a).localeCompare(venueOf(b));
const newest = (a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);

export function openPitches() {
  const open = new Set(), full = new Set(); // the folds open and the groups shown whole, for this visit
  let view = null;
  const rows = (id, list) => [h('div', { class: 'list' }, (full.has(id) ? list : list.slice(0, SHORT)).map(row)),
    list.length > SHORT && !full.has(id) && h('button', { type: 'button', class: 'btn ghost small', id: 'pt-all-' + id, onclick: () => { full.add(id); view.again(); } }, `Show all (${list.length})`)];
  const group = (id, name, list) => list.length > 0 && h('section', { class: 'pt-group', 'data-group': id, 'aria-label': name }, h('h3', null, name), rows(id, list));
  const fold = (id, name, list) => {
    if (!list.length) return null;
    const d = h('details', { class: 'twirl', 'data-group': id, open: open.has(id) }, h('summary', { id: 'pt-fold-' + id }, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, id === 'booked' ? '📅' : '✕'), h('span', { class: 'twirl-name' }, `${name} (${list.length})`)), h('div', { class: 'twirl-body' }, rows(id, list)));
    d.addEventListener('toggle', () => { if (d.open) open.add(id); else open.delete(id); });
    return d;
  };
  const add = label => h('button', { type: 'button', class: 'btn primary', id: 'pt-add', 'data-fk': 'pt-add', onclick: () => editPitch() }, label);
  view = live(LIST, () => {
    const all = db.pitches;
    if (!all.length) return [empty('Keep track of the venues you ask for a show, and who to chase.', add('+ Pitch'))];
    const of = s => all.filter(p => pitchStage(p) === s && !pitchDue(p)).sort(s === 'booked' || s === 'no' ? newest : chaseFirst);
    const due = all.filter(p => pitchDue(p)).sort(chaseFirst), waiting = [...of('sent'), ...of('replied')].sort(chaseFirst), next = waiting.find(p => isoOk(p.chaseOn));
    return [
      h('div', { class: 'card-row' }, h('div', { class: 'pt-sum' }, due.length ? h('strong', null, `${due.length} to chase`) : next ? [h('strong', null, 'Nothing to chase'), h('span', { class: 'muted small' }, `Next: ${day(next.chaseOn)}`)] : h('strong', null, 'Nothing to chase')), add('+ Pitch')),
      group('due', 'To chase', due), group('waiting', 'Waiting', waiting), group('todo', 'To send', of('todo')),
      fold('booked', 'Booked', of('booked')), fold('no', 'No', of('no')),
    ];
  });
}

sheetTutorial(LIST, [
  { title: 'Pitches', text: 'Every venue you ask for a show. The ones to chase come first.', target: ['.pt'] },
  { title: '+ Pitch', text: 'Pick or type the venue, and who you’re writing to.', target: ['#pt-add'] },
  { title: 'Move it on', text: `The button is the next step. Sent sets a day to chase, ${plural(CHASE_DAYS, 'day')} on. Tap a pitch for its email and everything else.`, target: ['.pt-row'] },
]);
sheetTutorial(ONE, [
  { title: 'Write the email', text: 'Opens your own email app with a short draft to change and send. Nothing is sent from here.', target: ['#pt-email'] },
  { title: 'Where it is', text: 'Tap Booked to put the show on your calendar with the venue filled in.', target: ['.pt-stages'] },
]);
const FORM_STEPS = [{ title: 'Venue', text: 'Pick one of your venues, or type any name. A saved venue fills in its contact.', target: ['.sheet [data-key=venueId]'] },
  { title: 'Chase on', text: 'The day Bookings reminds you to write again.', target: ['.sheet [data-key=chaseOn]'] }];
sheetTutorial(NEW, FORM_STEPS); sheetTutorial(EDIT, FORM_STEPS);
