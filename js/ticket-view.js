// A ticket full screen (the Audiophile's Tickets box, js/blocks/tickets.js): a picture to show at the door, fitted to the
// screen, with pinch-zoom on a phone and Zoom in for a full-size look; a PDF opens in the browser's own viewer in a new
// tab (Tourbook's pages can't show one inside them), or is saved as a copy. A sheet, so Escape and ✕ close it and the
// focus goes back to the ticket. Titled Ticket (its walkthrough is found by the title), the ticket's name under it.
import { h, sheet, toast } from './util.js';
import { sheetTutorial } from './tour.js';
import { ticketUrl, readTicket } from './tickets.js';
import { saveFile } from './print.js';

// title: 'File' for a picture or PDF kept with another record (js/files.js), with about (its size and date, under the name)
// and rename(name), which stores a new name and answers it, or null when it was not stored.
export async function openTicket(t, { title = 'Ticket', about = '', rename = null } = {}) {
  const url = await ticketUrl(t.id);
  if (!url) { toast(`This ${title === 'Ticket' ? 'ticket’s file' : 'file'} isn’t on this device yet. It comes from your backup or Google Drive.`); return null; }
  const pdf = t.type === 'application/pdf';
  let body, called = t.name || title; // its name now: Rename changes it
  if (pdf) {
    const save = async () => { const v = await readTicket(t.id); if (v) saveFile(new Blob([v.bytes], { type: v.type }), /\.pdf$/i.test(called) ? called : `${called}.pdf`, v.type); };
    body = h('div', { class: 'tk-view tk-view-doc' },
      h('div', { class: 'tk-view-pdf', 'aria-hidden': 'true' }, '📄'),
      h('p', { class: 'muted small' }, 'A PDF opens in your browser’s own viewer, where you can zoom in on it.'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary tk-open', onclick: () => { if (!window.open(url, '_blank')) toast('Your browser stopped the new tab. Use Save a copy instead.'); } }, 'Open the PDF'),
        h('button', { type: 'button', class: 'btn tk-save', onclick: save }, 'Save a copy')));
  } else {
    const img = h('img', { class: 'tk-view-img', src: url, alt: `${title}: ${called}` });
    const zoom = h('button', { type: 'button', class: 'btn small tk-zoom', 'aria-pressed': 'false', onclick: () => {
      const on = body.classList.toggle('tk-zoomed');
      zoom.textContent = on ? 'Fit to screen' : 'Zoom in'; zoom.setAttribute('aria-pressed', String(on));
    } }, 'Zoom in');
    body = h('div', { class: 'tk-view' }, h('div', { class: 'tk-view-pic' }, img), h('div', { class: 'tk-view-bar' }, zoom));
  }
  const name = h('p', { class: 'tk-view-name' }, called);
  if (!rename) body.prepend(name);
  else {
    const btn = h('button', { type: 'button', class: 'btn ghost small tk-rename', 'aria-label': 'Rename this file', onclick: () => edit() }, 'Rename');
    const head = h('div', { class: 'tk-view-head' }, h('div', { class: 'tk-view-names' }, name, about && h('p', { class: 'muted small tk-view-about' }, about)), btn);
    const edit = () => {
      const input = h('input', { type: 'text', 'aria-label': 'File name', maxlength: 80, value: called, autocomplete: 'off' });
      const back = () => { form.replaceWith(head); btn.focus(); };
      const form = h('form', { class: 'tk-rename-form', novalidate: true,
        onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); } }, // Escape leaves the name, not the file
        onsubmit: e => {
          e.preventDefault();
          const next = input.value.trim();
          if (!next) { toast('Type a name for the file'); return input.focus(); }
          if (next !== called) { const done = rename(next); if (!done) return; called = done; name.textContent = done; const img = body.querySelector('.tk-view-img'); if (img) img.alt = `${title}: ${done}`; }
          back();
        } }, input, h('button', { type: 'submit', class: 'btn ghost small' }, 'Save'));
      head.replaceWith(form); input.focus(); input.select();
    };
    body.prepend(head);
  }
  return sheet(title, body);
}

sheetTutorial('Ticket', [
  { title: 'Your ticket', text: 'Show it at the door. Pinch to zoom on a phone, or tap Zoom in. A PDF opens in your browser’s viewer.', target: ['.tk-zoom', '.tk-open'] },
]);
sheetTutorial('File', [
  { title: 'Your file', text: 'Pinch to zoom on a phone, or tap Zoom in. A PDF opens in your browser’s viewer.', target: ['.tk-zoom', '.tk-open'] },
  { title: 'Rename', text: 'Give it a name you’ll know it by. Its size and the day you added it are beside it.', target: ['.tk-rename'] },
]);
