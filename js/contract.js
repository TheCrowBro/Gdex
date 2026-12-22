// Contracts (Deal & fee → More): a performance agreement in plain words, filled in from the show and its deal, to print,
// save or copy (docs/layout.md; docs/developers.md, The thirty). One list of parts (agreement(b)) makes the paper on
// screen, the printout, the saved page and the text. booking.contract keeps { terms: { cancelDays, extra, law }, sentAt,
// signedAt } ('YYYY-MM-DD'); signed ticks the checklist's 'show-contract'. Every amount is model.js's.
import { h, sheet, toast, todayISO, fmtLong, parseISO } from './util.js';
import { db, byId, patch, subscribe } from './store.js';
import { SHOW_TIMES, actName, bookingTitle, currency, dealBest, lastDate, nightMin, venueOf } from './model.js';
import { mineFields } from './money-currency.js';
import { num, money, plural, docFoot, printDoc, saveDoc, copyText } from './show-common.js';
import { moreButton } from './more-menu.js';
import { dueLine } from './plus.js';
import { sheetTutorial } from './tour.js';

const TITLE = 'Contract', BLANK = '______________', DAYS = 14;
const str = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').trim();
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const isIso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(+parseISO(v));
const time = v => (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) && nightMin(v) != null ? v : '');

// draft, sent or signed, with its day.
export function contractState(b) {
  const c = obj(b && b.contract);
  return isIso(c.signedAt) ? { id: 'signed', at: c.signedAt } : isIso(c.sentAt) ? { id: 'sent', at: c.sentAt } : { id: 'draft', at: '' };
}
export const contractSigned = b => contractState(b).id === 'signed';
function termsOf(b) {
  const t = obj(obj(b.contract).terms), n = Math.round(num(t.cancelDays));
  return { cancelDays: n >= 1 && n <= 365 ? n : DAYS, extra: str(t.extra), law: str(t.law) };
}

