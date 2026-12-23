// Care details (docs/developers.md, The next thirty, 11): what a person can't eat, what they need and who to call in an
// emergency (person.care: { diet, allergies, access, contactName, contactPhone, notes }). A closed fold in a person's
// form, one closed line on their sheet once something is noted, and one list for a booking's line-up with a copy for
// the caterer. Health information: nothing else in the app reads person.care, so it is never on a day sheet, call sheet,
// contact card, share link or spreadsheet; it is only in the app's own backups. Keep it that way (tests/specs/y11).
import { h, sheet, empty, fmtShort, telUrl } from './util.js';
import { byId, subscribe } from './store.js';
import { bookingTitle } from './model.js';
import { sheetTutorial } from './tour.js';
import { copyText } from './show-common.js';

const NAME = 'Diet, allergies & emergency contact', TITLE = 'Care details';
const STAYS = 'Stays on this device and in your own backups. Never on a day sheet, call sheet or contact card.';
const KEYS = ['diet', 'allergies', 'access', 'contactName', 'contactPhone', 'notes'];
const DIETS = ['Vegetarian', 'Vegan', 'Pescatarian', 'Halal', 'Kosher', 'Gluten free', 'Dairy free'];
const text = v => (typeof v === 'string' ? v.trim() : '');
const nameOf = p => text(p && p.name) || 'No name';
const plural = (n, one = 'person', many = 'people') => `${n} ${n === 1 ? one : many}`;
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);

// A person's care as text, whatever a hand-edited backup holds.
export const careOf = p => { const c = p && p.care && typeof p.care === 'object' ? p.care : {}; return Object.fromEntries(KEYS.map(k => [k, text(c[k])])); };
const filled = c => KEYS.some(k => c[k]);
// "None" and the like are an answer, not a diet or an allergy.
const NONE = /^(no|none|nil|n\/?a|nothing|none known|no known allergies|no allergies|no restrictions|anything|eats anything|omnivore|[-–—])\.?$/i;
const real = s => (NONE.test(s) ? '' : s);
// A diet as it is counted: "Vegetarian", "vegetarian." and "veggie" are one; Halal and Kosher keep their capital; one
// person's two diets stay together ("vegetarian + gluten free").
const dietOf = c => real(c.diet).replace(/[.\s]+$/, '').split(/\s*[,;+&]\s*|\s+and\s+/i).filter(Boolean)
  .map(d => { const s = d.toLowerCase().replace(/-free\b/, ' free'); return /^(halal|kosher)$/.test(s) ? upper(s) : /^(veg|veggie)$/.test(s) ? 'vegetarian' : s; }).sort((a, b) => /free$/.test(a) - /free$/.test(b) || a.localeCompare(b)).join(' + ');
// The same words together: [[key, [item…]]], the commonest first.
const grouped = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, [...(m.get(k) || []), x]); } return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])); };

/* ------------------------------- a person's form ------------------------------- */
let expand = ''; // the person whose fold opens with their form: they were picked in a list of who has nothing noted
// js/pages/people.js: these fields go on the end of its form, foldCare puts them in the closed fold, readCare takes them
// off what the form gives back and returns the care to store (undefined: nothing noted, and nothing was).
export const careValues = p => { const c = careOf(p); return Object.fromEntries(KEYS.map(k => ['care_' + k, c[k]])); };
export const careFields = () => [
  { key: 'care_allergies', label: 'Allergies', placeholder: 'Nuts (severe), penicillin…' },
  { key: 'care_diet', label: 'Diet', list: DIETS, placeholder: 'Pick or type: Vegetarian, Halal…' },
  { key: 'care_contactName', label: 'Emergency contact', placeholder: 'Name, and who they are' },
  { key: 'care_contactPhone', label: 'Their phone', type: 'tel' },
  { key: 'care_access', label: 'Access needs', placeholder: 'Step-free, a quiet room…' },
  { key: 'care_notes', label: 'Anything else', type: 'textarea', rows: 2 },
];
export function foldCare(form, p) {
  const c = careOf(p), wraps = careFields().map(f => form.querySelector(`[data-key="${f.key}"]`).closest('.field'));
  const open = !!(p && p.id && expand === p.id); expand = '';
  form.querySelector('.form-actions').before(h('details', { class: 'twirl ml-fold cd-fold', open },
    h('summary', null, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, NAME), h('span', { class: 'twirl-sub' }, filled(c) ? 'Noted' : 'Nothing noted yet'))),
    h('div', { class: 'twirl-body' }, wraps, h('p', { class: 'muted small' }, STAYS))));
  if (open) form.querySelector('[data-key=care_allergies]').focus();
}
export function readCare(v, was) {
  const care = { ...(was && typeof was === 'object' ? was : {}) };
  for (const k of KEYS) { care[k] = text(v['care_' + k]); delete v['care_' + k]; }
  return was || filled(care) ? care : undefined;
}

