# Top bar menu, search button and the More menu (owner, 5 and 11 Dec)

Owner: "Please add these more menu buttons" (Vdex 1.7.1's ⋯ More) and "Look at Vdex currently and pick the tools and
redesign the menus to better streamline Tourbook." Vdex reference (read-only, origin/main): js/util.js moreButton,
styles.css .more-*, js/menu.js, index.html header.top, js/app.js 41-69, js/search.js, tests/specs/172-more-menu.cjs.
Tourbook shares no code with Vdex: write Tourbook's own.

1. More menu helper: js/more-menu.js `moreButton(items, { name, fk })` and `closeMore()`; css/more.css. A ghost "⋯ More"
   button; a drop-down card (theme --card, --line, --radius 14px, soft shadow, rows ≥ 52px) under the button,
   right-aligned, flipped above when no room, never off a narrow screen. Rows: icon, bold name, muted one-line
   description; items with `show: false` are left out. Choosing closes it and puts focus on More; when the tool's sheet
   closes, focus returns to More (data-fk). Closes on tap elsewhere, More again, a real scroll (only if the page moved since
   it opened), resize, Escape, Tab, page change, a redraw. Keyboard: Enter/↓ opens on the first item; ↑ ↓ Home End move;
   every key in the menu is the menu's (← → don't turn the deck). ARIA: aria-haspopup=menu, aria-expanded, role=menu,
   role=menuitem named by its name alone (aria-labelledby), named e.g. "More booking tools". Test helper
   `moreTool(page, name, scope='#page')` in tests/helpers.cjs (scroll into view, wait 300ms, open, click).
2. Use it on: Bookings calendar head (title · More · + New; More: 📆 Export calendar), Backline (title · More · + Add;
   More: Inventory, CSV; only on Items with at least one item), People (title · More · + Add; More: Save everyone as
   contacts / Save these N as contacts; not when empty). Walkthrough steps point at More ("Under More").
3. Top bar becomes: logo · 🔍 · ☰ Menu (as Vdex). ☰ opens a side panel (new js/menu.js, loaded on first tap) from the
   inline-end side (min(340px, 88vw), full height): head "Menu" + ✕; a status sentence from backup.js's state with a
   coloured dot (a button to the Backups sheet when something needs doing); rows (icon, bold name, muted line) that KEEP
   the old ids: #helpBtn "Tutorial for this page", #installBtn "Install Tourbook" (hidden when it can't install),
   #displayBtn "Text size, theme & section menu", #cloudBtn "Backups & Google Drive" with #cloudLabel as its line; then
   "Settings" (goes to Settings); a version foot line. (The release manager adds "Send feedback" and "What's new" rows once
   the feedback branch is merged: leave a clear place for them, e.g. an exported `extraRows` hook.) A dot on ☰ when backups
   need attention, and its aria-label says so. Page inert behind, focus trapped, arrows move, Escape/backdrop close, a row
   closes the menu before it acts, focus returns to ☰. It closes an open More first. Starts (js/start.js), the first-run
   role picker, tours and sheets never open under it. The desktop app (desktop/, spec 78) still works.
4. The full-width search box #srch-bar leaves the deck: a 🔍 round button in the top bar opens search (same search.js
   results, as an overlay with the field focused; / and Ctrl/Cmd+K still open it). When the top bar has scrolled away the
   deck carries a small magnifier (Vdex: #navSearch). The search walkthrough step points at the new button.
5. ☰ clash: the digital-player deck's track-list button uses ☰: give it the record's bulleted-list glyph; update the words
   in js/tour.js (~74, 81) and a11y.js menuWords; the tour's "Aa → Section menu" becomes "Menu → Text size, theme &
   section menu".
6. Test helper `menuRow(page, id)` (opens ☰ and clicks the row); move every spec that clicked #helpBtn / #displayBtn /
   #cloudBtn / #installBtn or typed into #srch-bar to it (helpBtn: 00, 06, 08, 10, 13, 40, 41, 43, 45-51, 55, 56, 60, 62,
   65; displayBtn: 05, 06, 07, 08, 46, 72; cloudBtn: 08, 46, 57, 70, 78, 90; installBtn: 05, 46, 86; grep to be sure).
   New specs for More (94-more-menu) and the menu/search (next free number).
7. docs/developers.md (a "More menu" section and the new top bar) and README, briefly.
