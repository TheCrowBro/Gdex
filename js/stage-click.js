// The setlist’s click (docs/layout.md; docs/developers.md, The thirty, 12): one quiet toggle at the top of Stage view that
// plays the metronome's click (js/tools-metronome.js) at the tempo of the song on show. Off until tapped; then it follows
// from song to song, waits through a song with no tempo, and turns itself off at a break, as the view closes, or when the
// page goes out of sight. The edge of the screen flashes on every beat; 🔊 beside it turns the sound off and leaves the flash.
import { h } from './util.js';
import { audioState, registerState, stopAll } from './audio.js';
import { pref } from './tools-ui.js';
import { clickEngine, metronomeVolume, BPM_MIN, BPM_MAX } from './tools-metronome.js';

const KEY = 'tourbook-stage-click'; // this device: { flash: true } for Flash only, told: the warning below was read
const WARN = 'The edge of the screen flashes on every beat. Flashing light can trigger seizures in some people. Don’t use the click if you, or anyone who can see the screen, may be affected. Start it?';
const PLAIN = { beats: 1, unit: 4 }; // a song says no time signature, so every beat is the same: no false "one"
const S = { running: false, clicks: 0, beats: 0, lastBeat: -1 };
let bpm = 0, on = false, flash = false; // bpm: what plays now
registerState('stageClick', () => ({ on, flash, bpm, running: S.running, clicks: S.clicks, beats: S.beats }));

const tempoOf = s => { const n = Number(s && s.bpm); return n >= BPM_MIN && n <= BPM_MAX ? n : 0; };
const loud = () => (flash ? 0 : metronomeVolume() || .8);

export function clickControl(getSong) {
  const saved = pref.get(KEY, {});
  on = false; bpm = 0; flash = saved.flash === true;
  let told = saved.told === true;
  const keep = () => pref.set(KEY, { flash, told });
  const mayFlash = () => { if (!told && confirm(WARN)) { told = true; keep(); } return told; }; // asked before the first flash on this device
  let mine = false; // the sound was woken here, so it is put away here

  const edge = h('i', { class: 'sv-beat', 'aria-hidden': 'true' });
  const quiet = h('button', { type: 'button', class: 'sv-quiet', id: 'sv-flash', 'aria-label': 'Flash only, no sound', onclick: () => { flash = !flash; keep(); eng.volume(loud()); paint(); } });
  const btn = h('button', { type: 'button', class: 'sv-click', id: 'sv-click', onclick: () => { if (on) off(); else if (mayFlash()) on = true; follow(); } }, 'Click');
  const el = h('div', { class: 'sv-clicks' }, quiet, btn, edge);
  const eng = clickEngine({
    how: () => ({ bpm, sig: PLAIN, sub: 1, accent: false }), stats: S,
    // Drawn from here, not a CSS animation: reduced motion turns those off, and this flash is what was asked for.
    onbeat: () => { if (edge.animate) edge.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0 }], { duration: Math.min(180, 36000 / bpm) }); },
  });

  function off() {
    on = false; bpm = 0; eng.stop();
    if (mine) { mine = false; stopAll(); }
  }
  // The song changed, or the toggle did. The same tempo carries on without a gap, so a segue keeps its pulse.
  function follow() {
    const song = getSong(), t = tempoOf(song);
    if (!song && on) off();
    if (on && t !== bpm) {
      eng.stop(); bpm = t;
      if (t) {
        if (audioState().context === 'none') mine = true;
        eng.start(loud(), { silent: true }).catch(e => console.error(e));
      }
    }
    paint(t);
  }
  function paint(t = tempoOf(getSong())) {
    const had = el.contains(document.activeElement);
    btn.hidden = !on && !t; quiet.hidden = !on || !t;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on && !t ? 'Click: waiting, this song has no tempo' : 'Click');
    btn.classList.toggle('wait', on && !t);
    quiet.setAttribute('aria-pressed', String(flash)); quiet.textContent = flash ? '🔇' : '🔊';
    if (had && (document.activeElement === document.body || document.activeElement.hidden)) document.getElementById('sv-on')?.focus({ preventScroll: true });
  }

  const away = () => { if (on && document.visibilityState === 'hidden') { off(); paint(); } };
  const gone = () => { if (on) { off(); paint(); } };
  document.addEventListener('visibilitychange', away); window.addEventListener('pagehide', gone);
  el.addEventListener('stage-song', follow);
  el.addEventListener('stage-close', () => { off(); document.removeEventListener('visibilitychange', away); window.removeEventListener('pagehide', gone); });
  follow();
  return el;
}
