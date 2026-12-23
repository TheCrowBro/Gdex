// My card: the person's contact card as a big QR code, a main page for every role (the section 'card', which
// js/roles.js puts on every menu). Under the code, their name and the details the code holds; then
// Show big (the code alone on a plain white screen, as large as fits, the screen kept on), Share (the device's own share
// sheet: the .vcf file, or the card as text where files cannot be shared; left out where the device has no share), Save
// as a file (.vcf) and Edit your details (the form Settings uses). The card is Settings' own (vcard, hasCard, qrFor,
// saveCard and editProfile from js/pages/settings.js), so the two never differ. Nothing is sent anywhere: a phone that
// scans the code reads it off the screen, and Share hands the card to the device.
import { h, toast, safeUrl } from '../util.js';
import { moreButton } from '../more-menu.js';
import { plusItems, plusSteps } from '../plus.js';
import { db } from '../store.js';
import { sectionName, cardAudience } from '../roles.js';
import { fileName } from '../print.js';
import { keepAwake, letSleep } from '../tools-ui.js';
import { vcard, hasCard, qrFor, saveCard, editProfile } from './settings.js';

const txt = v => String(v ?? '').trim();
// The name on the card: the person's, else the business, band or project (as the vCard's FN).
const nameOf = p => txt(p.name).replace(/\s+/g, ' ') || txt(p.business);
// What they do and the business under the name (the business only when it is not the name already: no name, or the
// same words as the name, as a solo artist's project often is).
const subOf = p => { const biz = txt(p.business); return [txt(p.role), biz.replace(/\s+/g, ' ').toLowerCase() !== nameOf(p).toLowerCase() ? biz : ''].filter(Boolean).join(' · '); };
// The ways to reach them, as the vCard holds them: a website only when it is a web address (vcard() leaves out any other).
const linesOf = p => [
  ['📞', 'Phone', txt(p.phone)],
  ['✉️', 'Email', txt(p.email)],
  ['🌐', 'Website', safeUrl(txt(p.website)) ? txt(p.website) : ''],
  ['📍', 'Based in', txt(p.location)],
  ['📮', 'Postal address', txt(p.address)],
].filter(l => l[2]);
// An email or a web address may break after a dot, an @ or a slash, never inside a word (a narrow phone, large text).
const breakable = v => v.split(/([.@/])/).flatMap(part => (/^[.@/]$/.test(part) ? [part, h('wbr')] : part ? [part] : []));
// The card as plain text, for a share sheet that takes no files.
const cardText = p => [nameOf(p), subOf(p), ...linesOf(p).map(l => l[2])].filter(Boolean).join('\n');
const fileOf = p => fileName(p.name || p.business || 'Contact', 'vcf'); // as Save as a file names it (settings.js saveCard)
// What is missing before there is a card (hasCard: a name, and a way to reach them).
function missing(p) {
  const who = !!(txt(p.name) || txt(p.business)), how = !!(txt(p.phone) || txt(p.email) || safeUrl(txt(p.website))); // a website only when it is a web address, as hasCard() counts it
  if (who && !how) return 'Add a phone number, an email or a website';
  if (how && !who) return 'Add your name, or your business, band or project name';
  return 'Add your name (or your business, band or project name) and a phone number, an email or a website';
}

// The code drawn last, so the redraw after every change to the data shows it at once.
let last = { text: '', svg: '' };
function code(text, box, cls) {
  const put = svg => box.replaceChildren(h('div', { class: cls, html: svg }));
  if (last.text === text) { put(last.svg); return box; }
  box.append(h('span', { class: 'small' }, 'Making the code…'));
  // No code drawn: the box is no longer an image of one, so a screen reader reads the sentence instead.
  qrFor(text).then(svg => { last = { text, svg }; put(svg); }).catch(() => { box.removeAttribute('role'); box.removeAttribute('aria-label'); box.replaceChildren(h('span', { class: 'small' }, 'Too much for a QR code: shorten your details.')); });
  return box;
}

