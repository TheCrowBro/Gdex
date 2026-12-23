// "⋯ More": a page's less-used tools in a small menu under one button, so the head of a page keeps only its title and
// its main button (+ New, + Add). Tourbook's own (Vdex has one of the same shape; the two share no code).
//
// moreButton(items, { name, fk }) → a ghost button, or null when no item is shown. items: { ico, label, sub (one line on
// what it does), onclick, id, show } (falsy items and those with show: false are left out). The menu lists them by name. name is the button's
// accessible name and the menu's ("More booking tools"); fk is the button's data-fk, so a sheet a tool opens gives the
// focus back to the button drawn again in its place after a redraw.
//
// The menu is a card under the button, right-aligned with it, flipped above it where there is no room below, never off
// the side of a narrow screen. Choosing a tool closes the menu and puts the focus on More first, then runs the tool. It
// closes on a tap anywhere else, More again, a real scroll (only when the page moved since it opened), a resize,
// Escape, Tab, a page change or a redraw (its button gone), and when a sheet or a walkthrough opens over it. Keyboard:
// Enter or ↓ on More opens it on its first item; ↑ ↓ Home End move; every key in the menu is the menu's (← → do not
// turn the section menu under it). closeMore() closes whichever is open (the ☰ menu and the search call it).
import { h, byName } from './util.js';

let open = null, made = 0;

export function closeMore(focus = false) {
  const m = open; if (!m) return;
  open = null;
  if (!focus && m.el.contains(document.activeElement)) focus = true; // the focus is never left on a menu that is gone
  m.off(); m.el.remove(); m.btn.setAttribute('aria-expanded', 'false');
  if (!focus) return;
  const b = m.btn.isConnected ? m.btn : m.fk ? document.querySelector(`[data-fk="${CSS.escape(m.fk)}"]`) : null;
  if (b) b.focus({ preventScroll: true });
}
export const moreOpen = () => !!open;

// Something modal over the button: a sheet it is not in (or one opened over its own), a walkthrough, the ☰ menu, the search.
const covered = btn => { const top = [...document.querySelectorAll('.sheet-back')].pop(); return !!(top && !top.contains(btn)) || !!document.querySelector('.tour, .menu-back:not([hidden])'); };

function openMenu(btn, list, name) {
  if (open && open.btn === btn) return closeMore(true);
  closeMore(false);
  const fk = btn.dataset.fk || '';
  const el = h('div', { class: 'more-menu' + (btn.closest('.sheet-back') ? ' more-over' : ''), role: 'menu', 'aria-label': name },
    list.map(it => {
      const n = ++made, sid = it.sub ? `more-sub-${n}` : null;
      return h('button', { class: 'more-item', type: 'button', role: 'menuitem', tabindex: '-1', id: it.id || null, 'aria-labelledby': `more-name-${n}`, 'aria-describedby': sid,
        onclick: () => { closeMore(true); it.onclick(); } },
      h('span', { class: 'more-ico', 'aria-hidden': 'true' }, it.ico || ''),
      h('span', { class: 'more-text' }, h('span', { class: 'more-name', id: `more-name-${n}` }, it.label), it.sub && h('span', { class: 'more-sub', id: sid }, it.sub)));
    }));
  const items = () => [...el.querySelectorAll('[role=menuitem]')];
  el.addEventListener('keydown', e => {
    e.stopPropagation(); // the menu's own: ← → must not turn the section menu under it
    const all = items(), at = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeMore(true); }
    else if (e.key === 'Tab') { e.preventDefault(); closeMore(true); }
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
      all[to]?.focus({ preventScroll: true });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault();
  });
  // A scroll closes it only when the page (or a box holding More) really moved since it opened: a scroll event still on
  // its way from the scroll that brought More into view is not a move.
  const x0 = scrollX, y0 = scrollY;
  const away = e => { if (!el.contains(e.target) && !btn.contains(e.target)) closeMore(false); };
  const gone = () => closeMore(false);
  const scrolled = e => {
    const t = e.target;
    if (t && t.nodeType === 1) { if (!el.contains(t) && t.contains(btn)) closeMore(false); }
    else if (Math.abs(scrollX - x0) > 2 || Math.abs(scrollY - y0) > 2) closeMore(false);
  };
  // Its button drawn again or gone (another page, a redraw), or a sheet or walkthrough over it: the menu goes.
  let watch = 0;
  const look = () => { if (!btn.isConnected || covered(btn)) closeMore(false); else watch = requestAnimationFrame(look); };
  document.addEventListener('pointerdown', away, true); addEventListener('resize', gone); addEventListener('scroll', scrolled, { passive: true, capture: true });
  const off = () => { cancelAnimationFrame(watch); document.removeEventListener('pointerdown', away, true); removeEventListener('resize', gone); removeEventListener('scroll', scrolled, { capture: true }); };
  open = { el, btn, fk, off };
  document.body.append(el);
  const r = btn.getBoundingClientRect(), w = el.offsetWidth, hgt = el.offsetHeight, below = innerHeight - r.bottom - 8, above = r.top - 8;
  const up = hgt > below && above > below;
  el.style.maxHeight = `${Math.max(120, Math.floor((up ? above : below) - 6))}px`;
  el.style.top = up ? `${Math.round(Math.max(8, r.top - 6 - Math.min(hgt, above - 6)))}px` : `${Math.round(r.bottom + 6)}px`;
  el.style.left = `${Math.round(Math.max(8, Math.min(r.right - w, innerWidth - w - 8)))}px`;
  if (up) el.classList.add('more-up');
  btn.setAttribute('aria-expanded', 'true');
  items()[0]?.focus({ preventScroll: true });
  watch = requestAnimationFrame(look);
}

export function moreButton(items, { name = 'More tools', fk = null } = {}) {
  const list = byName((items || []).filter(it => it && it.show !== false), it => it.label);
  if (!list.length) return null;
  const btn = h('button', { class: 'btn ghost more-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': name, 'data-fk': fk,
    onclick: () => openMenu(btn, list, name),
    onkeydown: e => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); openMenu(btn, list, name); } } },
  h('span', { class: 'more-dots', 'aria-hidden': 'true' }, '⋯'), ' More');
  return btn;
}
window.tourbookMore = { close: closeMore, isOpen: moreOpen };
