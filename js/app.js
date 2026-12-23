import { h, toast, byName } from './util.js';
import { createDeck } from './deck.js';
import * as store from './store.js';
import { applyPrefs, openDisplaySettings } from './a11y.js';
import { initInstall } from './install.js';
import { initSearch, openSearch } from './search.js';
import { startTour, tourSeen } from './tour.js';
import { initClockBar } from './clock.js';
import { initUpdates } from './update.js';
import { bookings, dayTurned } from './pages/bookings.js';
import { roleChosen, menuSections, offMenu, startSection, sectionName, askSeen, moneyShown, roleId, roleNeedsLicence } from './roles.js';
// The licence (decisions §9): whether a section opens, starts the free days or is offered; switched off, everything opens.
import { LICENCE_EVENT, licenceOn, licenceNow, mayOpen, sectionMark, startFreeDays, toastStarted, canWrite, refreshLicence, initLicenceSource, firstRunSettled, termsDeclined, termsFirst } from './licence-state.js';
import { waitingShows, comingUp, tonightShows, showEnd } from './model.js';
import { actWord } from './roles.js'; // the menu's count of acts says the role's word: 7 bands, 7 artists, 7 acts

applyPrefs();
try { localStorage.removeItem('tourbook-tab'); } catch { /* blocked storage */ } // the section open last no longer decides where Tourbook opens
const help = () => import('./tutorials.js').then(m => m.openTutorial()); // the tutorials load on first use
document.getElementById('helpBtn')?.addEventListener('click', help);
window.logiHelp = help; // sheets show a ? too
document.getElementById('displayBtn')?.addEventListener('click', openDisplaySettings);
initInstall(document.getElementById('installBtn'));
// The top bar: logo · 🔍 · ☰ Menu. 🔍 (and "/", Ctrl+K or ⌘K) opens the search over the page (js/search.js); once the
// top bar has scrolled away, the section menu carries a small 🔍 of its own (#navSearch).
initSearch();
document.getElementById('searchBtn')?.addEventListener('click', () => openSearch());
{
  const top = document.querySelector('header.top'), small = document.getElementById('navSearch');
  small?.addEventListener('click', () => openSearch());
  if (top && small && 'IntersectionObserver' in window) new IntersectionObserver(([e]) => { small.hidden = e.isIntersecting; }).observe(top);
}
// ☰ opens the menu (js/menu.js, fetched on the first tap): a panel from the side whose rows are in index.html and keep
// the ids the top bar's buttons had (#helpBtn, #installBtn, #displayBtn, #cloudBtn: wired here and below as they were),
// then Settings. The menu closes itself before a row does its work.
// Rows other features add: list them here, { id, ico, name, sub, run }, in the order they go between Backups and
// Settings; run() is called once the menu has closed. For example
//   { id: 'feedbackBtn', ico: '✉', name: 'Send feedback', sub: 'Report a problem or suggest something', run: () => import('./feedback.js').then(m => m.openFeedback()) },
//   { id: 'whatsNewBtn', ico: '✨', name: 'What’s new', sub: 'The latest changes', run: () => import('./whats-new.js').then(m => m.showWhatsNew()) },
// Rows after the built-in ones (js/menu.js setExtraRows): feedback and the release notes, each fetched on the first tap.
const fromMenu = (file, fn) => () => { window.tourbookMenu?.close({ focus: false }); import(file).then(m => m[fn](), e => { console.error(e); toast('That could not be loaded. Check the connection and try again.'); }); };
const MENU_ROWS = [
  { id: 'feedbackBtn', ico: '💬', name: 'Send feedback', sub: 'Report a problem or share an idea', run: fromMenu('./feedback.js', 'openFeedback') },
  { id: 'whatsNewBtn', ico: '📝', name: 'What’s new', sub: 'The latest changes to Tourbook', run: fromMenu('./whats-new.js', 'showWhatsNew') },
];
let menu = null;
const openMenu = () => import('./menu.js').then(m => { menu = m; m.setExtraRows(MENU_ROWS); m.openMenu(); }, e => { console.error(e); toast('The menu could not be loaded. Check the connection and try again.'); });
document.getElementById('menuBtn')?.addEventListener('click', openMenu);
document.getElementById('menuClose')?.addEventListener('click', () => menu?.closeMenu());
document.getElementById('menuSettings')?.addEventListener('click', () => window.logiGo('settings'));
// Sheets, walkthroughs and the search close it first (js/tour.js, js/menu.js), so it is never left open under one.
window.tourbookMenu = { open: openMenu, close: opts => menu?.closeMenu(opts), isOpen: () => !!menu && menu.isOpen() };
initClockBar(document.getElementById('clockbar'));