/* ------------------------------- share ------------------------------- */
const canShare = () => typeof navigator.share === 'function';
async function shareCard() {
  const p = db.profile;
  if (!hasCard(p)) return;
  const name = nameOf(p), file = new File([vcard(p)], fileOf(p), { type: 'text/vcard' });
  let files = false;
  try { files = !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch { files = false; }
  try { await navigator.share(files ? { files: [file], title: name } : { title: name, text: cardText(p) }); }
  catch (e) { if (!e || e.name !== 'AbortError') toast('The card could not be shared from here. Save it as a file instead.'); }
}

/* ------------------------------- Show big ------------------------------- */
// The code alone on a plain white screen, over everything (the app under it inert), the screen kept on while it shows
// (the tools' wake lock, asked again when Tourbook comes back into sight). A tap anywhere, Escape, ✕ Close or Back closes
// it: it adds an entry to the browser's history, which Back takes away, and which a close of any other kind takes
// away too. The focus goes back to Show big.
let big = null, backing = 0; // backing: Back pressed by the code itself, whose popstate is not the person's
window.addEventListener('popstate', () => { if (backing) { backing--; return; } if (big) big.close({ popped: true }); });
function showBig() {
  const p = db.profile;
  if (hasCard(p)) openBig({ text: vcard(p), title: `${sectionName('card', 'My card')}, big screen`, alt: `QR code: the contact card of ${nameOf(p)}`, name: nameOf(p), lines: ['Tap anywhere to close.'], tap: true });
}
// The same screen for any code (js/tip-jar.js too): lines go under the name; tap: a tap anywhere closes it.
export function openBig({ text, title, alt, name, lines = [], tap = false }) {
  if (big) return;
  const app = document.getElementById('app'), wasInert = !!(app && app.inert);
  // data-fk: ✕ Close stands for Show big, so a sheet that opened under it gives the focus to Show big when it closes.
  const shut = h('button', { type: 'button', class: 'cd-big-close', id: 'cd-big-close', 'data-fk': 'cd-big' }, '✕ Close');
  const el = h('div', { class: 'cd-big' + (tap ? '' : ' cd-big-still'), role: 'dialog', 'aria-modal': 'true', 'aria-label': title, 'aria-describedby': 'cd-big-help' },
    code(text, h('div', { class: 'cd-big-code', role: 'img', 'aria-label': alt }), 'cd-big-svg'),
    h('div', { class: 'cd-big-words' },
      name && h('p', { class: 'cd-big-name' }, name),
      h('div', { id: 'cd-big-help' }, lines.map(l => h('p', { class: 'cd-big-help' }, l))),
      shut));
  let pushed = false;
  const keys = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); state.close(); }
    else if (e.key === 'Tab') { e.preventDefault(); shut.focus(); } // the one control: the focus stays on it
  };
  const back = () => { if (document.visibilityState === 'visible') keepAwake(); }; // the browser lets the lock go while out of sight
  // The focus stays on ✕ Close: a sheet that opens under it (the question when Tourbook comes back after hours) cannot take
  // it to a button no one can see, which Enter would then press.
  const guard = e => { if (!el.contains(e.target)) shut.focus({ preventScroll: true }); };
  const state = {
    close({ popped = false } = {}) {
      if (big !== state) return;
      big = null;
      el.remove(); document.body.classList.remove('cd-big-on');
      if (app) app.inert = wasInert || !!document.querySelector('.sheet-back, .tour'); // a sheet that opened under it (the question at a return) keeps the app out of reach
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('visibilitychange', back);
      document.removeEventListener('focusin', guard, true);
      letSleep();
      if (pushed && !popped && history.state && history.state.tourbookBig) { backing++; history.back(); }
      // The focus back on Show big, or on a sheet that opened under it and is now on top.
      ([...document.querySelectorAll('.sheet-back .sheet')].pop() || document.getElementById('cd-big'))?.focus({ preventScroll: true });
    },
  };
  big = state;
  (tap ? el : shut).addEventListener('click', () => state.close());
  document.addEventListener('keydown', keys, true);
  document.addEventListener('visibilitychange', back);
  document.addEventListener('focusin', guard, true);
  try { history.pushState({ tourbookBig: true }, ''); pushed = true; } catch { /* no history here: a tap and Escape still close it */ }
  document.body.append(el); document.body.classList.add('cd-big-on');
  if (app) app.inert = true;
  keepAwake();
  shut.focus();
}