/* ------------------------------- the words ------------------------------- */
// What the deal pays, as sentences.
function feeWords(d) {
  const m = n => money(n, currency()), fee = num(d.fee) > 0 ? m(num(d.fee)) : BLANK, pct = num(d.pct) > 0 ? `${+num(d.pct).toFixed(2)}%` : '____%', out = [];
  const costs = num(d.expenses) > 0 ? `the Promoter’s agreed costs of ${m(num(d.expenses))}` : '';
  const share = `${pct} of ticket sales${costs ? ` after ${costs}` : ''}`;
  if (d.type === 'none') return ['This performance has no fee.'];
  if (d.type === 'door') out.push(`The Promoter pays the Artist ${share}.`);
  else if (d.type === 'versus') out.push(`The Promoter pays the Artist whichever is more: a guarantee of ${fee}, or ${share}.`);
  else if (d.type === 'plus') out.push(`The Promoter pays the Artist a guarantee of ${fee}, plus ${pct} of ticket sales once they have covered the guarantee${costs ? ` and ${costs}` : ''}.`);
  else out.push(`The Promoter pays the Artist a fee of ${fee}, however many tickets are sold.`);
  if (['door', 'versus', 'plus'].includes(d.type)) {
    if (num(d.pct) > 0 && num(d.ticketPrice) > 0 && num(d.capacity) > 0) out.push(`For example, with ${plural(num(d.capacity), 'ticket')} sold at ${m(num(d.ticketPrice))} the Artist is paid ${m(dealBest(d))}.`);
    out.push('The Promoter shows the Artist the ticket count and its costs on the night.');
  }
  const dep = num(d.deposit) > 0;
  if (dep) out.push(`A deposit of ${m(num(d.deposit))} ${d.depositPaid ? 'has been paid' : isIso(d.depositDue) ? `is due by ${fmtLong(d.depositDue)}` : 'is due before the performance'} and counts towards this.`);
  out.push(`The ${dep ? 'rest' : 'money'} is paid on the night, before the Artist leaves the venue.`);
  const code = mineFields().code;
  if (code) out.push(`All amounts are in ${code}.`);
  return out;
}
function cancelWords(d, days) {
  const dep = num(d.deposit) > 0, within = plural(days, 'day'), fee = num(d.fee) > 0 ? money(num(d.fee)) : BLANK;
  const due = d.type === 'door' || d.type === 'none' ? 'it repays what the Artist has already spent on this performance, such as travel' : d.type === 'versus' || d.type === 'plus' ? `it still pays the guarantee of ${fee}` : `it still pays the fee of ${fee}`;
  return [
    `Either side can cancel in writing up to ${within} before the performance${dep ? ', and any deposit paid goes back' : ''}.`,
    `If the Promoter cancels later than that, ${due}.`,
    `If the Artist cancels later than that, ${dep ? 'any deposit paid goes back and ' : ''}no fee is due.`,
    `If neither side could have prevented it (illness, severe weather, a closed venue), no fee is due${dep ? ' and any deposit paid goes back' : ''}.`,
  ];
}
// The whole agreement as plain text parts: { artist, promoter (lines), parts: [{ title, rows: [[name, text]], lines }] }.
function agreement(b) {
  const d = obj(b.deal), c = obj(b.contact), p = obj(db.profile), v = venueOf(b), t = termsOf(b);
  const act = actName(b.actId) || str(b.client), by = [...new Set([str(p.name), str(p.business)])].filter(x => x && x !== act).join(', ');
  const set = time(b.setTime), len = num(b.setLength) > 0 ? num(b.setLength) : 0, late = x => (nightMin(x) >= 1440 ? ' (after midnight)' : '');
  const rows = list => list.filter(r => r[1]);
  return {
    artist: [act || BLANK, by && `Represented by ${by}`, str(p.address), str(p.email), str(p.phone)].filter(Boolean),
    promoter: [str(c.name) || BLANK, str(c.role).toLowerCase() === 'promoter' ? '' : str(c.role), str(c.email), str(c.phone)].filter(Boolean),
    parts: [
      { title: 'The performance', rows: rows([
        ['Date', isIso(b.date) ? fmtLong(b.date) + (isIso(b.endDate) && lastDate(b) > b.date ? ` to ${fmtLong(b.endDate)}` : '') : BLANK],
        ['Venue', [str(v.name) || BLANK, str(v.address)].filter(Boolean).join('\n')],
        ['On stage', `${set ? set + late(set) : BLANK}, for ${len ? plural(len, 'minute') : '____ minutes'}`],
        ['Times', SHOW_TIMES.filter(([k]) => k !== 'setTime' && time(b[k])).map(([k, label]) => `${label} ${b[k]}${late(b[k])}`).join(' · ')],
      ]) },
      { title: 'The fee', lines: feeWords(d) },
      { title: 'The Promoter provides', rows: rows([['Hospitality', str(b.hospitality)], ['Accommodation', str(b.accommodation)], ['Parking', str(b.parking)], ['Backline', str(b.backlineProvided)], ['Guest list', num(b.guestCap) > 0 ? plural(num(b.guestCap), 'place') : '']]) },
      { title: 'If it is cancelled', lines: cancelWords(d, t.cancelDays) },
      { title: 'Also agreed', lines: [t.extra, 'Changes count once both sides agree to them in writing.', t.law && `This agreement follows the law of ${t.law}.`].filter(Boolean) },
    ].filter(x => (x.rows || x.lines).length),
  };
}
// What the agreement leaves a line for, and where it is typed: { words: [...], deal: true when only the deal's are left }.
function gapsOf(b) {
  const d = obj(b.deal), show = [!str(obj(b.contact).name) && 'the promoter’s name', !(actName(b.actId) || str(b.client)) && 'who plays', !isIso(b.date) && 'the date', !str(venueOf(b).name) && 'the venue', !time(b.setTime) && 'the set time', !(num(b.setLength) > 0) && 'the set length'].filter(Boolean);
  const deal = [!['door', 'none'].includes(d.type) && !(num(d.fee) > 0) && 'the fee', ['door', 'versus', 'plus'].includes(d.type) && !(num(d.pct) > 0) && 'the %'].filter(Boolean);
  return { words: [...show, ...deal], deal: !show.length };
}

/* ------------------------------- the document ------------------------------- */
const RULES = [['.ct-doc p', 'margin:3px 0'], ['.ct-doc .cs-sec', 'margin-top:11px'], ['.ct-doc .cs-kv', 'padding:1px 0'], ['.ct-doc .cs-kv b,.ct-doc .ct-party div', 'white-space:pre-line;overflow-wrap:anywhere'], ['.ct-doc .cs-kv b', 'font-weight:500'],
  ['.ct-signs', 'display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:14px;break-inside:avoid'], ['.ct-line', 'border-bottom:1px solid currentColor;height:30px'], ['.ct-line + small', 'opacity:.7']];
