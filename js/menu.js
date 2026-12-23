// The menu: the panel that slides in from the inline end when ☰ at the top right is tapped. Its markup is in index.html,
// so its rows keep the ids the top bar's buttons had (#helpBtn, #installBtn, #displayBtn, #cloudBtn with #cloudLabel)
// and are there from the start for whoever wires, shows or points at them (js/app.js, js/install.js, js/backup.js,
// Settings → About's Install). This module, fetched the first time ☰ is tapped, opens and closes it, keeps the keyboard
// inside it while it is open, writes the backup status at its top and the version at its foot, and draws the rows other
// features add (setExtraRows, below).
//
// Rows other features add (Send feedback, What's new): js/app.js lists them in MENU_ROWS and hands them over with
// setExtraRows([{ id, ico, name, sub, run }]) before each open. All the rows, these included, are in alphabetical order; run() is called after the menu has closed, like every row.
import { h, byName } from './util.js';
import { VERSION, BUILD } from './version.js';
import { backupStatus, onBackupChange } from './backup.js';

const back = document.getElementById('menuBack'), panel = document.getElementById('menu'), btn = document.getElementById('menuBtn'), app = document.getElementById('app');
let open = false, wasInert = false, offBackup = null, watch = null;
export const isOpen = () => open;

/* ------------------------------- the rows other features add ------------------------------- */
let extra = [], drawnExtra = null;
export function setExtraRows(rows) { extra = (rows || []).filter(r => r && r.id && r.name && typeof r.run === 'function'); }
function drawExtra() {
  const box = panel.querySelector('.menu-list');
  const key = extra.map(r => r.id + '|' + r.name + '|' + (r.sub || '')).join('\n');
  if (!box || (drawnExtra !== null && key === drawnExtra)) return;
  drawnExtra = key;
  box.querySelectorAll('[data-extra]').forEach(el => el.remove());
  const rows = [...box.querySelectorAll('.menu-row'), ...extra.map(r => h('button', { id: r.id, class: 'menu-row', type: 'button', 'data-extra': '', onclick: () => r.run() },
    h('span', { class: 'menu-ico', 'aria-hidden': 'true' }, r.ico || ''),
    h('span', { class: 'menu-text' }, h('span', { class: 'menu-name' }, r.name), r.sub && h('span', { class: 'menu-sub' }, r.sub))))];
  box.append(...byName(rows, el => el.querySelector('.menu-name').textContent));
}

/* ------------------------------- the status at the top ------------------------------- */
// backup.js's state in a sentence, with a coloured dot; a button to the Backups sheet while something needs doing.
function paintStatus() {
  const old = document.getElementById('menuStatus');
  if (!old) return;
  let s;
  try { s = backupStatus(); } catch (e) { console.error(e); return; }
  const kids = [h('span', { class: 'menu-text' }, h('strong', { id: 'menuStatusTitle', class: 'menu-name' }, s.title), h('span', { id: 'menuStatusText', class: 'menu-sub' }, s.text || ''))];
  const el = s.act
    ? h('button', { id: 'menuStatus', class: 'menu-status', type: 'button', 'data-state': s.state, onclick: () => document.getElementById('cloudBtn')?.click() }, ...kids)
    : h('div', { id: 'menuStatus', class: 'menu-status', 'data-state': s.state }, ...kids);
  const had = document.activeElement === old;
  old.replaceWith(el);
  if (had) (s.act ? el : panel.querySelector('.menu-row:not([hidden])'))?.focus({ preventScroll: true });
}

/* ------------------------------- the keyboard ------------------------------- */
// What Tab and the arrows move between: ✕, the status while it is a button, and the rows that are shown. The keys are
// taken before the page sees them (the section menu behind turns on the arrows).
const items = () => [...panel.querySelectorAll('button:not([disabled])')].filter(el => el.offsetParent !== null);
const keys = e => {
  const key = e.key || '';
  if (key === 'Escape') { e.preventDefault(); e.stopPropagation(); return closeMenu(); }
  if (key.startsWith('Arrow')) e.stopPropagation();
  const up = key === 'ArrowUp' || (key === 'Tab' && e.shiftKey), down = key === 'ArrowDown' || (key === 'Tab' && !e.shiftKey);
  const ends = key === 'Home' || key === 'End';
  if (!up && !down && !ends) return;
  const list = items(), at = list.indexOf(document.activeElement);
  if (!list.length) return;
  e.preventDefault(); e.stopPropagation();
  if (ends) return list[key === 'Home' ? 0 : list.length - 1].focus();
  list[at < 0 ? (up ? list.length - 1 : 0) : (at + (up ? -1 : 1) + list.length) % list.length].focus();
};

// Something modal on screen besides the menu: it never opens under one, and one that opens over it closes it.
const covered = () => !!document.querySelector('.sheet-back, .tour');

// Opens only while the page itself can be used: if a sheet, a walkthrough, the start or the role picker has come up by
// the time this file arrives, the menu stays shut instead of opening underneath it. An open More closes first.
export function openMenu() {
  if (open || covered() || (app && app.inert)) return;
  window.tourbookMore?.close(false);
  open = true;
  document.getElementById('menuVersion').textContent = `Tourbook ${VERSION}${BUILD !== 'dev' ? ' · build ' + BUILD : ''}`;
  drawExtra(); paintStatus();
  offBackup = onBackupChange(paintStatus);
  back.hidden = false; panel.scrollTop = 0;
  btn.setAttribute('aria-expanded', 'true'); document.body.classList.add('menu-open');
  wasInert = !!(app && app.inert); if (app) app.inert = true; // the page behind is out of reach, as under a sheet
  document.addEventListener('keydown', keys, true);
  // A sheet or a walkthrough that opens over it on its own (the start, a licence sheet, "Did you see them?") closes it
  // first, leaving the focus to what opened.
  watch = new MutationObserver(() => { if (open && covered()) closeMenu({ focus: false }); });
  watch.observe(document.body, { childList: true });
  (panel.querySelector('.menu-row:not([hidden])') || panel).focus({ preventScroll: true }); // it slides in: nothing should scroll to meet it
}

// Closes at once; the focus goes back to ☰, so whatever opens next (a sheet) returns it there too.
export function closeMenu({ focus = true } = {}) {
  if (!open) return;
  open = false;
  if (watch) { watch.disconnect(); watch = null; }
  if (offBackup) { offBackup(); offBackup = null; }
  back.hidden = true;
  btn.setAttribute('aria-expanded', 'false'); document.body.classList.remove('menu-open');
  document.removeEventListener('keydown', keys, true);
  if (app) app.inert = covered() ? true : wasInert; // a sheet that came up over it keeps the page inert
  if (focus) btn.focus({ preventScroll: true });
}

// The backdrop and ✕ close it. The backdrop closes on the whole tap, not its first touch: the tap would otherwise
// finish on the page that has just come back underneath. Choosing a row closes the menu first (this listener runs in
// the capture phase, before the row's own), and then the row does what it does: the tutorial, Install, a sheet.
let downOnBack = false;
back.addEventListener('pointerdown', e => { downOnBack = e.target === back; });
back.addEventListener('click', e => { if (e.target === back && downOnBack) closeMenu(); downOnBack = false; });
panel.addEventListener('click', e => { if (e.target.closest('.menu-row, #menuClose, button.menu-status')) closeMenu(); }, true);
// The page behind does not scroll under the menu.
for (const type of ['wheel', 'touchmove']) back.addEventListener(type, e => { if (e.ctrlKey || (e.touches && e.touches.length > 1)) return; if (e.target === back || panel.scrollHeight <= panel.clientHeight) e.preventDefault(); }, { passive: false });