// Tourbook always opens on Bookings (the calendar), so it loads with the app. Every other section is fetched and parsed the first
// time it is opened (the service worker keeps them all offline regardless), which keeps the start-up parse small.
// Sections are known by their id everywhere (window.logiGo('venues')), never by position: which ones are tracks on the
// section menu, and in what order, depends on the role (js/roles.js). A section off the role's menu opens all the same
// (from a link, or from the sleeve's bonus tracks) and sits on the record as a bonus track until you move on.
const section = (id, label, icon, load, count) => ({ id, label, icon, load, count });
// Each section's count shows as its "length" on the section menu's track list (and under Now playing).
const many = (list, one, more) => () => ({ n: (store.db[list] || []).length, one, many: more });
const ALL_TABS = [
  { id: bookings.id, label: bookings.label, icon: bookings.icon, page: bookings, count: () => ({ n: comingUp().length, one: 'coming up', many: 'coming up' }) }, // as Coming up counts: last night's show still to play too
  section('acts', 'Acts', '🎸', () => import('./pages/acts.js').then(m => m.acts), () => ({ ...many('acts')(), one: actWord(), many: actWord() + 's' })),
  section('people', 'People', '👥', () => import('./pages/people.js').then(m => m.people), many('people', 'person', 'people')),
  section('songs', 'Songs', '🎼', () => import('./pages/songs.js').then(m => m.songs), many('songs', 'song', 'songs')),
  section('sessions', 'Studio log', '🎙️', () => import('./pages/sessions.js').then(m => m.sessions), many('logs', 'take log', 'take logs')),
  section('backline', 'Backline', '🎛️', () => import('./pages/backline.js').then(m => m.backline), () => ({ n: store.db.gear.reduce((t, g) => t + store.qtyOf(g), 0), one: 'item', many: 'items' })), // pieces, as the Backline page counts them
  section('venues', 'Venues', '📍', () => import('./pages/venues.js').then(m => m.venues), many('venues', 'place', 'places')),
  section('money', 'Money', '💰', () => import('./pages/money.js').then(m => m.money)),
  section('merch', 'Merch', '👕', () => import('./pages/merch.js').then(m => m.merch), many('merch', 'item', 'items')),
  section('tools', 'Tools', '🎚️', () => import('./pages/tools.js').then(m => m.tools), () => ({ n: 5, one: 'tool', many: 'tools' })),
  section('insurance', 'Insurance', '🛡️', () => import('./pages/insurance.js').then(m => m.insurance), many('insurance', 'policy', 'policies')),
  section('card', 'My card', '🪪', () => import('./pages/card.js').then(m => m.card)), // the contact card as a big QR code, on every menu just before Settings
  section('settings', 'Settings', '⚙️', () => import('./pages/settings.js').then(m => m.settings)),
];
const BASE = new Map(ALL_TABS.map(t => [t.id, t.label])); // each section's own name; a role may call it something else
const tabOf = id => ALL_TABS.find(t => t.id === id) || null;
let guest = null; // the off-menu section open as a bonus track, if any
// The menu for the current role: its sections in order, then the bonus track. Names follow the role.
function buildTabs() {
  ALL_TABS.forEach(t => { t.label = sectionName(t.id, BASE.get(t.id)); });
  const ids = menuSections();
  if (guest && (ids.includes(guest) || !tabOf(guest))) guest = null;
  const list = ids.map(tabOf).filter(Boolean);
  if (guest) { const t = tabOf(guest); list.push({ id: t.id, label: t.label, icon: t.icon, count: t.count, bonus: true }); }
  return list;
}
let tabs = buildTabs();
// The bonus tracks, each with its licence mark ("30 days free", "🔒 Licence"; null while licences are off). The label
// itself never changes: the mark is drawn beside it (js/deck.js).
const extras = () => offMenu().map(tabOf).filter(Boolean).map(t => ({ ...t, mark: sectionMark(t.id) }));
// Every section by name (the tutorials' chooser lists them all).
window.tourbookPages = () => byName([...tabs.filter(t => !t.bonus).map(t => tabOf(t.id)), ...extras()], t => t.label).map(t => ({ id: t.id, label: t.label, icon: t.icon, page: t.page || null }));
const pageOf = x => { const t = tabOf(x.id); return t.page ? Promise.resolve(t.page) : (t.loading || (t.loading = t.load().then(p => { t.page = p; return p; }).catch(e => { t.loading = null; throw e; }))); };
const page = document.getElementById('page');
let current = -1;
let cleanup = null;