const docCss = (pre = '') => RULES.map(([s, d]) => `${s.split(',').map(x => pre + x).join(',')}{${d}}`).join('');
const KICKER = 'PERFORMANCE AGREEMENT';
function paper(b) {
  const a = agreement(b);
  const party = (name, lines) => h('div', { class: 'ct-party' }, h('h4', null, name), lines.map((x, i) => h('div', null, i ? x : h('b', null, x))));
  const sign = (name, who) => h('div', null, h('div', null, `For ${name}`), h('b', null, who === BLANK ? '' : who), ['Signature', 'Name and date'].map(x => [h('div', { class: 'ct-line' }), h('small', null, x)]));
  return h('div', { class: 'cs-doc ct-doc' }, h('div', { class: 'cs-head' }, h('div', { class: 'cs-kicker' }, KICKER)), h('h2', null, bookingTitle(b)),
    h('div', { class: 'money-parties' }, party('The Artist', a.artist), party('The Promoter', a.promoter)),
    a.parts.map(x => h('div', { class: 'cs-sec' }, h('h4', null, x.title), (x.rows || []).map(([k, t]) => h('div', { class: 'cs-kv' }, h('span', null, k), h('b', null, t))), (x.lines || []).map(t => h('p', { class: 'cs-pre' }, t)))),
    h('div', { class: 'ct-signs' }, sign('the Artist', a.artist[0]), sign('the Promoter', a.promoter[0])),
    docFoot());
}
export function contractText(b) {
  const a = agreement(b), one = t => t.replace(/\s*\n\s*/g, ', ');
  return [KICKER, bookingTitle(b), '', `The Artist: ${a.artist.map(one).join(', ')}`, `The Promoter: ${a.promoter.map(one).join(', ')}`,
    ...a.parts.flatMap(x => ['', x.title.toUpperCase(), ...(x.rows || []).map(([k, t]) => `${k}: ${one(t)}`), ...(x.lines || [])]),
    '', `Signed for the Artist: ${BLANK}  Date: ________`, `Signed for the Promoter: ${BLANK}  Date: ________`].join('\n');
}

/* ------------------------------- the sheet ------------------------------- */
const change = (id, fn) => { const b = byId('bookings', id); return b ? patch('bookings', id, fn(b)) : null; };
function setState(id, to) {
  const was = contractState(byId('bookings', id)).id, today = todayISO();
  if (was === to) return;
  const saved = change(id, b => {
    const c = { ...obj(b.contract) }, out = { contract: c };
    if (to === 'draft') delete c.sentAt; else if (!isIso(c.sentAt)) c.sentAt = today;
    if (to === 'signed') c.signedAt = today; else delete c.signedAt;
    if ((to === 'signed') !== (was === 'signed')) { out.checks = { ...obj(b.checks) }; if (to === 'signed') out.checks['show-contract'] = true; else delete out.checks['show-contract']; }
    return out;
  });
  if (saved) toast({ draft: 'Contract back to a draft', sent: 'Contract marked as sent', signed: 'Contract marked as signed' }[to]);
}

