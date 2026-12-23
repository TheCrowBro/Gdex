// The Audiophile's tickets to a gig (the owner's list of 27 November, item 3): Take a photo of a paper ticket, or Add a
// file (the e-ticket: a picture or a PDF); thumbnails to tap for the ticket full screen (js/ticket-view.js); delete one.
// Only a role with tickets (js/roles.js ticketsShown: the Audiophile) has this box. The files live in IndexedDB, the
// list on the booking (js/tickets.js).
import { h } from '../util.js';
import { ticketsOf, ticketUrl, addTickets, deleteTicket, LIMITS } from '../tickets.js';
import { openTicket } from '../ticket-view.js';
import { buddyLine } from '../buddies.js';

const count = n => (n ? (n === 1 ? '1 ticket' : `${n} tickets`) : 'No ticket yet');

function item(b, t) {
  const pdf = t.type === 'application/pdf';
  const pic = pdf ? h('span', { class: 'tk-pdf', 'aria-hidden': 'true' }, '📄', h('span', null, 'PDF')) : h('img', { class: 'tk-img', alt: '' });
  if (!pdf) ticketUrl(t.id).then(url => { if (url) pic.src = url; else pic.replaceWith(h('span', { class: 'tk-missing small muted' }, 'Not on this device yet')); }, () => {});
  return h('li', { class: 'tk-item' },
    h('button', { type: 'button', class: 'tk-thumb', 'data-id': t.id, 'data-fk': 'tk-' + t.id, 'aria-label': `Open the ticket ${t.name}`, onclick: () => openTicket(t) },
      pic, h('span', { class: 'tk-name' }, t.name)),
    h('button', { type: 'button', class: 'icon-btn tk-del', 'data-id': t.id, 'aria-label': `Delete the ticket ${t.name}`, title: 'Delete', onclick: () => deleteTicket(b.id, t.id) }, '🗑'));
}

export default {
  id: 'tickets', title: 'Tickets', icon: '🎟️', order: 5, kinds: ['show'],
  summary(b) { return count(ticketsOf(b).length); },
  render(b) {
    const list = ticketsOf(b);
    const busy = h('p', { class: 'small muted tk-busy', 'aria-live': 'polite' });
    const pick = async input => {
      const files = [...(input.files || [])];
      input.value = '';
      if (!files.length) return;
      busy.textContent = files.length > 1 ? 'Adding the tickets…' : 'Adding the ticket…';
      try { await addTickets(b.id, files); } finally { busy.textContent = ''; }
    };
    const photo = h('input', { type: 'file', id: 'tk-photo', accept: 'image/*', capture: 'environment', hidden: true, tabindex: '-1', onchange: e => pick(e.target) });
    const file = h('input', { type: 'file', id: 'tk-file', accept: 'image/*,application/pdf,.pdf', multiple: true, hidden: true, tabindex: '-1', onchange: e => pick(e.target) });
    const full = list.length >= LIMITS.perGig;
    return h('div', { class: 'tk-box' },
      list.length ? h('ul', { class: 'tk-list', 'aria-label': 'Your tickets to this gig' }, list.map(t => item(b, t)))
        : h('p', { class: 'muted tk-empty' }, 'No ticket yet. Take a photo of a paper ticket, or add the e-ticket: a picture or a PDF.'),
      full ? h('p', { class: 'small muted' }, `That’s ${LIMITS.perGig}, as many as a gig holds. Delete one to add another.`)
        : h('div', { class: 'actions tk-actions' },
          h('button', { type: 'button', class: 'btn', id: 'tk-photo-btn', onclick: () => photo.click() }, '📷 Take a photo'),
          h('button', { type: 'button', class: 'btn', id: 'tk-file-btn', onclick: () => file.click() }, '🖼️ Add a file')),
      photo, file, busy,
      buddyLine(b), // who you went with, and who owes you for a ticket
      h('p', { class: 'small muted tk-note' }, 'Photos are made smaller to save room; a PDF can be up to 3 MB. Your tickets stay on this device and go into your backups, and into Google Drive when it’s connected.'));
  },
  tutorial: [
    { title: 'Tickets', text: 'Keep your ticket with the gig: take a photo of a paper ticket, or add the e-ticket as a picture or a PDF. Tap one to show it full screen at the door.', target: ['#tk-photo-btn', '#blk-tickets .tk-list', '#blk-tickets'] },
    { title: 'Who’s with you', text: 'Add who’s coming, and split what the tickets cost.', target: ['#bd-line'] },
  ],
};
