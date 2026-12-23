// Stage view (docs/layout.md; docs/developers.md, The thirty, 11): a setlist for the stage, one song at a time, over
// everything. The song is as large as fits, with its key, tempo, length and note; the next one is small under it. The left
// and right halves of the screen go back and on, as do the arrow keys, Space, Enter and Page Up / Down (what a foot pedal
// sends). A show with a set length has its countdown at the top: the set timer's own (js/tools-timer.js), started by a tap.
// Always black, the screen kept on; Escape, ✕ or Back closes it and gives the focus back.
import { h, toast } from './util.js';
import { byId, subscribe } from './store.js';
import { fmtDur, fmtMin } from './model.js';
import { setlistPlan, shortKey } from './setlist.js';
import { keepAwake, letSleep, pref } from './tools-ui.js';
import { bookingTimer } from './tools-timer.js';
import * as click from './stage-click.js';
import { lyricsControl } from './lyrics-scroll.js';

const KEY = 'tourbook-stage', KEEP = 20 * 60000; // where it was, for a view closed by mistake mid-set: { id, item, at }
const plain = t => !String(t || '').trim() || /^standard$/i.test(String(t).trim());

// The setlist as the stage steps through it: every song, other item and set break in order; a song after an ENCORE break,
// or marked as one, says so.
function stepsOf(list) {
  const p = setlistPlan(list);
  let encore = false;
  return p.rows.map(r => {
    if (r.kind === 'break') { encore = /encore/i.test(r.title); return { ...r, isBreak: true, of: p.items }; }
    return { ...r, of: p.items, encore: encore || !!r.it.encore };
  });
}

let view = null, backing = 0; // backing: Back pressed by the view itself, whose popstate is not the person's
window.addEventListener('popstate', () => { if (backing) { backing--; return; } if (view) view.close({ popped: true }); });