/* ------------------------------- a person's sheet ------------------------------- */
const call = (phone, who) => (/\d/.test(phone) ? h('a', { class: 'icon-btn bk-quick', href: telUrl(phone), 'aria-label': `Call ${who}` }, '📞') : null);
// One closed line, only when something is noted; else null.
let shownOpen = '';
export function careLine(p) {
  const c = careOf(p); if (!filled(c)) return null;
  const sub = [real(c.allergies) && 'Allergies', real(c.diet) && 'diet', (c.contactName || c.contactPhone) && 'emergency contact', c.access && 'access needs', c.notes && 'notes'].filter(Boolean).join(', ') || 'Nothing to look out for';
  const kv = (k, v) => v && h('div', null, h('span', { class: 'muted' }, k), h('span', { class: 'prewrap' }, v));
  return h('details', { class: 'twirl ml-fold cd-line', open: shownOpen === p.id, ontoggle: e => { shownOpen = e.currentTarget.open ? p.id : shownOpen === p.id ? '' : shownOpen; } },
    h('summary', { 'data-fk': 'cd-line' }, h('span', null), h('span', null, h('span', { class: 'twirl-name' }, TITLE), h('span', { class: 'twirl-sub' }, upper(sub)))),
    h('div', { class: 'twirl-body' }, h('div', { class: 'kv pp-kv' }, kv('Allergies', c.allergies), kv('Diet', c.diet), kv('Emergency contact', c.contactName),
      c.contactPhone && h('div', null, h('span', { class: 'muted' }, 'Their phone'), /\d/.test(c.contactPhone) ? h('a', { href: telUrl(c.contactPhone) }, c.contactPhone) : h('span', null, c.contactPhone)),
      kv('Access needs', c.access), kv('Anything else', c.notes)), h('p', { class: 'muted small' }, STAYS)));
}

/* ------------------------------- a line-up's list ------------------------------- */
const lineup = b => [...new Set(Array.isArray(b.people) ? b.people : [])].map(id => byId('people', id)).filter(Boolean).map(p => ({ p, c: careOf(p) }));
const allergic = l => l.filter(x => real(x.c.allergies));
const diets = l => grouped(l.filter(x => dietOf(x.c)), x => dietOf(x.c));
const dietLine = l => diets(l).map(([d, xs]) => `${xs.length} ${d}`).join(', '); // "2 vegetarian, 1 vegan"
// What the caterer needs: diets and allergies, with nobody named unless asked. Someone with both reads as one person.
export function cateringText(b, names = false) {
  const l = lineup(b), also = x => (dietOf(x.c) ? ` (${dietOf(x.c)})` : ''), al = allergic(l), ds = diets(l), none = l.filter(x => !x.c.diet && !x.c.allergies).length;
  return [`Catering for ${bookingTitle(b)}${b.date ? ', ' + fmtShort(b.date) : ''}`, plural(l.length), '',
    'Allergies:' + (al.length ? '' : ' none noted'),
    ...(names ? al.map(x => `- ${nameOf(x.p)}: ${x.c.allergies}${also(x)}`) : grouped(al, x => upper(x.c.allergies) + also(x)).map(([t, xs]) => `- ${plural(xs.length)}: ${t}`)),
    'Diets:' + (ds.length ? names ? '' : ' ' + dietLine(l) : ' none noted'),
    ...(names ? ds.map(([d, xs]) => `- ${upper(d)}: ${xs.map(x => nameOf(x.p)).join(', ')}`) : []),
    none && `Nothing noted yet for ${plural(none)}.`].filter(s => s !== false && s !== 0).join('\n');
}

