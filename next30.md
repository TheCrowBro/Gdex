# The next thirty: rules for every engineer (one item each)

The owner asked for 30 more tools (23 December 2026). Above all: **"Pages should provide key information but not be overwhelming."**
Read first in your worktree: `docs/layout.md` (11 rules, they decide every layout question), `js/plus.js`, `js/more-menu.js`,
`js/form.js` (openForm), and `docs/developers.md` "The thirty" + "The next thirty" and whatever your item touches (grep; do not
read it all). A finished neighbour is the best model: js/away.js, js/gear-care.js, js/profit.js, js/releases.js and their x-specs.

**Yours.** Worktree `/home/user/trees/bNN`, branch `bNN`. Your stub `js/<name>.js` (already in sw.js), your marks `bNN` in
`css/plus.css` and `docs/developers.md` (write nothing outside them), and a spec `tests/specs/yNN-<name>.cjs`. Edit other files only
at the hook your brief names, with the smallest change: 29 others work beside you, and I merge you all. Do NOT edit README.md,
js/release-notes.js, js/roles.js, js/store.js, terms.html, privacy.html or sw.js. In js/plus.js change only your own line (`ready: true`, better words).
Add no new files but the spec. No sample data. (Item 30 alone may edit js/store.js.) The base already cleans up links when a person, gear or song is deleted
(tests/specs/y00-links.cjs), and copyOf drops calls, rooms, sales and buddies from a duplicated booking.

**Build it calm.** The answer first, then a short list, then the rest folded. One filled button. At most five fields in view.
Nothing on a page unless it applies; no new permanent line, chip or button unless your brief says so. A tool opens in
`sheet(title, body)`, redraws with `store.subscribe` (unsubscribe in onClose), has a short `sheetTutorial(title, steps)`.
Reuse existing classes before writing CSS. Every menu sorts itself by name: never sort by hand, never test another order.
Plain, short, grammar-checked words, curly apostrophes, no exclamation marks.

**Always true.** Writes through js/store.js (upsert/patch/update/remove; they return false or null when refused). Money through js/model.js
and the neighbours' formatting; never add two currencies together. Dates 'YYYY-MM-DD'. Read stored data defensively: a hand-edited
backup must not break a page. Roles are layout only: the licence is asked through js/licence-state.js (`gateWork` is already round the
WORK tools in js/plus.js; put it round any other opener of a working tool). Storage keys start with `tourbook-`; the word gdex
appears nowhere. No network calls. A day sheet never carries money. Build DOM with `h`, never innerHTML. Works offline, on a phone at 320 px.
Sharing or saving pictures: see js/year.js; files: js/print.js `saveFile`; copying: `copyText` in js/show-common.js; QR: js/qr.js.

**Shapes** (all optional on old data; id/createdAt/updatedAt come from upsert):
- song.ready `{ personId: 0|1|2 }` (0 not yet, 1 nearly, 2 knows it). song.stage `'demo'|'writing'|'recording'|'mixing'|'mastering'|'done'`.
- booking (rehearsal) .plan `[{ id, songId, title, minutes, note }]`. booking.requests `[{ id, title, songId, kind: 'must'|'dont'|'moment', moment, note }]`.
- booking.calls `{ personId: { at: 'HH:MM', place, note } }`. booking.rooms `[{ id, stayId, name, type: 'single'|'twin'|'double'|'other', people: [personId], note }]`.
- person.care `{ diet, allergies, access, contactName, contactPhone, notes }`. person.standin `{ on: true, plays, songIds: [], note }`.
- docs `{ id, personId, kind: 'passport'|'visa'|'permit'|'licence'|'other', name, country, expires, notes }` (never a document number).
- venue.outdoor `true`; booking.outdoor `true|false` overrides it.
- cases `{ id, name, gearIds: [], empty (kg), notes }`; gear.weight in kg. loans `{ id, gearId, personId, who, dir: 'out'|'in', what, from, due, back, notes }`.
- tour.budget `{ income, currency, lines: [{ id, cat, amount }] }` (planned; actuals come from the shows' own costs, fees and mileage).
- act.commission `{ name, rate, on: 'gross'|'net' }`, booking.commission the same or `{ none: true }` to override; booking.commission.paidAt a day.
- invoice.plan `[{ id, due, amount }]` on booking.invoice. booking.sales `[{ id, date, sold }]` (running totals), booking.capacity as it already exists, else venue capacity.
- booking.buddies `[{ id, personId, name, owes, paid }]`. act.scout `{ stage: 'watching'|'talking'|'offer'|'signed'|'passed', next, by, notes }`.
- db.profile/tip jar link: `db.billing.tip { url, line }`.

**Checking: be quick, the computer is shared by 30.** Write your spec first, see it fail, then build. Run specs ONLY with
`/home/user/notes/spec off <name>` / `on <name>` (it queues; wrap in `timeout 550`). Needed before you finish: your own spec in BOTH legs, `x00-calm` off, and
the one or two specs of the page you hooked into, off only. The merged branch runs everything on GitHub. Never the full suite. Never weaken a check; change
an old expectation only where your item truly moves it, and say so. If you wait more than a few minutes on a slot, use the time to review your code.
Look at your work: 420×900 light and dark, and 320 px with Extra large text, into `/tmp/claude-0/s/916419858681/scratchpad/shots60/bNN-*.png`; open them, judge
them against docs/layout.md, fix what looks busy. `node tools/prune-css.mjs` must stay at 7 unused. Use a port of your own (8500 + NN) for your screenshot
server and stop it by its pid. Never use pkill or stop anything you did not start.

**Git.** Commit small, push after every commit: `git push -u origin bNN` (retry network errors up to 4 times). Subject starts with your
item; `[skip ci]` in the message. End commit messages with:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013RbmL2GJK575Gd84Cbs2ms
Never publish, deploy, merge or touch another branch or Vdex. Start no agents of your own.

**Report** (under 200 words): what a person now sees and where; last commit; specs with counts per leg; best two screenshot paths; anything undone;
files touched outside your own; `README:` one sentence for the guide; `NOTE:` one release-note bullet; `PRIVACY:` what new information is kept, if any.
