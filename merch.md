# Merch (owner list 27 Nov, item 1, with the owner's answers)

Owner: "All the roles except audiophile need a way to track inventory of merch and sales during shows. Sales should
subtract from the existing quantity in stock. If it's a producer or manager there should be separate inventories per band
they manage. Let users fill in the information themselves and give prices. Plus have preset lists of items generally sold
at shows." Answers: "Yes to the shirt sizes" (clothing counted by size S, M, L, XL, XXL). "Sales should just be the price
of the item" (no cash/card split, no discounts).

What was built before (rebuild it):
- Roles: js/roles.js gains `merch` (true for every role except the Audiophile: `merch: false`), `merchOn()`,
  `merchByAct()` (Producer and Manager: a separate inventory per act; others one inventory), section `merch` in SECTIONS
  and in each role's sections list (not the Audiophile's), `sectionAvailable` honours it, `blockShown` hides the merch
  block when `!merchOn()`. FREE_SECTIONS unchanged (merch is a working-role feature: gate writes like other work).
- Data: collection `merch` (items: id, actId (when by act), name, kind/preset, price, sizes yes/no, created) and
  collection `merchlog`: an add-only ledger of stock-ins and sales ({id, itemId, size?, qty, kind:'in'|'sale', bookingId?,
  price (the item's price at the moment of sale), at}). Stock is derived: stock-ins minus sales, per size. Add-only so a
  merge across devices (js/sync.js) keeps every sale; a "set stock to N" writes a correcting 'in' entry. Writes go through
  store.js. Known limit (document it): the ledger only grows (about 190 bytes per sale).
- Merch page (js/pages/merch.js, css/merch.css): head h1 + `+ Add` (#mc-add); act chips when by act; Sell / Stock views.
  Add sheet offers presets usually sold at shows (T-shirt, Hoodie, Tote bag, Vinyl LP, CD, Cassette, Poster, Sticker,
  Badge/Pin, Cap/Beanie, Patch, Signed photo, …) as "Add <preset>", plus "Add your own"; "Edit item". Clothing presets
  have sizes S–XXL. Sell view: tap an item (and size) to record a sale at its price; undo the last sale; low/zero stock
  shown. Stock view: counts per size, add stock, set stock.
- Show block (js/blocks/merch.js, registered in js/blocks/index.js): sell at this show (sales carry bookingId), totals for
  the show. Hidden for roles without merch. Summary line e.g. "No sales yet" / "12 sold · $240" (model.js money).
- Settlement (js/blocks/settlement.js): merch for that show = hand counts already there + the sales recorded for that show.
- Backups and Drive (js/backup.js, js/drive.js/sync.js): carry merch and merchlog; the restore summary's words for merchlog
  are ['stock or sale record', 'stock and sale records']; the summary leaves merch and merchlog out when `!merchOn()`.
- Walkthrough steps registered for 'Add your own', every 'Add <preset>' title and 'Edit item'.
- Erase (store.js) removes it with everything else. README rows per role, docs/developers.md section.
- Spec tests/specs/52-merch.cjs (check the free number; 52 was used before): sales subtract stock per size, separate
  inventories per act for Producer/Manager, one for Band/Solo/Scout/Jack, none for Audiophile, settlement adds show sales,
  backup round trip, merge keeps both devices' sales, licence-on leg gating, no console errors.
