# Audiophile tickets (owner list 27 Nov, item 3)

Owner: "Audiophiles can upload their ticket to the show they're seeing within the booking." "Yes to audiophile tickets"
(tickets go into backups and Google Drive).

What was built before (rebuild it):
- js/roles.js: the Audiophile gets `tickets: true` (keep `hide: HIDE_ALL, money: false`); `ticketsShown()`; `blockShown`
  shows the 'tickets' block only when `ticketsShown()` (other roles: not shown, unless you find it natural for Jack of
  Trades; keep it Audiophile-only as before).
- Block js/blocks/tickets.js (registered in js/blocks/index.js) with css/tickets.css: on a gig page, "📷 Take a photo" and
  "🖼️ Add a file" (image or PDF); thumbnails; tap to view (js/ticket-view.js: full-screen viewer, PDF opens in a viewer or
  new tab, pinch/zoom friendly, Escape closes); delete a ticket (confirm). Summary "No ticket yet" / "1 ticket" / "2 tickets".
- Storage (js/tickets.js): the booking keeps `tickets: [{id, name, type, size, at}]` in the database; the file bytes live in
  IndexedDB (js/kv.js) under `ticket:<id>`. Images are downscaled to 1600px JPEG ≤ 450 KB; PDFs up to 3 MB; at most 6 per
  gig, 30 in all, 15 MB in all (clear messages when over).
- Backups (js/backup.js): a backup file carries `ticketFiles` (id → base64 + type); restore writes them back. The linked
  backup file writer caches pictures already read (a Map by ticket id; drop ids gone) so each edit doesn't reread them all;
  hand-saved and locked backups read afresh.
- Google Drive (js/drive.js, js/sync.js): one file per ticket in the hidden app folder, `tourbook-ticket-<id>.json`;
  uploaded once, deleted when the ticket is deleted; a new device downloads missing ones.
- Deleting a gig removes its ticket files (and their Drive copies). Duplicate gig (`copyOf` in js/pages/bookings.js) drops
  `tickets` so the copy never shares ids with the original. Erase removes ticket files.
- docs/drive.md and docs/developers.md describe it; README Audiophile row.
- Spec tests/specs/57-tickets.cjs (check the free number): add photo and PDF, limits, viewer, delete, duplicate gig has no
  tickets and deleting the copy keeps the original's file, backup round trip with ticketFiles, linked-file writer makes no
  extra IndexedDB reads on later edits, Drive file names (sync specs use fakes: see tests for drive), other roles never see
  the block, licence-on leg, no console errors.