export function openStage(setlistId, { bookingId = '' } = {}) {
  if (view) return;
  const first = byId('setlists', setlistId);
  if (!first) { toast('That setlist is not there any more.'); return; }
  let steps = stepsOf(first), at = 0;
  if (!steps.length) { toast('Nothing in this setlist yet.'); return; }
  const was = pref.get(KEY, null);
  if (was && was.id === setlistId && Date.now() - Number(was.at) < KEEP) at = Math.max(0, steps.findIndex(s => s.it.id && s.it.id === was.item));

  const opener = document.activeElement, fkEl = opener && opener.closest && opener.closest('[data-fk]'), fk = fkEl ? fkEl.dataset.fk : null;
  const app = document.getElementById('app'), wasInert = !!(app && app.inert);
  const show = () => { const b = bookingId ? byId('bookings', bookingId) : null; return b && b.kind === 'show' && Number(b.setLength) > 0 ? b : null; };

  const count = h('span', { class: 'sv-count' });
  const clock = h('button', { type: 'button', class: 'sv-clock', id: 'sv-clock', hidden: true, onclick: () => tapClock() });
  const extra = h('span', { class: 'sv-slot' });
  const shut = h('button', { type: 'button', class: 'sv-x', id: 'sv-close', 'aria-label': 'Close Stage view', onclick: () => state.close() }, '✕');
  const now = h('div', { class: 'sv-fit' }), box = h('div', { class: 'sv-now' }, now);
  const next = h('div', { class: 'sv-next' });
  const back = h('button', { type: 'button', class: 'sv-tap sv-back', id: 'sv-back', 'aria-label': 'Back', onclick: () => go(-1) }, h('span', { 'aria-hidden': 'true' }, '‹'));
  const on = h('button', { type: 'button', class: 'sv-tap sv-on', id: 'sv-on', 'aria-label': 'Next', onclick: () => go(1) }, h('span', { 'aria-hidden': 'true' }, '›'));
  const said = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  const bar = h('div', { class: 'sv-bar' }, count, extra, clock, shut);
  const el = h('div', { class: 'sv', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Stage view: ${first.name || 'Setlist'}` }, bar, box, next, back, on, said);

  /* ------------------------------- drawing ------------------------------- */
  function draw(speak = true) {
    const s = steps[at], n = steps[at + 1];
    const facts = s.isBreak ? [] : [
      s.key && h('b', { class: 'sv-key' }, shortKey(s.key)),
      s.bpm && h('span', null, `${s.bpm} BPM`),
      s.dur > 0 && h('span', null, fmtDur(s.dur)),
      s.kind === 'song' && (s.tuneFrom || !plain(s.tuning)) && h('span', null, (s.tuneFrom ? 'Retune: ' : '') + (plain(s.tuning) ? 'Standard' : s.tuning)),
    ].filter(Boolean);
    count.textContent = s.isBreak ? 'Break' : `${s.n} of ${s.of}`;
    now.className = 'sv-fit' + (s.isBreak ? ' sv-break' : '');
    now.replaceChildren(...[
      s.encore && h('p', { class: 'sv-kicker' }, 'Encore'),
      h('h1', { class: 'sv-title' }, s.title),
      facts.length > 0 && h('p', { class: 'sv-facts' }, facts),
      s.it.note && h('p', { class: 'sv-note' }, String(s.it.note)),
    ].filter(Boolean));
    next.replaceChildren(...(n
      ? [h('span', { class: 'sv-next-k' }, s.it.segue && !n.isBreak ? 'Straight into' : n.encore && !s.encore && !s.isBreak ? 'Encore' : 'Next'),
        h('span', { class: 'sv-next-t' }, n.title, n.key && h('b', { class: 'sv-key' }, ' ' + shortKey(n.key)))]
      : [h('span', { class: 'sv-next-k' }, 'End of the set')]));
    back.setAttribute('aria-disabled', String(at === 0)); on.setAttribute('aria-disabled', String(!n));
    if (speak) said.textContent = [s.isBreak ? s.title : `${s.n} of ${s.of}: ${s.title}`, s.key].filter(Boolean).join(', ');
    fit();
  }
  // The title as large as the space allows, the facts and the note with it; a word is only broken when it must be.
  function fit() {
    const w = box.clientWidth, t = box.clientHeight; if (!w || !t) return;
    const fits = px => { now.style.setProperty('--sv-fs', px + 'px'); return now.offsetHeight <= t && now.scrollWidth <= now.clientWidth; };
    const top = Math.min(200, w * .3, t * .7);
    now.classList.remove('sv-cut');
    for (let px = top; px >= 28; px *= .94) if (fits(px)) return;
    now.classList.add('sv-cut');
    for (let px = Math.min(top, 48); px >= 10; px *= .94) if (fits(px)) return;
  }
  function tick() {
    const b = show(); clock.hidden = !b; if (!b) return;
    if (clock.dataset.ask && Date.now() < Number(clock.dataset.ask)) return; // "Start again?" is up
    delete clock.dataset.ask;
    const s = bookingTimer.state(b), r = s.left, over = r < 0;
    clock.dataset.zone = !s.on ? 'ready' : over ? 'over' : r <= 60 ? 'one' : r <= 300 ? 'five' : 'run';
    const text = !s.on ? `▶ ${fmtDur(Math.ceil(Math.max(0, r)))}` : over ? `+${fmtDur(Math.floor(-r))}` : fmtDur(Math.ceil(r));
    if (clock.textContent !== text) clock.textContent = text;
    const mins = fmtMin(Math.ceil(Math.abs(r) / 60)), name = !s.on ? `Start the set time: ${mins}` : over ? `Over time by ${mins}. Tap to start again` : `${mins} of the set left. Tap to start again`;
    if (clock.getAttribute('aria-label') !== name) clock.setAttribute('aria-label', name);
  }
  // A tap starts the countdown. Once it runs, a stray tap must not lose it: the first asks, a second within 4 seconds restarts.
  function tapClock() {
    const b = show(); if (!b) return;
    const running = bookingTimer.state(b).on;
    if (running && !clock.dataset.ask) { clock.dataset.ask = String(Date.now() + 4000); clock.textContent = 'Start again?'; clock.setAttribute('aria-label', 'Start the set time again?'); return; }
    delete clock.dataset.ask; bookingTimer.start(b, running); tick(); said.textContent = 'Set time started';
  }

  /* ------------------------------- moving ------------------------------- */
  const getSong = () => { const s = steps[at]; return !s || s.isBreak ? null : { id: s.it.songId || '', item: s.it.id || `n${at}`, note: String(s.it.note || ''), dur: Number(s.dur) || 0, title: s.title, bpm: Number(s.bpm) || 0, key: s.key || '' }; };
  const tell = name => { for (const n of extra.children) n.dispatchEvent(new CustomEvent(name)); };
  function to(i) {
    const j = Math.max(0, Math.min(steps.length - 1, i)); if (j === at) return;
    at = j; pref.set(KEY, { id: setlistId, item: steps[at].it.id || '', at: Date.now() });
    draw(); tell('stage-song');
  }
  const go = d => to(at + d);
  const NEXT = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'], BACK = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];
  const keys = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); state.close(); return; }
    if (e.key === 'Tab') {
      e.preventDefault(); e.stopPropagation();
      const all = [back, on, ...el.querySelectorAll('.sv-bar button, .sl-foot button')].filter(b => !b.hidden && !b.disabled), i = all.indexOf(document.activeElement);
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); return;
    }
    // Space and Enter press a button at the top that was reached with Tab; everywhere else they go on.
    if ((e.key === ' ' || e.key === 'Enter') && document.activeElement.closest('.sv-bar, .sl-foot')) { e.stopPropagation(); return; }
    const d = NEXT.includes(e.key) ? 1 : BACK.includes(e.key) ? -1 : 0;
    if (!d && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return; // a pedal held down is one step
    if (d) go(d); else to(e.key === 'Home' ? 0 : steps.length - 1);
  };
  // After a tap at the top the focus goes back to Next, so the pedal's Space does not press that button again.
  bar.addEventListener('click', e => { if (e.detail > 0 && view === state) on.focus({ preventScroll: true }); });
  const guard = e => { if (!el.contains(e.target)) on.focus({ preventScroll: true }); };
  const seen = () => { if (document.visibilityState === 'visible') { keepAwake(); tick(); } }; // the browser lets the lock go while out of sight
  let full = false, pushed = false, unsub = () => {}, iv = 0;
  const onFs = () => { if (document.fullscreenElement === el) full = true; else if (full) state.close(); }; // the browser's own way out closes it too
  const size = new ResizeObserver(() => fit());

  const state = {
    close({ popped = false } = {}) {
      if (view !== state) return;
      view = null; clearInterval(iv); unsub(); size.disconnect();
      tell('stage-close');
      if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
      document.removeEventListener('keydown', keys, true); document.removeEventListener('focusin', guard, true);
      document.removeEventListener('visibilitychange', seen); document.removeEventListener('fullscreenchange', onFs);
      el.remove(); document.body.classList.remove('sv-open'); letSleep();
      if (app) app.inert = !!document.querySelector('.sheet-back, .tour') || (wasInert && !!document.querySelector('.menu-back:not([hidden])'));
      if (pushed && !popped && history.state && history.state.tourbookStage) { backing++; history.back(); }
      const home = opener && opener.isConnected ? opener : fk ? document.querySelector(`[data-fk="${CSS.escape(fk)}"]`) : null;
      if (home) home.focus({ preventScroll: true });
    },
  };
  view = state;
  // The setlist click's one control (js/stage-click.js clickControl(getSong) → an element), when there is one. It hears
  // 'stage-song' after every change of song and 'stage-close' as the view closes; getSong() is null on a break.
  if (typeof click.clickControl === 'function') { try { const c = click.clickControl(getSong); if (c) extra.append(c); } catch (e) { console.error(e); } }
  try { extra.append(lyricsControl(getSong)); } catch (e) { console.error(e); } // the song's words (js/lyrics-scroll.js), told the same way
  document.addEventListener('keydown', keys, true); document.addEventListener('focusin', guard, true);
  document.addEventListener('visibilitychange', seen); document.addEventListener('fullscreenchange', onFs);
  try { history.pushState({ tourbookStage: true }, ''); pushed = true; } catch { /* no history here: ✕ and Escape still close it */ }
  document.body.append(el); document.body.classList.add('sv-open');
  if (app) app.inert = true;
  try {
    const p = el.requestFullscreen && el.requestFullscreen();
    if (p && p.then) p.then(() => { if (view !== state && document.fullscreenElement === el) document.exitFullscreen().catch(() => {}); }, () => {});
  } catch { /* the view alone will do */ }
  keepAwake(); tick(); iv = setInterval(tick, 250); draw(); size.observe(box);
  unsub = subscribe(() => queueMicrotask(() => {
    if (view !== state) return;
    const list = byId('setlists', setlistId), fresh = list ? stepsOf(list) : [];
    if (!fresh.length) { state.close(); return; }
    const id = steps[at].it.id, i = fresh.findIndex(s => s.it.id === id);
    steps = fresh; at = id && i >= 0 ? i : Math.min(at, fresh.length - 1); draw(false); tell('stage-song'); tick();
  }));
  on.focus({ preventScroll: true });
}