export function openContract(booking) {
  const id = booking.id, now = () => byId('bookings', id);
  let unsub = null, queued = false;
  const states = [['draft', 'Draft'], ['sent', 'Sent'], ['signed', 'Signed']].map(([v, label]) => h('button', { type: 'button', id: 'ct-' + v, onclick: () => setState(id, v) }, label));
  const line = h('p', { class: 'small', id: 'ct-state', role: 'status' }), due = h('div'), page = h('div', { class: 'cs-paper ct-paper' });
  const title = () => `Performance agreement – ${bookingTitle(now())}`;

  // The terms that can be changed, kept as each box is left; the paper below follows.
  const box = (label, el, hint) => h('div', { class: 'field' }, h('label', { for: el.id }, label), el, hint && h('small', { class: 'muted' }, hint));
  const boxes = {
    cancelDays: h('input', { id: 'ct-days', type: 'number', inputMode: 'numeric', min: 1, max: 365, step: 1, placeholder: String(DAYS) }),
    extra: h('textarea', { id: 'ct-extra', rows: 3, placeholder: 'Merch cut, recording, who brings the PA…' }),
    law: h('input', { id: 'ct-law', type: 'text', autocomplete: 'off', placeholder: 'e.g. England, or New York' }),
  };
  const kept = key => { const v = obj(obj(obj(now()).contract).terms)[key]; return key === 'cancelDays' ? (num(v) >= 1 ? String(termsOf(now()).cancelDays) : '') : str(v); };
  let refused = '';
  const saveTerms = () => {
    if (!now()) return;
    const days = Math.round(num(boxes.cancelDays.value)), terms = { cancelDays: boxes.cancelDays.value.trim() === '' ? '' : Math.min(365, Math.max(1, days)), extra: boxes.extra.value.trim(), law: boxes.law.value.trim() };
    if (Object.keys(terms).every(k => String(terms[k]) === kept(k)) || JSON.stringify(terms) === refused) return;
    refused = change(id, b => ({ contract: { ...obj(b.contract), terms: { ...obj(obj(b.contract).terms), ...terms } } })) ? '' : JSON.stringify(terms);
  };
  for (const el of Object.values(boxes)) el.addEventListener('change', saveTerms);
  const said = h('span', { class: 'twirl-sub' });
  const fold = h('details', { class: 'twirl', id: 'ct-terms' }, h('summary', null, h('span', { class: 'twirl-ico', 'aria-hidden': 'true' }, '✎'), h('span', null, h('span', { class: 'twirl-name' }, 'Your terms'), said)),
    h('div', { class: 'twirl-body' }, box('Days’ notice to cancel', boxes.cancelDays), box('Extra terms', boxes.extra, 'Your own notes on the deal are not in the contract.'), box('Whose law applies', boxes.law)));

  const s = sheet(TITLE, h('div', { class: 'ct' },
    h('div', { class: 'seg wide', role: 'group', 'aria-label': 'Where the contract stands' }, states), line,
    h('div', { class: 'ct-head' },
      moreButton([
        { ico: '💾', label: 'Save as web page', sub: 'A file to attach to an email', id: 'ct-save', onclick: () => saveDoc(title(), paper(now()), docCss()) },
        { ico: '📋', label: 'Copy text', sub: 'To paste into a message', id: 'ct-copy', onclick: () => copyText(contractText(now()), 'Contract copied') },
      ], { name: 'More contract tools', fk: 'ct-more' }),
      h('button', { type: 'button', class: 'btn primary', id: 'ct-print', onclick: () => printDoc(paper(now()), docCss('#print-root ')) }, '🖨 Print')),
    h('p', { class: 'small muted ct-legal' }, 'A starting point, not legal advice.'),
    due, fold, page), { onClose: () => { if (unsub) unsub(); unsub = null; saveTerms(); } });

  function draw() {
    queued = false;
    const b = now(); if (!unsub) return;
    if (!b) { unsub(); unsub = null; return s.close(); }
    const st = contractState(b), t = termsOf(b), gaps = st.id === 'signed' ? { words: [] } : gapsOf(b);
    states.forEach(x => { const on = x.id === 'ct-' + st.id; x.className = on ? 'on' : ''; x.setAttribute('aria-pressed', String(on)); });
    line.hidden = st.id === 'draft';
    line.textContent = st.id === 'draft' ? '' : `${st.id === 'signed' ? 'Signed' : 'Sent'} ${new Date(st.at + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.${st.id === 'signed' ? ' Keep the signed copy in the show’s Files.' : ''}`;
    const w = gaps.words, more = dueLine(w.length ? `Left blank: ${w.length > 3 ? `${w.slice(0, 2).join(', ')} and ${w.length - 2} more` : w.join(', ')}` : '',
      () => (gaps.deal ? import('./blocks/deal.js').then(m => m.editDeal(now())) : import('./pages/bookings.js').then(m => m.editBooking(now()))), 'ct-gaps');
    if (more) more.dataset.fk = 'ct-gaps';
    due.replaceChildren(...[more].filter(Boolean));
    said.textContent = [t.cancelDays === 1 ? '1 day’s notice' : `${t.cancelDays} days’ notice`, t.extra && 'extra terms', t.law && `law of ${t.law}`].filter(Boolean).join(' · ');
    for (const [k, el] of Object.entries(boxes)) if (document.activeElement !== el) el.value = kept(k);
    page.replaceChildren(paper(b));
  }
  unsub = subscribe(() => { if (!queued) { queued = true; queueMicrotask(draw); } });
  draw();
}

sheetTutorial(TITLE, [
  { title: 'Where it stands', text: 'A draft, sent, or signed. Signed ticks the contract on the show’s checklist and shows on the closed Deal & fee box.', target: ['.ct .seg'] },
  { title: 'Print it', text: 'Print it, or save it as a PDF from the print window. Under More: a web page to attach, and the text to copy.', target: ['.ct-head'] },
  { title: 'Left blank', text: 'What the contract still leaves a line for. Tap to fill it in on the show.', target: ['#ct-gaps'] },
  { title: 'Your terms', text: 'The notice to cancel, anything else you agreed, and whose law applies.', target: ['#ct-terms'] },
  { title: 'The agreement', text: 'Filled in from the show and its deal, and kept up to date with them. Read it through before you send it.', target: ['.ct-paper'] },
]);
