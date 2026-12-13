# Phase 2 (from dec-release once phase 1 is merged)

Vdex reference (read-only, origin/main): js/pages/bookings.js detail(), twirl, foldGroup, logi-bk-open (commits 0608720,
e53fa72); js/callsheet.js ~312-325 (More beside Edit sheet; Cancel/Done while editing; commit 3b0f4a4).

## rd-booking: a booking (show/session) page in Vdex's tidied shape
Owns js/pages/bookings.js (booking page parts), js/blocks/index.js (only a group key per block), js/roles.js (only a per-role
group order), booking CSS, js/store.js only to add its key to Erase. Not the individual js/blocks/*.js files.
1. Head: ‹ date · ⋯ More · ✎ Edit. Remove the floating .bk-actions row (Duplicate, Add to calendar, Delete). More
   (fk 'bk-page-more', "More show tools"/"More session tools"/"More gig tools"), each only when it applies, gates kept
   inside: ⧉ Duplicate; 📆 Add to calendar; Google Maps and Apple Maps; 🎭 Open the act; 📍 Venue details; 🗑 Delete… last
   (press-and-hold on the hero still deletes).
2. Hero: keep title, status, kind and date, the times grid, venue line with Details, ONE 🧭 Directions button, the noise
   warning, act chip, score, contact Call/Text/Email. House rules become a one-line fold ("House rules: 📷 Pro cameras ✗ ·
   1 more") that opens onto the full card; remembered like the other folds.
3. Boxes under quiet h3 headings (Vdex foldGroup look): The day (advance, running, daysheet, clock); Music (setlist,
   worksongs, takes); People & gear (lineup, guests); Delivery (deliverables); Money (deal, settlement, merch, budget,
   money); Notes & tickets (tickets, notes). Group order per role: manager and solo Money first; band Music then The day;
   producer Music first; scout and audiophile no headings; Jack of Trades the default order. Empty groups dropped. Keep the
   .bk-blocks wrapper and every #blk-<id> id (start.js targets, ctx.open). Keep "More boxes (n)" (#bk-more, licence gate
   workMark) last. Within a group keep the role's block order.
4. Remember open folds per device: localStorage `tourbook-bk-open` (a Set of block ids and 'rules', per kind show/session,
   not per booking); the role's pages.bookings.open defaults apply only while nothing is saved; add the key to Erase; not
   in backups. Jumps, search results, tutorials and starts open the fold they need.
5. Tutorial steps for the page point at More ("Under More"); 04-start and role starts still pass.
Specs at risk: 04, 06, 10, 12, 13, 15, 20, 25, 26, 35, 44, 52, 55, 56, 57, 76, 94 (grep .bk-actions, .bk-delete,
Directions, Google Maps, Apple Maps, vn-rules, bk-more). Screenshots: show page for Jack, Manager, Producer session,
Audiophile.

## rd-boxes: More inside busy boxes, and four page heads
Owns js/blocks/*.js except index.js, js/pages/money.js, sessions.js, acts.js, card.js and their CSS. Not bookings.js.
1. Boxes (own fk each, named e.g. "More day sheet tools"): Day sheet keeps 📋 Open sheet and 🖨 Print, More: 📤 Share link,
   ☑ What goes on it. Quote & invoice keeps ✏️ Edit and 🖨 Print (and the main step button, e.g. Send / Mark paid), More: 👁
   Preview, 📋 Copy text, 🔗 Client link, Save as web page. Settlement keeps ✓ Mark settled (or Reopen), More: 🖨 Print,
   ⬇ Save, copy, equal share. Guest list keeps + Add, More: 🖨 Print door list, copy, untick all. Running order keeps
   Build / ✎ Edit, More: + Add slots, copy; while editing only Cancel and Done. Deal: while editing only Cancel and Done.
   Quote & invoice summary when missing: "No quote yet" / "Quote sent" / "Invoice #N unpaid" / "Paid" (model.js).
2. Heads: Money: ⋯ More beside the year segment with the two CSVs (#mn-csv-invoices, #mn-csv-shows behaviour), the bottom
   "For the accountant" box goes (its line becomes the items' descriptions). Studio log view: ⬆ Export and ⚙ become one More
   (Export, Log details). Act page: More beside ✎ Edit with ✉ Email the band, ⛶ Show QR big, 🗑 Delete this act (last).
   My card: keep ⛶ Show big and ✎ Edit your details; More: ↗ Share, ⤓ Save .vcf.
3. Walkthrough steps "Under More"; docs/developers.md More section lines for these.
Specs at risk: 10, 14, 15, 20, 25, 26, 30, 40, 44, 49, 50, 52, 76.