let showing = Promise.resolve(), showToken = 0;
function show(i, dir = 0) {
  const token = ++showToken;
  current = i;
  showing = pageOf(tabs[i]).then(p => {
    if (token !== showToken) return; // the drum moved on while this section was loading
    cleanup && cleanup();
    cleanup = null;
    const holder = h('section', { class: 'page-card' + (dir ? ' fade-in' : ''), 'aria-label': tabs[i] ? tabs[i].label : p.label, 'data-page': p.id }); // the role's name for it (Roster, Gigs…)
    page.replaceChildren(holder);
    cleanup = p.render(holder) || null;
  }).catch(e => { console.error(e); toast('That section could not be loaded. Check the connection and try again.'); });
  return showing;
}

// Re-render the active page when data changes (live tools keep their own state: their page sets static: true).
// Redraws are coalesced: a burst of changes in one go (an import, the sample removed) draws the page once.
let redrawQueued = false;
// What identifies a control across a redraw: its kind, its id or label, and the text around it (a checklist box is
// known by its line). The same control in the new page gets the focus back, so ticking by keyboard stays in place.
// A control with an id is known by its id alone, so one whose words change (a status pill: Hold ▾ → Confirmed ▾) keeps it.
const focusKey = el => (el && el !== document.body && page.contains(el) ? (el.id ? `${el.tagName}|#${el.id}` : [el.tagName, el.type || '', el.getAttribute('aria-label') || el.name || '', ((el.closest('label') || el).textContent || '').trim().slice(0, 80)].join('|')) : null);
function redraw() {
  redrawQueued = false;
  const p = current >= 0 && tabs[current] && tabOf(tabs[current].id).page;
  if (!p || p.static) return; // a section still loading draws itself fresh when it arrives
  const y = window.scrollY, key = focusKey(document.activeElement);
  const holder = page.firstElementChild;
  if (!holder) return;
  cleanup && cleanup();
  holder.replaceChildren();
  cleanup = p.render(holder) || null;
  window.scrollTo(0, y);
  if (key) { const again = [...holder.querySelectorAll('button, input, select, textarea, a[href], summary, [tabindex]')].find(el => focusKey(el) === key); if (again) again.focus({ preventScroll: true }); }
}
// After the current event, not inside it: a box that saves on change redraws once the browser has moved the focus to
// the next box (Tab or a tap), so focusKey finds that box again in the new page.
// And never while a mouse button or finger is down: the press would land on a button the redraw then replaces, and the
// click would be lost (type in a box, then click Mark settled). The redraw waits for the release (at most 1.5 s).
let pressed = false, pressTimer = 0;
const flush = () => { clearTimeout(pressTimer); if (redrawQueued) setTimeout(redraw, 0); };
document.addEventListener('pointerdown', () => { pressed = true; clearTimeout(pressTimer); pressTimer = setTimeout(() => { pressed = false; flush(); }, 1500); }, true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { if (!pressed) return; pressed = false; setTimeout(flush, 0); }, true); // after the click that follows the release
let deck = null; // the section menu, made below once the start section is known
let setDone = 0; // the timer for the end of last night's next show still to play (tonightCheck, below)
store.subscribe(() => { deck && deck.refresh(); tonightCheck(); if (redrawQueued) return; redrawQueued = true; if (!pressed) setTimeout(redraw, 0); });

