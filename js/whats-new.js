// What's new (the owner, 27 November 2026: "Patch notes message when opening but have an easy way to close if people want
// to ignore it."). The notes are js/release-notes.js NOTES, newest first.
// - After an update, a device that used Tourbook before sees one card, once, with the bullets of the entries it has not
//   seen (newest first, at most the 3 latest), each entry's longer items folded under "and more". One big Close, ✕ and
//   Escape close it, and the latest counts as seen.
// - Never on a first run (js/app.js says so: the welcome tour not seen, or a start under way): everything is new, so the
//   latest counts as seen at once. A device with no key that has used Tourbook came from before the notes: it has seen none.
// - Never over a sheet, a walkthrough card, a start or "Who’s using Tourbook?": it waits until the screen is clear.
// - showWhatsNew() (Settings' What's new, and the top bar's menu) shows every entry whenever someone wants them.
// The last id seen is kept on the device only, under tourbook-seen-release: not in the database or backups, and Erase
// this device removes it (store.eraseAll removes every tourbook- key it does not keep).
import { h, sheet } from './util.js';
import { NOTES } from './release-notes.js';

const KEY = 'tourbook-seen-release';
const LATEST = NOTES.length ? NOTES[0].id : 0;
const TITLE = 'What’s new';
const read = () => { try { return localStorage.getItem(KEY); } catch { return String(LATEST); } };
const markSeen = () => { try { localStorage.setItem(KEY, String(LATEST)); } catch { /* blocked storage */ } };
const dayOf = iso => { try { return new Date(iso + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return iso; } };

function card(entries, intro) {
  let close = null;
  const body = h('div', { class: 'stack wn' },
    h('p', { class: 'muted' }, intro),
    entries.map(n => h('section', { class: 'wn-entry', 'aria-label': dayOf(n.date) },
      entries.length > 1 && h('h3', { class: 'wn-date' }, dayOf(n.date)),
      h('ul', { class: 'wn-list' }, n.bullets.map(b => h('li', null, b))),
      (n.more || []).length > 0 && h('details', { class: 'wn-more' }, h('summary', null, 'and more'), h('ul', { class: 'wn-more-list' }, n.more.map(b => h('li', null, b)))))),
    h('button', { type: 'button', class: 'btn primary wn-close', id: 'wn-close', onclick: () => close && close() }, 'Close'));
  ({ close } = sheet(TITLE, body, { onClose: markSeen }));
  setTimeout(() => { const b = document.getElementById('wn-close'); if (b && !b.closest('.sheet').contains(document.activeElement)) b.focus({ preventScroll: true }); }, 60);
}

// Every entry, newest first, whenever someone wants them.
export function showWhatsNew() {
  if (!NOTES.length) return;
  card(NOTES, 'The latest changes to Tourbook.');
}

// As Tourbook opens (js/app.js). first: a first run (the welcome tour not seen, or a start under way).
const busy = () => !!document.querySelector('.sheet-back, .tour') || (() => { try { return !!localStorage.getItem('tourbook-start'); } catch { return false; } })();
export function whatsNewAtOpen({ first = false } = {}) {
  if (!NOTES.length) return;
  if (first) { markSeen(); return; }
  const seen = Number(read());
  const unseen = NOTES.filter(n => !(n.id <= seen)).slice(0, 3); // no key (NaN): a device from before the notes, which has seen none
  if (!unseen.length) return;
  // The screen clear twice in a row, 400 ms apart, so a sheet Tourbook is about to put up as it opens goes first.
  let clear = 0;
  const wait = () => {
    if (busy()) clear = 0; else clear++;
    if (clear < 2) return setTimeout(wait, 400);
    if (Number(read()) >= LATEST) return; // seen meanwhile (another tab, Settings)
    card(unseen, 'Tourbook has been updated. Here’s what’s new:');
  };
  setTimeout(wait, 1200);
}