export function openCareDetails(bookingId) {
  if (!byId('bookings', bookingId)) return;
  let names = false, unsub = null, queued = false; const folds = {};
  const body = h('div', { class: 'aw cd' });
  const s = sheet(TITLE, body, { onClose: () => { if (unsub) unsub(); unsub = null; } });
  const people = () => import('./pages/people.js');
  const row = (p, line, ...end) => h('div', { class: 'bk-person' }, h('div', { class: 'bk-row-main' },
    h('button', { type: 'button', class: 'bk-link', 'data-fk': 'cd-' + p.id, 'aria-label': `${nameOf(p)}: open their card`, onclick: () => people().then(m => m.openPerson(p.id)) }, nameOf(p)), h('div', null, line)), ...end);
  const part = (cls, title, rows) => rows.length > 0 && h('section', { class: cls }, h('h3', null, title), h('div', { class: 'bk-rows' }, rows));
  const fold = (key, name, open, ...kids) => h('details', { class: 'twirl ml-fold', open: folds[key] ?? open, ontoggle: e => { folds[key] = e.currentTarget.open; } },
    h('summary', { 'data-fk': 'cd-f-' + key }, h('span', null), h('span', { class: 'twirl-name' }, name)), h('div', { class: 'twirl-body' }, ...kids));
  function draw() {
    queued = false;
    const b = byId('bookings', bookingId); if (!b) return s.close();
    const a = document.activeElement, key = a && body.contains(a) ? a.dataset.fk || a.id : '';
    const l = lineup(b), al = allergic(l), ds = diets(l), food = al.length + ds.length > 0;
    const contacts = l.filter(x => x.c.contactName || x.c.contactPhone), other = l.filter(x => x.c.access || x.c.notes), blank = l.filter(x => !filled(x.c)), any = blank.length < l.length;
    const tick = h('input', { type: 'checkbox', id: 'cd-names', checked: names, onchange: e => { names = e.target.checked; } });
    body.replaceChildren(...[
      any ? h('div', { class: 'aw-head' },
        h('p', { class: 'aw-answer', role: 'status' }, food ? [al.length && `${plural(al.length)} with allergies`, dietLine(l)].filter(Boolean).join(' · ') : 'No allergies or diets noted.'))
        : empty(l.length ? 'Note what people can’t eat and who to call in an emergency. Pick who to start with.' : 'Nobody is on this booking yet. Pick people in its line-up first.'),
      food && h('div', { class: 'actions cd-copy' }, h('button', { type: 'button', class: 'btn primary', id: 'cd-copy', onclick: () => copyText(cateringText(byId('bookings', bookingId) || b, names), names ? 'Copied for catering, with names' : 'Copied for catering, without names') }, '⧉ Copy for catering'),
        h('label', { class: 'check' }, tick, h('span', null, 'With names'))),
      part('cd-allergies', 'Allergies', al.map(({ p, c }) => row(p, c.allergies))),
      part('cd-diets', 'Diets', ds.map(([d, xs]) => h('div', { class: 'bk-person' }, h('div', { class: 'bk-row-main' }, h('strong', null, `${xs.length} ${d}`), h('div', { class: 'muted small' }, xs.map(x => nameOf(x.p)).join(', ')))))),
      part('cd-contacts', 'Emergency contacts', contacts.map(({ p, c }) => row(p, [c.contactName, c.contactPhone].filter(Boolean).join(' · '), call(c.contactPhone, `${c.contactName || 'the emergency contact'}, for ${nameOf(p)}`)))),
      other.length > 0 && fold('other', `Access and notes (${other.length})`, false, h('div', { class: 'bk-rows' }, other.map(({ p, c }) => row(p, [c.access, c.notes].filter(Boolean).join(' · '))))),
      blank.length > 0 && fold('blank', `Nothing noted (${blank.length})`, !any, blank.map(({ p }) => h('button', { type: 'button', class: 'card tap aw-row', 'data-fk': 'cd-add-' + p.id, 'aria-label': `Add care details for ${nameOf(p)}`, onclick: () => people().then(m => { expand = p.id; m.editPerson(byId('people', p.id) || p); }) }, h('span', { class: 'aw-top' }, h('strong', null, nameOf(p)), h('span', { class: 'aw-dates' }, '+ Add'))))),
      h('p', { class: 'muted small' }, STAYS),
    ].filter(Boolean));
    if (key) (body.querySelector(`[data-fk="${CSS.escape(key)}"]`) || body.querySelector('#' + CSS.escape(key)) || body.querySelector('summary, .bk-link'))?.focus({ preventScroll: true });
  }
  draw();
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'Allergies and diets', text: 'Who on this line-up has an allergy, then how many have each diet.', target: ['.cd .aw-answer', '.cd .empty'] },
  { title: 'Copy for catering', text: 'Diets and allergies as text, with nobody named. Tick With names to name people.', target: ['.cd-copy'] },
  { title: 'Emergency contacts', text: 'Tap 📞 to call.', target: ['.cd-contacts'] },
]);