/* ------------------------------- the page ------------------------------- */
export const card = {
  id: 'card', label: 'My card', icon: '🪪',
  render(root) {
    const p = db.profile, page = sectionName('card', 'My card'), who = cardAudience();
    const head = h('div', { class: 'page-head' }, h('h1', { id: 'cd-title', tabindex: '-1' }, page));
    const edit = primary => h('button', { type: 'button', class: 'btn ' + (primary ? 'primary' : 'ghost'), id: 'cd-edit', onclick: () => editProfile() }, '✎ Edit your details');
    // Leaving the page (not a redraw of it) closes Show big.
    const cleanup = () => { if (big && window.logiPage && window.logiPage() !== 'card') big.close(); };
    if (!hasCard(p)) {
      root.append(head, h('div', { class: 'cd-wrap' }, h('div', { class: 'empty cd-empty' },
        h('p', null, `${missing(p)}, and your card is ready to show ${who}: they scan it with their phone camera to save your details.`),
        edit(true))));
      return cleanup;
    }
    const sub = subOf(p), lines = linesOf(p);
    // Show big and Edit your details stay on the page; Share and the .vcf file are under ⋯ More in the head.
    head.append(moreButton([
      canShare() && { ico: '↗', label: 'Share', sub: 'With your phone’s own share sheet', id: 'cd-share', onclick: shareCard },
      { ico: '⤓', label: 'Save .vcf', sub: 'The card as a file any phone or address book opens', id: 'cd-vcf', onclick: () => saveCard() },
      ...plusItems('card'),
    ], { name: 'More card tools', fk: 'cd-more' }));
    root.append(head, h('div', { class: 'cd-wrap' },
      h('p', { class: 'small muted cd-lead' }, `Show it to ${who}: they scan it with their phone camera, and your details go straight into their contacts.`),
      h('div', { class: 'card cd-card' },
        code(vcard(p), h('div', { class: 'qr cd-qr', role: 'img', 'aria-label': `QR code: the contact card of ${nameOf(p)}` }), 'cd-qr-svg'),
        h('div', { class: 'cd-who' },
          h('strong', { class: 'cd-name' }, nameOf(p)),
          sub && h('span', { class: 'cd-sub' }, sub),
          lines.length > 0 && h('ul', { class: 'cd-lines', 'aria-label': 'On the card' }, lines.map(([icon, label, value]) => h('li', null,
            h('span', { class: 'cd-ico', 'aria-hidden': 'true' }, icon), h('span', { class: 'sr-only' }, label + ': '), h('span', { class: 'cd-val' }, label === 'Email' || label === 'Website' ? breakable(value) : value)))))),
      h('div', { class: 'actions cd-actions' },
        h('button', { type: 'button', class: 'btn primary', id: 'cd-big', 'data-fk': 'cd-big', 'aria-haspopup': 'dialog', onclick: showBig }, '⛶ Show big'),
        edit(false)),
      h('p', { class: 'small muted cd-note' }, 'Everything under the code is in it. Nothing is sent anywhere: a phone reads it off your screen. Same card as in Settings → Your details.')));
    return cleanup;
  },
  tutorial: () => {
    const page = sectionName('card', 'My card'), who = cardAudience();
    if (!hasCard(db.profile)) return [
      { title: page, text: `Your contact card, as a big QR code for ${who} to scan with their phone camera. It needs your name and a way to reach you first.`, target: ['#page .page-head'] },
      { title: 'Edit your details', text: 'Your name (or your business, band or project name) and a phone number, an email or a website make the card. It is the same form as Settings → Your details.', target: ['#cd-edit'] },
    ];
    return [
      { title: page, text: `Your contact card, ready to show ${who}.`, target: ['#page .page-head'] },
      { title: 'The code', text: 'Your contact card as a QR code. Most phone cameras offer to save it as a contact as soon as they see it, with no app and no internet.', target: ['.cd-qr'] },
      { title: 'What it holds', text: 'Your name and the details under the code, and nothing else. Change them with Edit your details and the code follows.', target: ['.cd-who'] },
      { title: 'Show big', text: 'The code alone on a plain white screen, as big as will fit, to scan from across a table or in a dark room. The screen stays on. Tap anywhere, press Escape or go Back to close it.', target: ['#cd-big'] },
      { title: 'Under More', text: (canShare() ? 'Share sends the card with your phone’s own share sheet: a message, an email, AirDrop or whatever it offers. ' : '') + 'Save .vcf saves the card as a file, which any phone, address book or email program opens.', target: ['#page .page-head .more-btn'] },
      ...plusSteps('card', '#page .page-head .more-btn'),
      { title: 'Edit your details', text: 'The same details as Settings → Your details: change them here or there.', target: ['#cd-edit'] },
    ];
  },
};