// Where to start: always the role's start section, the calendar (js/roles.js).
const start = Math.max(0, tabs.findIndex(t => t.id === startSection()));
const nav = document.getElementById('deck');
// A section the licence keeps closed (only the desktop app's files opened in a web browser have one on the menu): the
// licence's sheet says why, and the menu stays where it was.
const refuse = id => import('./licence.js').then(m => (licenceNow().mode === 'away' ? m.awaySheet() : m.offerSection(id))).catch(e => console.error(e));
// Moving to any other track puts the bonus track back on the sleeve.
function select(i, dir) {
  if (tabs[i] && mayOpen(tabs[i].id) === 'locked') { deck.setTabs(tabs, current); refuse(tabs[i].id); return; }
  if (guest && tabs[i] && tabs[i].id !== guest) { guest = null; tabs = buildTabs(); deck.setTabs(tabs, i); }
  showNav(); show(i, dir);
}
deck = createDeck(nav, tabs, { start, onSelect: select, extras, onExtra: id => window.logiGo(id) });
// The section menu: hidden by a slide while the page scrolls down, back the moment it scrolls up, and always there near
// the top, when a section changes, when something in it takes the focus, and when a tour starts.
function showNav() { nav.classList.remove('tucked'); }
window.logiShowNav = showNav;
{
  let lastY = window.scrollY, ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY, dy = y - lastY; lastY = y;
      if (y <= nav.offsetHeight || dy < -6) showNav();
      else if (dy > 6 && !document.querySelector('.sheet-back')) nav.classList.add('tucked');
    });
  }, { passive: true });
  nav.addEventListener('focusin', showNav);
}
show(start);
// Jump to a section by id ('venues'). Resolves true once it is drawn, false when it was not opened (an unknown id, or
// one the licence keeps closed: the licence is offered instead). A section that is not on the role's menu comes onto
// the record as the bonus track. A paid section an Audiophile opens before the free days have started starts them (the
// terms sheet first, the first time), with a toast: there is no question first (the build spec [S-4], [S-30]). Once
// they have started without the terms sheet (taken from Google Drive or a backup file), it comes first (termsFirst).
window.logiGo = async id => {
  if (typeof id === 'string' && tabOf(id)) {
    const may = mayOpen(id);
    if (may === 'locked') { refuse(id); return false; }
    // Not started after all: it opens when it may now (the licence server paused it as it was asked), else not.
    if (may === 'start') { if (await startFreeDays()) toastStarted(); else if (mayOpen(id) !== 'open') return false; }
    // Only a refusal stops it: the terms sheet closed without agreeing.
    else if ((await termsFirst(id)) === false) return false;
  }
  let i = typeof id === 'number' ? id : tabs.findIndex(t => t.id === id);
  if (i < 0 && typeof id === 'string' && tabOf(id)) {
    const onGuest = !!(guest && tabs[current] && tabs[current].id === guest);
    guest = id; tabs = buildTabs(); i = tabs.length - 1;
    if (onGuest) { deck.setTabs(tabs, i); showNav(); await show(i, 1); return true; } // one bonus track for another
    deck.setTabs(tabs, current);
  }
  if (i < 0 || i >= tabs.length) { await showing; return false; }
  if (i !== current) deck.go(i);
  await showing;
  return true;
};
// A new role (Settings → Your role, or the first-run question): the menu changes in place. From Settings you stay on
// Settings; a role chosen at the first-run question opens on its start section, the calendar.
window.addEventListener('tourbook-role', e => {
  const was = tabs[current] ? tabs[current].id : null;
  guest = null; tabs = buildTabs();
  // A section the new role may not open (a working one, for an Audiophile without a licence) is not kept on screen.
  const want = (e.detail && e.detail.start) || !was || mayOpen(was) === 'locked' ? startSection() : was;
  let i = tabs.findIndex(t => t.id === want);
  if (i < 0) { guest = want; tabs = buildTabs(); i = tabs.length - 1; } // still on screen: kept as the bonus track
  deck.setTabs(tabs, i);
  if (want !== was) show(i, 0);
  else { current = i; page.firstElementChild?.setAttribute('aria-label', tabs[i].label); redraw(); } // the same page, perhaps with its role's name and boxes
  noteUse();
});
// The licence changed (the free days started or ran out, a sign-in, a pause): the menu's marks, the bar, Settings and
// the page follow; a section that may not be open any more goes back to the calendar. A working role in use starts the
// free days once it is on (the owner switched it on while Tourbook was open, or a pause was lifted).
let barLoaded = false;
const loadBar = () => { if (barLoaded || !licenceOn()) return; barLoaded = true; import('./licence.js').then(m => m.initBar()).catch(e => { barLoaded = false; console.error(e); }); };
window.addEventListener(LICENCE_EVENT, () => {
  loadBar();
  const was = tabs[current] ? tabs[current].id : null;
  if (was && mayOpen(was) === 'locked') {
    guest = null; tabs = buildTabs();
    const i = Math.max(0, tabs.findIndex(t => t.id === startSection()));
    deck.setTabs(tabs, i); show(i, 0);
  } else {
    const ids = tabs.map(t => t.id).join(); tabs = buildTabs();
    if (tabs.map(t => t.id).join() !== ids) deck.setTabs(tabs, Math.max(0, tabs.findIndex(t => t.id === was))); else deck.refresh();
    redraw();
  }
  noteUse();
});
window.logiPage = () => (tabs[current] ? tabs[current].id : null); // which section is open (the tutorials use it)

