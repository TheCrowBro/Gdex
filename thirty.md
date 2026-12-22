# The thirty: rules for every engineer (one item each)

The owner asked for 30 tools, and for this above all: **"Pages should provide key information but not be overwhelming."**
Read first, in your worktree: `docs/layout.md` (the ten rules: they decide every layout question), `js/plus.js`, `js/files.js`,
`js/more-menu.js`, `js/form.js` (openForm), and the parts of `docs/developers.md` your item touches (grep its headings; do not
read all 2,200 lines). Vdex is the model for look and words; never change it.

**Yours.** Worktree `/home/user/trees/iNN`, branch `iNN`. Your files: the stub(s) named in your brief (already in `sw.js`), your
section of `css/plus.css` and of `docs/developers.md` (between your own two marks, nothing outside them), a spec
`tests/specs/xNN-<name>.cjs`. Edit other files only at the hook points your brief needs, with the smallest change: 29 others
are working beside you. Do NOT edit README.md, js/release-notes.js, js/roles.js, js/store.js or js/plus.js, except your own
line in js/plus.js (set `ready` to true or drop it; fix its words if better). A block: drop `ready: false` in its file.
If you need something in store.js, say so in your report. Do not add sample data. Avoid new files; if one is
truly needed run `node tools/stamp-build.mjs --dev`.

**Build it calm.** The answer first (the total, the next date), then a short list, then the rest folded. One filled button.
Forms: at most five fields in view. A closed box says where it stands in one short line. Nothing appears on a page unless
it applies. No new permanent line, chip or button on a page unless your brief says so. Sheets: `sheet(title, body)`; redraw your
sheet when the data changes (`store.subscribe`, unsubscribe in onClose). Add a short `sheetTutorial(title, steps)`.
Reuse existing classes (card, list, stats, stat, chips, seg, pill, twirl, actions, muted small) before writing CSS.

**The contract.** Writes only through js/store.js (upsert, patch, remove, update) and respect a refusal (null / false). Every
money sum through js/model.js and money formatting as the neighbours do; never add two currencies together (see how
js/pages/money.js groups sums by currency). Dates are 'YYYY-MM-DD'. Read stored data defensively: a backup edited by hand
must not break a page. Roles are layout only: ask js/licence-state.js for anything about the licence (`gateWork` is already round
the working tools in js/plus.js; put it round any other opener of a working tool). Storage keys start with `tourbook-`; the word
gdex appears nowhere. No network calls. A day sheet never carries money. Escape anything typed (use `h`, never innerHTML).

**Shapes** (all optional on old data; id/createdAt/updatedAt come from upsert):
- tours `{ id, name, actId, notes }`; a booking joins with `booking.tourId`.
- booking.travel `[{ id, kind: 'van'|'flight'|'train'|'ferry'|'other', from, to, date, depart, arrive, ref, notes }]`,
  booking.stay `[{ id, name, address, checkIn, checkOut, ref, phone, rooms, notes }]`.
- away `{ id, personId, from, to, reason }` (inclusive days). booking.hold `{ rank: 1|2|3, by: 'YYYY-MM-DD' }`.
- booking.repeatId groups bookings made together. booking.contract `{ terms: {…}, sentAt, signedAt }`.
- pitches `{ id, venueId, venueName, actId, contact, email, stage: 'todo'|'sent'|'replied'|'booked'|'no', sentAt, chaseOn, notes, bookingId }`.
- booking.importUid (the calendar's own event id). booking.loadout `{ out: { gearId: true }, back: { gearId: true } }`.
- booking.report `{ attendance, good, fix, rating: 1–5, at }`. booking.budget rows `[{ id, cat, desc, amount }]` as today; a
  receipt is a file with of 'receipt' and ownerId the row's id.
- trips `{ id, date, from, to, distance, unit: 'mi'|'km', back: true|false, purpose, bookingId, actId, tourId, rate }`;
  the person's default rate and unit are in `db.billing.mileage { rate, unit }`.
- booking.settlement.paid `{ personId: { at: 'YYYY-MM-DD', how, amount } }`.
- releases `{ id, title, type: 'single'|'ep'|'album', actId, date, songIds, tasks: [{ id, t, due, done }], notes }`.
- song.reg `{ pro: true|false, mlc, exchange, content }` with `song.regNote`. (key → true)
- mixnotes `{ id, bookingId, itemId (deliverable id), version, sec, text, done }`.
- recalls `{ id, bookingId, songId, source, mic, pre, chain, settings, notes }`; photos are files with of 'recall'.
- care `{ id, gearId, kind: 'strings'|'service'|'repair'|'other', date, note, cost, nextDue }`; gear photos: files with of 'gear'.
- act.wish `{ at, note }` (absent when not wished for).

**Checking.** Write your spec first (see tests/specs/52-merch.cjs and tests/helpers.cjs), see it fail, then build. Run specs ONLY
with `/home/user/notes/spec off <name>` and `… on <name>` (it queues: 4 at once on this computer). Before you finish, in both
legs: your spec, `x00-calm`, and each spec of a page you touched. Never the full suite, never weaken a check; change an old
expectation only where your item truly moves it, and say so. Never use pkill or kill something you did not start.
Look at your work: screenshots at 420×900 light and dark, and 320 px wide with Extra large text (no sideways scroll), into
`/tmp/claude-0/s/916419858681/scratchpad/shots30/iNN-*.png`; open them and judge them against docs/layout.md. Fix what looks busy.
`node tools/prune-css.mjs` must stay at 7 unused.

**Git.** Commit small and push after every commit: `git push -u origin iNN` (retry network errors up to 4 times). Start every commit
subject with your item, and put `[skip ci]` in the message (the merged branch runs CI). End commit messages with:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013RbmL2GJK575Gd84Cbs2ms
Never publish, deploy, merge, or touch another branch. Do not start agents of your own.

**Report** (short, plain): what a person now sees and where, last commit, specs run with counts per leg, best two screenshot paths,
anything undone, any file you touched outside your own, one README sentence for the owner's guide and one release-note bullet.

**Already in the base** (merged): Wish list, Load-out, Show report, Merch report, Import contacts, Your year in gigs, Royalty checklist, Who's been paid, Gear photos, Session recall, Mix notes, the click in Stage view, Gear care, Door mode, Files on a booking, Who’s away, Costs & receipts (`plusItems("money", { year })`), Travel & hotels, Tours (`tourTotals`, `tourShows`, `openTour`), Pitches, Hold order, Stage view, Chord transpose, Contracts, Releases, Profit by show, Drive times (`unit` in js/legs.js), Import a calendar, Repeat bookings (`copyOf` gives copied costs new ids), Mileage (`tripsOf`, `tripValue`, `tripCurrency`).

**A sheet's own ⋯ More** needs commit d7fa53d (it closed at once inside a sheet). It is in `next-base`; if your branch lacks it:
`git cherry-pick d7fa53d`. Do not fix it another way.
