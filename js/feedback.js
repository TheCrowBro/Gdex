// Report a problem or send feedback (the owner, 27 November 2026: "A feedback button in settings and it should be obvious
// and separate from the rest of settings. Use Vdex as a reference."). Settings starts with a card of its own for it, and
// the top bar's menu can open it too: openFeedback(). A small sheet asks what kind (a problem, an idea or something
// else) and for the message, then its button writes an email to support@crowmade.app in the person's own email app,
// with the app's details filled in: the version and build, the role, where Tourbook runs, the browser, the screen and
// the language. Nothing from the person's records or details goes in it, and Tourbook sends nothing itself: they see the
// whole email and send it. When no email app opens (a computer with none set up), "Couldn’t open your email app?"
// offers Copy and the address, to write from wherever they write email. Fetched on the first tap.
import { h, sheet, toast } from './util.js';
import { VERSION, BUILD, BUILT } from './version.js';
import { role } from './roles.js';
import { prefsSummary } from './a11y.js';
import { installState } from './install.js';
import { sheetTutorial } from './tour.js';

export const SUPPORT = 'support@crowmade.app';
const TITLE = 'Report a problem or send feedback';
const KINDS = [
  ['problem', 'A problem', 'a problem', 'What happened, and what did you expect instead?'],
  ['idea', 'An idea', 'an idea', 'Your idea'],
  ['other', 'Something else', 'feedback', 'Your message'],
];

// Where this Tourbook runs, in words.
function where() {
  const ua = navigator.userAgent;
  if (window.tourbookDesktop || /\bElectron\//.test(ua)) return `the desktop app on ${/Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'a Mac' : 'Linux'}`;
  let installed = false;
  try { installed = !!installState().standalone; } catch { /* ignore */ }
  return installed ? 'the installed app' : 'the website, in a browser';
}

// The details, one per line: nothing a person typed into Tourbook, nothing that names them.
export function details() {
  let zone = '', display = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  try { display = prefsSummary(); } catch { /* ignore */ }
  const s = window.screen || {};
  return [
    `Tourbook ${VERSION}, build ${BUILD}${BUILT ? ` (${BUILT})` : ''}`,
    `Role: ${role().label}`,
    `Running as: ${where()}`,
    `Browser: ${navigator.userAgent}`,
    `Screen: ${innerWidth} × ${innerHeight} window, ${s.width || '?'} × ${s.height || '?'} screen, pixel ratio ${Math.round((devicePixelRatio || 1) * 100) / 100}`,
    `Display: ${display || 'standard'}`,
    `Language: ${navigator.language || 'not known'}${zone ? `, time zone ${zone}` : ''}`,
    `Connection: ${navigator.onLine === false ? 'offline' : 'online'}`,
  ].join('\n');
}

const NOTE = '-- Tourbook added the details below to help us. Nothing from your bookings, acts, people, songs or money is in them. --';
const subjectFor = kind => `Tourbook ${VERSION}: ${(KINDS.find(k => k[0] === kind) || KINDS[0])[2]}`;
const bodyFor = (text, info) => `${text.trim()}\n\n\n${NOTE}\n${info}\n`;
// The email, for the person's own email app (some cut a long body short, so the details come last).
export const mailtoFor = (kind, text, info = details()) => `mailto:${SUPPORT}?` + new URLSearchParams({ subject: subjectFor(kind), body: bodyFor(text, info) }).toString().replace(/\+/g, '%20');

export function openFeedback() {
  const info = details();
  let kind = 'problem';
  const text = h('textarea', { id: 'fb-text', rows: 5 });
  const label = h('label', { for: 'fb-text' }, KINDS[0][3]);
  const send = h('a', { class: 'btn primary fb-send', id: 'fb-send', href: mailtoFor(kind, '') }, '✉️ Write the email');
  const paint = () => { send.href = mailtoFor(kind, text.value); label.textContent = KINDS.find(k => k[0] === kind)[3]; };
  text.addEventListener('input', paint);
  const kinds = h('div', { class: 'seg fb-kinds', role: 'radiogroup', 'aria-label': 'What kind' },
    KINDS.map(([v, l]) => h('label', { class: 'fb-kind' },
      h('input', { type: 'radio', name: 'fb-kind', value: v, checked: v === kind, onchange: () => { kind = v; paint(); } }), h('span', null, l))));

  // No email app: nothing leaves the page (no blur, no hidden page) within 2 seconds of the tap.
  const fallback = h('div', { class: 'card fb-fallback-slot', hidden: true });
  const copy = async () => {
    const all = `To: ${SUPPORT}\nSubject: ${subjectFor(kind)}\n\n${bodyFor(text.value, info)}`;
    try { await navigator.clipboard.writeText(all); toast(`Copied. Paste it into an email to ${SUPPORT}`); }
    catch { const r = document.createRange(); r.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('Select the details and copy them'); }
  };
  send.addEventListener('click', () => {
    let left = false;
    const gone = () => { left = true; };
    const hid = () => { if (document.visibilityState === 'hidden') left = true; };
    window.addEventListener('blur', gone); document.addEventListener('visibilitychange', hid);
    setTimeout(() => {
      window.removeEventListener('blur', gone); document.removeEventListener('visibilitychange', hid);
      if (left || !fallback.isConnected) return;
      fallback.className = 'card fb-fallback'; fallback.hidden = false;
      fallback.setAttribute('role', 'status');
      fallback.replaceChildren(
        h('strong', null, 'Couldn’t open your email app?'),
        h('p', { class: 'small' }, 'Copy your message and send it to ', h('b', { class: 'fb-address' }, SUPPORT), ' from wherever you write email.'),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', id: 'fb-copy', onclick: copy }, '📋 Copy the message')));
    }, 2000);
  });

  const pre = h('pre', { class: 'fb-details small', tabindex: '0', 'aria-label': 'The details the email includes' }, info);
  sheet(TITLE, h('div', { class: 'stack fb-sheet' },
    h('p', null, 'Something not working, or an idea for Tourbook? Your email app opens with a message to ', h('b', null, SUPPORT), '. Nothing is sent until you send it.'),
    h('fieldset', { class: 'fb-kind-set' }, h('legend', null, 'What is it?'), kinds),
    h('div', { class: 'field' }, label, text),
    h('div', { class: 'actions' }, send),
    fallback,
    h('details', { class: 'twirl fb-what' }, h('summary', null, 'What the email includes'),
      h('div', { class: 'twirl-body' }, pre,
        h('p', { class: 'small muted' }, 'Nothing from your bookings, acts, people, songs or money, and not your name or details. A screenshot helps too: add it to the email.')))));
}

sheetTutorial(TITLE, [
  { title: 'What is it?', text: 'Pick a problem, an idea or something else. It goes in the email’s subject.', target: ['.fb-kinds'] },
  { title: 'Your message', text: 'Say what happened in your own words. For a problem, what you did just before helps us most.', target: ['#fb-text'] },
  { title: 'Write the email', text: 'Your email app opens with the message and Tourbook’s details. Nothing is sent until you send it. No email app? Copy the message instead.', target: ['#fb-send'] },
]);
