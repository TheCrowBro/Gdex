// Next shows text (Bookings → More; docs/layout.md; docs/developers.md, The next thirty, 25): the confirmed shows still to
// come, as text to paste into a message, a post or a website. The text itself first, with Copy, then which shows are in it.
// Everything in it is public: a day, the act, the venue and its town, doors, a ticket link. Never a street address, money or a
// note, and a show that looks private starts unticked and only ever reads “Private event”.
import { h, sheet, empty, todayISO, parseISO, ymd, fmtShort, safeUrl } from './util.js';
import { db, byId, patch, subscribe } from './store.js';
import { comingUp, showOver, venueOf, actName, lastDate } from './model.js';
import { copyText } from './show-common.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Next shows text', FEW = 5;
const STYLES = [['short', 'Short'], ['social', 'Social post'], ['web', 'Website']];
const PUBLIC = ['confirmed', 'advanced', 'done', 'settled'];
const str = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(parseISO(s)) === s;
const time = v => (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v : '');

/* ------------------------------- the facts of a show ------------------------------- */
const actOf = b => str(actName(b.actId)) || str(b.client);
const actKey = b => (byId('acts', b.actId) ? b.actId : 'name:' + str(b.client).toLowerCase());
const STREET = /\b(street|st|road|rd|avenue|ave|lane|ln|drive|dr|way|boulevard|blvd|close|crescent|terrace|court|ct|place|pl|row|hill|gardens?|grove|mews|parade|highway|hwy)\.?$/i;
const COUNTRY = /^(uk|u\.k\.|united kingdom|great britain|england|scotland|wales|northern ireland|usa?|u\.s\.a?\.|united states( of america)?)$/i;
const houseLike = s => /^\d+[a-z]?\s/i.test(s) && STREET.test(s);
// The town in an address, or '' when it can't be told: never the street, a postcode or (at home) the country.
export function townOf(address) {
  const all = String(typeof address === 'string' ? address : '').split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  const street = s => STREET.test(s) || /^\d{1,3}[a-z]?\s|\s\d{1,3}[a-z]?$|stra(ß|ss)e\b/i.test(s); // “12 Elm Street”, “Elm Street”, “Hauptstraße 12”
  const parts = all.map((s, i) => (street(s) ? '' : { s: s.split(/\s+/).filter(w => !/\d/.test(w)).join(' '), i })).filter(p => p && p.s && !COUNTRY.test(p.s));
  const last = parts.pop(); if (!last || (last.i === 0 && all.length === 1)) return '';
  if (!/^[A-Z]{2,3}$/.test(last.s)) return last.s;          // a state or a province goes with its town
  const before = parts.pop(); return before ? `${before.s}, ${last.s}` : '';
}
const linkOf = b => cleanUrl(b.ticketLink);
function cleanUrl(v) {
  const s = safeUrl(str(v)); if (!s || /\s/.test(s)) return '';
  try { const u = new URL(s); return /\.[a-z\d-]{2,}$/i.test(u.hostname) ? u.href : ''; } catch { return ''; }
}
// Tourbook has no "private" on a booking, so its own words say it: the title, the venue, the notes and who the contact is.
// The act's name is no sign of it (The Wedding Present), and a show with tickets on sale is not private.
function isPrivate(b) {
  if (linkOf(b)) return false;
  const act = actOf(b), title = act ? str(b.title).split(act).join(' ') : str(b.title), venue = str(venueOf(b).name), role = str(b.contact && b.contact.role);
  return /\b(private|wedding|birthday|corporate|function|funeral)\b/i.test(title) || /\b(private|residence|wedding)\b/i.test(venue) || houseLike(venue)
    || /\b(wedding|corporate|private (event|party|function|gig|show|booking|house))\b/i.test(str(b.notes)) || /\b(bride|groom|couple)\b/i.test(role);
}
const placeOf = b => { const v = venueOf(b), town = townOf(v.address || b.address), name = str(v.name); return [name || 'Venue to be announced', name.toLowerCase().includes(town.toLowerCase()) ? '' : town].filter(Boolean).join(', '); };
const coming = () => comingUp().filter(b => b.kind === 'show' && PUBLIC.includes(b.status) && isIso(b.date) && !showOver(b));

// "Sat 14 Feb" as the person's own language writes it, a year when it is not this one; both ends of a run of days.
function dayText(b, always = false) {
  const end = isIso(b.endDate) ? lastDate(b) : b.date, year = always || [b.date, end].some(d => d.slice(0, 4) !== todayISO().slice(0, 4));
  const f = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }), a = parseISO(b.date), z = parseISO(end);
  if (end === b.date) return f.format(a);
  try { return f.formatRange(a, z); } catch { return `${f.format(a)} – ${f.format(z)}`; }
}