/* ----------------------- backups ----------------------- */
document.getElementById('cloudBtn')?.addEventListener('click', () => import('./backup.js').then(m => m.openBackupSheet()).catch(e => { console.error(e); toast('Backups could not be opened.'); }));

const idle = window.requestIdleCallback ? fn => requestIdleCallback(fn, { timeout: 2500 }) : fn => setTimeout(fn, 1200);
idle(() => import('./backup.js').then(m => m.nudgeIfStale && m.nudgeIfStale()).catch(() => {}));
// First launch: who are you (the role sets the menu), then the welcome walkthrough for that role. After them, or on any
// later open: "Did you see them?" about the shows that are over (js/acts-ask.js).
const waitingIds = holds => { try { return waitingShows(new Date(), { holds }).map(b => b.id); } catch { return []; } };
// Shows that were over, with no answer, as Tourbook opened. Holds are counted here and sifted by role when the sheet opens.
let due = waitingIds(true);
// Nothing opens over a sheet or the welcome tour (the sleeve, tapped in the first moment): it waits until they are gone.
const whenClear = fn => { const t = () => (document.querySelector('.sheet-back, .tour') ? setTimeout(t, 300) : fn()); t(); };
// One question at a time: `asking` while a call waits for a clear screen (it asks about the list as it is by then), and
// `askSheet` is the question's own sheet while it is up (the sheet on screen straight after askAtOpen has run).
let asking = false, askSheet = null, askedAtOpen = false;
const askSeenNow = () => {
  if (asking || !due.length) return;
  asking = true;
  import('./acts-ask.js').then(m => whenClear(() => { asking = false; if (!due.length) return; m.askAtOpen(due); askSheet = document.querySelector('.sheet-back'); })).catch(e => { asking = false; console.error(e); });
};
const askSeenAtOpen = () => { askedAtOpen = true; askSeenNow(); };
// Tourbook opened (or came back) in a working role: the free days start, once the first run is settled (a role picked, the
// welcome tour done or the first-run question closed), so a newcomer is never counted while "Who's using Tourbook?" is up
// ([S-2]). The terms sheet comes first, the first time; after its Not now it is not asked again on its own this visit.
// Resolves once that is done.
const noteUse = () => {
  if (!licenceOn() || !roleNeedsLicence(roleId()) || !firstRunSettled() || termsDeclined()) return Promise.resolve(false);
  return startFreeDays().then(started => { if (started) toastStarted(); return started; }).catch(e => { console.error(e); return false; });
};
// The sheets at an opening, in order: the free days start (or the terms sheet), then the free-days-over sheet when a
// working role is read-only, then "Did you see them?", which is not asked while the role cannot answer it. With licences
// off, only the question, as before.
const licenceThenAsk = () => {
  if (!licenceOn()) return askSeenAtOpen();
  whenClear(() => noteUse().then(() => import('./licence.js')).then(m => m.overSheetIfDue()).catch(e => console.error(e))
    .then(() => { if (canWrite()) askSeenAtOpen(); else askedAtOpen = true; }));
};
// The tour is on screen at once, so the question waits for it to end; the first-run tour ends on the calendar, so the
// question is asked there.
// The welcome tour (when not seen yet), then the sheets at an opening (licence, then "Did you see them?"). A role with a
// start of its own (js/start.js: every role, picked on a device with nothing in it, while Tourbook may change things) takes
// its first steps before them; runStart calls welcome once they are over, with tour false when its own shorter tour has
// just run, or when the licence ended the start (its sheets first; the welcome tour at the next opening).
const welcome = (tour = true) => { if (tour && !tourSeen()) startTour(0, { first: true }); licenceThenAsk(); };
const tourThenAsk = picked => import('./start.js').then(m => m.runStart(picked, welcome)).catch(e => { console.error(e); welcome(); });
// Coming back counts as opening, for the question only. An installed app is seldom loaded afresh: it is brought back from
// the background, sometimes days later, and someone who went to a show last night would never be asked. So after three
// hours or more out of sight (the screen hidden, or the page kept by the browser and restored), the waiting shows are
// worked out again and asked about as at open: after any sheet or tour, and never while the question is already up.
// A shorter absence does nothing, and the section stays the one the person was on (only a fresh load opens on the
// calendar). The moment Tourbook went out of sight is kept in memory only.
const AWAY_MS = 3 * 60 * 60 * 1000;
let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null;
const cameBack = () => {
  if (hiddenAt === null || document.visibilityState === 'hidden') return;
  const away = Date.now() - hiddenAt; hiddenAt = null;
  if (away < AWAY_MS || (askSheet && askSheet.isConnected)) return;
  if (!askedAtOpen) { due = waitingIds(true); return; } // the first-run question is still up: the question at open has yet to have its turn, and takes the list as it is now
  const ask = () => { if (!askSeen() || !canWrite()) return; due = waitingIds(!moneyShown()); askSeenNow(); };
  if (!licenceOn()) return ask();
  // The free-days-over sheet comes back too (installed apps are seldom reloaded), always before the question ([S-5]).
  whenClear(() => import('./licence.js').then(m => m.overSheetIfDue()).catch(e => console.error(e)).then(ask));
};
// The day turns while Tourbook is open, or while it is out of sight: the calendar moves on to the new today and the page is
// drawn again (today's mark, Coming up, "Tomorrow" on an act's card, the menu's count). A timer set for just after the
// next midnight, set afresh at every look (a phone asleep stops the clock timers run by), and a look each time Tourbook
// comes back into sight.
let midnight = 0;
const dayCheck = () => {
  clearTimeout(midnight);
  const n = new Date();
  midnight = setTimeout(dayCheck, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n + 1000);
  if (dayTurned()) store.redraw();
  tonightCheck();
  refreshLicence(); // a free day may have gone by
};
// In the small hours Coming up keeps last night's shows that are still to play (model.tonightShows): when the first of
// them is over, or at 06:00, when none of them is tonight's any more, the page and the menu's count are drawn again.
// Looked at again at every change of the data (a show added in the night) and whenever the day is.
function tonightCheck() {
  clearTimeout(setDone);
  const n = new Date(), now = +n, six = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 6).getTime();
  const next = Math.min(...tonightShows(n).map(b => Math.min(+showEnd(b), six)).filter(t => t > now));
  if (Number.isFinite(next)) setDone = setTimeout(() => { store.redraw(); tonightCheck(); }, next - now + 1000);
}
dayCheck();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hiddenAt = Date.now(); else { dayCheck(); cameBack(); } });
window.addEventListener('pagehide', () => { if (hiddenAt === null) hiddenAt = Date.now(); }); // for a browser that keeps the page without calling it hidden
window.addEventListener('pageshow', e => { dayCheck(); if (e.persisted) cameBack(); });
const startOn = () => { try { return !!localStorage.getItem('tourbook-start'); } catch { return false; } }; // js/start.js: a start under way comes back on every open, even if a welcome tour ran meanwhile
if (!tourSeen() || startOn()) {
  if (!tourSeen() && !roleChosen()) import('./money-currency.js').then(m => m.startCurrency()).catch(e => console.error(e));
  if (roleChosen()) setTimeout(() => whenClear(tourThenAsk), 700);
  else setTimeout(() => import('./role-pick.js').then(m => whenClear(() => m.askRole({ then: tourThenAsk }))).catch(e => { console.error(e); whenClear(tourThenAsk); }), 500);
} else {
  // Tourbook was in use before roles came: say once, without getting in the way, that it can set itself up for a role.
  if (!roleChosen()) idle(() => import('./role-pick.js').then(m => m.nudgeRole(document.getElementById('clockbar'))).catch(e => console.error(e)));
  setTimeout(licenceThenAsk, 900);
}
{ const first = !tourSeen() || startOn(); import('./whats-new.js').then(m => m.whatsNewAtOpen({ first })).catch(e => console.error(e)); } // What's new after an update, once the screen is clear; never on a first run
// The licence's sources (the desktop app's bridge, or the website's licence server where it is live) and its bar.
idle(() => { initLicenceSource().catch(e => console.error(e)); loadBar(); });
initUpdates(); // service worker, offline copy, and the "new version" bar