/* ------------------------------- the text ------------------------------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// act: the one act every show is by, or '' when each show says its own.
export function showsText(list, style, act = '') {
  const head = act ? `${act}: next shows` : 'Next shows';
  const of = list.map(b => {
    const hidden = isPrivate(b), who = act ? '' : actOf(b), at = !hidden && !!str(venueOf(b).name), place = hidden ? 'Private event' : placeOf(b);
    return { b, who, place, line: !who ? place : at ? `${who} at ${place}` : `${who}, ${place.charAt(0).toLowerCase()}${place.slice(1)}`, link: hidden ? '' : linkOf(b),
      when: hidden ? '' : time(b.doors) ? `Doors ${b.doors}` : time(b.setTime) ? `On stage ${b.setTime}` : '' };
  });
  if (style === 'web') return [`<h2>${esc(head)}</h2>`, '<ul>', ...of.map(x => `  <li><time datetime="${esc(x.b.date)}">${esc(dayText(x.b, true))}</time>: ${esc(x.line)}${x.when ? `. ${esc(x.when)}` : ''}${x.link ? `. <a href="${esc(x.link)}">Tickets</a>` : ''}</li>`), '</ul>'].join('\n');
  if (style === 'social') return [head, ...of.map(x => [dayText(x.b), x.who, x.place, x.when, x.link && `Tickets: ${x.link}`].filter(Boolean).join('\n'))].join('\n\n');
  return [head, ...of.map(x => `${dayText(x.b)}: ${x.line}${x.link ? `, ${x.link}` : ''}`)].join('\n');
}

/* ------------------------------- the sheet ------------------------------- */
export function openNextShows() {
  let style = 'short', act = '', many = '', until = '', off = () => {}, queued = false, shown = '', linked = '', built = false;
  const picks = new Map(), typed = new Map(); // ticked or unticked by hand; links typed and not yet kept. Nothing of the first is stored.
  const body = h('div', { class: 'stack ns' });
  const seg = h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Style' }, STYLES.map(([id, name]) => h('button', { type: 'button', id: 'ns-' + id, onclick: () => { style = id; draw(); } }, name)));
  const text = h('pre', { class: 'bk-mail-text ns-text', id: 'ns-text', tabindex: '0', role: 'region', 'aria-label': 'The text to copy' });
  const copy = h('button', { type: 'button', class: 'btn primary', id: 'ns-copy', onclick: () => copyText(text.textContent) }, 'Copy');
  const actBox = h('select', { id: 'ns-act', onchange: e => { act = e.target.value; draw(); } });
  const manyBox = h('select', { id: 'ns-many', onchange: e => { many = e.target.value; draw(); } });
  const dayBox = h('input', { type: 'date', id: 'ns-until', onchange: e => { until = e.target.value; draw(); } });
  const field = (label, el) => h('div', { class: 'field' }, h('label', { for: el.id }, label), el);
  const actField = field('Act', actBox), manyField = field('How many', manyBox), dayField = field('Last day', dayBox);
  const choose = h('div', { class: 'form ns-choose' }, actField, manyField, dayField);
  const fold = (id, ico, name) => {
    const sub = h('span', { class: 'twirl-sub' }), inner = h('div', { class: 'twirl-body' });
    return { sub, inner, el: h('details', { class: 'twirl', id }, h('summary', null, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, ico), h('span', null, h('span', { class: 'twirl-name' }, name), sub)), inner) };
  };
  const shows = fold('ns-shows', '🎤', 'Which shows'), links = fold('ns-links', '🎟️', 'Ticket links');
  const nameOf = b => `${fmtShort(b.date)} · ${str(venueOf(b).name) || str(b.title) || actOf(b) || 'Show'}`;
  const on = b => (picks.has(b.id) ? picks.get(b.id) : !isPrivate(b));

  function keepLink(id) {
    if (!typed.has(id)) return;
    const v = typed.get(id), url = cleanUrl(v), b = byId('bookings', id), box = body.querySelector(`#${CSS.escape('ns-link-' + id)}`), bad = !!v && !url;
    if (box) { box.setAttribute('aria-invalid', String(bad)); box.nextElementSibling.hidden = !bad; }
    if (bad || !b) return;
    typed.delete(id);
    if (url !== linkOf(b)) patch('bookings', id, { ticketLink: url });
    draw();
  }
  function options(box, list, value) {
    const key = JSON.stringify(list);
    if (box.dataset.key !== key) { box.dataset.key = key; box.replaceChildren(...list.map(([v, name]) => h('option', { value: v }, name))); }
    box.value = value;
  }
  function draw() {
    queued = false;
    const all = coming();
    if (!all.length) {
      built = false;
      return body.replaceChildren(empty('Your confirmed shows still to come, as text to paste anywhere. There are none yet.',
        h('button', { type: 'button', class: 'btn primary', id: 'ns-new', onclick: () => import('./pages/bookings.js').then(m => { close(); m.newBooking({ kind: 'show' }); }) }, '+ New show')));
    }
    if (!built) { built = true; body.replaceChildren(seg, text, h('div', { class: 'actions' }, copy), choose, shows.el, links.el); }
    for (const b of seg.children) { const is = b.id === 'ns-' + style; b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); }

    const acts = [...new Map(all.map(b => [actKey(b), actOf(b) || 'No act'])).entries()];
    if (act && !acts.some(([k]) => k === act)) act = '';
    const mine = act ? all.filter(b => actKey(b) === act) : all;
    const lengths = [...[FEW, FEW * 2].filter(n => mine.length > n).map(n => [String(n), `The next ${n}`]), ['all', 'All of them'], ['until', 'Until a day…']];
    const size = lengths.some(([v]) => v === many) ? many : lengths[0][0]; // many: what was picked, '' until then
    options(actBox, [['', 'All acts'], ...acts], act); options(manyBox, lengths, size);
    actField.hidden = acts.length < 2; manyField.hidden = mine.length < 2; dayField.hidden = manyField.hidden || size !== 'until'; choose.hidden = actField.hidden && manyField.hidden;
    dayBox.min = todayISO();
    // The next five are five to tell people about: one left out for being private does not use up a place.
    let list = mine, n = 0;
    if (size === 'until') list = isIso(until) ? mine.filter(b => b.date <= until) : mine;
    else if (size !== 'all') list = mine.filter(b => { if (n >= Number(size)) return false; if (!isPrivate(b)) n++; return true; });

    const ins = list.filter(on), one = act || acts.length === 1 ? actOf(mine[0]) : '';
    text.textContent = ins.length ? showsText(ins, style, one) : list.length ? 'Tick a show below to put it in.' : 'No confirmed shows by then.';
    text.classList.toggle('ns-code', style === 'web'); copy.disabled = !ins.length;

    shows.sub.textContent = `${ins.length} of ${list.length} in the text`; shows.el.hidden = !list.length;
    const key = JSON.stringify(list.map(b => [b.id, nameOf(b), isPrivate(b)]));
    if (key !== shown) {
      shown = key;
      shows.inner.replaceChildren(...list.map(b => h('label', { class: 'check', for: 'ns-in-' + b.id }, h('input', { type: 'checkbox', id: 'ns-in-' + b.id, 'data-id': b.id, onchange: e => { picks.set(b.id, e.target.checked); draw(); } }),
        h('span', null, nameOf(b), isPrivate(b) && h('span', { class: 'small muted ns-why' }, 'Looks private. Ticked, it says only “Private event”.')))));
    }
    for (const box of shows.inner.querySelectorAll('input')) box.checked = list.some(b => b.id === box.dataset.id && on(b));

    links.sub.textContent = ins.some(linkOf) ? `${ins.filter(linkOf).length} of ${ins.length} added` : 'None added'; links.el.hidden = !ins.length;
    const lkey = JSON.stringify(ins.map(b => [b.id, nameOf(b)]));
    if (lkey !== linked) {
      linked = lkey;
      links.inner.replaceChildren(...ins.map(b => h('div', { class: 'field' }, h('label', { for: 'ns-link-' + b.id }, nameOf(b)),
        h('input', { type: 'url', id: 'ns-link-' + b.id, 'data-id': b.id, placeholder: 'example.com/tickets', autocomplete: 'off', oninput: e => typed.set(b.id, e.target.value.trim()), onchange: () => keepLink(b.id) }),
        h('small', { hidden: true, role: 'alert' }, 'That isn’t a web address, so it wasn’t kept.'))));
    }
    for (const box of links.inner.querySelectorAll('input')) { const id = box.dataset.id, v = typed.has(id) ? typed.get(id) : linkOf(byId('bookings', id) || {}); if (box !== document.activeElement && box.value !== v) box.value = v; }
  }
  const { close } = sheet(TITLE, body, { onClose: () => { off(); built = false; for (const id of [...typed.keys()]) if (cleanUrl(typed.get(id))) patch('bookings', id, { ticketLink: cleanUrl(typed.get(id)) }); } });
  draw();
  off = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
}

sheetTutorial(TITLE, [
  { title: 'The text', text: 'Your confirmed shows still to come. Pick a style: a line each, a post, or HTML for a website.', target: ['.ns .seg', '.ns .empty'] },
  { title: 'Copy', text: 'Copies what you see. It never has a street address, money or your notes.', target: ['#ns-copy'] },
  { title: 'Which shows', text: 'Untick one to leave it out this time. One that looks private starts unticked.', target: ['#ns-shows'] },
]);
