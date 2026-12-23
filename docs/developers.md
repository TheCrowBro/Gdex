# Tourbook: how it is built

Tourbook is the booking deck for **music producers and their bands**: shows, studio sessions and rehearsals; acts, people,
backline and venues; songs, setlists and split sheets; day sheets, settlements, quotes and invoices; and the tools a
musician needs on the night (tuner, metronome, delay times, sound level meter, set timer).

It is a sibling of Vdex, the videographer app (repository TheCrowBro/Logi-Video-Production-app-). It began as a copy
of Vdex's shell (sheets, forms, themes, offline service worker) with everything rebuilt for music; Vdex's Rolodex became
a record player, a tape deck or a digital player, the person's choice. It was
built in a folder of the Vdex repository and moved here with its history. It shares no code with Vdex at run time and
keeps its own storage, cache and files.

It is a plain web app: ES modules, no framework, no build step, no external libraries or CDNs in the app (only
`vendor/qrcode.js`; Google's sign-in script is loaded from Google only once someone taps Connect Google Drive…). It works
offline once opened, installs to a home screen, and keeps all data in the browser's `localStorage` under keys that
start with `tourbook-` (and one IndexedDB database, `tourbook`). A desktop app for Windows, Mac and Linux (`desktop/`,
Electron) wraps the same files. It was called Gdex until just before its launch (decisions §19): what a browser still
holds under Gdex's names is copied once to Tourbook's ("From Gdex" below).

**What leaves the device.** Nothing of the person's goes to a server except:

* **Google Drive**, only when the person connects it (free for everyone): Google's sign-in script, loaded from Google
  only once they tap Connect Google Drive… (as its sheet opens, so Google's window can open straight from the tap on
  Continue with Google: Google sees the address even after Not now); the whole Tourbook database and daily dated copies, in
  a hidden Tourbook folder of their own Drive, with the day their free days first started (`freeDaysFrom`). Nobody who never
  taps Connect Google Drive… contacts Google.
* **Tourbook's licence server** at tourbook.crowmade.app (`cloudflare/worker.mjs`), only once licences are live
  (`LICENCE_SITES` in `js/licence-config.js`, `[]` until the owner publishes; `desktop/licence-on.json` for the
  desktop app) and only for the licence: a status question with nothing in it (at most every 6 hours, and only from a
  browser that uses a working role, has started its free days or is signed in), the price for the country (when a Buy
  button shows, in the same cases), sign-in by email, a daily check when signed in, and the desktop app's code
  activation, weekly check and release. An Audiophile who never used a working role, and took no free days' start from
  a backup file or Google Drive, sends it nothing; while licences are off nothing at all goes to it.

The only other network calls are OpenStreetMap's map tiles and address search, and the desktop app's update checks at
the download address in `desktop/updater.cjs` (`https://tourbook-download.crowmade.app/`). A day sheet never carries money.
Tourbook never shares a storage key, a licence key or prefix, a port, an app id, a download bucket or an update channel
with Vdex.

## Running it

```
node tests/run.mjs              # every browser spec (Playwright + Chromium)
node tests/run.mjs 30- songs    # only specs whose file name contains "30-" or "songs"
node tools/stamp-build.mjs --dev  # after adding or removing a file: refreshes the offline file list in sw.js
node tools/stamp-build.mjs        # the release stamp: only a publish runs it (docs/go-live.md); never commit it, CI needs 'dev'
npm run serve                   # http://localhost:8124/
TOURBOOK_LICENCE=on node tests/run.mjs  # every spec with licences live on the test host (CI's second leg)
npm ci --prefix cloudflare      # once: Wrangler and Miniflare, so the licence server's specs (79, 81) run
npm start                       # the desktop app (after npm install; Electron is downloaded the first time)
xvfb-run -a npm run test:desktop  # the desktop app's smoke test (tests/desktop.mjs)
```

Set `ELECTRON_SKIP_BINARY_DOWNLOAD=1` before `npm ci` unless you need the desktop app.

## Folder layout

| Path | What |
|---|---|
| `index.html` | The app. Links `styles.css` and every `css/*.css`. |
| `invoice.html`, `daysheet.html` | Share pages: open a document packed into the link (no server). |
| `privacy.html`, `terms.html` | The privacy policy and the terms of service (both linked on the first screen, `js/role-pick.js`, and always in Settings → About; a new tool that keeps, sends or advises something new gets its line in both, and a check in spec 83): no script, their own policy (Part B of item 9; the owner reads them before anything is published). The terms (rewritten for Tourbook, decisions §20) run from section 1 to 20, each heading with an id, listed in a Contents fold under the short version. Ids linked from elsewhere: `#paid` (section 3, the free Audiophile and the licence: the download page and the buy note in `js/licence.js`), `#what` (2) and `#liability` (sections 13 and 14, the box) from the one-time terms sheet; within the page, `#stopping` (17), `#money` (6), `#your-rights` (16), `#who` (1) and `#contact` (20) too. Their date is `TERMS_VERSION` in `js/terms.js` (bump both together; a change made on the day they are dated keeps the date, and `TERMS_VERSION` gains a count (`'2026-11-15.2'`) only once a device could have agreed to that day's earlier words, which the one-time terms sheet allows only while licences are on: so the Audiophile's rule of decisions §21 kept `'2026-11-14'`, and backup files' free days kept `'2026-11-15'` after that day's first words went live with licences off), and the one-time terms sheet there repeats the short version's points word for word but the Audiophile's and the price, which its first line says (with its twin in `js/licence.js`'s Read-only for now sheet). The Audiophile is for personal use, not for work (decisions §21): the short version, section 3 (work is anything done in music for pay, for clients or for a business, with examples and edge cases; a licence lifts the rule on the devices it covers; the rule holds before licences are switched on too) and section 12 (whose "including paid work" is the working roles') say so, as do the sheet's first line, the role picker's Audiophile card (`js/roles.js` blurb) and its words while licences are on, Settings → Your role's line under the cards (`roleLicenceLine`), the Carry on free offers (the free-days-over, read-only and away sheets) and toast (`js/licence.js`) and `download.html`; the app enforces nothing more than the sections each role has. Spec 83 checks the numbering, the contents list, every section reference, the sheet and the Audiophile's rule and edge cases word for word, and holds the music-world points to the code they describe (split sheets, day sheets, deleting someone, the bank-transfer code). |
| `download.html` | Tourbook for computers: the desktop app's download page (not linked from the app until the owner publishes). Until the first public desktop release it links no installer and says the app is coming (`docs/desktop.md`, Releasing, step 0). |
| `styles.css` | Core styles and themes (copied from Vdex, re-skinned). |
| `css/<feature>.css` | One stylesheet per feature, owned by that feature. |
| `js/app.js` | Boot, the section menu, sections, redraw on change. |
| `js/deck.js` | The section menu: a record player, a tape deck or a digital player (Menu → Text size, theme & section menu), each section a track. |
| `js/menu.js`, `css/menu.css` | The ☰ menu (fetched on the first tap), 🔍 and ☰ in the top bar, and the section menu's own 🔍 ("The top bar and the ☰ menu" below). |
| `js/more-menu.js`, `css/more.css` | ⋯ More: a page's less-used tools under one button ("More" below). |
| `js/store.js` | The database. |
| `js/from-gdex.js` | The one-time copy from Gdex's old storage names, the first script in `index.html` ("From Gdex" below). |
| `js/model.js` | Music domain constants and pure sums (deals, settlement, set lengths, durations). |
| `js/pages/*.js` | One module per section. |
| `js/bookings-cal.js`, `js/bookings-kit.js` | The calendar's views (drawn for `pages/bookings.js`), and the helpers the two share. |
| `js/acts-ask.js`, `js/venues-rules.js`, `js/acts-sample.js` | "Did you see them?" after a show; a venue's house rules wherever they are drawn; an act's Sample work (its link on the act form, its QR code on the act's card). |
| `js/combo.js` | The type-and-pick box: the booking form's band and venue boxes (`js/form.js` type `combo`; "The band and venue boxes" below). |
| `js/feedback.js`, `js/release-notes.js`, `js/whats-new.js` | Report a problem or send feedback (an email the person sends from their own email app), the release notes, and What's new after an update ("Feedback and What's new" below). |
| `js/start.js` | The start: every role's first steps (an act, a place, then a booking, in the role's words), taken straight after it is picked on a device with nothing in it ("The start" below). |
| `js/search.js`, `js/search-dates.js` | The search: opened over the page by 🔍, `/` or Ctrl+K; the dates it reads. |
| `js/licence-state.js`, `js/licence.js`, `js/licence-web.js`, `js/licence-note.js`, `js/terms.js`, `js/licence-config.js`, `js/licence-keys.js`, `js/tax.js`, `css/licence.css` | The licence (below): the state every module asks, its sheets, panel and bar, the website's talk with the licence server, the sign-in's signature check, the one-time terms sheet, the owner's switch, the public keys (generated), the price with tax. |
| `js/drive.js`, `js/sync.js`, `js/cloud-config.js`, `js/kv.js` | Google Drive (below): Google's sign-in and the Drive files, keeping this device and Drive the same, the owner's Google client id; the IndexedDB store the backup file, the licence and the tickets use. |
| `js/tickets.js`, `js/ticket-view.js`, `js/blocks/tickets.js`, `css/tickets.css` | The Audiophile's tickets ("Audiophile tickets" below): their files in IndexedDB, the full-screen viewer, the Tickets box on a gig. |
| `cloudflare/` | The licence server: `worker.mjs` (the Worker at tourbook.crowmade.app that also serves the site), `wrangler.jsonc`, its own `package.json` for Wrangler and Miniflare. `docs/licence-server.md`. |
| `desktop/` | The desktop app (Electron, CommonJS `.cjs`): `main.cjs`, `preload.cjs` (the bridge), `licence.cjs`, `licence-codes.cjs` (the code format, shared with the Worker and the generator), `licence-keys.json`, `licence-on.json` (the desktop's switch), `updater.cjs`. `docs/desktop.md`. |
| `docs/` | This file; `go-live.md` (the owner's list, in order), `licence-server.md`, `desktop.md`, `drive.md`. |
| `js/blocks/*.js` | Boxes on a booking's page (deal, setlist, guest list…), listed in `js/blocks/index.js`. |
| `js/*.js` | Shared modules (see below). |
| `tests/` | `run.mjs`, `lib.mjs`, `helpers.cjs`, `specs/NN-name.cjs`. |
| `tools/` | `stamp-build.mjs`, `site-files.mjs`, `prune-css.mjs` (reports the rules of `styles.css` nothing uses), `stage-site.mjs` (copies the site's files into `cloudflare/site/` for a publish; it refuses to empty a folder that is not new, empty or an earlier stage), `licence-keys.mjs` (writes `js/licence-keys.js` from `desktop/licence-keys.json`), `build-generator.mjs` and `licence-generator*.html` (the owner's key and code generator, opened from a file). |
| `.github/workflows/` | `tests.yml` (both legs, and the desktop smoke test), `publish.yml` (by hand only, in the protected Environment `tourbook-live`, behind a config guard), `desktop.yml` (builds installers by hand; uploads nothing). |

## The sections (tracks on the section menu)

| id | Label | Module | What it is |
|---|---|---|---|
| `bookings` | Bookings | `pages/bookings.js` | The calendar (month, two weeks, week, three days, day: `js/bookings-cal.js`) with Coming up under it; the booking page with its blocks. Tourbook opens here every time. |
| `acts` | Acts | `pages/acts.js` | Bands and artists as drop-down cards, folded under their main genre (Rock, Pop…) once there are two or more: times seen live with scores out of 100 and dates coming up; the log of each time seen; members, links, press kit (EPK) with QR, tech rider (input list, stage plot), hospitality rider; for a producer, a manager and Jack of Trades, a QR code of the act's sample work on its open card. |
| `people` | People | `pages/people.js` | Band members, session players, crew, industry contacts (promoters, agents…). |
| `songs` | Songs | `pages/songs.js` | Song library (key, BPM, length, status, album, split sheet), folded by act and album, and setlists. |
| `sessions` | Studio log | `pages/sessions.js` | Take logs for recording sessions: song, take number, time, keep/maybe/no, notes. |
| `backline` | Backline | `pages/backline.js` | Instruments, amps, mics… with serials, values, owners; stage packs (kits). For a producer, a manager and Jack of Trades, folded by the act each item is for, with its total value and your investment, once an item is for one. |
| `venues` | Venues | `pages/venues.js` | Venues, studios, rehearsal rooms, festivals: capacity, stage, PA, curfew, noise limit, load-in, map. |
| `money` | Money | `pages/money.js` | Overview: income by month and act, unpaid invoices, deposits due, settlements, payouts. |
| `merch` | Merch | `pages/merch.js` | The merch taken to shows: items with prices, clothing by size, Sell (one tap a sale) and Stock; one inventory per act for a producer and a manager. Not the Audiophile's ("Merch" below). |
| `tools` | Tools | `pages/tools.js` | Tuner, metronome + tap tempo, delay/reverb times, sound level meter, set timer. |
| `insurance` | Insurance | `pages/insurance.js` | Policies (instruments, public liability…), renewals, cover vs backline value. |
| `card` | My card | `pages/card.js` | The person's contact card as a big QR code, their name and details under it; Show big and Edit your details; Share and Save .vcf under More. On every role's menu. |
| `settings` | Settings | `pages/settings.js` | Profile (with the way to My card), money settings, backups, display, tour, erase. |

Navigate in code with `window.logiGo('venues')` (string ids only; resolves once drawn). `window.logiPage()` is the
open section's id. Which sections are on the menu depends on the role (below); `logiGo` opens any of them, a section
off the menu as the bonus track.

## Roles (`js/roles.js`, `js/role-pick.js`)

The first open asks who is using Tourbook: Jack of Trades (Master of None: every section), the first card, which takes the
focus, then producer, manager, band, solo artist, scout or audiophile (`CARDS` in `js/role-pick.js`, the order of both
lists; `askRole`, then the welcome tour
for that role, `startTour(0, { first: true })`, which ends on the calendar however it ends, so "Did you see them?" is
asked there; taken again later, from the menu's tutorial, the display sheet or Settings, the
tour ends on the section it was started from: `runTour(steps, { onEnd })`). A role with a start of its own (`STARTS` in
`js/start.js`: every role, Jack of Trades included) picked there on a device with nothing in it, while Tourbook may
change things, takes it first ("The start" below); a shorter welcome tour follows it. Settings → Your role swaps it (`rolePanel`). A
device whose welcome tour was done before roles came gets one card under the menu instead (`nudgeRole`, shown once:
`tourbook-role-nudged`; closing the first-run question without a pick sets it too, so that person never sees the card).
The question and the tour wait while a sheet (the sleeve, tapped in the first moment) is open. Their words, like the
sleeve's, follow the section menu (`menuWords()` in `js/a11y.js` gives `{ list, tap, Tap }`): "the sleeve" / "tap the
record", "the track list" / "tap Tracks" on the tape deck, "the track list" / "tap ☰" on the digital player. Never
compare `menuStyle()` to build such a sentence. (`js/tour.js` cannot import `a11y.js`, which imports it: its
`menuKind()` reads `data-menu` on the `html` element, which `applyPrefs()` sets to the menu in use, so it is right even
when storage could not keep the choice; storage is only the fall-back.) The role is a device preference in `localStorage` `tourbook-role`, never in the database, so a swap
writes nothing to `tourbook-db` and backups do not carry it; Erase this device clears it. With none saved the role is
`EVERYTHING`, called Jack of Trades on screen (id `all`, the value `tourbook-role` keeps when it is picked; the constant
and the id kept their old names, so nothing stored changed): every section on the menu, every box, no page defaults,
as Tourbook always was. Closing the first-run question without a pick leaves it there, with no role saved; but while Jack of
Trades cannot be picked (`mayPickRole('all')` is `'locked'`: licences live, the free days over, no licence) it leaves the
Audiophile, saved, as Carry on free does (`licence.js` `carryOnFree`), since only the Audiophile works then. **Every spec
runs as Jack of Trades** unless it sets a role (`tests/helpers.cjs` marks the tour done and the role card dismissed).

A role is data (`ROLES` in `js/roles.js`; not to be confused with `model.js`'s `ROLES`, the instruments people
play): `label`, `icon` and `blurb` (its card in the question and in Settings → Your role), `sub` (a sub name, only Jack
of Trades has one: Master of None, drawn under the name on its card as `.rp-sub`, and read with the name by a screen
reader, "Jack of Trades, Master of None", through a comma only it gets, `.rp-comma.sr-only`, which takes no room on
the line, so it never pushes "Trades" down), `sections` (what is on the menu; `menuSections` adds My card and Settings, so
neither is ever a bonus track, and lists them all by the role's own names, `nameIn`), `start` (`bookings` for every role,
wherever it is on the menu: **Tourbook opens on the calendar on every page load**, in every role and in Jack of Trades, whatever
was open last.
`startSection()` is the one source for where a start opens; the old `tourbook-tab` key is no longer read or written, and is
removed at boot. Explicit jumps still go where they say: `logiGo`, `openBooking`, `openAct`, a tour step, the first-run
pick. Within a visit, leaving Bookings and coming back keeps the view, the day and an open booking), `names` (only
Bookings and Acts are renamed: Artists, Roster, Bands, My act, Shows, Gigs), `what` (fills What you do in the tour), `newKind`, `kinds` and
`kindHelp` (the What are you booking? sheet), `hide` (booking boxes kept under More boxes), `money` (`false` leaves
the deal, settlement, quote & invoice and costs boxes off booking pages altogether and starts new shows Confirmed),
`welcome` and `tour` (the welcome tour, at most five stops), and `pages` (defaults read with `pageOpt`). An act and a
show on the add buttons, the new and edit forms, their toasts and a booking page's kind line are in the role's words in
every role: `actWord()` and `pages/bookings.js` `showWord()` (`+ New band`, `Edit artist`, `New gig`, `Gig added`, `Gig ·
<day>` on its page); a role whose words are act and show (the manager, the solo artist, the scout, Jack of Trades)
reads them so. Each title has its `sheetTutorial` (`New act` / `band` / `artist`, `Edit act` / `band` / `artist`, `New
gig`, `Edit gig`, `Add studio`, `Edit studio`). A place of the kind Studio is a studio in its own form, new or saved (`Add
studio`, `Edit studio`, "e.g. Echo Chamber Studios" in its name box); any other place is a venue (`Add venue`, `Edit
venue`, "e.g. The Lantern Rooms").

| Helper | Use |
|---|---|
| `role()`, `roleId()`, `roleChosen()`, `setRole(id, { start })` | The current role; `setRole` saves it and fires `tourbook-role` (the app redraws the menu and the page). |
| `menuSections(r)`, `offMenu(r)`, `startSection(r)` | The menu (always ending with Settings), the bonus tracks, where a fresh start opens. |
| `sectionName(id, fallback)`, `actWord()` | The role's name for a section (menu, page heading, tour); one act in its words (artist, band, act): on Acts' add buttons (`#ac-new`, `#ac-new-empty`), the act form's titles and Add (`New band`, `Add band`, `Edit band`), the booking form's act box. |
| `cardAudience()` | Who the person shows their contact card to, in the role's words ("promoters, venues and fans at the merch desk"): My card's lead line, its empty state and its walkthrough. |
| `blockShown(id)`, `blockFolded(id)`, `MONEY_BLOCKS` | A booking box shown, under More boxes, or (a money box for a role without money) neither. `blocksFor(kind)` already leaves the others out. The Tickets box (`'tickets'`) is shown only when `ticketsShown()`, and never folded. |
| `ticketsShown()` | A gig's page has the Tickets box: a role with `tickets: true`, only the Audiophile's (the owner's list of 27 November, item 3; "Audiophile tickets" below). |
| `moneyShown()`, `newKind()`, `kindOrder()`, `kindHelp(kind)` | Money on or off; the kinds of booking in the role's order and words. |
| `merchOn()`, `merchByAct()`, `sectionAvailable(id, r)` | Merch (owner list 27 Nov, item 1): every role but the Audiophile (`merch: false`) has it; a producer and a manager keep one inventory per act, everyone else (Jack of Trades too) one. `sectionAvailable` is false for Merch in a role without it, so it is neither on the menu nor a bonus track (`menuSections`, `offMenu`), and `blockShown` / `blockFolded` leave the Merch box off its shows altogether. |
| `gearByBand()` | Backline in a fold per act, with what you put in (item 17): true for a producer, a manager and Jack of Trades (the roles that invest in the acts they work with; Backline is on the producer's and the manager's menus, right after their acts). Kept in a list of its own in `js/roles.js`, so the roles' lines are not touched. |
| `pageOpt(page, key, fallback)` | A page's default for the role: `bookings.open`, `bookings.score`, `bookings.noActs`, `bookings.ask`, `acts.order`, `acts.seen`, `acts.tabs`, `acts.empty`, `acts.sampleWork`, `people.group`, `songs.view`, `tools.tool`, `money.earned`, `venues.first` (`'studio'`, the producer's: the empty Venues page's button is "Add a studio", and opens the form as a studio, "Add studio"). A default applies only while the person has not chosen otherwise. |
| `askSeen()`, `askDefault(r)`, `askSetting()`, `setAskSetting(v)` | Whether this person is asked "Did you see them?" after a show: the device setting `tourbook-ask-seen` (`'on'`, `'off'`; `''` / unset follows the role) when there is one, else the role's own answer (`pages.bookings.ask: false` on band and solo artist; everyone else, and Jack of Trades, is asked). |

Pages: Acts sorts by `acts.order` (`latest`: latest score, then average, then name; `recent`: last seen first; never
seen last), and "From a past show" offers shows up to today (holds and offers too when money is off), leaving out
any show marked "Didn’t go". `acts.sampleWork: false` (band, solo artist, scout, audiophile) leaves out the act form's
Sample work field and the QR code on the act's card; a producer, a manager and Jack of Trades (no key) have both. Tools writes
`tourbook-tool-pick` only when a tool is picked (the `tourbook-tool` the build before roles wrote on every draw is never read),
and works out the first tool (picked, else `tools.tool`, else the tuner) and Songs its first view each time it is
drawn, so a role's default applies until the person chooses. `songs.view: 'setlists'` applies only when there are songs
and setlists; a link that needs the songs list calls `showSongs()` (`pages/songs.js`) before `logiGo('songs')`, as the
metronome's Go to Songs does. People's + Add starts in `people.group` only when no act is on show (an act's people:
Band members). People and Money use the role's words (`actWord()`, `sectionName('bookings')`, the manager's earned
word); with money off, People and Venues leave rates off cards and sheets (the forms keep their fields) and speak to
someone who goes to shows. The venue checks on a booking speak of "the set" for everyone and mention the deal or
settlement only when money is on.
Settings has no Quotes & invoices section (nor its walkthrough step) while money is off, and Your details is not said
to go on quotes and invoices; Your role says the section comes back with a role that uses money, or with Jack of Trades.

Rules: a page reads the role through these helpers, never `roleId() === 'scout'`; ids stay ids (`sessions` is the
Studio log, whatever a role calls anything); hiding never deletes or edits data; nothing inside a document that goes
to other people (press kit, rider, day sheet, invoice, settlement) follows the role. On the section menu, sections
off the role's menu are listed on the sleeve (or the track list) under Bonus tracks; one that is open sits on the
record as the bonus track (★) until you move on, and joins the digital player's row of tabs meanwhile
(`createDeck(…, { extras, onExtra })`, `deck.setTabs(tabs, index)`). The three menus (`tourbook-prefs` `menu`: `record`,
`tape`, `digital`) do the same things: ⏮ ⏭, a swipe, the arrow keys, and a list of every section. The digital
player is described under "The section menu" below.

### Device preferences

Kept in `localStorage` on the device, never in the database, so backups do not carry them (but for the day the working
roles' free days started, which a backup file carries beside the database once licences are on: "The licence", below):

| Key | What | Erase this device |
|---|---|---|
| `tourbook-prefs` | Display: theme, light or dark, text and button size, contrast, animation, vibration, and the section menu (`menu`: `record`, `tape` or `digital`). | kept |
| `tourbook-cal-view` | The calendar's view: `month`, `two`, `week`, `three` or `day`. Read and written only through `calMode()` / `saveCalMode()` (`js/bookings-kit.js`); only the calendar's view buttons save it. | kept |
| `tourbook-role` | The role (`setRole`). | cleared |
| `tourbook-ask-seen` | "Did you see them?" on or off (`setAskSetting`). | cleared |
| `tourbook-seen-release` | What's new (`js/whats-new.js`): the id of the latest release-notes entry this device has seen. | cleared |
| `tourbook-start` | A start under way (`js/start.js`): its role and the ids of what its forms saved, `{ role, made }`; absent otherwise. | cleared |
| `tourbook-licence` | The website's licence (`js/licence-state.js`, `js/licence-web.js`): `{ on?, statusAt?, first?, seen?, token?, licence?, via?, checked?, tried?, cancelled?, expired? }`. Its second copy of the free days is IndexedDB `tourbook` / `kv` / `licence-days` (`{ first, seen }`), which Erase does not touch either. | **kept** |
| `tourbook-terms` | The terms agreed at the first working use: `{ v: TERMS_VERSION, at }` (`js/terms.js`). | **kept** |
| `tourbook-licence-cache` | The desktop app only: the bridge's last licence state, to draw the menu before the bridge answers. | cleared |
| `tourbook-drive`, `tourbook-drive-file`, `tourbook-google-tokens`, `tourbook-google-email`, `tourbook-drive-who`, `tourbook-sync-at`, `tourbook-backup-cloud`, `tourbook-drive-tickets` | Google Drive (`js/drive.js`, `js/sync.js`): linked, the file id of `tourbook-db.json`, the hour's token (`drive.appdata` only), the account's address (Google's `login_hint` only), "Name · address" for Signed in as, the last good sync, the last daily copy, the ids of the tickets this device knows are in Drive. | cleared, after Drive is disconnected |

`tourbook-tour`, `tourbook-role-nudged`, `tourbook-settings-open` and `tourbook-settings-left` (Settings' open sections, and
when Settings was left: "Settings' sections" below), `tourbook-tool-pick` and the like are cleared too.

### From Gdex: the one-time copy (`js/from-gdex.js`, `js/kv.js`; decisions §19)

The app was called Gdex until just before launch, and its owner used it under that name, so a browser may still hold
Gdex's keys. On Tourbook's first opening in a browser (no `tourbook-…` key there yet), `js/from-gdex.js`, a plain script
loaded first in `index.html` so it runs before anything reads storage (`js/prepaint.js` reads the theme), copies every
`gdex-<x>` key to `tourbook-<x>` where that holds nothing (a bare `gdex-` and other apps' keys are skipped). When
`js/kv.js` first makes the IndexedDB database `tourbook`, it copies the old database `gdex` (store `kv`) into it the same
way, before any read gets an answer (reads made meanwhile wait); where there is no `gdex`, none is made. The old keys and
the old database are left as they are, nothing is said, and nothing throws (storage blocked or full, junk, no old
database, IndexedDB refusing it): whatever cannot be copied stays behind. Only the first opening copies: from then on
a `tourbook-…` key is always there (Erase keeps `tourbook-db-v1`), so nothing Tourbook clears later (a role, an Erase)
comes back from an old key. Erase (`eraseAll` in `js/store.js`) also removes the old `gdex-<x>` of every key it
removes, `gdex-db-v1` included, and keeps the old copies of the four keys it keeps, so "removes everything Tourbook
keeps on this device" holds for the old names too. The share pages read no storage, and the desktop app needs nothing (it never had Gdex data).
Backup files saved under Gdex still open (`app: 'gdex'`, or `{ gdex: 'encrypted-backup' }` for a locked one: `js/backup.js`,
and `js/drive.js` likewise), and the service worker drops Gdex's old `gdex-…` caches with its own old ones. `09-from-gdex`
checks all of it, and that the old name is found nowhere else. To drop the copy later: delete `js/from-gdex.js`, its
`<script>` in `index.html`, the block marked "from Gdex" in `js/kv.js` (and the `copied` wait in `idb()`) and
`tests/specs/09-from-gdex.cjs`, and the block in `eraseAll` (`js/store.js`) that removes the old `gdex-…` keys (a browser
that still holds them keeps them after an Erase from then on), then run `node tools/stamp-build.mjs --dev`.

A choice that storage cannot keep (private mode, or storage full) still holds for the visit: the display
preferences and the calendar's view live in memory while the page is open, and `askSetting()` reads storage every
time except straight after a write that failed, when its copy in memory answers until a write works again.

Menu → Text size, theme & section menu and Settings → Display are two copies of one panel (`a11y.js` `displayPanel()`). Every choice fires `tourbook-prefs`
on `window`; each copy on the page draws itself again on it, and Settings' closed line follows it, so a choice made in
the menu's display sheet over Settings shows there at once.

## Page contract

```js
export const venues = {
  id: 'venues', label: 'Venues', icon: '📍',
  render(root) { root.append(...); return cleanup || undefined; }, // draw into root (a fresh <section class="page-card">)
  tutorial: [ { title, text, target: ['.css-selector'] } ] // or () => steps for the current view
  // static: true  only for a page that keeps live state and must not be redrawn on data changes (Tools)
};
```

* `render` is called again (into an emptied root) after **every** store change, so it must draw from `store.db` each
  time, keep any view state (open tab, selected record, filters) in module-level variables, and not leak listeners
  (return a cleanup function for timers, audio, media streams, window listeners).
* Give interactive controls an `id` or `aria-label` so focus is restored after a redraw.
* Start the page with `h('div', { class: 'page-head' }, h('h1', null, 'Venues'), actionButton)`.
* An empty list shows `empty('One sentence on what goes here and why.', primaryButton)`.

## Data (`js/store.js`)

```js
import { db, update, upsert, patch, remove, byId, subscribe } from '../store.js';
```

* `db` is a live binding: read `db.venues` etc. at render time; never keep it across `await`.
* **Other tabs.** Each tab keeps the database in memory and writes it whole. When another tab of Tourbook on the device
  writes `tourbook-db-v1` (or clears storage), this tab takes in what it wrote (the `storage` event; redrawn with reason
  `'sync'`, nothing written or synced), so an Erase or a change in one tab is not undone by the next change in another.
  `js/sync.js` follows `tourbook-drive` the same way: Drive disconnected (or connected) in another tab is disconnected (or
  connected) here too.
* **The licence's gate.** `update` returns `false` and changes nothing when the licence refuses the change (a working
  role after its free days); `upsert` and `patch` return `null` then, `remove` `false`. Every caller that uses the
  returned record stops on `null` (a form stays open with what was typed: `form.js` asks `canChange()` before it closes).
  `canChange()` asks the gate as a form would (the read-only sheet explains, and says what was typed stays in the form);
  `canChange({ form: false })` for a change asked with no form (Remove the sample…, bringing a backup back), whose
  read-only sheet says only that nothing was changed; `canChangeQuietly()` for a side effect
  that is skipped without a word when refused (a day sheet marked sent). `setGate(fn)` is the licence's alone.
* **Google Drive's seams.** `afterWrite(fn)` runs after `update`, `replaceAll` and `mergeIn`, never after
  `adopt(data)`, which takes in a merged copy from Drive without a new `updatedAt`, without `afterWrite` and without
  asking the gate (it redraws with reason `'sync'`). `replaceAll(data, { everywhere: true })` restamps and tombstones
  so every connected device follows (below). `normalise` drops a top-level `freeDaysFrom` (the free days' start that
  Google Drive's copies and backup files carry beside the database). Removing an act's time seen
  or a take writes `db.deleted[entryId]`.
* **Every change goes through the store**: `upsert(list, record)` (new id if none; stamps `updatedAt`, `createdAt`;
  returns the stored record), `patch(list, id, fields)`, `remove(list, id)` (also removes references elsewhere: see the
  code), or `update(d => { …mutate d…; rec.updatedAt = Date.now(); })` for anything else. A change saves and redraws.
* Ids: `uid()` from `util.js`. Dates: `'YYYY-MM-DD'`. Times of day: `'HH:MM'`. Instants (clocks, takes): ms epoch.
  Durations of songs: seconds. Money: plain numbers, in your currency (`db.profile.currency`, the symbol) unless a quote
  or an invoice carries its own ("The currency" below).
  Whatever is loaded or brought back from a backup goes through `normalise`: a booking's `date` and `endDate` are text
  or `''`, and its `title`, `client`, `venueName` and `address` text (a number becomes text, anything else `''`).
* Numbers typed in forms arrive as numbers from `type: 'number'` fields but as **strings** from `rows` columns:
  convert with `Number()` before sums.
* `loadSample()` fills a realistic sample (ids start with `s-`: act `s-owls`, show `s-show1`, past show `s-past`,
  session `s-sess1`, setlist `s-clubset`, venue `s-lantern`…; each record marked `sample: true`). It is the tests'
  fixture (`open({ sample: true })` in `tests/helpers.cjs`, or `store.loadSample()` in the page): keep it and its data.
  Nothing in the app offers it any more (the owner, 15 November 2026: "Remove the sample data setting"). A device with
  sample records on it (loaded there before, or brought in by a backup or Google Drive) is not left with records it
  cannot clear: while any sample record is on it, Settings has a Sample data section (`#se-sample`, between Help and
  About, with its walkthrough step) whose one button, `#se-sample-remove` "Remove the sample…", asks the licence first
  (`canChange({ form: false })`: a read-only role gets the read-only sheet and no question), then asks to confirm and
  removes every sample record in one go (`removeSample()` in `pages/settings.js`, through `store.remove`); once none is
  left the section and its step are gone. No text in the app offers to load the sample (`70-settings` checks).
* **The order of a day is the order the bands play.** `nightMin('HH:MM')` is minutes on the *night clock* (a time
  before 06:00 belongs to the night before: +1440; `null` when it is not a time); `playField(b)` is the time a booking
  sorts by (a show: `setTime`, else `doors`, `soundcheck`, `loadIn`; anything else: `start`), `playTime(b)` that time,
  `playKey(b)` the minutes it sorts by: a show's on the night clock, anything else's on the plain clock (the
  after-midnight rule is for shows only: a session, rehearsal or diary entry at 05:15 is 315, the morning of its date,
  first in its day, never "after midnight"). Comparators: `byPlay` (inside a day, no time last), `byDayPlay` (soonest day first,
  no date first of all), `byDayPlayDesc` (newest day first, a day still in playing order). They give exactly 0 for a
  tie and never throw on a missing date. `bookingsOn`, `upcoming`, `personBookings` and `gearBookings` use them; so
  must any new list of bookings. `model.firstTime(b)` (load-in first) is what a card and a calendar file *start* with,
  not an order.
* **A row prints the time it is sorted by**, so a day never reads out of order. A grid block prints the playing time
  (`Doors 20:00` when that stands in for the on-stage time); a tall day square prints the time alone, and a Week
  square's spoken name adds `Doors 20:00`. A Coming up card keeps its first time and
  adds the on-stage time (`Load-in 16:00 · On 21:00`) or, for a show with none yet, the time it is sorted by
  (`Load-in 15:00 · Doors 19:30`). A row on an act's own page prints `playLabel(b)` and `playTime(b)` for a show
  (`On stage 21:00`, `Doors 19:30`) and the start for anything else. A row on a person's sheet prints a show's load-in
  and its on-stage time, or with none the soundcheck or doors it is sorted by (`load-in 17:30 · soundcheck 18:30`).
  An act's card and a venue's rows print no time or both.
* Helpers: `bookingsOn(date)`, `upcoming()`, `activeBookings()`, `covers(b, date)`, `overlaps(a, b)`, `lastDay(b)`,
  `personBookings(id)`, `gearBookings(id)`, `personClash(b, personId)`, `gearClash(b, gearId)` (other overlapping bookings
  when together they need more than are owned; both in playing order, `byDayPlay`, so a clash line names them as the day runs), `gearShort(b, gearId)` (this booking alone needs more than are owned), `qtyOf(g)`,
  `usedQty(booking, gearId)` (counts in `booking.gearQty`), `packQty(kit, gearId)` (counts in `kit.qty`; applying a pack
  to a booking copies them into `gearQty`), `totalValue(g)`, `exportJSON()`, `replaceAll(data)`, `mergeIn(data, { revive })` (with `revive`, the records the
  file holds that were deleted here since, `deletedSince(data)`, come back stamped now so every device takes them back;
  returns how many), `eraseAll()`.

### Records

`db.profile`: `{ name, business, role, phone, email, website, location, address, currency, currencyCode, currencyCountry, bio, updatedAt }`
(`currency`, `currencyCode`, `currencyCountry`: your currency, set together; "The currency, chosen by country" below)

`bookings`:
```js
{ id, kind: 'show'|'session'|'rehearsal'|'other', status, title,   // title optional: model.bookingTitle(b) fills it in
  actId, client,                       // which act (acts id); client = the act's name as typed when it is none of the acts, on any kind ('' with actId)
  date, endDate,                       // endDate only for multi-day (festival weekend, a block of studio days)
  venueId, venueName, address,         // venue from Venues, or typed name/address
  // show times ('HH:MM'): loadIn, soundcheck, doors, setTime, curfew; setLength (minutes)
  // session/rehearsal/other times: start, end
  contact: { name, role, phone, email },          // promoter / client / studio contact for this booking
  deal: { type, fee, pct, ticketPrice, capacity, expenses, deposit, depositDue, depositPaid, notes },  // shows
  runningOrder: [{ id, act, time, length, ours }],// shows: doors, support acts, changeovers, our set
  guestList: [{ id, name, plus, note, in, inPlus }], guestCap,
  hospitality, accommodation, parking, backlineProvided,   // text
  setlistId,                                       // setlists id
  settlement: { tickets, comps, merch: [{ id, item, start, end, comps, price }], merchTotal,
                costs: [{ id, desc, amount }], received, shares: { personId: weight }, settledAt, notes },
  rate, rateUnit: 'hour'|'day'|'song'|'flat', songIds: [], deliverables: [{ id, t, due, done }],   // sessions
  fee,                                             // other: a plain fee
  people: [personId], gear: [gearId], gearQty: { gearId: n }, kits: [kitId],
  checks: { checkId: true },                       // advance / session checklist (js/blocks/advance.js)
  budget: [{ id, cat, desc, amount }],             // our costs (travel, hotel, hire…)
  quote, invoice,                                  // documents, owned by js/money.js; each with its currency, code, country
  daySheet: { sentAt, sig },                       // when the day sheet was last sent, and a fingerprint of it (daysheet)
  went,                                            // 'no' = "Didn’t go" (shows); the key is absent otherwise: test b.went === 'no'
  tickets: [{ id, name, type, size, at }],         // the Audiophile's tickets (js/tickets.js); the files are in IndexedDB
  notes, createdAt, updatedAt }
```
`went` is the No to "Did you see them?" (`model.markWent`). A Yes is never stored on the booking: it is the act's
`seen` entry. A duplicate never carries it, and an edit that changes the date, the last day or the act drops it, as
deleting the act does (`store.remove`). It travels in backups and is never put in a day sheet, a calendar file or any
document.
Statuses per kind: `model.statusesFor(kind)` (`hold`, `offer`, `confirmed`, `advanced`, `done`, `settled`,
`cancelled`). Pills: `h('span', { class: 'pill ' + statusTone(s) }, statusLabel(s))`.

`acts`: `{ id, name, genre, color, bio, links (text, one "Label: url" per line), email, phone, members: [personId],
inputList: [{ id, ch, source, mic, stand, note }], stagePlot: [{ id, label, x, y }], riderTech, riderHospitality, notes,
seen: [{ id, date, venueId, where, rating (1–100), notes, bookingId, savedAt }] }` (`seen`: each time the person saw them
play; `model.seenStats(a)` gives times seen, the average and latest score; `model.seenOf(a)` orders them newest first and,
on one day, the last saved first: `savedAt`, else the later in the list. `bookingId` is the act's show that time was at:
every save links it again, so it follows the entry's date. An entry without one counts for the act's show on its day
only when that is the act's only show that day: `model.seenEntryFor(a, b)`, `model.onlyShowOn(actId, iso)`)

An act that changed its name also carries `formerNames: [{ name, until }]`: each earlier name with the day it stopped
being used (`'YYYY-MM-DD'`: the day the next name began, so a booking on that day already has the new name), or `''`
when nobody knows the day (a name added by hand: it shows on the act and is found by search, but dates no record).
The key is absent on an act that never had one, and such an act reads exactly as before. Every record keeps using
the act's current `name`; the earlier names are only ever read through the model's helpers ("Earlier names" below),
which clean whatever is stored. They travel in backups, and in nothing printed, sent or exported for another program.

An act whose main genre was set by hand carries `mainGenre`: one of `model.MAIN_GENRES`' ids (`'rock'`, `'rnb'`,
`'unique'`…). The key is absent while the main genre is automatic (worked out from `genre`, which stays as typed), and
anything else stored there reads as automatic too: read it only through `model.mainGenreOf(a)` ("Main genres" below).
The act form stores it when one is picked and takes the key off when Automatic is; nothing printed or sent carries it.

An act may carry `sampleWork`: the Sample work link as typed (text; the address of a page of the person's work for the
act). Never `sample`, which marks a record of the sample data (`loadSample`), counted and deleted by Settings → Remove
the sample. Read it only through `model.sampleLink(a)`: anything stored that is not one web address reads as none. The
act form writes it only for a role that has the field (`pages.acts.sampleWork` not `false`): trimmed, `''` to clear one
that was stored, and no key on an act that never had one; a role without the field leaves whatever is stored as it was.
It travels in backups, and in nothing printed, sent or exported for another program; the search does not read it.

`people`: `{ id, name, group: 'band'|'session'|'crew'|'contact', role, instrument, company, phone, email, rate,
rateUnit: 'day'|'hour'|'show', notes }`. Act membership lives on the act (`act.members`).

`gear`: `{ id, name, category, make, model, serial, value, qty, owner (personId), location, notes, actId, paidBy }`.
`actId` is the act the item is for and `paidBy` who paid for it: `'me'` (the person using Tourbook, their profile),
`'band'` (the act) or a person's id. Both keys are absent on an item that is for no act and whose payer is not known
(the gear form leaves them off then, as on old gear), and anything else stored there, an act or a person since deleted
or junk from a backup edited by hand, reads as none and not known: read them only through `model.gearActId(g)` and
`model.gearPaidBy(g)` ("Gear by band" below). Deleting an act sets `actId` to `''` on its gear, and deleting a person
sets `paidBy` to `''` where they paid (`store.remove`). They travel in backups; nothing printed (the inventory, its
spreadsheet, a packing list) carries them.
`kits` (stage packs): `{ id, name, items: [gearId], qty: { gearId: n }, notes }`.

`venues`: `{ id, kind: 'venue'|'studio'|'rehearsal'|'festival'|'other', name, address, geo: { lat, lon }, capacity,
stage, pa, backline, loadIn, parking, curfew, noiseLimit (dB), contact, phone, email, website, hospitality, rate,
rateUnit, notes, rules, rulesNote, rulesTone }`. House rules, all optional: `rules` holds only the answers that are
known (`{ proCameras: 'no', age: '21' }`; a missing key is "Don’t know"), `rulesNote` is free text, `rulesTone` the
colour set by hand (`''` automatic, `'relaxed'`, `'some'`, `'strict'`). Read them through `model.rulesOf(v)`, which
ignores anything unknown. They belong to the venue and apply to every show there (a show cannot override them; a typed
venue has none), and nothing about them goes into a day sheet, an invoice or a calendar file. The venue form always
stores all three, so a venue saved through it is told apart from one that never had them (the sample adds its rules
only to the latter). It replaces only the rules this build knows: the answers to any other rule (from a newer Tourbook,
or a backup edited by hand) are kept as they were stored (`model.unknownRules(v)`).

`songs`: `{ id, title, actId, key, bpm, duration (seconds), tuning, status, isrc, lyrics, link, notes,
splits: [{ id, name, role, share (%), pro, ipi, publisher }], album }`. `album` is the album or release as typed in the
song form (its spaces tidied; `''` for none), and is absent on a song never saved through the form since. Read it only
through `model.albumOf(s)`, which reads anything else stored there (not text, no letter or digit, "n/a", "Single"…) as
no album; a number reads as its digits. It travels in backups, and in nothing printed or sent (the press kit, the
printed setlist, the split sheet).

`setlists`: `{ id, name, actId, gap (seconds between songs), items: [{ id, songId, title, duration, note, segue,
encore, isBreak }], notes }`. An item with `songId` takes its title and length from the song; one without carries its
own `title` (and `duration`). `isBreak` is a set break ("SET 2", "ENCORE" heading). Length: `model.setlistLength(list)`.

`logs` (take logs): `{ id, bookingId, date, title, songId, startedAt, takes: [{ id, n, songId, at, rating:
'keep'|'maybe'|'no'|'', text }], notes }`.

`shifts` (session clock): `{ id, bookingId, start, end (null while running), breaks: [{ start, end }] }`.

`insurance`: `{ id, type, provider, policy, cover, premium, renewal, phone, claims, link, notes }`.

`merch`: `{ id, actId (a producer's or a manager's: the act it is for), name, preset, price, sizes (true: counted by S, M, L, XL, XXL) }`. `merchlog`: an add-only ledger, `{ id, itemId, size, qty, kind: 'in' | 'sale', bookingId (a sale at a show), price (the item's price at the sale), at }` ("Merch" below).

`db.templates[kind]`: the person's own checklist lines per kind (advance block). `db.billing`, `db.priceList`: owned
by `js/money.js`.

### The currency, chosen by country (`js/money-currency.js`)

The owner's words (15 Nov 2026): "Quote's and invoices should let you choose your country currency".

* **Yours** is three fields of the one record `db.profile`, so a merge of two devices always takes them together:
  `currency` (the symbol on every amount, `model.currency()`, `$` on a new device), `currencyCode` (the ISO 4217 code
  payment links and the bank QR use) and `currencyCountry` (the country picked, ISO 3166 alpha-2, so the chooser shows it
  again); `''` until a country is picked. `mine()` reads them; for a profile from before (a symbol and no code) the code is
  the old "Currency for payment links" (`db.billing.currencyCode`, still read, never written), else the one the symbol
  stands for (`money-pay.js` `knownCode`; `'kr'` with no code is the device's krone or krona, NOK, DKK or ISK, else
  SEK, and `'¥'` CNY on a Chinese device, else JPY; `'$'` stays USD everywhere). That guess is only ever read, never
  stored: two devices in different languages guess differently, so a document stamped with one would part the totals
  (`mineFields()` is yours as stored, the code only when one is). `applyMine` never writes `db.billing`: a currency picked on a new device leaves its
  billing untouched, so it never becomes the newer copy that would replace another device's numbering, tax and bank
  details in a merge (and a profile holding only a currency still counts as empty there, so a filled-in one wins). One
  chooser sets the three together, in one `update` (`applyMine`): at the top
  of Settings → Quotes & invoices (`myCurrencySelect`, saved on change), in Your details (the form's select, filled by
  `onReady`; saved with the form) and in the welcome tour's details card (saved on Next). The old "Currency for payment
  links" select is gone: there is no second setting. A role without money has no Quotes & invoices and sets it in Your
  details. Settings → Quotes & invoices' closed line starts with it (`£ GBP · …`).
* **The chooser** (`currencySelect(cur, { sel, id, prefer, suggest, onchange })`): every country in `COUNTRY_CURRENCY`
  (a compact table in the module: 244 countries and territories people live in, by currency; 2026: Croatia and Bulgaria
  in euros, Curaçao and Sint Maarten in XCG, Zimbabwe in ZWG), labelled `United Kingdom — £ GBP` (`Switzerland — CHF`
  when the symbol is the code), sorted by the name in the device's language (`Intl.DisplayNames`, `Intl.Collator`); under
  an optgroup "Suggested" first, the device's own country (`deviceRegion()`, from `navigator.languages` through
  `Intl.Locale`, a language alone maximized) and any `suggest` (a document's editor adds yours), then "Every country".
  The symbol is `Intl.NumberFormat('en', { currencyDisplay: 'narrowSymbol' })` (`symbolFor`: the same on every device;
  the code where Intl has none or one over 6 characters). Its value is a country, or `'keep'` for the currency as it is
  when no country fits it: `curLabel` says "Other — Fr." (a symbol typed by hand), "Other — A$ AUD" (an older symbol
  with a known code), or "Euro — € EUR" (a known currency with no country picked and none to prefer). Which country is
  shown (`countryOf`): the one stored, then those preferred, then the device's, then the one the code is named after
  (USD → US), then the only one using it, only while the symbol is that code's own. `picked(sel)` is the choice, or `null` when it was left as
  it was: **nothing stored changes unless a country is picked**, and a device in use stays as it was.
  **The very first open** (js/app.js, no welcome tour seen and no role) starts in the currency of the device's country
  (`startCurrency()`: `deviceCountry()`, by its time zone, else its language; US dollars when unknown). It is written with
  `adopt`, so it never starts the free days, marked `profile.currencyGuess` with `updatedAt` left at 0, so `mergeDb` drops
  it for the currency of any device or backup with something of its own. Picking a country clears the mark.
* **A quote or an invoice** carries its own: `currency` (symbol), `code` and `country` (`docFields(c)`), picked in its
  editor (`#mn-ed-currency`, starting as yours, saved only when picked), or yours stamped on it by `saveDoc` the moment it
  leaves draft (sent, accepted, paid…; `mineFields()`: with no code stored, the symbol alone), so a document that went to
  a client never changes currency; an invoice made from a quote takes the quote's, as stored. A document with your
  symbol and no code is in yours (`docCur`), so a country picked later with that symbol (Norway for `'kr'`) applies to
  it on every device. A draft with none follows yours (set your currency after making one and it follows), as does a
  document from before, until yours becomes another currency (another symbol, or another code than the one stored):
  then `applyMine` gives every document past draft with none, and every one in the old symbol with no code, the
  currency being replaced, with a new time on its booking so every device takes it in. Read a document's currency only
  through `docCur(doc)`. The deposit note a quote starts with (`Deposit: £300.00 by …`) follows a currency picked in its
  editor while it still starts as Tourbook wrote it. The box, the editor, payments, the snapshot
  (`currency`, `code`, and `showCode` when it is not in your currency and its symbol alone could be another, `'$'`: the
  document then says "Total (USD)", and the client's page and the email "$1,500.00 USD", `money-doc.js` `docAmount`),
  the Pay buttons and the bank QR all use it, each only in a currency it takes: PayPal with the code, Venmo and Cash App
  the amount in US dollars only, Monzo in pounds only (else no amount, the reference kept), the bank QR the amount in
  euros only, as before, and a payment page with `{amount}` only on a document in your own currency (the snapshot's
  `own`; it is left off one in another). Its editor's walkthrough has a Currency step. An amount's symbol that ends in a
  letter (`CHF`, `kr`, `zł`, `R`) is followed by a no-break space (`util.js` `symText`, in `fmtMoney` and `fmtDoc`, as
  Intl writes them: `CHF 1,250`); `$`, `£`, `€`, `¥`, `₹` and `R$` stay against the number.
* **Never added across currencies:** `sums()` keeps one total per currency (`curKey`: the code, else the symbol) and
  lists yours first; `sumsText` is `£1,200` for one and `£1,200 GBP + €800 EUR` for several, and keeps the code on one
  alone that is not yours when its symbol is shared (`symShared`: `$400 USD` for someone in Canadian dollars). A
  document's amount in a list (the unpaid list, the box's line, the search's Money tab) is `docMoney(n, doc)`: in its
  currency, with its code when `codeNeeded(doc)`. The Money page's stats are
  one line per currency (`.mn-cur-line`), a month's bar is drawn in yours with any other currency named beside it, an
  act's earnings and profit are per currency (merch and costs are yours), the unpaid list shows each invoice in its own,
  and both spreadsheets end with a Currency column (the shows': the fee's). What a booking brings in is in its
  invoice's currency when `model.incomeInvoice(b)` gives the invoice `bookingIncome` reads. The Costs box shows such
  income in its currency and works out no profit across currencies. The search reads a document's amounts in its own.
* Normalise (`blank()` has `currencyCode` and `currencyCountry` in the profile), backups, Drive's merge (each document
  with its booking; your currency with the profile, by its rules) and the share page (`cleanSnapshot` keeps `showCode` and
  `own`; a link from before has no `own` and counts as in the sender's currency) keep every field. Checks: `26-currency`.

## The music model (`js/model.js`)

Constants: `KINDS`, `STATUSES`, `statusesFor`, `statusLabel`, `statusTone`, `kindLabel`, `kindIcon`, `SHOW_TIMES`,
`SESSION_TIMES`, `timesFor`, `PEOPLE_GROUPS`, `ROLES`, `GEAR_CATS`, `VENUE_KINDS`, `RATE_UNITS`, `SONG_STATUS`,
`NOTES`, `KEYS`, `SPLIT_ROLES`, `DEAL_TYPES`, `MAIN_GENRES`, `NO_GENRE`, `NO_ALBUM`.
Names as the search and the booking form's boxes compare them: `fold(s)` (no capitals, no accents) and `actNames(a)`
(every name an act is known by, the name now first); `js/search.js` exports the same two functions.
Helpers: `seenOf(a)`, `seenStats(a)`, `seenWhere(s)`, `ratingOf(s)`, `seenEntryFor(a, b)`, `actShowsOn(actId, iso)`, `onlyShowOn(actId, iso)`, `actUpcoming(a)`, `bookingTitle(b)`, `actName(id)`, `venueOf(b)`, `firstTime(b)`, `lastDate(b)`, `coversDay(b, iso)`, `fmtDur(sec)`,
`parseDur(text)`, `fmtMin(min)`, `addMinutes('HH:MM', min)`, `minutesBetween(a, b)`, `setlistLength(list)`,
`itemTitle(item)`, `fmtMoney(n, sym?)`, `currency()`, `dealPays(deal, gross)`, `dealSummary(deal)`, `dealBest(deal)`,
`settle(b)`, `sessionFee(b, hours?)`, `sessionHoursPlanned(b)`, `bookingIncome(b)`, `incomeInvoice(b)` (the invoice
`bookingIncome` reads, or `null`, as for a cancelled booking: its currency is the income's).

Gear by band: `PAID_BY` (`['me', 'band']`), `gearActId(g)` (the act's id when it is in Acts, else `''`),
`gearPaidBy(g)` (`'me'`, `'band'`, a person's id when they are in People, else `''`: not known), `gearWorth(list)` (the
total value: each item's `store.totalValue`, its value times how many) and `gearInvested(list)` (the same for the items
paid by `'me'` only: Paid by not known, the band or a person is not yours). None of them throws, whatever is stored.

Checklists: `CHECKLISTS` (built-in lines per kind with stable ids such as `show-daysheet`, `show-invoice`,
`show-paid`, `show-settled`, `ses-invoice`, `ses-paid`, `ses-deliver`), `MONEY_CHECKS` (the built-in money lines),
`checklistFor(kind, { money })` (`money: false` leaves the money lines out; the person's own lines stay), `isChecked(b, id)`,
`markCheck(bookingId, id, on)`. A feature that completes a step ticks it by id (sending the day sheet ticks
`show-daysheet`; sending an invoice ticks `show-invoice`/`ses-invoice`; a paid invoice `show-paid`/`ses-paid`;
settling the night `show-settled`). People's rate units: `PERSON_RATE_UNITS` (day, hour, show, song).

The order of a day (the store's, passed on): `nightMin`, `playField`, `playTime`, `playKey`, `byPlay`, `byDayPlay`,
`byDayPlayDesc`; and `nightClock(min)` (night minutes back to `'00:30'`), `playLabel(b)` (`On stage`, `Doors`,
`Soundcheck`, `Load-in`, `Start`, or `''`), `isAfterMidnight(b)` (a show's time before 06:00 only). Overlapping sets: `setWindow(b)` (`{ start, end }` in
night minutes for a live show with an on-stage time; it lasts its set length, else 60 minutes; holds and offers count,
a cancelled show does not), `setsOverlap(a, b)` (on a day they share; sets that only touch do not overlap),
`overlapsOf(b, list?)`, `overlapText(b, list?, { day }?)` (`Overlaps with Chelsea Wolfe, 21:00`, `… and Sable, 21:30`,
`… and 2 more`; the other show goes by its act, else its client, else its title, and by its title when it is the same
act. For a booking over several days, `day` keeps only that day's clashes (a Week square is one day); without it every
clash is named with the other show's day, the first the two share, as a Coming up card and an "any time" pill stand for
all the days: `Overlaps with Sable, Sat 21:30`). The note ignores the filter chips and is the same for every role.

When a show is over: `showEnd(b)` (a `Date`, or `null` for anything that is not a show with a date) and
`showOver(b, now?)`. On the show's last day, on the night clock: the set's end (on-stage time plus set length); with no
length, the curfew (the booking's own, else its saved venue's; with an on-stage time, only when it is not before the
set; with none, a curfew before the doors, soundcheck or load-in the show is sorted by, or one alone and before noon,
is the next morning's: an all-nighter, doors 22:00 and curfew 06:00); with an on-stage time and neither, two hours
after it; with no times, or only doors, soundcheck or load-in, 06:00 the next morning. In the small hours:
`tonightShows(now?)` (before 06:00, the live shows whose last day was yesterday and that are not
over yet: a set at 00:30 still to come), `isTonight(b, now?)`, and `comingUp(now?)` (those, then `store.upcoming()`):
Coming up keeps them at its top marked "Tonight", and the menu's "coming up" number counts them; the calendar's day
still turns at midnight, and the Day view opens on the calendar's date. `ASK_DAYS` (14); `seenAnswer(b)` (`'seen'` when the act's log has the show, else `'no'` when
`b.went === 'no'`, else `''`; always `''` when the booking's act is not in Acts, as after a merge that brought in a No
for a show whose act was deleted on another device); `waitingShows(now?, { holds })` (shows that are over, not cancelled, with an act that
is in Acts, at most `ASK_DAYS` days after their last day, with no answer; newest first; `holds: false` leaves out
holds and offers, which a role with money is not asked about); `markWent(bookingId, no?)` (quiet).

House rules: `RULE_GROUPS`, `HOUSE_RULES` (17 rules: `{ id, group, kind: 'allow'|'fact'|'pick', label, icon, options?,
yes?, no?, bad? }`), `RULE_TONES`, `rulesOf(v)` (`{ values, note, tone, known, restricted }`), `unknownRules(v)` (the
stored answers to rules this build does not know, as stored: the venue form keeps them), `rulesLevel(v)` (`''`,
`'ok'`, `'some'`, `'strict'`), `rulesChipText(v)` (`null`, or `{ level, label, spoken }`), `rulesList(v)`
(`{ no, restricted, yes, know, note, tone }`: the full rules, naming everything the chip counts: `no` the permissions
not allowed, `restricted` the facts and pick-lists whose answer restricts (`Age limit: 21+`, `Cash only`), `know`
the other facts and pick-lists; a fact in its own words, a pick-list's choice always after its rule's name, never
`21+` alone), `showRulesVenue(b)` (the saved venue of a show that is not cancelled, else `null`). The
colour: a tone set by hand wins; else red (`strict`) when phones are not allowed, or neither pro cameras nor
point-and-shoots are; amber (`some`) when anything else is restricted (an age limit, ID needed, cash only, strobes
count) or when there is free text (a written rule is a rule, with answers beside it or without); green (`ok`) when
at least one answer is known, nothing is restricted and there is no free text; nothing when the venue has no answer,
no note and no tone. The chip names the main rule (`📷 Pro cameras ✗ · 1 more`, `📵 No phones or cameras`, `🔞 21+`,
`💵 Cash only`; free text counts as one more), reads `No restrictions`, or shows the start of the note when nothing
ticked is restricted (`📝 Shoes off in the live room…`: its first line, cut at a word before the 28th character, with no
comma or full stop left hanging before the …). A tone set by hand changes the colour and leaves the words shown as
they are, but it is the person's own judgement, so it is never carried by colour alone: the spoken words say it
(`House rules, set to strict: Pro cameras not allowed, and 1 more`; with nothing else to say, `House rules, set to
strict`), and `rulesList(v).tone` gives it for the full rules (`Strict, set by hand`; `''` when the colour is automatic).
`spoken` (`House rules: Pro cameras not allowed, and 1 more`) is for a screen reader. Both are text: set them with
`textContent`.

Sample work: `sampleLink(a)` (`{ url, host }` for `a.sampleWork` when it is one web address, read as every link a
person types is: `util.safeUrl`, so `https://` goes in front when no scheme is typed, http or https only, a host with a
dot in it, no name and password; `host` without `www.`. `null` for anything else: no key, empty, not text, words, a
space inside, `mailto:` or `javascript:`. Never throws.)

Earlier names (an act that changed its name): `sameName(a, b)` (the same but for capitals, spaces and punctuation;
a name made only of punctuation is compared as written), `cleanFormer(list, current)` (a stored list made safe:
`[{ name, until }]`, names with no day first in stored order, then the dated ones oldest first; entries that are no
name are dropped, a day that is no date reads as not known, the same name twice running is one name with its later
day, and a last name equal to the current one was no change and is dropped), `earlierNames(a)` (that, for an act),
`earlierSpans(a)` (the same with `from`, the day each began, `''` when unknown), `formerName(a)` (the latest: the
one for "formerly …" under the name), `nameSince(a)` (the day the current name began, or `''`), `nameOn(a, iso)`
(the name on a day: an earlier name up to the day before its `until`, the current name from that day on, and for a
date that is no date), `formerlyOn(a, iso)` (what to say beside a record of that day: the name then, or `''` when
that is the current name, also for a band that went back to an old name), `formerlyOf(b)` (the same for a booking
of any kind, by its **last** day: a festival weekend that reaches the day of the change has the new name),
`formerlyNote(b)` (the words by a booking's name: `formerly The Night Owls`, or `Owl Parliament, formerly The Night
Owls` when the booking has a title of its own that does not hold the act's name). None of them throws, whatever is
stored. **No page works a name out by itself.**

Main genres (the acts list's groups): `MAIN_GENRES` (`[id, label]`: `blues`, `classical`, `country`, `electronic`,
`folk`, `gospel` "Gospel & Christian", `hiphop` "Hip hop & rap", `jazz`, `latin`, `metal`, `pop`, `punk`, `rnb` "R&B
& soul", `reggae` "Reggae & ska", `rock`, `world`, in A to Z order of their labels, then `unique` "Unique"), `NO_GENRE`
("No genre yet"), `genreOf(text)` (a typed genre's main genre id: `''` for none, which is text that is empty, not
text, has no letter or digit, or says only "TBC", "n/a" and the like; `'unique'` for one it cannot place),
`mainGenreLabel(id)` (`NO_GENRE` for `''` or an unknown id) and `mainGenreOf(a)` (`{ id, label, auto }`: the act's
`mainGenre` when it is one of the ids, `auto: false`; else `genreOf(a.genre)`, `auto: true`; never throws). How a
genre is read: capitals, accents, hyphens and apostrophes are ignored; it is split into genres at commas, slashes,
"&", "+", brackets, semicolons and the words "and", "or", "with", "featuring", "meets", "vs" and "influenced by",
never inside the pairs that are one genre (R&B, rhythm and blues, drum and bass, D&B, rock and roll, country and
western, singer/songwriter); the first genre written that Tourbook can place decides (a first one it does not know, or a
phrase such as "covers band", leaves it to the next). In a genre the last word or phrase known decides, as English puts
the main word last ("indie rock" and "folk rock" are Rock, "doom folk" is Folk, "pop punk" is Punk), phrases before
their words, so a phrase is how an exception is written ("punk rock" is Punk, "post-punk" Rock, "Latin pop" Latin,
"Christian rock" Gospel & Christian, "western swing" Country, "desert blues" World). A weak word (indie, alt,
acoustic, choir, orchestra, DJ, dance, fusion…) decides only when nothing else in the genre is known: "indie" alone is
Rock, "indie pop" Pop, "gospel choir" Gospel & Christian, "hip hop DJ" Hip hop & rap, "Latin dance" Latin. The table
(`GENRE_TABLE`) lives in the block; `47-genres` reads two tables through it, close to two hundred genres and some two
hundred and fifty more written apart from the first.

A song's album (the songs list's folds): `NO_ALBUM` ("Singles & unreleased", the fold for the songs with none),
`albumOf(s)` (the album as typed, its spaces tidied, or `''`: a key that is absent or not text, text with no letter or
digit, or words that say there is none: "none", "no album", "n/a", "TBC", "TBA", "single", "non-album single",
"unreleased", "not released", "Singles & unreleased", "unknown", whatever their capitals, accents and punctuation; a
finite number reads as its digits; never throws) and `albumKey(text)` (what tells two albums apart: capitals, spaces and
punctuation aside, as `sameName` does for an act's names; `''` for no album).

Use these instead of re-implementing them, so a show's numbers agree on every page. If one is wrong or missing, say
so in your report rather than forking it.

## Booking blocks (`js/blocks/*.js`)

The booking page (`pages/bookings.js`) shows a header (title, kind, status, date, times, venue, act, contact) and then
one collapsible box per block whose `kinds` include the booking's kind, sorted by `order`. The role decides which
(`js/blocks/index.js`): `blocksFor(kind)` in `.bk-blocks`; `foldedFor(kind)` in one closed fold after it,
`details#bk-more` "More boxes (n)" with its boxes in `.bk-more-blocks` (same `blk-<id>` ids, drawn closed with the
page and filled when opened; `ctx.open(id)` opens the fold first and keeps it open, under `'more'` in the booking's
open set); `hiddenFor(kind)` is everything not shown, including money boxes, which a role without money never sees.
**The booking page** (phase 2, in Vdex's tidied shape). Its head is *‹ date · ⋯ More · ✎ Edit*: the page's less-used
tools are under More ("More" above), each only when it applies, with the licence's gates inside each tool as before;
press and hold on the header still offers Delete. There is no row of buttons under the header any more. The header keeps
the title, status, kind and date, the times, the venue line with Details and one 🧭 Directions (`.bk-dir`; Google Maps
and Apple Maps are under More), the noise and curfew warnings, the act chip, the score row and Call / Text / Email. A
show's house rules are a one-line fold, `details#bk-rules` ("House rules: 📷 Pro cameras ✗ · 1 more": the venue's chip),
that opens onto `rulesFull(venue, { where: 'show' })`.

The boxes sit under quiet headings that do not fold (Vdex's foldGroup): `section.bk-group.bk-group-<key>` named by its
`h3.bk-group-head#bk-g-<key>`, inside `.bk-blocks`, each box still `#blk-<id>`. The groups are `GROUPS` in
`js/blocks/index.js` (The day: advance, running, daysheet, clock; Music: setlist, worksongs, takes; People & gear:
lineup, guests; Delivery: deliverables; Money: deal, settlement, merch, budget, money; Notes & tickets: tickets, notes),
and index.js sets each block's `group` (a block file may carry its own). A role orders them with `pages.bookings.groups`
(`js/roles.js`): manager and solo Money first, band Music then The day, producer Music first, Jack of Trades the default
order; `groups: false` (scout, Audiophile) draws the boxes as one list with no heading. Empty groups are left out, each
group's boxes keep the block order, and More boxes stays last, after `.bk-blocks`.

**Open folds** (each box, `'more'` for More boxes and `'rules'` for the house rules) are remembered on this device per
kind of booking, not per booking: `tourbook-bk-open` `{ show: [ids], session: [ids], … }`, read from storage at every
draw (a blocked storage keeps the visit's copy). Not in the database, so not in backups; Erase this device removes it.
While nothing is saved for a kind, the role's `pages.bookings.open` says which boxes start open. `openBooking(id, { box })`,
`ctx.open(id)` (into More boxes too), the start's last card and a walkthrough open what they need, and it stays open.
The Delete sheet says a gig's tickets go with it when it has any (`js/tickets.js` `ticketsOf`). `96-booking-page`
checks all of this.

A role's `pages.bookings.open` opens some boxes while this device has saved no open folds for that kind. With money off, new and
duplicated bookings start Confirmed and an act's members are not copied into the line-up. For a role with
`pages.bookings.score`, and for anyone who is asked "Did you see them?" (`askSeen()`), a show with an act, dated today
or earlier and not yet scored (`model.seenEntryFor`) has "★ Score <act>" in its header (`acts.js` `logSighting`), then
"★ Scored 86/100" with Edit; once the show is over (`model.showOver`) a "Didn’t go" button sits beside Score, and a
show answered so reads "Didn’t go" with Change (`model.markWent`); pressing Didn’t go is announced. The focus moves
to the new button after a save, a delete or an answer. A double press and a held Enter key each act once there (and in
the question's sheet): the second would land on the button the first one put in its place. A show answered No keeps
its "Didn’t go · Change" row for anyone, asked or not (someone who has since turned the question off, or become a
band): the calendar still says "Didn’t go", and the row is where that is taken back. When such a person presses
Change the row goes, and the focus moves to the act's chip above it. Such a show with no act says "Pick the act you saw to score this show." with a button that opens
its form on the act (or, when its band was typed and is none of the acts, "+ Add to Bands": "The band and venue boxes" below), but only for a role with `pages.bookings.score`: anyone who has the row only because they are
asked gets no row on a show with no act. A show at a saved venue with house rules shows them in full under the venue
checks (`rulesFull(venue, { where: 'show' })`). The header's left edge is the act's colour (`.card.bk-hero`), its
status drops under the name where the name would be squeezed, and its Details button carries `data-fk`, so it gets
the focus back when the venue's sheet closes over a page that was drawn again. With money off (`moneyShown()` false), the status choices leave out Paid / settled
unless the booking already has it, a status change never writes or clears a settlement, the advance checklist leaves out
the money lines (`model.MONEY_CHECKS`), the session clock shows no fee, the advance email asks nothing about pay or
settling, and the Notes box, Delete sheet and walkthroughs speak of the person's own notes (the Notes words follow
`blockShown('daysheet')`).

```js
export default {
  id: 'deal', title: 'Deal & fee', icon: '🤝', order: 10, kinds: ['show'],
  summary(b) { return '$250 vs 70%'; },          // short text on the closed box ('' when nothing to say)
  render(b, ctx) { return node; },               // the open box's body
  tutorial: [ ...steps ],                         // optional: added to the booking page's walkthrough
                                                  // (or (b) => steps, for words that follow the role)
};
```

* `b` is the current booking record; read related records from `db` at render time.
* Write with `patch('bookings', b.id, { … })` or `update(d => { const x = d.bookings.find(r => r.id === b.id); …;
  x.updatedAt = Date.now(); })`. The page redraws itself after every change.
* `ctx`: `{ sym }` (currency symbol) and `ctx.open(blockId)` (open another block, e.g. settlement → money).
* Each box is `<details class="blk" id="blk-<id>">`. Its open state survives redraws.
* Big editors open in a sheet (`util.sheet` / `form.openForm`), not inline.

| Block | Owner | Kinds | What |
|---|---|---|---|
| `deal` (10) | show | show | Deal type, fee, %, ticket price, capacity, costs, deposit (due, paid). Shows what it pays at 50%, 75%, full. |
| `clock` (12) | studio | session, rehearsal | Session clock: start/stop/break; hours vs planned; feeds the invoice. |
| `advance` (15) | bookings | show, session, rehearsal | Checklist per kind (advance a show; prep a session), editable lines. |
| `running` (20) | show | show | Running order: doors, support, changeovers, our set; computed from set length. |
| `worksongs` (25) | studio | session | Songs worked on (from Songs; add new). |
| `lineup` (30) | bookings | all | Who is playing/working (People) and what gear goes (Backline, stage packs), with clash warnings. |
| `takes` (35) | studio | session | This session's take log (opens/creates a log in Studio log). |
| `setlist` (40) | songs | show, rehearsal | Pick or make a setlist; its length vs the set length; print the stage copy. |
| `guests` (45) | show | show | Guest list with +1s and a cap; tick in at the door. |
| `daysheet` (50) | daysheet | show, session, rehearsal | Preview, print, save, and share the day sheet link with the band. |
| `deliverables` (55) | studio | session | Mixes, masters, stems… with due dates and done ticks. |
| `merch` (58) | merch | show | Sell at this show (the act's merch for a producer or a manager, else everything): sales carry the show, come off the stock and count in its settlement. Summary "No sales yet" / "12 sold · $240". Left off for the Audiophile. |
| `settlement` (60) | show | show | The night: tickets, comps, merch counts, costs, received; what the band made; payouts per person. |
| `budget` (65) | money | all | Our costs: travel, hotel, van, per diems, hire. |
| `money` (70) | money | show, session, other | Quote and invoice for the booking: lines, tax, numbering, payments, client link. |
| `notes` (95) | bookings | all | Free notes. |
| `tickets` (5) | tickets | show | The Audiophile's own tickets to the gig: Take a photo, Add a file (a picture or a PDF), thumbnails, full screen, delete. Only for a role with `ticketsShown()`. |

## Shared API between features

Each of these exists from the start as a stub with this exact signature. The owner replaces the stub; everyone else
may call it.

| Export | Owner | Signature / behaviour |
|---|---|---|
| `pages/bookings.js` `openBooking(id, { box })` | bookings | Go to Bookings and show that booking's page. Returns a promise. `box`: a box to open there and bring into view, with the focus on its heading (`'money'`: the search opens an invoice or a quote this way); one under More boxes opens the fold too. |
| `js/bookings-cal.js` `calendarView(ctx)` / `calendarSteps(ctx)` | calendar | The page while no booking is open (every view, with Coming up under it) / its walkthrough as drawn now. `ctx` is built once in `pages/bookings.js`: `{ S, go, showBooking, newBooking, holdToDelete, exportCalendar, passes, filtersOn, root }`. The calendar never imports the page. |
| `js/bookings-cal.js` `bookingCard(b)` | calendar | Coming up's card for a list outside the calendar (the search): drawn by the same code, without press-and-hold to delete or its title. Its own tap would open the booking inside the calendar's page, so the list it goes in takes the click in the capture phase. A card for a booking that is over says nothing where Coming up says "On now". |
| `js/search.js` `initSearch()` / `openSearch()` / `searchKinds()` / `actNames(a)` / `fold(s)` (both are `js/model.js`'s, exported again here) / `searchReady()` / `searchFor(q)` / `searchAll(q)` / `searchStats()` | search | Wire `/` and Ctrl+K and the role's words (`app.js`, once) / open the search over the page, its last words selected / the kinds the person may see, in tab order: **the one place that decides them** (Money only with `moneyShown()`; a working section's kinds only while it opens, `mayOpen`) / every name an act is known by: its name now, then its earlier names, the latest first (`model.earlierNames`; the one place the search reads a band's names) / text as the search compares it (no capitals, no accents) / for checks: a promise once the songs and the studio log (loaded with their sections) are searched too, what the bookings tab finds, what every tab finds, and how long it took (below). |
| `js/search-dates.js` `readDate(words, today, order)` / `dateOrder(locale)` | search | Pure: the first date in the words typed (`{ date: { from, to, start, len, words } \| null, rest }`), with today and the order of a day and a month given / that order in the device's language (`'dm'` or `'md'`). |
| `pages/acts.js` `openActCard(id)` / `actSearchText(a)` (its words include the act's main genre: "rock" finds a doom folk band set to Rock by hand); `pages/venues.js` `venueText(v)` / `venueMatches(v, q)`; `pages/people.js` `personText(p)`; `pages/backline.js` `gearText(g)` (with every name of the act the item is for); `pages/songs.js` `songText(s)`; `js/setlist.js` `setlistWords(list)`; `pages/sessions.js` `logWords(l)` / `logDate(l)` | each section | The acts list with the act's card dropped open and the focus on it (`openSeen(id, null)`) / the words each section's own search reads (the acts list's, Venues' with the house rules, People's, Backline's, Songs', the Studio log's), which the search at the top of every page reads too, so the two never disagree; a setlist's words (its name, act, songs and notes) / a log's day. |
| `js/blocks/money.js` `statusPill(b, kind, doc)` | money | A quote's or an invoice's status as its box says it (Draft, Sent, Part paid, Paid, Overdue…), for the search's Money tab. |
| `js/bookings-kit.js` `cardExtras(b, { day })` / `overlapNote(b, day)` / `wentMark(b)` | core | What a Coming up card adds under its own lines, in order: the overlap note (`span.bk-overlap`; with a `day`, a booking over several days has only that day's clash: nothing passes one since the Week became squares, whose spoken names say the day's note themselves), the house-rules chip (`rulesChip(b)`), "Didn’t go" (`span.pill.bk-went`). Spans with no control inside, because cards are buttons. They are direct children of `.bk-card-main`. |
| `js/bookings-kit.js` `formerlyLine(b)` | core | `span.bk-formerly` with `model.formerlyNote(b)`, or `null`: the line under the name of a booking from before its act changed its name. A Coming up card puts it straight after its top line (`.bk-card-top`), the booking's header after `.bk-hero-top`. |
| `js/deck.js` `createDeck(root, tabs, { start, onSelect, extras, onExtra })` | core | The section menu. `tabs`: `[{ id, label, icon?, bonus?, count?() }]`; the icon is the digital player's cover art and the picture on its tab. Returns `{ go(i), index, refresh(), setTabs(tabs, index) }`. |
| `js/bookings-kit.js` `calMode()` / `saveCalMode(mode)` / `CAL_MODES`; `isoOk`, `monthStart`, `addDays`, `daysBetween`, `multi`, `dateRange`, `safeColor`, `actOf`, `actStyle`, `tone`, `pill`, `plural`, `sortByName`, `capital`, `KIND_CHIP` | core | The calendar's view kept on the device; the small helpers the booking page and the calendar share. |
| `js/acts-ask.js` `askAtOpen(ids)` / `askPref()` | acts | The "Did you see them?" sheet for the shows still waiting among `ids` (nothing when the person is not asked, none is left, or its sheet is already up: there are never two); it opens its sheet before it returns. `app.js` calls it at open and again after hours in the background / the control for Settings → Your role. It imports `pages/acts.js` (`logSighting`) and `acts-docs.js`, so Settings loads the acts page's code with it; `pages/acts.js` must not import it. |
| `js/venues-rules.js` `rulesChip(b)` / `venueChip(v)` / `rulesFull(v, { where })` / `rulesEditor(v)` | venues | A show's house-rules chip, or `null` / the same for a venue / the full rules (`where: 'venue' \| 'show'`), or `null` / the House rules part of the venue form: `{ node, read() }`. It draws what `model.js` returns and imports `util.js` and `model.js` only. |
| `pages/bookings.js` `newBooking(preset, { onSaved })` | bookings | Open the new-booking form, prefilled (`{ kind, actId, venueId, date, setlistId }`; `blankAct: true` leaves the act box empty even when there is one act); `onSaved(record)` once the booking is stored. Inside the page, `editBooking(b, { focus, onSaved })` does the same for any booking. |
| `pages/bookings.js` `showCalendar()` | bookings | The calendar in its saved view, on the day in view (from a booking's page). |
| `js/start.js` `runStart(picked, then)` / `STARTS` | core | After "Who’s using Tourbook?": the start of the role picked (`picked`; none resumes a start under way), then `then(tour)` once, when it is over or there is none (`tour` false once its own shorter tour has run, or when the licence ended it) / every role's start: its words and its last card ("The start" below). |
| `pages/bookings.js` `showWord()` | bookings | The role's word for a show: the singular of its name for Bookings when it has one of its own (Gigs: gig; Shows: show), else show. |
| `pages/acts.js` `addActNamed(name)` / `eatSecondClick()` | acts | An act made from a name typed elsewhere (a booking's band box, a gig's score row): what the act form saves for a new act with only a name, in the next colour no other act uses; the stored record, or `null` when the licence refused it / for a moment after an answer that closes a sheet and saves the form under it, the second click of a double click is stopped before it reaches anything ("New name?", "Add to your lists?"). |
| `pages/venues.js` `addVenueNamed({ name, address, kind })` | venues | A place made from a name typed in a booking's form: its name, the address typed with it and its kind, with the house-rules fields the venue form always stores (`rules: {}`); the stored record, or `null` when refused. |
| `js/combo.js` `comboBox(opts)` / `rankMatches(items, typed)` / `exactOf(items, typed, keep)` / `boxKey(s)` | core | The type-and-pick box (`form.js` type `combo` makes one) / the items matching what is typed, best first / the item the text is exactly, or `null` / a name as the box compares it ("The band and venue boxes" below). |
| `pages/acts.js` `openAct(id)` / `editAct(a, onSaved)` / `printRider(actId)` | acts | View sheet / edit form / print the tech rider. |
| `pages/acts.js` `openSeen(actId, seenId)` | acts | Go to the acts list with that act's card dropped open, the time seen in view and the focus on its Edit button (the search opens a time seen this way). Resolves with the entry's row once drawn, or `null` when the act or the entry is gone. |
| `pages/acts.js` `logSighting(a, entry)` | acts | Add (no `entry.id`) or edit a time seen, prefilled (`{ date, venueId, where, bookingId }`): Score this show uses it. Every save links the entry to the act's show on its date (the one it came from while that still fits, else the act's only show that day, or the one at the venue picked); a new entry on a night whose show is already in the log asks first, and OK updates that entry instead. |
| `pages/people.js` `openPerson(id)` / `editPerson(p, onSaved)` | people | View sheet / edit form (it also edits which acts the person is in: `act.members`). |
| `pages/songs.js` `openSong(id)` / `editSong(s, onSaved)` | songs | View sheet / edit form. |
| `js/setlist.js` `openSetlist(id, { target, bookingId })` / `newSetlist(preset)` / `printSetlist(id, { bookingId })` / `setlistText(list)` | songs | Editor sheet (target = slot minutes) / create and return the record / print the big stage copy (with the show's date, venue and set time) / plain text. |
| `pages/sessions.js` `openLog(id)` / `newLog(preset)` | studio | Go to Studio log and open that log / create one (`{ bookingId, songId, title }`) and open it. Resolves once drawn, at the top, with the focus on + Take when the opener went away. |
| `pages/backline.js` `openGear(id)` / `editGear(g, onSaved)` / `editKit(k, onSaved)` / `gearCard(id)` | backline | The item's sheet / edit forms / the item's card on the Backline page with its act's fold opened first (`null` when the page is not drawn, its own filter leaves the item out, or the licence keeps Backline shut: gated as `openGear` is): the search presses it there. |
| `pages/venues.js` `openVenue(id)` / `editVenue(v, onSaved)` / `venueWarnings(b)` | venues | View sheet / edit form / warnings for a booking at that venue (curfew before the set ends, noise limit, capacity < tickets…) as strings. |
| `js/daysheet.js` `openDaySheet(bookingId)` / `printDaySheet(bookingId)` | daysheet | Preview sheet / print. |
| `js/money.js` `docOf(b, 'quote'|'invoice')` / `docTotals(doc)` / `isOverdue(b)` | money | The document or null / `{ net, tax, total, paid, due }` / unpaid past due. |
| `js/money.js` `billingPanel()` / `priceListPanel()` | money | Nodes for Settings: your currency (at the top), numbering, tax, payment details; the person's price list. |
| `js/money-currency.js` `mine()` / `docCur(doc)` / `currencySelect(cur, opts)` / `picked(sel)` / `applyMine(d, c)` / `setMine(c)` / `sums()` / `sumsText(list)` / `docMoney(n, doc)` / `curLabel(c)` | money | Your currency and a document's (`{ sym, code, country }`) / the country chooser and what was picked in it / set yours inside an update (in the profile), or on its own / totals kept per currency / a document's amount in a list, with its code where its symbol could be yours / a currency in words ("The currency, chosen by country" above). |
| `js/clock.js` `initClockBar(el)` / `clockCard(b)` | studio | The strip under the section menu while a clock runs / start-stop card. |
| `js/clock.js` `clockHours(bookingId)` / `runningShift()` | studio | Hours worked by the clock, breaks taken off (money bills them) / the running shift or null. |
| `js/backup.js` `openBackupSheet()` / `nudgeIfStale()` / `backupPanel()` / `backupStatus()` | settings | The Backups sheet (the menu's Backups row) / an occasional reminder / the panel used in Settings / the ☰ menu's status and dot (`{ state, title, text, act, dot, why }`). |
| `pages/settings.js` `vcard(p?)` / `hasCard(p)` / `qrFor(text)` / `saveCard()` / `editProfile()` | settings | The profile as a vCard 3.0 / whether it makes a card (a name or business, and a phone, an email or a website that is a web address, as `vcard()` keeps it) / the QR code's SVG for a text (UTF-8, the last one kept) / save the card as a .vcf (`print.js` `saveFile`) / the Your details form. My card uses them, so the card is the same everywhere. |
| `js/tools-ui.js` `keepAwake()` / `letSleep()` | tools | Keep the screen on (the Screen Wake Lock) / let it sleep: the set timer, and My card's Show big. |
| `js/backup.js` `driveBehind()` / `beforeErase()` / `backupLine()` | drive | Erase this device asks it first: with Drive linked, a last sync from the tap; null, or what Drive still lacks, in words / Erase this device calls it next: Google Drive is disconnected (its copy stays) and the linked file let go, so nothing linked is written over by the empty database / Settings → Backups' closed line, which names Google Drive's state. |
| `js/licence-state.js` (the whole API is under "The licence" below) | licence | `mayOpen`, `mayWork`, `mayPickRole`, `gateWork`, `canWrite`, `licenceNow`, `onLicenceChange` / the window event `tourbook-licence`… |
| `js/update.js` `desktop()` / `js/version.js` `shareBase()` / `publicHref()` | desktop | The desktop bridge when it has the update controls, else `null` / where share links and a calendar entry point: **an address someone else will open comes from `shareBase()` or `publicHref()`, never `location.href`**: in the desktop app they give `https://tourbook.crowmade.app/` (`PUBLIC_SITE`). |
| `js/tour.js` `sheetTutorial(title, steps)` / `setSearchStep(step)` | core | Register walkthrough steps for a sheet by its title / the welcome tour's stop for the search box, just after the section menu (`js/search.js` gives it; the tour cannot import the search). |
| `js/tour.js` `startTour(from, { first })` / `runTour(steps, { onEnd, … })` | core | The welcome tour (the first-run one ends on the calendar; any other on the section it was started from) / any walkthrough; `onEnd` runs once it has gone, however it ended, and then the focus goes back to what had it as the walkthrough began (the ? button, a sheet's ?, Take the welcome tour; a page drawn again meanwhile gives it to the control with the same id), else to `#page`, unless something that opened as it ended has taken it. `forced: true`: no Skip, and Escape and the arrow keys do nothing (the start). A step may carry `count` (the words in place of "2 / 5"; `''` for none) and `button` (the primary button's words). The card is described by its words (`#tour-text`). A step's target on the page is brought to the middle of the screen, or of the room under the section menu when the middle is under it (a short phone). |
| `js/tour.js` `welcomeSteps({ skip })` | core | The welcome tour's steps for the role in use, without the sections' stops listed in `skip` (the start's shorter tour). |
| `blocks/running.js` `sortedRows(b)` / `runningWarnings(b)` / `dayClock(b)` | show | The running order in the night's order (after-midnight aware) / its warnings / the day's clock. |
| `blocks/guests.js` `guestCounts(b)`; `blocks/settlement.js` `isSettled(b)` / `settlementDoc(b)` | show | Names, heads and in / whether the night is settled / the printable settlement. |
| `js/daysheet-doc.js` `cleanDaySheet(data)` / renderer | daysheet | Pure (no store): the whitelist and renderer shared by the app and `daysheet.html`. |
| `js/ics.js` `bookingIcs(b)` / `allIcs(list)` | bookings | Calendar files (RFC 5545, past-midnight safe: an end after midnight is the next day, and a show that starts and plays before 06:00 starts the morning after its date, while anything else before 06:00 is on its date, as Tourbook shows it; no money). |
| `js/print.js` `printElement(el, css)` / `docPage(title, el, css)` / `saveFile(text, name, type)` / `fileName(title, ext)` / `csv(rows)` | core | Printing and saving documents. |

`onSaved(record)` is called with the stored record after a form saves.

### The calendar and the booking page

`pages/bookings.js` keeps the state: `S = { view: 'cal' | 'booking', mode, day, id, kind, act, all }`. `S.mode` is the
calendar's view (`month`, `two`, `week`, `three`, `day`) and `S.day` the one anchor day every view is drawn around (the
month shown is the month of `S.day`; there is no separate month cursor). **`S.day` is always a valid `YYYY-MM-DD`**: a
booking can lack a date, so `openBooking` and `showBooking` keep the day they had, and every draw checks it. Change
`S` only through `go(patch, { top })`. `showBooking(b, day?)` opens a booking's page (`day`: the day it was tapped on,
so Back returns there); Back from a booking, and a booking deleted while open, land on the Day view of its day
(`go({ view: 'cal', mode: 'day', day })`), which does not change the saved view.

**When the day turns** with Tourbook open (it is left on screen over midnight, or brought back from the background on
another day), the calendar moves on: `app.js` calls `dayTurned()` (exported by `pages/bookings.js`) from a timer set for
just after the next local midnight (set afresh at every call), on `visibilitychange` to visible and on every
`pageshow`. When today is not the day the page last knew, a calendar whose `S.day` was that day moves to the new today
(one moved to another day, and a booking's page with its day for Back, stay as they are), and `app.js` calls
`store.redraw()`: today's mark, Coming up, + New's date, the menu's count and every "Today" / "Tomorrow" follow.
In the small hours `app.js` (`tonightCheck`, at every change of the data and every look at the day) also sets a timer
for the end of the first of last night's shows still to play (`model.tonightShows`), or 06:00, and draws the page and
the menu's count again then. `13-calendar` moves Playwright's page clock over midnight (`fastForward` fires the timer; `setSystemTime` fires none,
for the checks that come back from out of sight).

Hooks the specs and walkthroughs rely on, whatever the view: `.bk-calview` (the calendar's frame, also
`.bk-mode-<mode>`), `.bk-monthview` (on it only in the month), `.bk-dayview` (only in the Day view),
`.bk-day[data-date]` (a day square; today is `.today[aria-current="date"]`; `.bk-day-tall` in two weeks and the week,
whose grids are `.bk-cal-two` and `.bk-cal-week`),
`.bk-ev[data-id]` (an entry in the view's own body, never a Coming up card), `.bk-agenda .bk-card[data-id]`,
`#bk-agenda-more`, `.bk-agenda-head`, `.bk-filters .chips` (straight after the panel: `.bk-cal-panel + .bk-filters`),
`.bk-export`, `.bk-new`, `.bk-new-day`, `.bk-none` (the "nothing on" line), `.bk-filtered` (the line for a view the
filters leave empty, with `#bk-filters-clear`; Coming up's own is `#bk-agenda-clear`), `.bk-cal-panel .cal-title`,
`#bk-view-<mode>` (the view buttons, in `.bk-views`), `.bk-body` (the view's body, which takes the swipe). Ids, because
the page is rebuilt after every change and the focus is given back by id (a redraw from a change of the data, in
`js/app.js`, knows a control by its id, else by its spoken name, which a day square's changes with its bookings):
`#bk-f-kind`, `#bk-f-kind-<kind>`, `#bk-f-act`, `#bk-f-act-<actId>` (the filter chips), `#bk-sq-<iso>` (a day square,
`.bk-day[data-date]`, in the month, two weeks and the week; the arrow keys find the next one by `data-date`),
`#bk-gh-<iso>` (a day's name over its grid column), `#bk-ev-<bookingId>-<iso>` (a grid block, `.bk-block`),
`#bk-ev-<bookingId>-any` (a pill in
the grid's "any time" row, `.bk-ev-any`), `.bk-col[data-day]` (a grid column).
**Under `.bk-dayview` a bare `[data-id]` also matches the Coming up card of the same booking: use `.bk-ev[data-id]`.**

### The calendar's five views (`js/bookings-cal.js`)

One frame around every view: the head, the panel (the row of view
buttons, one control: ← → move the focus between them, round from the last to the first, and Enter or Space picks; ‹ title Today ›, the view's body, the legend under squares), the filter chips and Coming up. Only a view button saves the view
(`saveCalMode`); a day opened from a square, a day's name or Back from a booking is the Day view for this visit.

* **The filter chips** (one kind of booking, one act; shown once there are two of either to pick from) are right under
  the calendar box and above Coming up, in every view and every role, and apply to both. On a laptop (1000 px and
  wider), where Coming up is beside the calendar, they stay under it, in its column. A keyboard and a screen reader meet
  them after the calendar, and so does the walkthrough: its Filters step ("Under the calendar: …") comes after The
  calendar (and the Day view's own steps) and before Coming up. What is drawn above them grows or shrinks with a filter
  (a square's "+N", a grid's hours, the line for a view left empty), so a tap scrolls the page by as much (`filterGo`,
  `holdAt`): the chip stays where it was on screen, with the focus, as far as the page is long enough; when the page
  moves up, the section menu slides back over the top of the screen, and the chip is kept below it. A row too wide for
  the screen scrolls sideways (a phone, large text): after a tap each row keeps where it was, the chip whole in sight. A
  view the filters leave with nothing in it says so where the person is looking, with Clear the filters (`.bk-filtered`,
  `#bk-filters-clear`): at the top of the month, the two weeks and the week, over their squares (each of which is then
  spoken as "nothing booked"), in place of the grid's own line in three days and Day. Clear the filters there puts the
  focus on what is drawn where the line was: the view's first square, day's name or booking (on a Day with nothing on, +
  New on this day), never a heading, which is often off the screen or under the section menu; the page moves only when
  that is out of sight (`inSight`). Coming up's (when it is empty, `#bk-agenda-clear`) puts it on the first chip, just
  above, held where it was on screen as after a tap. Both say "Filters cleared" aloud.

* **‹ › and Today** step by the length of the view. The title is not a live region (the page is drawn again at every
  step, and a live region that arrives with its words in it is not read out): each step says the new title through
  `announce()`. Today's spoken name starts with the word it shows (`Today, this week`; in the Day view just `Today`),
  so a person who says or types "Today" finds it. In the Day view the title is the view's heading (`h2.cal-title[tabindex=-1][data-view-head]`); it
  takes a row of its own above the arrows under 480 px (every view's does under 360 px, and with extra-large text).
  A range's title comes from `Intl.DateTimeFormat(…).formatRange`, with the year whenever the range is not wholly in
  this year.
* **Month, 2 weeks and Week** are day squares. A tall square (two weeks, `.bk-cal-two`) holds up to three lines, then "+N", the time
  (`span.bk-mini-time`) and the name (`span.bk-mini-name`) apart. In a square narrower than 6.5rem (every phone, and
  large text) the name is on a line of its own under the time, cut with an ellipsis, and the text shrinks with the
  square (to .7rem at most) so the time always shows whole; on a phone of 360 px or more the squares are 124 px tall
  at least, for three such lines. Under 32 px inside (seven squares across 320 px) the name is left out and the time
  is alone, in squares no taller than the lines need (78 px at least). A booking over several days is named on its
  first day and on each Monday; the month also names it on a 1st (the days before are on another page), the two weeks
  do not. A line that runs on from the day before is blank, as high as the line it runs on from. A square's spoken name lists its bookings in order,
  each with ", formerly <name>" after its name for a booking from before its act changed its name, then its status,
  and ", didn’t go" for a show answered so (there is no room to write either in a square).
  Arrow keys move between squares; past the edge of two weeks or the week they step as ‹ › do.
* **Week** is the same tall squares in one row from a Monday (`.bk-cal-week`, drawn by the same `dayCell`), as tall as
  the two weeks' two rows with the gap between them, so the panel keeps its height from one view to the other: 251 px
  on a phone, 159 px under 360 px, 267 px from 560 px and 323 px from 1000 px, at least. A square holds up to six lines,
  then "+N"; the time and the name, the bars over several days, today's mark and the first square's month are as in
  two weeks, and the legend is under it. A tap on a square opens its Day view. A square has no room for what a list of
  the day would print beside a name, so its spoken name says it, after each booking's status: `<time> <name>, formerly
  <name> (<status>, didn’t go): to <last day>; Doors 19:30; <where>; after midnight; no time yet; <the overlap note of
  that day>; <the house rules as spoken>`, each part only when it applies (where: `venueLine(b)`, the venue's name unless
  the name already says it, else its address; the rules from `model.rulesChipText`), and each booking a sentence of its
  own (`. ` between them, where two weeks and the month put `, `).
* **3 days and Day** are a time grid (`.bk-grid`, `--n` columns, `--hh` px an hour: 44, or 52 in the Day view). Only
  bookings that are on one of its days are drawn (a date that is no day, a 30 February from an old backup, is on
  none). Blocks are placed by `playKey` (a show's times on the night clock); the hours run from the hour of the
  earliest block (05:00 for a 05:15 rehearsal, never before 00:00) to the latest end, 06:00 the next morning at most;
  lanes follow where the blocks are drawn, so a set too short for its
  minimum height (26 px in three days; in the Day view a button's height, `var(--hit)`, which grows with Button size)
  pushes the next one beside it rather than under it, and two that only touch share a lane. Each block then widens to
  the right over the lanes that hold nothing at its height (blocks stay side by side only where sets really overlap).
  A block narrower than a quarter of its column in three days, or an eighth in one, gives up its side padding
  (`bk-block-slim`). Bookings with no time,
  and every booking over several days, are pills in the "any time" row; "No times set yet." shows only when no pill
  has a time. Three days with nothing on keep their three day names above "Nothing on these three days."; a Day with
  nothing on draws no grid. The walkthrough's "The calendar" step says what is drawn (`gridHelp`): hours when there
  are some; with only the "any time" row, that nothing has a time yet (when "No times set yet." shows) or that a
  booking over several days sits there; three days with nothing on are their names, to tap; an empty Day has no step.
  After Coming up come "House rules" (what the chip's green, amber and red mean, what "· 1 more" counts, where the full
  rules are) and "Overlapping sets", each only when a chip or an overlap note is on screen. The welcome tour's Venues
  stop says, in every role that has one, that a venue holds house rules that appear on every show there. Blocks, pills and tall squares are CSS containers (`bk-entry`, `bk-square`): a block
  shorter than two lines puts its name and time on one line, and a narrow one drops the kind's icon and the word
  before the time ("Doors"), which a screen reader still gets.
* **What a block says.** A block or pill is too small for the overlap note and the house-rules chip: a hidden span
  carries, in order, the name the act had that night for a booking from before it changed its name (`Formerly The
  Night Owls`), its days (a pill), the status, `model.overlapText(b)`, the house rules as spoken (from
  `model.rulesChipText`, never read out of the chip's nodes) and "Didn’t go", each with a full stop. In the Day view a
  block's second line also shows where it is, or " · Didn’t go" in its place (`span.bk-block-went[aria-hidden]`, so a
  screen reader hears it once). In three days there is no room for it: the hidden words have it.
* **Press and hold** a block, a pill or a Coming up card for three seconds to delete it (`holdToDelete`; a day square
  holds several bookings, so it only opens its day). What
  was pressed goes with the booking, so the draw that follows puts the focus on the view's heading
  (`[data-view-head]`).

### The band and venue boxes (`js/combo.js`, `pages/bookings.js`)

The owner (15 Nov 2026): "When adding a show. You should be able to type into the band name or venue bar. If a name of
either exists it'll show to be selected. If no band exists then you should be able to type in the name and venue
yourself. Doing so should ask if you want to add one, the other, or both to your lists." The booking form (every kind
that has an act or a venue box, every role) has two type-and-pick boxes, `form.js` type `combo`:

* **Hooks.** `input[role=combobox][data-key=actId]` and `[data-key=venueId]` (labelled by the form's `<label for>`:
  Act, Band, Artist; Venue, Studio, Room, Where), `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` naming
  its list, `aria-describedby` naming its line, no spell-check or autocorrect. `data-id` is the id of the record the text
  stands for (`''` for none) and `data-was` the text it opened with. In `div.cb`: `div.cb-row` (the box and ▾,
  `button.cb-all[tabindex=-1]` "All your bands"), `ul.cb-list[role=listbox]` "Your bands" of `li.cb-opt[role=option]`
  (`#<box id>-o<n>`, `data-id`, `aria-label` the name then ", " and its second line: `span.cb-name`, `span.cb-sub`),
  `small.cb-state` (the line under the box) and a polite live region `#<box id>-live` (the count). The words follow the
  role (`actWord()`: bands, artists, acts; venues for every place).
* **Matching.** `boxKey` (`model.fold`, spaces tidied): no capitals or accents count. A name ranks 0 when it is what was
  typed, 1 when it starts with it, 2 when every word typed starts a word of it, 3 when every word typed is inside it;
  an act's earlier names count (`model.actNames`), and a match by an earlier name says `formerly <it>` under the name.
  Best rank first, then the name now before an earlier one, then (venues) the kinds that fit the booking before the
  rest (a studio for a session), then A to Z; at most 50. ▾ and ↓ in an empty box list them all, in the given order.
  A venue's second line is its kind when it does not fit the booking, and the first line of its address.
* **Exact.** At every keystroke (`exactAll`; `exactOf` is the one record, or null) the text that is exactly one of a
  record's names (same rules) is that record, picked or not: the one picked in this form while it still fits, else those
  whose name now is the text to the letter (capitals, accents and all), else those whose name now is the text, else the
  same for earlier names. When that is two or more records (`Sable` and `SABLÉ` for "sable", two venues called O2
  Academy in two towns), none is linked: `data-id` stays `''`, the box carries `data-tied` (how many), the list stays
  open and only a pick links one. Opening a booking never relinks it: an old booking whose typed name is exactly
  a saved one opens unlinked, keeping its typed address, until the box is typed in. `combochange` (bubbling, `detail:
  { id }`) fires whenever `data-id` changes; the venue box's sync hides the Address box while a saved venue is the one,
  shows its address in `.bk-venue-note`, and fills an empty contact from it.
* **Keys and taps.** ↓ ↑ move the active option (`aria-activedescendant`, `aria-selected` on it alone; ↑ from the first
  leaves none; Alt+↑ closes); Enter picks it (with the list open and none active it only closes the list; closed, it
  sends the form; a held Enter's repeats do nothing); Escape closes an open list and leaves the sheet; Tab picks the
  active option and moves on. A tap or click on an option picks it without taking the focus from the box; by touch the
  box then has `inputmode="none"` (the phone's keyboard goes down) until the next press or key on it. The list is in
  the form's flow, never a floating layer; its height is what fits above a phone's keyboard (`visualViewport`) and the
  form's Save bar, two to five and a half rows, the sheet's body scrolled up first when two would not fit.
* **The line.** `✓ In your bands` (`, as <name now>` whenever the text is not its name to the letter: typed by an
  earlier name, or in other capitals or accents); `Two of your bands have this name. Pick the one you mean from the
  list.` while the text is two records' name (`3 of your…` for three); `Not in your bands yet. You’ll be asked whether
  to add it.` for a name typed in this form that is none of them, while the list is closed (nothing matches, Escape, or
  the box left), and `Pick one from the list, or keep typing for a new name.` instead while the list is open (the first
  letters of a saved name: "mo" lists The Moths); `Typed, not picked from your bands.` for the name the booking was
  saved with. The line is said again whenever the list opens or closes. Every role, every kind of booking.
* **The question.** On Add or Save, a band or venue typed that is no record and is new in this form (`typedNew`: not
  `data-was`, so an edit that keeps the names it was saved with asks nothing; nor is a name two records have, which is
  saved as typed until one is picked) is asked about before the save, the way
  the act form's "New name?" is: the sheet's body hears the submit in the capture phase and holds it; an answer sends
  it again (`form.requestSubmit()`), and that one saves. The sheet "Add to your lists?" (`div.bk-add`: `#bk-add-q`,
  `#bk-add-why`, which describe the dialog, `div.bk-add-answers`, `#bk-add-back`): both new, `#bk-add-both` Add both,
  `#bk-add-act` Just the band (the role's word), `#bk-add-venue` Just the venue (on a session Just the studio, a
  rehearsal Just the room, anything else Just the place: the form's box), `#bk-add-none` Neither; one new, `#bk-add-yes`
  Yes, add it,
  `#bk-add-no` No, keep it as typed. The question (`.bk-add-q`), its answers and an option's name in the list
  (`.cb-name`) are 1rem, so they grow with the grey lines under them at Settings → Text size. The sheet's ? walkthrough
  says what is not added "stays on the <booking> as typed", the booking in the role's words (`stays on the gig as
  typed`, `…on the show…`, `…on the studio session…`). The booking is saved whatever the answer; ✕, Escape and Back to the form save
  nothing and put the focus back in the first new box. Its backdrop does not close it (on a wide screen the second click
  of a double click on Add lands there). No answer takes the focus, so a held Enter answers nothing (nor
  asks again), and a double click answers once. `addTyped` makes what was asked for (`acts.js` `addActNamed`, `venues.js` `addVenueNamed`: a venue for a
  show, a studio for a session, a rehearsal room for a rehearsal, with the address typed) and links the booking to it.
  A role that is read-only is not asked: `form.js` gives it the licence's sheet, and nothing is stored.
* **What a typed band is.** `booking.client`, on any kind, `''` whenever `actId` is set (`tidy`); a typed venue is
  `venueName` and `address` with `venueId` `''`, as always. A typed band reads everywhere a booking's band reads
  (`bookingTitle`, `overlapText`, a square's name, the booking's act row, the search, the day sheet, calendar files,
  the shows' spreadsheet, a printed show document's head, Duplicate, backups, Google Drive's merge, `normalise`). It is
  not an act: it is not scored, filtered by the act chips, asked about ("Did you see them?"), or counted under its name
  in Money. A quote or invoice is addressed the same, typed or picked (`money.js` `partyTo`): a session's to its artist
  and contact, a rehearsal's or diary entry's to its contact alone. For a role that scores its shows (the Audiophile), a
  gig over with a typed band that is none of the acts has
  "<name> isn’t in your bands yet. Add them to score this gig." ("this show" for a scout) and `#bk-score-add` "+ Add to
  Bands" on its score row,
  which makes the act and links the gig (the focus then on ★ Score); with a saved act (or two) of exactly that name the
  row stays "Pick the band".

### When Tourbook opens

`js/app.js` works out, as it boots, the shows that were waiting for "Did you see them?" (`waitingShows(now, { holds:
true })`, from the database as loaded), and after the role question and the welcome tour, once no sheet or tour is on
screen, calls `askAtOpen(ids)` once. With nothing waiting, `js/acts-ask.js` is never fetched. Data added after boot
is not asked about at that open; `askAtOpen` decides whether the person is asked.

Coming back counts as opening, for the question only (an installed app is seldom loaded afresh). After three hours or
more out of sight (the document hidden, or the page restored from the back/forward cache; the moment it left is kept
in memory only, by `Date.now()`), `app.js` works the list out again (`askSeen()`, then `waitingShows(now, { holds:
!moneyShown() })`) and calls `askAtOpen(ids)` once the screen is clear, on whatever section the person was on: only a
fresh load opens on the calendar. It asks nothing while the question's own sheet is still up, which it takes to be the
sheet on screen straight after `askAtOpen` returns: so `askAtOpen` opens its sheet before it returns, and can be called
more than once in a visit.

At a first open the start comes before all of it (the role picked at "Who’s using Tourbook?" on a device with nothing in
it: "The start" below): `app.js`'s `welcome` (the welcome tour, then `licenceThenAsk`: the licence's sheets, the
free-days-over sheet and "Did you see them?") is what `runStart` calls once the start is over, so they all wait for it
without a check of their own. A start under way comes back on every open, even after a welcome tour taken meanwhile
(`startOn()`: `tourbook-start` is there, so the boot takes the first-run path).

### The start (`js/start.js`)

The owner (15 Nov 2026): "At the beginning, force a tutorial for users to add a band, venue, and then a show for the
audiophiles role. Do something similar after this has been added and published. Then do this for the other roles". A
role's first steps, taken for real. Every role has them, in one shape: three steps (`STEPS`: `act`, `place`, `booking`,
each with its list, section, target and form) and each role's words and last card (`STARTS[role]`):

| Role | Step 1: Acts | Step 2: Venues | Step 3: the calendar | Its last card, on the booking's page, over |
|---|---|---|---|---|
| Producer | an artist you produce | a studio (`placeKind: 'studio'`) | a studio session (`kind: 'session'`) | the session clock (`.sd-clock`): start it on the day; the take log is further down |
| Manager | an act on your roster | a venue | a show they’re playing | + Add the deal (`#sh-deal-add`), the advance checklist under it |
| Band | your band | a venue you play | a show you’re playing | + New setlist for this show |
| Solo artist | your act (the name you play under) | a venue you play | a show you’re playing | + Add the deal; the setlist further down |
| Scout | an act you’re watching | a venue you scout in | a show you’re going to | the score row |
| Audiophile | a band you’ve seen or want to see | a venue you go to | a gig you’re going to | the score row |
| Jack of Trades | an act | a venue you play or go to | a show they’re playing | the Deal & fee box (its first) |

Each last card's target is a box the role opens at first (`roles.js` `pages.bookings.open`), with later selectors that
stand in when it is not there (the box's heading, the booking's top card).

* **When.** Straight after a role is picked at "Who’s using Tourbook?" (`askRole` calls `then(id)` with the role picked),
  when that is the role in use, the welcome tour has not been seen, every list (`store.COLLECTIONS`) is empty and
  Tourbook may change things (`canWrite()`). Never on a device with any record, nor one whose welcome tour was done;
  never from Settings → Your role, the role card (`nudgeRole`), or the question closed without a pick (Jack of Trades
  unpicked, or the Audiophile left by Carry on free: a person who closed the question chose not to be walked through,
  and gets the welcome tour, which has Skip).
* **What.** Each step is a card (`runTour`, `forced`: no Skip, Escape and the arrows do nothing) over the page's own add
  button: Acts' `#ac-new-empty`, Venues' `#vn-first`, the calendar's `.bk-new`, counted "Step 1 of 3", its primary button
  its title with "…" ("Add an artist…") and opening that page's own form (`editAct`, `editVenue({ kind: placeKind })`,
  `newBooking({ kind, blankAct: true }, { onSaved })`), with the step's line at the form's top (`p.start-note#start-note`,
  which describes the form's first box). The booking's card and line name the act and the place just added, to be found
  by typing. Cancel or ✕ brings the card back. The way out (below) is under the card's words, not beside its primary,
  so a card cut short on a small screen (a phone on its side) keeps its room for the words. On a short phone the add
  button is brought to the middle of the room under the section menu, which stays at the top as the page scrolls
  (`runTour`). While any card is up (the start's steps, its last card and the tour after it, and every other
  walkthrough) the bars at the foot of the screen (a new version, the licence's free days left) stand aside
  (`body:has(.tour) .update-bar`), so on a small phone a tap meant for the card's buttons cannot land on the bar or on
  Buy; they come back once it ends. A page drawn again under the card (a licence change) keeps the spotlight on the
  same button (`runTour`'s `place()` finds it again).
* **Toasts.** No toast is over a card: the start draws its next card, or its last, only once the save's toast ("The
  Moths added", "Show added") has gone (`whenClear` waits for `.toast:not(.out)`, at most 2.5 s once nothing else is on
  screen), and a toast that comes while a forced card is up (the free days' toast, which follows the licence server's
  answer to a working role picked on a new device) waits until the card has gone (`util.js` `toast`): it shows before
  the first card, or over the step's form. A toast is its own width, up to the screen's less 16 px a side, so a short
  one stays on one line (Styles).
* **The words agree with the pages'.** A card never says "artist" over "+ New act": the role's words reach its pages
  ("Roles"): `+ New <actWord>`, `New / Add / Edit <actWord>`, `New / Edit <showWord>` (a session: `New studio
  session`), `<Kind> added`, `<Kind> · <day>`; the producer's empty Venues page says "Add a studio" and opens "Add
  studio"; the booking form's boxes are Artist, Band or Act, and Studio or Venue, as the third step's line says; "Add to
  your lists?" says "Just the artist", "Just the studio", "stays on the studio session as typed". `04-start` 20 checks
  each role's.
* **Where it is** is never stored: it is the first step whose list (`acts`, `venues`, `bookings`) is still empty, so a
  reload, a closed app or a cancelled form comes back at the step reached. Opened afresh there (a new page, no tap
  yet), the card's move through the section menu asks for no vibration (`haptic()`; `04-start` checks it on a new page
  with no evaluate before the card is up, since Playwright's evaluate and waits count as a tap). `tourbook-start`
  (`{ role, made }`, the ids of what the start's own forms saved; in memory only while storage refuses the write) says
  a start is under way; it goes as the booking is saved. Not in the database or in backups; Erase this device clears it.
* **The way out.** "I have a backup file or Google Drive…" on every card opens Backups; once data is brought in (any
  record whose id is not in `made`: a backup file, Google Drive's `adopt`, another tab), the start ends and the welcome
  tour runs from its first card. It is checked when a card is about to be drawn and on every store change while one is
  up. An empty backup brings nothing: the start carries on. Another role in use (a role change while a card is up, or a
  start under way for a role no longer in use) ends it the same way.
* **The end.** The booking saved, its page shows, then a shorter welcome tour (`remember`): the role's last card (`done`)
  over what the role does there next, then the welcome tour without its welcome card and without the stops of the
  sections the start went through (`welcomeSteps({ skip })`); Skip on every card. However it ends it marks the welcome
  tour seen and leaves the person on the calendar (`showCalendar()`). A reload during it shows the whole welcome tour
  instead.
* **Licences, on and off.** Off, nothing is asked or sent. On, the start calls nothing in `licence-*.js` but
  `canWrite()` and `onLicenceChange`: picking a working role on a fresh device asks the terms (before the pick, as
  always: Not now picks nothing) and starts its free days (`app.js` `noteUse`, as for any working role picked there, with
  their toast), so its forms store; the Audiophile's starts nothing, sends nothing and asks no terms. The start reads
  `canWrite()` before it begins, before each card, before each form, and on every licence change while a card is up;
  when it is false the start ends, on the calendar, and the welcome tour waits for the next opening. The free days over
  (or a licence that no longer works): the start is over for good (the key goes) and `then(false)` brings the licence's
  sheet at once ("Your 30 free days are over"). The terms refused this visit (Not now on "The terms have changed", while
  the free days still run: `termsDeclined()` with `licenceNow().canEdit`): read-only for this visit as anywhere else after
  Not now, with no sheet of its own (a refused change brings "Read-only for now", whose Read and agree lets it change
  things again); the key stays, so the next opening brings the step back, and asks the terms once the start is over. A
  working role whose free days are over cannot be picked at all (`mayPickRole` `'locked'`, "<Role> needs a licence");
  the Audiophile's start runs whatever the free days (its sections always write). The free days survive Erase this
  device, so a device with nothing in it can have them over: `04-start` 21 checks every case. A sheet that opens while a
  step's card is up (a terms sheet the desktop app asks once its bridge answers, or one a licence change brings) ends
  the card: it would be under it, out of reach. The card comes back once the sheet has closed (`04-start` 21g).
* **Another role's start**, or a role's words changed: its entry in `STARTS` (`placeKind`, `kind`; `act`, `place` and
  `booking`, each `title`, `text` and `note`, strings or functions of the act's and the place's names: `booking()`
  builds the booking's from its noun, who it is for and the boxes' words; `done`: `title`, `text`, strings or functions
  of the record, and `target`, its selectors best first). Its words must agree with its pages' (above), and `04-start`
  20's table and `tests/helpers.cjs` `START_WORDS` with them.

### The section menu (`js/deck.js`)

Three menus, one module: `buildRecord()`, `buildTape()`, `buildDigital()`; `paint()` fills whichever is drawn. Classes
every menu has, which specs and the app wait for: `#deck .dk-next`, `.dk-prev`, `.dk-list`, `.dk-swipe`, `.dk-name`,
`.dk-meta`; in the list sheet `.dk-sheet`, `.dk-sides`, `.dk-track[data-section]` (the current one `.on`,
`aria-current="true"`), `.dk-bonus`. `nav#deck` (the sticky bar that tucks away) holds the search box first
(`#navSearch`, the small 🔍 shown once the top bar has scrolled away), then the menu itself, `div.deck`: the heights below are the menu's, and `#deck` is that
much taller.

The digital player: `div.dk-player` (the bar: `button.dk-now.dk-swipe` with `span.dk-art`, "Now playing",
`strong.dk-name`, `span.dk-meta`; `div.dk-keys`; the line `span.dk-progress > i.dk-fill`) and under it
`div.dk-tabs[role=group]` of `button.dk-tab[data-section]` (the current one `.on` and `aria-current="page"`; a tab is
`span.dk-tab-ico` and `span.dk-tab-name[data-name]`; the open bonus track is the last tab, "★ Name", with
`aria-label="<name>, bonus track"`). Its list sheet is `div.dk-sheet.dk-queue`, one list numbered from 1 ("1 track"
for a menu of one).

* `.dk-meta` holds two spans: `.dk-meta-at` ("Track 2 of 12", or "Bonus track") and `.dk-meta-n` (" · 2 acts"). The
  count of acts says the role's word for one (`actWord()`, in `js/app.js`): 2 bands for a band and an audiophile, 2
  artists for a producer, 2 acts for the others; the record's line under Now playing says the same. The line is one
  line high: the count shows when it fits and is left out whole when it does not (on a touch phone under about 412 px
  wide it never fits). **A spec reads `.dk-meta`'s `textContent`, which is always complete.**
* The bar is at most 72 px tall at standard sizes from 345 px wide; narrower, or with larger text or buttons, the keys
  take a line of their own. With the row of tabs the whole menu is about 150 px against the record's 197; with
  extra-large text *and* buttons at about 412 to 430 px wide it is taller than the record (239 px against 208).
* The row of tabs scrolls inside itself and brings the current tab into view (28 px of its neighbour showing) on a
  section change, a fresh draw, a display-preference change and a change of width; a tab that takes the keyboard's
  focus is brought wholly into view too, never one that is tapped. ← → on a focused tab move the section and the
  focus with it. On every menu, an arrow key pressed on a control of the page where it has no meaning of its own (a
  Coming up card, a block) steps the section and puts the focus on the menu's current control: the player's tab, else the
  record or the cassette; never on the page's body.
* The line slides to its new place and nothing else moves; it follows the animation setting. With Contrast set to
  High the line is the text colour on a quiet track. The cover art and the current tab have a soft light of `--paper`
  behind the icon, and "Now playing" and the track line are a little stronger than `--muted` (4.28:1 on the deck in
  the light Stage theme).

### "Did you see them?" (`js/acts-ask.js`)

The sheet's body is `div.ac-ask`: a line of help, `div.list.ac-ask-list` with one `div.card.ac-ask-row[data-id]` per
show (newest first; `span.ac-ask-main`, then `span.ac-ask-answer` holding the row's buttons), and Done
(`#ac-ask-close`). Buttons: `#ac-ask-yes-<id>`, `#ac-ask-no-<id>`, `#ac-ask-edit-<id>`, `#ac-ask-change-<id>`. The
sheet remembers nothing: a row's state is `model.seenAnswer(b)` read from the store, and every answer is saved as it
is given. A row goes when its booking is deleted or stops being a live show with an act; with no row left the sheet
closes. On close the page (`#page`) takes the focus only when the focus is nowhere.

The Settings control (`askPref()`, under the role cards) is `div.pref.ac-ask-pref[role=group]` with `div.seg.wide` of
`#ac-ask-auto`, `#ac-ask-on`, `#ac-ask-off`, laid out by `css/acts.css` as a wrapping row (each button has a
`data-label`, so the row does not shift when the bold moves). Its note follows the role: a role that scores shows on
their own pages (`pages.bookings.score`) is told it can still score "from its own page or the act’s card" after Never
ask; anyone else, "from the act’s card", because their ★ Score row is there only while they are asked.

The "Log a time seen" form opens with a date and a score of 75 in it, so a single Enter saves it; a held Enter (the
press that opened it, still down) does not.

### Earlier names: "formerly …" (`js/model.js`, `js/pages/acts.js`)

An act that changed its name keeps the old ones (`act.formerNames`, read only through the model's helpers above).
Every record goes on using the current name, so lists and search stay in one piece; what is added is words.

* **On the act.** `span.ac-formerly` ("formerly The Night Owls", the latest earlier name) straight after
  `.ac-card-top` inside the card's head button, so it is part of the button's name, and `p.ac-formerly` straight
  after `h1.ac-title` on the act's page. The Overview lists them all in `section#ac-names` ("Earlier names",
  `ul.ac-names`, the latest first): `from <day> until <day>`, `until <day>` for the first dated one, `on <day>` for
  a name used for less than a day (renamed twice that day), `date not known` for a name with no day. Days are written
  by `toLocaleDateString` with the year.
* **Records from before a change.** Where a row names the act, `formerlyLine(b)` goes under the name: Coming up cards
  and the booking's header. A venue's rows have `span.vn-row-was`, a backline item's `span.bl-row-was`, a
  person's `span.pp-bk-was`, a song's studio sessions a `span.sg-block` and a row of "Did you see them?"
  `span.ac-formerly`, all after the name; a take log's card in the Studio log, and the link to its session on the
  log's own page, add the words after the session's name. Where there is no room the words are only spoken: a day
  square's `aria-label` has them after the booking's name (`Owl Parliament @ The Crown, formerly The Night Owls
  (Confirmed)`), and a grid block's or pill's hidden words
  start with them (`Formerly The Night Owls. Confirmed.`). In the act's own lists the name is not on each row, so a
  row says `as The Night Owls`: `span.ac-as` in the log of times seen (`model.formerlyOn(a, entry.date)`), and ` · as
  …` at the end of a date on the card, of a past show in "From a past show" and of a booking on the act's page. A
  booking is dated by its last day, a time seen by its date. Coming up can only show the line when a stored day is
  still to come (a clock set wrong, a file edited by hand): the form and the question both refuse a day after today.
* **The question.** `editAct`'s form asks once, as a changed name is saved: the sheet "New name?" (`div.ac-rename`:
  `.ac-rename-old`, `.ac-rename-now`, `input#ac-rename-since`, `p#ac-rename-err[role=alert]`, `#ac-rename-new`
  "It’s a new name", `#ac-rename-fix` "Just fixing the spelling"). It is asked only for an act that is already
  stored, whose stored name is not empty, when the names are not `sameName`. `form.js` closes a form before it
  calls `onSave`, so the act form listens for `submit` on the sheet's body in the capture phase and stops it there:
  the form stays open under the question with everything typed in it, and an answer calls `form.requestSubmit()`,
  which saves as any save does (the other fields with it). Closing the question without an answer saves nothing
  and puts the focus back in the form (on Save, or in the name box when Enter asked). The day starts on today,
  cannot be after it, and cannot be before the day the old name began (`model.nameSince`, from the form's rows as
  they stand); a day outside that is refused in words, with the focus on the date. "It’s a new name" adds
  `{ name: <old name>, until: <day> }`; a spelling fix adds nothing. The focus arrives on the date, never on an
  answer, so a held Enter answers nothing; an answer saves the form under it at once, so for a moment after it the
  second click of a double click is stopped before it reaches the page under both sheets; the dialog is described (`aria-describedby`) by a hidden sentence,
  `<old name> becomes <new name>.`, and the question.
* **The form's part.** `div.field.wide.ac-was[role=group]` straight after the Name field: `div.ac-was-row` per name
  (the latest first) with `input.ac-was-name`, `label.ac-was-until > input[type=date]` (`max` today, so the form's
  own validation refuses a later day; a stored day after today, from a backup made a time zone ahead or a clock set
  wrong, is its own `max` until it is changed, so it never stops a save of the rest of the form; it may be empty) and `button.ac-was-del`, then `#ac-was-add`. With no name
  there is only the button (the label and the hint are `hidden`). Every save stores `cleanFormer(rows, name)`,
  oldest first, and gives an act that never had the key no empty list.
* **Walkthroughs.** The act form's has an "Earlier names" step (`.ac-was`), and its Name step speaks of the question
  only in the Edit form; "New name?" has three steps of its own; the act's page gets an "Earlier names" step
  (`#ac-names`) only when the act has one, so an act that never changed its name keeps the tour it had.
* **Search.** Every search that finds things by an act's name matches its earlier names too: the search at the top
  of every page (`js/search.js`, below: every booking and time seen of the band, the band itself, its members, its
  songs, its setlists, its take logs and its invoices, by any name it has had), the acts list, People, Songs, the
  Studio log and the two song pickers (a setlist's + Songs, the metronome's song tempo); the booking form's band box lists an act
  by any name it has had, with `formerly The Night Owls` under its name when the earlier name is what matched.
* **Never outside Tourbook.** Documents, calendar files and spreadsheets call `actName` / `bookingTitle` / `a.name`,
  which are the current name; `44-formerly` checks each of them. A document made before the change keeps the
  words it was made with (an invoice's lines are stored text), as does a booking's own typed title.

### Main genres: the acts list in groups (`js/model.js`, `js/pages/acts.js`)

The genre is still typed as it always was ("Indie rock"); the model works out the main genre (`mainGenreOf`, above),
and the acts list folds the acts under it. Everything lives in one block of `pages/acts.js` ("main genres").

* **When.** Only when the acts span two or more main genres (Unique counts; an act with no genre has none). Otherwise
  the list is as it always was, cards straight under the search box, and none of the hooks below are drawn.
* **The groups.** `div.list.ac-list.ac-groups` holds a `section.ac-group[data-group=<id>]` per main genre that has an
  act (`data-group="none"` for No genre yet; `.open` while open), in `MAIN_GENRES` order (A to Z, then Unique), then
  No genre yet. Each starts with `h2.ac-group-h > button.ac-group-head#ac-grp-<id>` (`#ac-grp-none`), a real
  disclosure button: `aria-expanded`, `aria-controls="ac-grp-<id>-list"`, the label in `span.ac-group-name`, the count
  in `span.ac-group-n` and the chevron (`span.ac-chev`, turned while open), both hidden from a screen reader, which
  reads the button's `aria-label` instead: "Rock, 3 bands", in the role's word for an act (`actWord()`; read from the
  spans, a browser would say "Rock , 3 bands"). Under it,
  `div.list.ac-group-list#ac-grp-<id>-list[role=group]` labelled by the heading holds the group's cards in the role's
  own order (A to Z, latest score, last seen), and is empty and `hidden` while folded.
* **Folding.** Every group is folded at first; a tap, Enter or Space on a heading opens or folds it, and the page is
  drawn again with the focus on the heading (it has an id, so the focus also comes back to it after any other
  redraw). The groups opened are kept in memory for the visit (`S.groups`): another section and back keeps them; a
  reload folds them all. `openSeen` / `openActCard` (the search, an act opened from anywhere) open the act's group
  as well as its card.
* **The page's own search** (the box shows from six acts) opens every group with a match and leaves out the groups
  without one; the counts are the matches. A group folded during a search (`S.shut`) opens again when the words
  change; clearing the search puts the folds back as they were before it. Its words (`actSearchText`) include the main
  genre's label, and so does the search at the top of every page, whose band row then says why ("Main genre: Rock").
* **The form.** `editAct` has "Main genre" (`select[data-key=mainGenre]`) straight under Genre: "Automatic (Rock)"
  first (`''`; "Automatic (Unique)", "Automatic (no genre yet)"), its words following the genre box as it is typed,
  then the sixteen and Unique. Its hint names the section in the role's words ("The heading it’s listed under in
  Roster."). A save stores the pick as `mainGenre`, or takes the key off for Automatic (`withMainGenre`).
* **What it is not.** The card and the act's page show the genre as typed and not the main genre (the heading says it
  on the list; the form says it when editing). Nothing printed or sent changes: the press kit keeps the genre typed.
* **Walkthroughs.** On a list in groups the cards' step opens a group first when none is open (the first with dates
  coming up, else the first), and is followed by "Main genres" (`.ac-group-head`): A to Z, worked out from the genre,
  Unique, No genre yet, tap to fold, ✎ Edit to set it by hand, in the role's words. The Search step says the main
  genre is searched and that matches open their groups. The act form's walkthrough has a "Main genre" step after
  Earlier names.
* **Specs.** The sample's two acts are in two main genres (Indie rock is Rock, Alt R&B is R&B & soul), so the sample's
  acts list is in folded groups: a spec that reads cards on it opens a group first (`#ac-grp-rock`, `#ac-grp-rnb`),
  and one about the role's order across the whole list (`42-roles-acts`) files Sable under Rock by hand, so the list
  has one main genre and no groups.

### Sample work (`js/acts-sample.js`, `js/pages/acts.js`)

A producer or a manager shares their work for an act (a SoundCloud, Drive or Dropbox page of their mixes, a private
playlist) as a QR code from the act's card. Everything lives in `js/acts-sample.js`; `pages/acts.js` draws its parts into
the act form and the card, and its walkthroughs.

* **Who.** `sampleShown()`: the role's `pages.acts.sampleWork` is not `false` (above). A role without it sees no field,
  no code and no walkthrough step, and the stored link stays as it was.
* **The form.** `editAct` has "Sample work" (`input[data-key=sampleWork]`, `type: 'url'`) straight under Links, its hint
  (`small#ac-sample-hint`) in the role's words (this artist / act, the card in Artists / Roster / Acts). Under it
  `p#ac-sample-check` says what the code opens ("The QR code opens soundcloud.com.") or, `.warn`, that what is typed is
  no web address (said aloud when the box is left); the box is described by both. Anything stored that is not text
  shows as an empty box. The save (`sampleSave`) is described under Records above.
* **The card.** An open card (`#ac-pnl-<id>`, in a genre group or not) starts with `div.ac-sample[role=group]`, labelled
  by its `strong.ac-sample-h#ac-sample-h-<id>` "Sample work": `div.qr.ac-sample-qr[role=img]` (a small code, filled by
  `acts-docs.fillQr`, so a code made before is drawn at once as a fold or the card opens again), `span.ac-sample-host`
  (the host in words), and `#ac-sample-big-<id>` "⛶ Show big" and `#ac-sample-share-<id>` "📤 Share link" (each with
  `data-fk` and an `aria-label` that starts with its words: "Show big: the sample work’s QR code", "Share link to the
  sample work"). With no sample work link the code holds the act's first link (`parseLinks(a.links)[0]`, as the press
  kit's), and `span.ac-sample-say` says so ("No sample work link yet: this is the artist’s first link (Website). Add one
  in ✎ Edit."), as do the code's and the buttons' names, and a third button, `#ac-sample-add-<id>` "✎ Edit" (as below),
  is on the card (the times seen under it have ✎ pencils of their own, which edit a time seen). With no link at all:
  `div.ac-sample.ac-sample-none`, a line saying to add one in ✎ Edit and `#ac-sample-add-<id>` "✎ Edit", which opens
  the act form with the focus in the Sample work box; after a save the focus goes to the card's Show big. The lines
  (`.ac-sample-say`) are muted text mixed with the text colour, as the heading is: muted alone is under 4.5:1 on
  `--bg2` in the light schemes.
* **Show big** is `acts-docs.bigQr` (the press kit's ⛶ Show it big uses it too): the sheet "Sample work" with the act's
  name, `.ac-qr-full`, the link under it and how to scan it. **Share link**: `navigator.share({ title, url })` where there
  is one ("The Night Owls – sample work"; the act's name alone for its first link); else the link is copied, with a
  toast; where copying is refused, the sheet "Copy the link" holds it in `#ac-sample-copy`, selected.
* **Walkthroughs.** The list's "Sample work" step, after Dates coming up, points at `.ac-sample` (else a card's head);
  the act form's after Links; the big code's sheet has its own.
* **What it is not.** Nothing printed or sent (press kit, tech rider, day sheet, calendar file) carries the link, and the
  search reads neither it nor its host (`actSearchText` is unchanged). Writing nothing, Show big and Share link need no
  licence check of their own.

### Songs in folds: an act, then its albums (`js/model.js`, `js/pages/songs.js`)

The songs list folds its songs the way the acts list folds its acts under their main genres (above), and its folds
look and behave the same. Everything lives in one block of `pages/songs.js` ("folds").

* **When.** By act when the library's songs are of two or more acts (songs with no act, or whose act is gone, count as
  one more); inside every act's fold, by album once any song in the library has one (`model.albumOf`), so an act
  none of whose songs has an album holds a lone Singles & unreleased fold (the owner: "Songs with none go in a SINGLES
  & UNRELEASED fold, last in each band"); with no album anywhere, an act's fold lists its songs straight. With songs
  of one act (or of none), its album folds only, and with no album either the list is as it always was: the act's
  name over its cards (`section.sg-group > h3`), none of the hooks below. Whether there are folds, and each album's name, come from the whole library, never
  from the search's matches.
* **The folds.** `div.list.sg-folds` holds the top folds: `section.sg-fold.sg-fold-act[data-act=<actId|none>]` per act,
  A to Z, then No act, or (one act) `section.sg-fold.sg-fold-album[data-act][data-album=<albumKey|none>]` per album, A to
  Z, then Singles & unreleased (`NO_ALBUM`; an album whose key is `none`, as "N.O.N.E", is `data-album=none_`, so
  the two never share an id); `.open` while open. Each starts with `h2.sg-fold-h > button.sg-fold-head`
  (an album inside an act: `h3`), a real disclosure button: `aria-expanded`, `aria-controls="<id>-list"`, the label in
  `span.sg-fold-name`, the count in `span.sg-fold-n` and the chevron (`span.sg-chev`, turned while open), both hidden
  from a screen reader, which reads the button's `aria-label` instead: "The Night Owls, 8 songs". Ids: `#sg-act-<actId>`
  (`#sg-act-none` for No act), `#sg-alb-<actId|none>-<albumKey|none>`. Under it, `div.list.sg-fold-list#<id>-list
  [role=group]` labelled by the heading holds the act's album folds or the songs (A to Z by title, as the list always
  had them), and is empty and `hidden` while folded. An album's name is the spelling most of the act's songs use (the
  first A to Z on a tie), so "Harbour Lights EP" and "harbour lights ep" are one fold. No act is "No " + the role's word
  for an act (`actWord()`: No artist, No band, No act); the counts are always "songs".
* **Folding.** Every fold is folded at first; a tap, Enter or Space on a heading opens or folds it, and the page is
  drawn again at once with the focus on the heading (it has an id, so the focus also comes back to it after any other
  redraw). An act folded and opened again keeps its albums as they were. The folds opened are kept in memory for the
  visit (`S.folds`, keys `<actKey>` and `<actKey>\n<albumKey>`): another section and back keeps them; a reload folds them
  all. A song saved through the form, and a song the search at the top opens (`showSongs('songs', songId)`), has its
  folds opened, so its card is on the list for the focus to come back to.
* **The page's own search** (`#sg-q`, from four songs) opens every fold with a match and leaves out the folds without
  one; the counts are the matches. A fold folded during a search (`S.shut`) opens again when the words change; clearing
  the search puts the folds back as they were. Its words (`songText`) include the album, and so does the search at the
  top of every page, whose song row then says why ("Album: Harbour Lights EP").
* **No act chips.** The folds take the place of the songs list's act chips; the Setlists view keeps its chips
  (`.sg-acts`), and a chip picked there hides no song. + Song starts with no act.
* **The form.** `editSong` has "Album or release" (`input[data-key=album]`) straight after Act, with a `datalist` of
  the albums already typed for the act picked, A to Z, which follows the Act box as it changes (`albumHelper`); its hint
  is in the role's words ("The artist’s albums typed so far are suggested. Leave it empty for a single or an unreleased
  song: it goes under Singles & unreleased."). It shows what is stored when that is text, else nothing, and a save
  stores the box with its spaces tidied (`''` when empty). The song's sheet shows it as a fact of its own row, "Album".
* **What it is not.** Nothing printed or sent changes: the press kit, the printed setlist (`stageDoc`), its text and
  the split sheet carry no album. The setlist editor's song picker keeps its groups by act.
* **Walkthroughs.** On a list in folds the songs walkthrough has a step on the folds (`.sg-fold-head`, "By act and
  album", "By artist", "By album"…, in the role's words) between Songs and setlists and Search; its first step says
  how the list is drawn, its Search step that the album is searched and that matches open their folds, and its song
  step drops the first fold open (and its first album) when none is, as a tap would. The song sheet's walkthrough says
  the album is the fold it sits in.
* **Specs.** The sample's songs are of two acts (The Night Owls, Sable) and have no albums, so the sample's songs list
  is in two act folds with the songs straight inside: a spec that reads cards on it opens a fold first
  (`#sg-act-s-owls`, `#sg-act-s-sablea`); while the page's own search has words in it, the folds with a match are open.

### Gear by band: Backline in folds (`js/model.js`, `js/pages/backline.js`)

Each item can be for one act and paid for by someone (`gear.actId`, `gear.paidBy`, above); for a producer, a manager
and Jack of Trades (`gearByBand()`) Backline folds the gear by act, so they see what each act's gear is worth and what
they put in. Everything lives in one block of `pages/backline.js` ("by band").

* **When.** Only for those roles, and only once an item is for an act still in Acts. Otherwise the Items view is as it
  always was, in categories, and none of the hooks below are drawn; every other role's Backline is as it was, but for
  the two boxes in the form and their two rows on the item's sheet.
* **The folds.** `div.bl-bands` holds a `section.bl-band[data-band=<act id>]` per act with an item (`data-band="none"`
  for the rest; `.open` while open), A to Z by the act's name, then the rest, under "Not for an act" in the role's word
  (`actWord()`: Not for an artist, Not for an act, Not for a band). Each starts with `h2.bl-band-h >
  button.bl-band-head#bl-band-<id>` (`#bl-band-none`), a real disclosure button: `aria-expanded`,
  `aria-controls="bl-band-<id>-list"`, the name in `span.bl-band-name`, the count of items (each item's quantity:
  the page's own "items") in `span.bl-band-n`, the chevron `span.bl-chev` and, where money is shown (`moneyShown()`),
  `span.bl-band-sum` with `span.bl-band-worth` ("Value $7,950") and `span.bl-band-mine` ("Your investment $4,300"):
  `model.gearWorth` and `model.gearInvested` of the fold's items. The spans are hidden from a screen reader, which reads
  the button's `aria-label` instead: "Sable, 4 items, total value $7,950, your investment $4,300" ("Sable, 4 items"
  without money). Under it, `div.bl-band-list#bl-band-<id>-list[role=group]` labelled by the heading holds the items as
  the page draws them otherwise (`div.bl-groups` of category sections and cards), and is empty and `hidden` while folded.
* **Folding.** Every fold is folded at first; a tap, Enter or Space on a heading opens or folds it, and the page is
  drawn again with the focus on the heading (it has an id, so the focus also comes back to it after any other redraw).
  The folds opened are kept in memory for the visit (`F.open`): another section and back keeps them; a reload folds
  them all. An item added or saved through the form opens its fold, so it is there to see; `gearCard(id)` (the search
  at the top of every page) opens the item's fold and draws the page before it presses the card.
* **The page's search and the owner chips** open every fold with a match and leave out the folds without one; the
  counts and figures are then the matches'. A fold folded meanwhile (`F.shut`) opens again when the words or the chip
  change; clearing them puts the folds back as they were. The page's stats, inventory and CSV are unchanged.
* **The form.** `editGear` has "For <act word>" (`select[data-key=actId]`: "Not for an artist", then the acts A to Z)
  and "Paid by" (`select[data-key=paidBy]`: Not known, You (the profile's name), The <act word>, then each person,
  band first) straight after Whose it is, in every role. Only a role with the folds is told about them in the hints,
  and only where money is shown about the investment. A save stores the picks, and leaves the keys off for none and
  not known (`withBand`).
* **The item's sheet** has For <act word> and Paid by rows in every role, as the form has the two boxes, each only when
  it is set (an item for no act, paid by not known, reads as it always did).
* **Walkthroughs.** For those roles the page's has a "By artist" step (in the role's word) just before "An item": on
  the folds it points at `.bl-band-head` (A to Z, Not for an act last, the count, and where money is shown the total
  value at value times how many and your investment, what you paid for yourself), and "An item" drops the first fold
  open when none is; before any item is for an act it points at `#bl-add` and says how to get the folds. Its "Whose
  is it?" and "Find something" steps say the folds with a match open. The item form's walkthrough has a "For an
  artist" step for every role (the investment only where it applies).
* **Search.** `gearText(g)` has every name of the item's act (its name now, then the earlier ones), so the page's own
  search and the search at the top of every page find an item by its act; the latter's row then says why ("For
  artist: Sable").
* **What it is not.** No earnings or return beside the figures: money in and out stays on the Money page. Stage packs,
  bookings, clashes, insurance and everything printed are unchanged.
* **Specs.** The sample's gear is for no act, so the sample's Backline is in categories for every role; `51-band-gear`
  ties items to the sample's acts and adds three.

### House rules, drawn (`js/venues-rules.js`, `js/pages/venues.js`)

* The chip: `span.vn-chip.vn-chip-<ok|some|strict>` with the visible words in `> [aria-hidden=true]` and the spoken
  ones in `> .sr-only` (the chip's whole `textContent` runs both together). On Coming up cards through
  `cardExtras`, on the venue's card, and at the head of the full rules (a Week square says the rules in its spoken
  name).
* The full rules: `div.vn-rules` (`.vn-rules-show` on a show's page, in a box of its own) with a head line and
  `dl.vn-rules-list` (Not allowed, Restricted, Allowed, Good to know, Other rules, and How strict when the colour was set by hand:
  `Strict, set by hand`). On the venue's sheet they sit in
  `section.vn-rules-sec`, where the head line's "House rules" is hidden under the section's own heading.
* The form's part: `div.vn-rules-edit`, a `fieldset.vn-rules-group` per group, one `div.vn-rule[data-rule]` per rule
  with `#vn-rule-<id>-yes` and `#vn-rule-<id>-no` (`aria-pressed`), or `select#vn-rule-<id>` for a pick-list. Each
  button holds a tick-box (`span.vn-rule-mark`) that is always there and is filled on press, so a press changes no
  size. Rows and the rules list change layout by their own box's width (container queries): on a phone a rule's name
  has a line of its own with its two buttons under it.
* The rules' words are sized in rem, so they follow the Text size setting (plain page text is a fixed 16 px).
* The form's walkthrough points at one rule (`.vn-rules-edit .vn-rule`), not the whole block, which is taller than a
  phone. The venue's sheet keeps the focus across its own redraw, and venue cards carry `data-fk="vn-<id>"`, so the
  focus comes back to the card when the sheet closes after an edit.
* Venue search reads the written rules through `rulesOf(v).note`, and the ticked ones in the words a person searches
  by: a permission as "no phones" and "phones not allowed", or "phones allowed"; a fact in its own words ("cash only",
  "no strobe lighting"); a pick with and without its rule's name ("age limit 21+", "21+"). What is typed must start a
  word there with no "no" or "not" before it, so "strobe" finds strobe lighting and never "no strobe lighting", and
  "phones allowed" never a venue where they are not. A venue's "Before" list marks a show answered No
  with "Didn’t go" (`span.vn-row-went`).
* A rule's last word and its ✗ (`Pro cameras ✗`) are drawn in `span.vn-chip-nb` (no wrap), so on a narrow card the ✗
  never starts a line of its own; so is the chip's icon with the first letter of the word after it (`📷 P`), so the icon
  is never alone on a line (no line breaks inside a word, and a long first word, the start of a note, can still wrap
  where it must). The chip's text is the same.
* Delete in a venue's form closes its sheet, and what opened it (the venue's card, a show's Details) goes with the
  venue: once the page is drawn again, a focus left nowhere goes to the page's `[data-view-head]` (a show's title) or
  to `#page`.

### More (`js/more-menu.js`, `css/more.css`)

A page's less-used tools sit in a small menu under one ghost button, **⋯ More**, beside the page's main button, so a page
head reads *title · More · main button*. `moreButton(items, { name, fk })` returns the button (or `null` when no item is
shown); `closeMore(focus)` closes whichever menu is open (the ☰ menu and the search call it through
`window.tourbookMore`). An item is `{ ico, label, sub, onclick, id, show }`: `label` is its bold name and the whole of
its accessible name (`aria-labelledby`), `sub` a muted one-line description (`aria-describedby`), `id` goes on the row
(for specs), and an item with `show: false` (or a falsy item) is left out. `name` is the button's `aria-label` and the
menu's ("More calendar tools"); `fk` is the button's `data-fk`, so a sheet opened by a tool gives the focus back to the
button drawn again after a redraw.

* The menu (`div.more-menu[role=menu]`, rows `button.more-item[role=menuitem]` at least 52 px tall) is a card under the
  button, right-aligned with it, above it when there is no room below, never off a narrow screen.
* Choosing a row closes the menu and puts the focus on More, then runs the tool. A tap elsewhere, More again, a real
  scroll (only if the page moved since it opened), a resize, Escape, Tab, a page change, a redraw (its button gone) and
  a sheet, a walkthrough or the ☰ menu opening close it.
* Enter or ↓ on More opens it on its first row; ↑ ↓ Home End move (wrapping); every key inside is the menu's, so ← →
  never turn the section menu under it.
* Where it is used: the Bookings calendar (`More calendar tools`: 📆 Export calendar), Backline on Items with at least one
  item (`More backline tools`: 🖨 Inventory, ⤓ CSV), People while anyone is shown (`More people tools`: ⤓ Save everyone
  as contacts, or Save these N / this one), and a booking's page beside ✎ Edit (`More show tools`, `More gig tools`,
  `More session tools`, `More rehearsal tools`, `More booking tools`; fk `bk-page-more`: ⧉ Duplicate, 📆 Add to
  calendar, Google Maps, Apple Maps, a saved map link, 🎭 Open the act, 📍 Venue details, 🗑 Delete…, in order by name; "The booking
  page" below). Walkthrough steps for these tools say "Under More" and light the button.
* Specs: `moreTool(page, name, scope = '#page')` (`tests/helpers.cjs`) scrolls More into view, waits 300 ms, opens it
  and clicks the row with that name; `moreNames(page, scope)` lists the rows' names. `94-more-menu` checks the rest.
* Inside busy booking boxes (each its own `fk`; the rows keep the ids the buttons had, so a spec can still find them):
  * Day sheet (`More day sheet tools`, `ds-more`): 📋 Open sheet, ✉ Email and 🖨 Print stay; More: 📤 Share link
    (`#ds-share`), ☑ What goes on it (`#ds-parts`). The "Never on it" line stays under the buttons.
  * Quote & invoice (`More quote tools` / `More invoice tools`, `mn-more-<kind>`): ✏️ Edit, the next step (✓ Mark as
    sent, ✓ Accepted, 💳 Record a payment…), 🖨 Print and ✉ Email the client stay; More: 👁 Preview, 📋 Copy text,
    🔗 Client link, 💾 Save as web page (`#mn-preview-<kind>`, `#mn-copy-…`, `#mn-link-…`, `#mn-web-…`). With no quote
    or invoice the closed box says "No quote yet" (`model.quoteInvoiceState(b, paid)`: "No quote yet", "Quote sent",
    "Invoice #N unpaid", "Paid"); with one, its figures as before.
  * Settlement (`More settlement tools`, `sh-st-more`): ✓ Mark settled, or Reopen once settled, stays; More: 🖨 Print,
    ⬇ Save, 📋 Copy text, ⚖ Equal shares again (only while a share is not 1).
  * Guest list (`More guest list tools`, `sh-g-more`): + Add and 🚪 Door stay; More: 🖨 Print door list, 📋 Copy as text,
    ☐ Untick everyone (only while someone is ticked in).
  * Running order (`More running order tools`, `sh-ro-more`): ✎ Edit and ⚡ Build stay; More: ＋ Add slots (the editor
    opens on a new empty slot at the end, the cursor in it), 📋 Copy text. Its editor's footer is only Cancel and ✓ Done.
  * Deal (`More deal tools`, `sh-deal-more`): the deal's form has only Cancel and ✓ Done; 🗑 Remove the deal (with a
    confirm) is under the box's More.
* In page heads (in `.more-head` with the head's main button):
  * Money (`More money tools`, `mn-more`), after the year: ⬇ Invoices YYYY (CSV) and ⬇ Shows and settlements YYYY (CSV)
    (`#mn-csv-invoices`, `#mn-csv-shows`); there is no "For the accountant" box.
  * A take log in the Studio log (`More take log tools`, `sd-more`): ⬆ Export (`#sd-export`) and ⚙ Log details
    (`#sd-edit`).
  * An act's page (`More act tools`, in the role's word, `ac-more`), before ✎ Edit: ✉ Email the band (two or more
    members with an email; it opens the email app as a link would), ⛶ Show QR big (when the act has a code) and
    🗑 Delete this act, always last.
  * My card (`More card tools`, `cd-more`), beside the title: ↗ Share (where the device has a share sheet) and ⤓ Save
    .vcf; ⛶ Show big and ✎ Edit your details stay on the page.

### The top bar and the ☰ menu (`index.html`, `js/app.js`, `js/menu.js`, `css/menu.css`)

The top bar is TOURBOOK, then two round buttons: **🔍** (`button#searchBtn.search-btn`, named Search,
`aria-haspopup="dialog"`, `aria-keyshortcuts` "/ Control+K", or "/ Meta+K" on Apple devices) and **☰ Menu**
(`button#menuBtn.menu-btn`, `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls="menu"`; its word Menu shows from
561 px). Under 680 px the small words "booking deck" are hidden. `05-deck` and `46-search` check the bar from 320 to
720 px at every text and button size: TOURBOOK whole, both buttons at their full size.

☰ opens `div#menuBack.menu-back > div#menu.menu[role=dialog][aria-modal=true]`, a panel from the inline end,
min(340 px, 88vw) wide and full height, over the page (z-index 90: under sheets at 100 and walkthroughs at 150). Its
markup is in `index.html`; `js/menu.js` is fetched on the first tap and exports `openMenu()`, `closeMenu({ focus })`,
`isOpen()` and `setExtraRows(rows)`; `window.tourbookMenu` (`open`, `close`, `isOpen`) is the app's handle on it.

* **Head:** "Menu" (`h2#menuTitle`) and ✕ (`#menuClose`).
* **Status** (`#menuStatus.menu-status[data-state]`): a sentence from `js/backup.js` `backupStatus()` with a coloured dot
  (`ok` green, `warn` amber, `error` red, `off` grey): Kept on this device, No backup yet, Last backup 20 days ago,
  Google Drive needs you to sign in again, Google Drive isn’t synced… It is a button to the Backups sheet while something
  needs doing (`act`), a plain line otherwise, and is painted again while the menu is open as backups change.
* **Rows** (`button.menu-row`: `.menu-ico`, then `.menu-name` bold and `.menu-sub` muted), keeping the ids the top bar's
  buttons had, so `js/app.js`, `js/install.js`, `js/backup.js` and Settings → About wire them as before: `#helpBtn`
  Tutorial for this page, `#installBtn` Install Tourbook (hidden when it cannot install), `#displayBtn` Text size, theme
  & section menu, `#cloudBtn` Backups & Google Drive with `#cloudLabel` as its line (Synced, Saving…, Sign in, Not
  synced…, its ☁ coloured by `data-state`), `#menuSettings` Settings, and the rows other features add, all in
  alphabetical order. A version line
  (`#menuVersion`) is at the foot.
* **Rows other features add** (Send feedback, What's new): list them in `MENU_ROWS` in `js/app.js` as `{ id, ico, name,
  sub, run }`; `openMenu` hands them to `setExtraRows` each time, and they take their places by name among
  the rest (`[data-extra]`). `run()` is called after the menu has closed, like every row.
* **The dot on ☰** (`data-dot` amber or red, `.menu-dot`), painted by `js/backup.js` on every backup or data change:
  amber when Google Drive or the file copy needs the person, the last backup is 14 days old or more, or there has never
  been one in the 14 days since the first booking of the person's own; red (with a !) when a save failed. ☰'s name says
  why ("Menu: backups need you", "Menu: a backup couldn’t be saved", "Menu: no backup yet").
* **Behaviour.** The page behind is inert; ✕, Escape and a tap on the dim backdrop (on its whole tap) close it; ↑ ↓ Home
  End and Tab move through ✕, the status while it is a button and the rows, wrapping, and every arrow key is the menu's
  (the section menu behind never turns). A row closes the menu first (a capture listener) and the focus goes back to ☰,
  so a sheet the row opens gives it back there. Opening it closes an open More first. It never opens over a sheet, a
  walkthrough, the start or the role picker; a sheet or walkthrough that opens on its own while it is up closes it
  first (a `MutationObserver` on `body`; `js/tour.js` `runTour` closes it too), leaving the focus to what opened.
* The track list's button on the digital player is the bulleted-list glyph every section menu uses, never ☰; its words
  are "the list button" (`js/a11y.js` `menuWords()`, `js/tour.js`).
* Specs: `menuRow(page, id)` (`tests/helpers.cjs`) opens ☰ and clicks the row; `95-menu` checks the rest.

### The search (`js/search.js`, `js/search-dates.js`)

**🔍** in the top bar opens the search over the page, in every role, with the focus in its box and the last words
selected (typing starts a new search). Once the top bar has scrolled away, the section menu carries a small 🔍 of its own
(`button#navSearch.nav-search`, the first child of `nav#deck`, shown while `header.top` is out of view, an
`IntersectionObserver` in `js/app.js`; on a phone the deck moves over to make room for it). `/` (when not typing in a
field) and Ctrl+K (⌘K on Apple devices) open it too, unless a sheet, form, walkthrough or the ☰ menu is up (`#app` is
inert then, so the question at opening always wins). `initSearch()` (once, from `js/app.js`) wires the keys and the
role's words; `openSearch()` opens it (and closes an open More). Specs: `searchFor(page, q)` (`tests/helpers.cjs`) opens
it with 🔍 and types.

* **Opening.** The search is one of Tourbook's sheets (`util.sheet`, title "Search", `.sheet.srch-sheet`, its body
  `div.srch`) with its box, `input#srch-q`, at the top (`.srch-top`, sticky, with the tabs); with nothing typed it shows a
  line of help (`#srch-help`), dates included. Enter or ↓ in the box goes to the first result. Escape, ✕ and a tap on
  the dim backdrop close it, keep the words, and put the focus back on the 🔍 that opened it. A tap on a result closes it
  and the focus goes where the result opens. What was typed, the tab, the kind and the place picked on the bookings tab,
  how many results are drawn and how far the list was scrolled live in memory for the visit, so opening it again brings
  the last search back on the same tab and scroll. Nothing about a search is written to storage. A search typed over the
  last one (over the whole of its words selected, or with no word of one beginning a word of the other) starts the
  bookings tab again on Shows at every place; one narrowed or widened keeps them. The tab picked is kept whatever is typed.
* **What is found**, kind by kind, in the order of the tabs (`SEARCH_KINDS`): `gigs` (the bookings tab, below), `bands`,
  `venues`, `people`, `songs`, `setlists`, `gear`, `logs` (the Studio log) and `money` (quotes and invoices).
  `searchKinds()` is the one place that decides which the person may see, All included: Money only with `moneyShown()`,
  and a kind kept in a working section only while `mayOpen(section) === 'open'` (`SECTION_OF`: people → People, songs
  and setlists → Songs, gear → Backline, logs → Studio log, money → Money; the build spec [S-33]), so a free Audiophile
  without a licence finds none of them and a search never starts the free days. The open results redraw on the
  licence's `tourbook-licence` event, and a tap stops when `logiGo` resolves `false` (`openThere`). Each kind's words are those its own section's search reads, from the function
  the section exports (`actSearchText`, `venueText` and `venueMatches` with the house rules, `personText`, `gearText`,
  `songText` (with the song's album), `logWords`; `setlistWords` for setlists, which have no search of their own), so the two never disagree; a
  band is found by every name it has had, and so are its members, songs, setlists, take logs and invoices. Money is
  found by the document's number, its status as the booking's box says it (`statusPill`: Draft, Sent, Part paid, Paid,
  Overdue…, and "unpaid" for one sent and not paid), the client, the act, the booking and its amount, written either
  way (1234, 1234.00, $1,234.00). Songs and the Studio log live in files loaded with their sections: `searchReady()`
  fetches them the first time the box takes the focus (or a search runs) and draws again. The words are built once per
  change of the data (any store change drops them; the next search builds them). Every word typed, without the
  punctuation around it, must be found somewhere in a record's words (`fold`: no capitals, no accents). A venue also
  has words its house rules say, read as Venues' own search reads a rule (`venueMatches`): what was typed as one phrase,
  or the words its own words do not hold, with any "no", "not" or "allowed" typed, together in the order typed ("phones allowed",
  "church no phones"), so a word of one rule and a word of another never make a rule it does not have ("pro cameras
  allowed" does not find a venue that allows phones but not pro cameras).
* **Dates** (`js/search-dates.js` `readDate(words, today, order)`, pure: today and the order of a day and a month are
  given to it). It reads the first date in the words, in English, short or long: a day ("20 nov", "nov 20", "20th of
  november", "fri 20 nov", "20 nov 2025", "20/11" and "11/20" in the device's order (`dateOrder()`, from
  `Intl.DateTimeFormat`; the other order when the first is no date), "20/11/2025", "2026-11-20", "friday" (the coming
  one: today on a Friday), "next friday" (after today), "last friday", "today", "tonight", "tomorrow", "yesterday") or
  a span ("nov" and "november": the nearest one, this year's, next year's or last year's; "november 2025", "2026-11",
  "2025", "this week", "next week", "last week" (Monday to Sunday, as the calendar's weeks), "this month", "next
  month", "last month", "this year", "next year", "last year"). A day with no year is the nearest one ("20 jan" typed in
  November is next January's). The kinds with dates are found by it and by every other word:
  bookings by the days they cover, times seen, take logs by their day, quotes and invoices by the day issued (or the
  booking's, with none) and the day due; or, whatever their day, when the date's own words are words of their name (a
  booking's band by any name, its title, its client and its place; a time seen's band and place; a take log's title; a
  quote's or invoice's number and client: "April Wine", "Friday Night Lights", "The 1975", "The Saturday Club"). The
  other kinds leave a date out when other words were typed ("church 2025" finds The Church in Venues), and look for a
  date typed alone as words ("may" finds May Okafor in People, and the bookings in May). A day that is not in its month
  ("30 feb", "feb 30", "31 april 2025") is no date, and its words are only words. `p.srch-when` says how it was read:
  "On Friday, November 20, 2026", "In November 2026", "In 2025", "From Mon, Nov 9, 2026 to Sun, Nov 15, 2026"; it is
  left out when all that is dated on the tab was found by its name rather than by the date ("april wine").
* **The tabs.** `div.srch-tabs[role=tablist][aria-label="What was found"]` in `.srch-top`: All, then each kind that found
  something, `button.srch-tab[role=tab][data-tab][aria-selected][aria-controls=srch-panel]#srch-tab-<kind>` with its
  name (the role's name for the calendar: Bookings, Shows or Gigs; its word for an act: Acts, Artists or Bands; Venues,
  People, Songs, Setlists, Gear, Studio log, Money) and its count (`.srch-n`). Only the tab on show takes Tab; ← → Home
  End move along them and show each (round from the last to the first). The row scrolls sideways on a phone. The list is
  `div#srch-panel.srch-out[role=tabpanel]`, labelled by its tab. The results open on All; a tab that finds nothing for new
  words shows All, with "No venues found." before its line. As the list is drawn again (a key typed, the results back, a
  change to the data) the row keeps where it was scrolled to and the tab picked in sight.
* **All**: `p.srch-found` ("19 results"), then `ul.srch-list.srch-all` of the best eight matches of every kind, then
  `div.srch-seeall` with "See all in Bookings (12)" (`[data-see]`) for each kind that holds more than All shows (it
  shows that tab with the focus on its first result). Best first: a record whose name starts with what was typed, then
  one with a word of its name starting each word typed, then one whose name holds them (with a date read: every word
  typed, or the words left beside it, whichever ranks it higher, so "may" puts May Okafor first), then one on the date
  typed, then the rest; within each,
  bands, venues, people, songs, setlists and gear (by name), then bookings still to come (soonest first), then those that
  are over, take logs and money (newest first). A booking's "name" is its band (every name it has had), its title and
  its client, never its place.
* **A row** of any kind but the bookings tab's cards: `button.card.tap.srch-rec.srch-rec-<kind>[data-rec][data-id]`:
  on All a small word for its kind (`span.srch-kind`: Act, Venue, Person, Song, Setlist, Gear, Take log, Money; a booking
  its own kind, Show, Session, Rehearsal, Diary entry), `strong.srch-name`, what its kind adds (`span.srch-was`
  "formerly …" for a band or a booking from before a change, a venue's house-rules chip, a quote's or invoice's status
  pill), `span.srch-sub` (what it is: genre, members and times seen; the kind of place and its address; role,
  instrument and company; act, key and status; act, songs and length; make, model, where it is and owner; day, songs
  and session; client, booking and day) and `span.srch-why` when the words typed are not in what it prints ("Acts: The
  Night Owls", "Main genre: Rock", "Notes: …"). No money on any row but the Money tab's: `b.srch-amt`, the document's total. The act's
  colour runs down a row's edge where it has one.
* **The bookings tab** (item 8's search, as built): for each booking with a date, the act's names (`actNames(a)`) and
  genre, the client, the place (the saved venue's name and address, or the venue name and address typed on the
  booking), its title, the other acts on its bill (running-order slots that are not ours and not a marker such as Doors,
  with or without a length), its notes, and the notes and typed place of the act's time seen for it
  (`model.seenEntryFor`). For each time seen that belongs to no booking: the act's names and genre, the place (a saved
  venue, or the words typed: words that are exactly one saved venue's name count as that venue) and its notes.
* **A support act's time seen.** A time seen that is not on a show of its own act (no live show of that act covers
  its day) belongs to another act's live booking that covers its day, at its place (the same place key: the same
  venue, or the same words typed), and has the act on its bill: a slot that is one of `actNames(a)` by
  `model.sameName`, also with a note in brackets after it ("Chelsea Wolfe (support)"). With two, the one that plays
  first (`model.byPlay`); a cancelled booking takes none. It is then not a record of its own: the booking's record
  holds it (`guests`), and is found by its act's names, genre, typed place and notes as well.
* **What comes up on the bookings tab**: `p.srch-found` ("9 shows at 4 places"; "No sessions found. 4 shows at The
  Church" when the kind picked holds nothing and another does: the list moves to shows, else to the first kind in the
  role's order that has results), the kind row `div.srch-kinds[role=group]` of `.chip[data-kind][aria-pressed]` (named
  as the calendar's own kind row names them, `KIND_CHIP`: Shows, Sessions, Rehearsals, Other; left out when one kind
  was found; Other, the diary entries, has a chip too), the place chips `div.srch-places[role=group]`
  (`#srch-place-all`, then `.chip[data-place]`, busiest first, at most 24, then `.srch-more-places`; a second tap on the
  pressed one undoes it; left out when everything found is at one place) and `ul.srch-list[aria-label=Results]`, one
  `li` per card, newest first, with `li.srch-today` between what is still ahead (a booking until its last day is over,
  and in the small hours last night's show still to play, `model.tonightShows`, which its card calls "Tonight" as Coming
  up does; All ranks it with what is to come too) and what is over, left out when everything is on one side. The first 30 cards are drawn (on every other tab too);
  `#srch-more` adds 30. Before anything is typed: `p.srch-help`; nothing found: `p.srch-none` and no tabs. A pressed chip
  has a tick (`.srch-tick`) as well as its colour. The count ("9 results", "No results"; on All every kind's, on a tab
  its own) is announced half a second after the typing stops, when it has changed.
* **The cards.** A booking is the calendar's own card (`bookingCard(b)`, with `data-rec="gigs"`), so its status, the
  overlap note, the house-rules chip, "Didn’t go", "formerly …" (`formerlyLine(b)`, item 7) and anything added to Coming
  up's card read as they do there. The search adds the year under the date when it is not this year (`.srch-year`), the
  band when a title of the booking's own hides it (`.srch-who`, "Band: The Night Owls", in the role's word; left out
  when the card's own line already names the band, as it does for a booking from before the band changed its name:
  "Owl Parliament, formerly The Night Owls"), the score of the act's time seen for it (`.srch-score`, "★ Scored
  92/100"), the score of each support act's time seen that belongs to it (`.srch-score.srch-guest`, by name: "★ Chelsea
  Wolfe 88/100", "★ Owl Parliament (formerly The Night Owls) 88/100" from before that act's change), and why it was
  found when its own words do not show it (`.srch-why`: "Also on the bill: …", then "Earlier name: …" for a word found
  only in a name the band had before or after that night (as few names as explain it), then "Notes: …"). A time seen
  with no booking is `button.bk-card.srch-seen[data-act][data-seen]`: the date, "Act @ place" (the name now), from
  before a change `span.bk-formerly` "formerly <the name that night>" (`model.formerlyOn`) as on a booking's card, "From
  the log" and the score. Money never shows: the card has none.
* **A tap opens the record where it lives**, as its section's own list opens it: a booking with `openBooking(id)`; a
  time seen with `openSeen(actId, seenId)` (its row is marked `.srch-hit` for a moment, and says "as …" from before a
  change); an act with `openActCard(id)` (the acts list, its card dropped open, the focus on it); a venue, a person, a
  song, a setlist or a piece of gear by going to its section and pressing its card there (`#vn-<id>`, `#pp-open-<id>`,
  `[data-fk="pg-song-<id>"]` after `showSongs('songs', id)` (which opens the song's folds), `[data-fk="pg-sl-<id>"]` after `showSongs('setlists')`,
  `#bl-item-<id>`), so its sheet opens over the list and gives the focus back to the card when it closes (when the
  section's own filters hide the card, the sheet opens all the same: `openVenue`, `openPerson`, `openSong`,
  `openSetlist`, `openGear`); a take log with `openLog(id)` (the focus on + Take); a quote or an invoice with
  `openBooking(id, { box: 'money' })`.
* **Keyboard.** Tab goes from the box to the tab on show, then through the kind row and the place chips to the results;
  ↓ or Enter in the box goes to the first result, ↓ ↑ walk the results and ↑ from the first goes back to the box. A
  redraw after a change to the data keeps the focus on the same result, chip or tab (`focusKey`).
* **Words** follow the role: an act, a band or an artist (`actWord()`), the role's names for Bookings and Acts, and
  "gigs" where the calendar is called Gigs, for the tab, the box and its help, which name the whole section. A kind of
  booking is called what the calendar calls it, in every role: the kind row, the lines about kinds ("4 shows at 2
  places", "No shows found."), a row's small word on All and the walkthrough say show, as the calendar's kind row,
  + New and "Did you see them?" do, also where the calendar and its tab are called Gigs. The placeholder names the first three kinds ("Search gigs, bands, venues…"),
  or two, or one, as the box has room for (each is tried as the box's value for a moment, since a search box keeps room
  for its clear button even when empty: never cut short, at any width or text size); the
  box's name says "… and more"; the line of help names every kind the person may see, dates included. The sheet's ?
  runs its own walkthrough (`sheetTutorial('Search', …)`: the box, the tabs, the date, what was found, the kinds, the
  places, the results). The welcome tour stops at the box just after the section menu (`setSearchStep`).
* **For checks**: `searchFor(q)` (what the bookings tab finds, `[{ type: 'b' | 's', id, kind, date, place, guests }]`,
  `guests` the ids of the support acts' times seen a booking holds, without drawing it), `searchAll(q)` (`{ kind: [ids]
  }` for every kind the person may see; a quote or an invoice is `'invoice:<bookingId>'`), both after `searchReady()`,
  and `searchStats()` (`{ builds, buildMs, findMs, drawMs, records }`). With 2,000 bookings, 200 bands, 500 people, 500
  songs and 300 pieces of gear the words take about 45 to 55 ms to build and a key press (search and draw) 15 to 35 ms
  on the test machine, All (which ranks every kind) about the same.

### Merch (`js/merch.js`, `js/pages/merch.js`, `js/blocks/merch.js`, `css/merch.css`)

The owner (27 Nov 2026, item 1): "All the roles except audiophile need a way to track inventory of merch and sales during
shows. Sales should subtract from the existing quantity in stock. If it's a producer or manager there should be separate
inventories per band they manage. Let users fill in the information themselves and give prices. Plus have preset lists of
items generally sold at shows." Answers: "Yes to the shirt sizes"; "Sales should just be the price of the item" (no cash
or card split, no discounts).

* **Who.** `merchOn()` (every role but the Audiophile), `merchByAct()` (a producer and a manager: one inventory per act,
  the act chips on the page; an item stores `actId`). Merch is a working section (not in `FREE_SECTIONS`): its writes go
  through the store's gate like any other work. An Audiophile who reaches the page by a link is told it is for the roles
  that sell at shows.
* **Data.** `db.merch` (items) and `db.merchlog` (an add-only ledger of stock-ins and sales, each entry a record of its
  own). Stock is never stored: `model.merchStock(item)` is the stock-ins less the sales, per size (`{ per, total }`;
  `''` for an item without sizes; below 0 when someone sold more than was counted). `model.merchSales({ bookingId,
  itemIds })` sums the sales (`{ qty, total, lines }`), each at the price it was made at. Because entries are never
  edited, Google Drive's merge (`store.mergeDb`) keeps every sale made on every device. Set stock writes a correcting
  stock-in (negative when the count is lower). Undo removes the last sale (`store.remove`, with a tombstone). Deleting an
  item removes its entries, each with a tombstone; deleting an act leaves its items in no act (`actId: ''`). Known
  limit: the ledger only grows, about 190 bytes a sale (some 5,000 sales a megabyte); nothing prunes it.
* **The page.** `page-head` with `+ Add` (`#mc-add`): the Add sheet ("Add merch") offers "Add your own" (`#mc-own`) and
  the presets usually sold at shows (`PRESETS`: T-shirt, Hoodie, Long-sleeve top (by size), Tote bag, Vinyl LP, CD,
  Cassette, Poster, Sticker, Badge or pin, Cap or beanie, Patch, Signed photo, Download card), each a form titled "Add
  <name>" with its name filled in; clothing is counted by size. The form asks the price and how many there are (per
  size). The act chips (`#mc-act-<id>`, `#mc-act-none` while an item is in no act) for a producer and a manager; the
  stats (in stock, sold, takings); Sell and Stock (`#mc-v-sell`, `#mc-v-stock`). Sell: a card per item with a button per
  size (`#mc-sell-<id>-<size|one>`), saying how many are left (low at 3 or fewer, none left marked), and the last sale
  with Undo (`#mc-undo`). Stock: the counts per size, `+ Stock` (`#mc-in-<id>`, "Add stock"), Set stock (`#mc-set-<id>`,
  "Set stock") and ✎ ("Edit merch item": Backline's gear form is "Edit item"; Delete there).
* **A show.** The Merch box (`js/blocks/merch.js`, ids `mcb-…`) sells the same way with the show's `bookingId`. `settle(b)`
  adds the show's sales to the counts by hand (`merch = merchHand + merchSold`), so the settlement, its sheet and the
  Money page agree; the settlement box says "Sold in the Merch box".
* **Backups and Drive** carry both lists as they carry every collection. The restore summary calls them "merch items" and
  "stock or sale record(s)" / "stock and sale records", and leaves them out of its words for the Audiophile
  (`countText`). Erase removes them. The sample has three items for the Night Owls with their stock and no sales.
* **Walkthrough**: the page's (Sell or Stock as drawn), the box's, and `sheetTutorial` for "Add merch", "Add your own",
  every "Add <preset>", "Edit merch item", "Add stock" and "Set stock".
* Checks in `52-merch` (both legs; read-only refuses a sale).

### My card (`js/pages/card.js`, `css/card.css`)

The person's contact card as a main page, in every role: the section `card`, which `menuSections` puts on every menu
(Jack of Trades has it as the seventh of thirteen tracks; a scout's menu is seven and an audiophile's six
tracks). No role renames it, and it is not searched (the search box shows on it, as on every page; `searchKinds()` has
no kind for it). The card is Settings' own: `vcard()`, `hasCard()`, `qrFor()`, `saveCard()` and `editProfile()` from
`pages/settings.js`, so My card, the .vcf in Settings and the QR code always agree.

* **The page.** `h1#cd-title[tabindex=-1]` "My card" in `.page-head`, then `div.cd-wrap`: `p.cd-lead` (who to show it
  to: `cardAudience()`), `div.card.cd-card` with the code, `div.qr.cd-qr[role=img]` (`aria-label` "QR code: the
  contact card of <name>"; its SVG in `.cd-qr-svg`, the last one drawn kept so a redraw shows it at once), and under it
  `div.cd-who`: `strong.cd-name` (the name, else the business), `span.cd-sub` (what you do · the business) and
  `ul.cd-lines[aria-label="On the card"]`, one `li` per way to reach the person as the vCard holds them (phone, email, a
  website only when it is a web address, based in, postal address), each `span.cd-ico[aria-hidden]`, a `span.sr-only`
  label ("Phone: ") and `span.cd-val` (an email or a web address breaks after a dot, an @ or a slash: `<wbr>`). Then
  `div.actions.cd-actions`: `#cd-big` "⛶ Show big" (`aria-haspopup=dialog`), `#cd-edit` "✎ Edit your details"; and `p.cd-note`
  (nothing is sent anywhere; the same card is in Settings → Your details). The words under the code are in rem, so
  they follow the Text size setting. The head (`.page-head`) has ⋯ More (`More card tools`) after the title: `#cd-share`
  "Share" (only where `navigator.share` exists) and `#cd-vcf` "Save .vcf".
* **No card yet** (`hasCard` false): `div.empty.cd-empty`, a sentence of what to add (a way to reach you, a name, or
  both) in the role's words, and `#cd-edit` as the primary button.
* **Share** hands the device's share sheet the .vcf file (`navigator.canShare({ files })`), else the card as text (the
  name, what you do and the business, then each line); closing the sheet says nothing, a share that fails says to save
  the file instead.
* **Show big**: `div.cd-big[role=dialog][aria-modal][aria-label="My card, big screen"]` on `body`, over everything (z-index
  330), plain white whatever the theme, `#app` inert and `body.cd-big-on` (no scroll) while it shows: `div.cd-big-code[role=img]`
  as large as fits (the width but 16 px each side, or the height but room for the words; on a phone on its side, the
  height, with the words beside it) and `div.cd-big-words` (the name, `p#cd-big-help` "Tap anywhere to close.",
  `button#cd-big-close`, which has the focus and keeps it from Tab and from anything that would take it: a `focusin`
  listener in the capture phase gives it back). A click anywhere, Escape, ✕ Close or Back closes
  it: opening it pushes `history.state` `{ tourbookBig: true }`, Back pops it, and any other close takes the entry away
  with `history.back()` (whose popstate is skipped). The screen is kept on with `tools-ui.js` `keepAwake()` (asked
  again when Tourbook comes back into sight) and let go with `letSleep()`; the focus goes back to `#cd-big`. Leaving the
  page closes it; a redraw of the page does not. A sheet that opens while it shows ("Did you see them?" at a return)
  is under it and cannot take the focus; Escape (its listener is in the capture phase) or Enter on ✕ Close closes Show
  big alone, `#app` stays inert, and the focus goes to that sheet; ✕ Close and `#cd-big` share `data-fk="cd-big"`, so
  the sheet gives the focus to Show big when it closes.
* **Settings → Your details** no longer draws the QR code: `div.se-contact` has `p.se-card-line` (where the card is, or
  what to add), `#se-card` "🪪 Open My card" (it opens My card at the top, with the focus on `#cd-title`) and `#se-vcf`.
* **Walkthrough**: My card (in the role's words), The code, What it holds, Show big, Under More (Share only where the
  device has a share sheet, and Save .vcf), Edit your details; with no card, My card and Edit your details. The welcome tour counts My card among the tracks (its menu
  words follow `menuSections`) and has `STOP_TEXT.card` for a role whose stops would reach it; the role picker's menu
  line leaves out My card and Settings, which every menu has.
* **With the licence** (item 9): My card is free in every role, the free Audiophile too; it is never gated.

### Settings' sections: closed again after 3 minutes away (`js/pages/settings.js`)

Settings is a list of twirl-downs (`details.twirl.se-sec#se-<id>[data-s=<id>]`, the title `summary#se-<id>-sum`), each saying
where it stands on its closed line. Which are open is kept in `tourbook-settings-open` (a JSON list of ids, removed when
none is open), so they stay open while the person comes and goes, but not for good (the owner, 15 Nov 2026: "Leaving
the settings page should close the settings twirl downs after a few minutes."):

* **Off screen.** Settings is on screen while it is the open section and Tourbook is in front. The moment it goes off
  screen is noted, in memory and, while a section is open, in `tourbook-settings-left` (milliseconds): another section
  (the page's cleanup, `logiPage()` no longer `settings`), `visibilitychange` to hidden, or `pagehide` (Tourbook closed or
  loaded again, or a page the browser keeps).
* **On screen again.** Settings' `render` (gone to, after a reload too; a redraw while it is on screen does not count),
  `visibilitychange` back to visible, or `pageshow` (persisted). `FOLD_AFTER_MS` (3 minutes) or more after the moment
  noted, every section is closed and the list removed: before they are drawn, or in place when the page is already
  drawn (Tourbook back in front), a focus inside one going to its title, and the view going to the title with the
  focus (else the first section closed), under the section menu, not to the end of the much shorter list. Sooner,
  they stay as they were. Either way the moment noted is let go. A first showing with no moment noted (a list kept by
  an earlier version, a crash) counts as long ago.
* **Back in front in the middle of something.** Tourbook back in front on Settings (`visibilitychange`, `pageshow`) with
  a sheet up (`.sheet-back`), or the focus in a box being typed in (an input that is not a button or a switch, a
  textarea, or editable text; not a select, whose choice is saved as it is made) inside an open section, counts as back sooner: nothing closes, and the moment
  noted is let go (`arrive(true)`, `midTask()`). The person had only gone to fetch something (an IBAN from the bank's
  app, a code from mail, Google's sign-in), not left Settings. Going to Settings (its `render`) is never in the middle
  of something, and leaving later notes the time as usual.
* **Nothing runs meanwhile.** While Settings stays on screen nothing closes, however long; no timer is set, the times are
  only compared as Settings shows (`arrive()`, `leave()`, `fold()`).
* **`openSettingsSection(id)`**, from any page: goes to Settings and opens `id`, under the section menu with the focus on
  its title; when the others close (3 minutes or more away), `id` stays open.
* **Erase this device** removes both keys, and the reload after it notes nothing.

`71-settings-folds` checks it with Playwright's clock: back within 3 minutes, after 3, through more than one section
(either side of 3 minutes, counted from leaving Settings), in the background on Settings (a focus inside), a page the
browser kept, a reload either side of 3 minutes, a list with no time, `openSettingsSection` either side of 3 minutes
(drawn open from its first draw), in the background mid-task (typing an IBAN, a sheet up), the view after closing in
place at 360 × 640 (with and without a focus inside), and Erase.

### Audiophile tickets (`js/tickets.js`, `js/ticket-view.js`, `js/blocks/tickets.js`, `css/tickets.css`)

The owner's list of 27 November, item 3: "Audiophiles can upload their ticket to the show they're seeing within the
booking", in backups and Google Drive too. Only the Audiophile has it (`tickets: true` in `js/roles.js`, read with
`ticketsShown()`); every other role, Jack of Trades included, never sees the box, not even under More boxes, and its
data (a ticket brought in by a backup) is left as it is.

* **The box** (`tickets`, order 5, shows only): "No ticket yet", "1 ticket", "2 tickets" while closed. Open: thumbnails
  (`button.tk-thumb`, a picture or a PDF tile, with the name; `data-fk` so the focus finds it after a redraw), a 🗑 on each
  (`.tk-del`, after a confirm), then **📷 Take a photo** (`#tk-photo-btn`: a hidden `input#tk-photo`, `accept="image/*"`,
  `capture="environment"`) and **🖼️ Add a file** (`#tk-file-btn`: `input#tk-file`, pictures and PDFs, several at once),
  and a line on where tickets are kept. A tap on a ticket opens the viewer (`openTicket(t)`): a sheet titled Ticket,
  filling the screen, the name under the title; a picture fitted to the screen (pinch-zoom on a phone, **Zoom in** /
  **Fit to screen**); a PDF has **Open the PDF** (the browser's own viewer, in a new tab: Tourbook's CSP shows no PDF
  inside the page) and **Save a copy**. Escape and ✕ close it and give the focus back to the ticket.
* **Storage.** The booking keeps `tickets: [{ id, name, type, size, at }]`; the file is in IndexedDB (`js/kv.js`, store
  `kv`) under `ticket:<id>` as `{ type, bytes (ArrayBuffer), at }`. A picture is made smaller (at most 1600 px on its
  long side, a JPEG of at most 450 KB, smaller still when it has to be; a see-through one on white); a PDF is kept as it
  is, up to 3 MB, and must start `%PDF-`. At most 6 on a gig, 30 and 15 MB in all (`LIMITS`); each refusal says why in a
  toast. A ticket's file goes when its ticket leaves the database, however it went (deleted, its gig deleted, a sync, a
  backup brought back, Erase): `js/tickets.js` watches the store; once a visit, a file no ticket lists and older than a
  minute is removed.
* **Deleting.** `deleteTicket(bookingId, id)` writes a tombstone (`db.deleted[id]`); deleting a gig (`store.remove`)
  tombstones each of its tickets. Google Drive's merge joins a gig's `tickets` entry by entry, as an act's times seen
  (`store.mergeDb`), so a ticket added on each of two devices stays and a deleted one stays deleted. **Duplicate**
  (`copyOf`) leaves `tickets` behind: a copy never shares a ticket, or its file, with the original.
* **Backup files** carry the files after the database's keys (and `freeDaysFrom`): `ticketFiles: { id: { type, data } }`
  (base64), only when there are any; `normalise` drops the key, so it never enters the database. Bringing a file back
  (Merge or Replace) puts back the files of the tickets then in the database; one no ticket lists is left out. A backup
  saved by hand or locked reads the files afresh; the copy kept in a file keeps the ones it has read (a Map by ticket id,
  the ids gone dropped), so an edit does not read every picture again (`ticketReads()` counts the reads, for 57). A daily
  copy in Google Drive carries only the list; the files come from the tickets' own files there.

### The thirty (`js/plus.js`, `js/files.js`, `css/plus.css`; `docs/layout.md`)

Thirty tools added together (owner, 22 December 2026), each in a file of its own and none a new section. `js/plus.js` lists the
ones that open from a page's ⋯ More (`plusItems(place, ctx)`, `plusSteps`, `withMore`, `dueLine`); `js/files.js` keeps pictures and
PDFs with a record (`db.files`, whose bytes travel as the tickets' do). `tests/specs/x00-calm.cjs` holds every page to
`docs/layout.md`. A block may carry `when(b)`: drawn only for the bookings it answers for.

<!-- 01 tours -->

**Tours** (`js/tours.js`; under More on Bookings). A tour is `{ id, name, actId, notes }` in `db.tours`, and a show joins with
`booking.tourId`; nothing else is stored, so its dates and sums always follow its shows. `openTours()` is the list (the next first,
past ones folded), `openTour(id)` one tour. `tourShows(id)` gives its shows first to last (undated last, cancelled ones included);
`tourTotals(tour)` gives `{ shows, days, off, from, to, agreed, open, openShows }` without the cancelled ones: `agreed` (confirmed,
advanced, done, settled) and `open` (holds and offers) are lists with one sum per currency. `tourLine(b)` is the line on a show's
header, drawn only on a tour and only for the roles that have Tours. Between two shows `between(a, b)` draws the days off and
`legLine(a, b)` (`js/legs.js`: a node, a string or null). Day sheets under the tour's More prints them as one document and marks
each as sent. `tests/specs/x01-tours.cjs`.

<!-- end 01 -->

<!-- 02 legs (drive time) -->

**Drive time between shows** (`js/legs.js`). An estimate from the two venues' saved map positions, with no network and nothing
stored: the straight line × 1.25, at 80 km/h. Always worded "about".

| Export | What it gives |
| --- | --- |
| `leg(a, b)` | `{ km, distance, unit, hours, rest, tight }`, or null without both positions. The unit is `db.billing.mileage.unit`, else miles by the person's country or currency, else km. `rest`: minutes left between a's end (`showEnd`) and b's load-in (or its first time) after the drive; null when a time is missing, and then never tight |
| `legLine(a, b, asked)` | The line in a tour: "≈ 190 mi · about 4 h", with "⚠ under 8 h rest" or "⚠ not enough time" when tight; under 5 km, or with a flight or train booked between them, nothing. Without a position, a button to the venue: only for a show still to come within 7 days of the one before it, and once per venue (`asked`, a Set per drawing) |
| `legWarning(b)` | `#bk-leg` on a coming show's header, only when tight against the act's agreed (not held or offered) show before or after it: one line, the worse of the two. Never for a scout or an Audiophile |

`tight`: under 8 hours' rest on back-to-back days, or a drive that does not fit on one day. `tests/specs/x02-legs.cjs`.

<!-- end 02 -->

<!-- 03 travel & hotels -->

#### Travel & hotels (`js/blocks/travel.js`)

A box on every booking (`travel`, order 18, The day): `booking.travel` and `booking.stay`, each row opening its form (five
fields in view, the rest under More details). The closed line gives the next journey and the number of hotels; the older
`booking.accommodation` text shows as a line. `travelOf(b)` and `staysOf(b)` read whatever is stored as text, in the order it
happens, and are what the day sheet uses. A copy (`copyOf`) leaves both behind.

The day sheet (`js/daysheet-doc.js`) has `travel` and `stays` **only when there are any**: the keys are absent otherwise, so
the fingerprint of a sheet sent before they existed is the same and it still reads as sent. References go on it only with
`travelRefs` ticked under What goes on it (off by default, offered only when there is one); the entries' notes never do,
because they may name a price. `tests/specs/x03-travel.cjs`.

<!-- end 03 -->

<!-- 04 away -->

**Who's away** (`js/away.js`). `db.away` holds `{ id, personId, from, to, reason }`, both days counted in; `to` missing or before
`from` reads as one day, and a record with no such person or no real first day is left out everywhere. Deleting a person
drops theirs (`store.remove`). `openAway()` is the sheet under People's More: the answer in a sentence, **+ Time away**
(`#aw-add`), then the next five (`Show all (n)`), by person only when there are more than five and someone is there twice; past ones folded.

| Export | What it gives |
| --- | --- |
| `awayOn(personId, from, to)` | That person's times away touching those days, soonest first |
| `awayFor(booking)` | `[{ person, away }]` for its line-up; none when it is cancelled, undated or over |
| `awayText(booking, person)`, `awaySummary(booking)` | "Jonah is away 3–10 Jan"; the closed line-up's "Jonah is away" / "2 people are away" ('' for none) |
| `awayLine(person)` | `span.pp-away` for a card and a sheet: now or in the next 60 days, else null |
| `wireAway(form, booking, { members })` | The booking form's one line (`.aw-form`): the line-up, and the picked act's members when they would join it. It never stops a save |
| `fmtSpan(from, to)` | "3–10 Jan", as the browser's language writes it |

The reason is shown only in this sheet, never on a booking. Spec: `x04-away`.

<!-- end 04 -->

<!-- 05 holds -->

### Hold order (`js/holds.js`)

A show on hold can say which hold it is and when to decide by: `booking.hold { rank: 1|2|3, by: 'YYYY-MM-DD' }`, both
optional, the whole key absent when neither is said. Read it only through `holdOf(b)` (`{ rank: 0, by: '' }` for any other
kind or status, or hand-edited junk).

* **Set** in the Booking status sheet: `holdFields(id)` sits under Hold while a show is on hold, for roles with money
  (`holdsOrder`). Picking Hold on a show keeps the sheet open on them; every other choice closes it, as before. Each is
  saved as it is picked. `withStatus` (`js/pages/bookings.js`) removes the hold on every change of status, and a copy
  never carries it.
* **Shown** on the booking's header: the pill says `holdLabel(b)` ("2nd hold") and `holdLine(b)` adds "Decide by …".
  Lists and the calendar keep "Hold".
* **Due**: `holdsDue({ setStatus, showBooking })` is the calendar page's one line (`#bk-holds-due`), only when a decide-by date
  is within 7 days or past and the show's own day has not gone by. It opens "Holds to decide": Confirm, or Release… (asks, then
  Cancelled), through the page's `setStatus`, which returns false when the licence refused. `x05-holds` checks it all.

<!-- end 05 -->

<!-- 06 repeat -->
### Repeat bookings (`js/repeat.js`)

⋯ More › Repeat… on a booking with a date (`openRepeat(b)`). Alone, it opens the form (`formSheet`): the rule, how many or
until a day, the status (hold, offer or confirmed), and the dates as chips. In a group already, it says where the booking
stands ("2 of 7") and lists the next five (`seriesSheet`), with Add more dates (the same form, going on after the group's
last date) and Delete the later ones… (asks, with the count).

* `rulesFor(iso)`: `week`, `two`, `weekday` (the third Saturday; a fifth one is read as the month's last) and `date` (the
  31st: a short month's last day). `datesFor(start, rule, { count | until, after })`: each date is worked out from the start
  itself, never from the one before; `MAX_DATES` (52) at most.
* `bookedOn(b, date)`: live bookings on the days a copy would take, for the same act (or act name typed the same) or any of
  its people. Such a day is marked and starts unticked; the person may tick it. A cancelled booking does not count.
* The copies are `copyOf` (js/pages/bookings.js) with the status picked and one `repeatId`, pushed in one `store.update`,
  which also gives the first booking the `repeatId`. `copyOf` gives each copied cost an id of its own, as a receipt belongs to
  its cost's id: without that, deleting a copy would delete the original's receipts.
* Undo (a message of its own, `.rp-toast`: ten seconds, hidden while a sheet is up) and Delete the later ones… go through
  `store.remove`, one booking after another, so files, hours and tombstones are handled as for any delete.
* `seriesOf(b)`: the bookings sharing its `repeatId`, in day order. Editing one never changes the others.

Checked by `tests/specs/x06-repeat.cjs`.

<!-- end 06 -->

<!-- 07 contract -->

**Contracts** (`js/contract.js`). `openContract(booking)` is the sheet under Deal & fee's More, behind `gateWork`. One list of parts,
`agreement(b)`, makes the paper on screen, the printout, the saved page and `contractText(b)`; each fact missing from the show
leaves a line on it, and **Left blank** (`#ct-gaps`) opens the form that has it. Every amount is the model's (`dealBest` for the
full house); the deal's notes are private and never on it, and "not legal advice" is on screen only.
`booking.contract` is `{ terms: { cancelDays (1–365; 14 when blank), extra, law }, sentAt, signedAt }`. `contractState(b)` gives
`{ id: 'draft' | 'sent' | 'signed', at }`; `contractSigned(b)` adds "contract signed" to the closed deal box. Marking it signed ticks
`show-contract`, and taking that back unticks it; ticking the checklist by hand changes no contract. A copy of a booking has none.
Spec: `x07-contract`.

<!-- end 07 -->

<!-- 08 files on a booking -->
**Files on a booking (`js/blocks/attached.js`, `x08-attached`).** The `attached` block (every kind; hidden like the other working
boxes for the Scout and the Audiophile): "No files yet" or "2 files" while closed; open, `fileStrip('booking', b.id)`, or at
`FILE_LIMITS.perOwner` a line saying it is full. `openFile(f)` (every file, whatever it is kept with) passes `openTicket` an `about`
line (kind, size, day added) and `rename(name)`, which patches `db.files` and answers the stored name or null; a ticket's view gets
neither. Escape in the name's box leaves the name, not the file. A booking's delete sheet counts its files (`.bk-del-files`).
<!-- end 08 -->

<!-- 09 pitches -->
#### Pitches (`js/pitches.js`)

`openPitches()`: the venues asked for a show. Groups in order: **To chase** (an open pitch with `chaseOn` today or past:
`pitchDue` in `js/bookings-kit.js`, the one test of it), **Waiting** (sent, replied), **To send**, then **Booked** and **No**
folded with their counts. A row's one button is its next step (Sent, Chased, Replied, Booked); a tap on the row opens the
pitch, with its email draft (`pitchEmail`: a first ask, a reminder or an answer, by stage) and all five stages. Sent sets
`sentAt` and a `chaseOn` 10 days on, unless a later day was already chosen. Booked opens `newBooking` prefilled
(`venueName`, `client` and `contact` as typed, beside `venueId` and `actId`); only its `onSaved` marks the pitch booked and sets
`bookingId`. `venueName` and `actName` are kept beside the ids, so a deleted venue or act leaves the pitch readable. The
calendar shows one `dueLine` (`#bk-pitches`) for a role that has the tool, only while something is due. Spec `x09`.

<!-- end 09 -->

<!-- 10 calendar import -->

**Import a calendar** (`js/cal-import.js`, `openCalImport()`, Bookings → More, every role). An `.ics` file (up to 5 MB) is read
on the device. `parseIcs(text, today)` gives the events, or null when it is not a calendar file; `expandRule(rule, start, from,
to)` the days of a weekly or monthly rule, or null (daily, yearly, unknown parts: only the first date comes in, and the row says so).

* **Times.** A TZID time keeps the clock time of that place (the row names the zone when it is not this device's); a UTC one
  becomes this device's. A show's start before 18:00 is its load-in, else its doors (always the doors for a role without
  money); its end is the curfew from two hours on. A show in the small hours goes on the night before, as `js/ics.js` writes it.
* **A run** (52 rehearsals) is one row and one tick, twelve months from today at most; its bookings share a `repeatId`, and each
  `importUid` is `<uid>#<day>`. EXDATE and RECURRENCE-ID are followed.
* **Doubles.** Here already: the same `importUid`, Tourbook's own UID of a booking on this device, or the same day and title
  (`bookingTitle` or `summaryOf`). Those are folded and unticked, as past ones are.
* **Tourbook's own file** gives its kind, status, act and every time back, read from its description (`ownFacts`): a change to
  `descriptionOf` in `js/ics.js` changes it too. Any other event's description is **never** brought in: notes go on the day
  sheet, and a description can name a fee.
* Venues are matched by name, never created. One `store.update`, at most 500 bookings; Undo lasts ten seconds and goes at the
  next change of any kind. A free Audiophile (`workMark()`) adds only shows. Spec: `x10-cal-import`.

<!-- end 10 -->

<!-- 11 stage view -->
### 11. Stage view (`js/stage.js`)

`openStage(setlistId, { bookingId })` puts one item of a setlist on a black full screen (z-index 330, over an open sheet),
through `setlistPlan`, so numbers, keys and retunes agree with the editor. Open it with `stageView(id, opts)` from
`js/setlist.js`: it asks `gateWork` and fetches the code. The title takes the largest size that fits (`fit()`), so nothing
scrolls. Moving: the two halves, arrows, Space, Enter, Page Up / Down, Backspace, Home, End; a held key is one step.

- **The countdown** shows only for a show with a set length. It is the set timer's own: `bookingTimer.state(b)` and
  `.start(b, again)` in `js/tools-timer.js`, so Tools and the stage never disagree. A tap on a running one asks first.
- `tourbook-stage` `{ id, item, at }` (this device): reopened within 20 minutes, it carries on at the same song.
- **The click's place** (item 12): when `js/stage-click.js` exports `clickControl(getSong)`, the element it returns goes in
  the top row. `getSong()` is `{ id, title, bpm, key }`, `bpm` 0 when unknown, or null on a break. The element is sent
  `stage-song` after every change and `stage-close` as the view closes (stop there).

<!-- end 11 -->

<!-- 12 stage click -->
### 12. The setlist's click (`js/stage-click.js`)

`clickControl(getSong)` is Stage view's Click toggle. The sound is the metronome's own engine, `clickEngine({ how, stats, onbeat,
onpart })` in `js/tools-metronome.js`, at the volume last left in Tools. Off until tapped. Then: a new tempo starts clean, the same
tempo carries on without a gap, a song with no tempo (or outside 30 to 300 BPM) waits and picks up at the next one, and a break, the
view closing or the page hidden turns it off. A song has no time signature, so no beat is accented. With neither a tempo nor
the click on, there is no button.

- The flash is a thin frame round the screen, never the whole screen: a large area flashing over 3 times a second can cause a seizure.
- `tourbook-stage-click` `{ flash }` (this device): Flash only, the 🔊 / 🔇 beside Click while it plays. It turns the volume
  to 0 and leaves the clock alone, so the beat never shifts. A browser with no sound gets the flash by the computer's clock.
- `tourbookAudioState().stageClick` is `{ on, flash, bpm, running, clicks, beats }`. Spec `x12`.

<!-- end 12 -->

<!-- 13 load-out -->

**Load-out** (`js/loadout.js`). `booking.loadout` holds `{ out: { gearId: true }, back: { gearId: true } }`: `out` is ticked at load
in, `back` at load out; only `true` counts, ids no longer on the booking are ignored, and with no tick left the field goes.
`openLoadout(booking)` is the sheet under a booking's More (only with gear on it): the count left, **Load in | Load out**, a big tick
per item by category with its count (`usedQty`), and **All loaded** (`#lo-all`), which asks first. It opens on Load out once the
show is over, its day has gone, everything is loaded in, or load out has begun. A count is of rows, not pieces.

| Export | What it gives |
| --- | --- |
| `loadSide(booking, 'out' or 'back')` | `{ list, left, done, skipped }`: load out lists what was ticked in (everything when nothing was); `skipped` is the rest |
| `loadoutLine(booking)` | "2 items not ticked back in" under the page's head, above the booking's card (`#bk-loadout-due`), the day after the last day only, when something was ticked and something is left; else null |

Duplicate and Repeat never copy it. Spec: `x13-loadout`.

<!-- end 13 -->

<!-- 14 door mode -->

**Door mode** (`js/door.js`). `openDoor(bookingId)`, behind `gateWork`: a full-height sheet from the Guest list box's 🚪 Door
(`#sh-g-door`; to make room, a guest's ✕ went into ✎'s sheet). The search (`#dr-find`, accents ignored, notes too), "12 in · 30 to
come" in heads (`.dr-count`), then one button per guest (`.dr-tick`): a tap ticks them in, a tap again undoes. No booking notes, no money.

* `guest.inPlus` is how many plus-ones came, only while `in`: absent means all of them (so a tick in the box and an old backup
  read the same). Ticking in or out drops it (`tickGuest`). `cameOf(g)` reads it, and `guestCounts(b).in` counts with it.
* Who is in sinks under "In" at the next tick, a new search, or after 4 s; the tapped row stays put till then, and a tap within
  300 ms of the last one, or of the rows moving, is ignored. Rows are kept and only what changed is redrawn (300 names).
* `keepAwake()` while it is open. The sheet closes if its booking goes. Spec: `x14-door`.

<!-- end 14 -->

<!-- 15 show report -->
### Show report (`js/blocks/report.js`, `x15-report`)

* `booking.report` `{ attendance, rating: 1–5, good, fix, at }` (`at`: when it was first written, ms). A blank field is left out,
  and a report with nothing in it is `undefined`: read it with care, a backup may hold anything.
* The box shows only on a show that is over (`when(b)`: `model.showOver`, not cancelled, a hold or an offer) and only for a role that
  uses it: a Scout and an Audiophile do not have it under More boxes either.
* How many came is `report.attendance`, else the settlement's `tickets`, shown but never copied, so it follows a recount.
* Each field saves when it is left (stars at once). What is typed is held in `DRAFT` through a redraw, and after a change the
  licence refused.
* `reportsAt(venueId)`: the written reports at a saved venue, newest show first. `lastTimeHere(venueId, { go, open })` is the
  venue sheet's section (the newest, older ones folded); `lastTimeLine(b)` the first line in the Advance checklist box of a show
  to come: the first line of what the newest report there says to fix, nothing when it says nothing.

<!-- end 15 -->

<!-- 16 costs & receipts -->
### Costs & receipts (`js/costs.js`, `js/blocks/budget.js`, `css/plus.css` 16)

* A cost is a row of `booking.budget` (`{ id, cat, desc, amount }`, unchanged); its receipts are files with `of: 'receipt'`
  and the row's id as `ownerId`. Deleting a cost removes them (`store.remove('files', id)`, a tombstone each); deleting the
  booking does too (`js/store.js`). A copied booking's costs get ids of their own (`copyOf`): anything else that copies a
  booking must do the same, or two bookings share receipts and deleting one takes the other's.
* `js/blocks/budget.js` exports `costLines(b)`, `costTotal(b)`, `editCost(bookingId, line, { bookings })` (`bookings`:
  `[[id, label]]` asks which booking), `receiptsOf(line)`, `costRow(b, line)` (the row with its 📎) and `redrawIn(box, draw)`
  (a sheet's box drawn again with its focus and scroll kept). The form's receipt is held until the row is saved.
* `openCosts({ year })` (Money → More): the year's total, by category, each booking folded, the filter "Without a receipt".
  `costsIn(year)` lists `{ b, c, night }`: the rows and the settlement's costs on the night (`night: true`: they have no id,
  so no receipts, and are left out of the filter). Costs are in your currency. Cancelled bookings count, and so do bookings
  to come, whose part of the total is said under it. The Money page's By act counts only bookings done, and none cancelled.
* Under its More: the spreadsheet, and Save receipts (one printed document; a PDF is named on it, not drawn).
* A sheet can have its own ⋯ More: the menu shows over the sheet its button is in (`js/more-menu.js`, `.more-over`).
* `tests/specs/x16-costs.cjs`.

<!-- end 16 -->

<!-- 17 mileage -->

**Mileage** (`js/mileage.js`, `openMileage()`, Money → ⋯ More). A trip is `db.trips` `{ id, date, from, to, distance, unit, back,
purpose, bookingId, actId, tourId, rate, about, currency, code, country }`: `distance` is one way in `unit` (`'mi'` or `'km'`),
`back` doubles it, and `actId` and `tourId` are copied from its booking when it is saved. Its rate and its currency (`mineFields()`,
as a document's) are its own, so a later change of either never rewrites it; only a trip with no rate takes the first one set.
`about: true` marks a suggested distance nobody has corrected. The settings are `db.billing.mileage { rate, unit, start, geo }`, the
start and its map location being where the person sets off from. A distance is suggested from the last corrected trip between the
same two places, either way round, else 1.25 × the straight line between two places with a map location; nothing is looked up on
the network (the rate form's map location is the `place` field of `js/form.js`, with its own Find from address). For Profit:
`tripsOf(bookingId)`, `tripValue(trip)` (0 with no rate), `tripCurrency(trip)` (a currency as `sums().add` takes it) and
`tripDistance(trip)`. Trips read in two units are converted for a total; two currencies are never added.

<!-- end 17 -->

<!-- 18 payouts -->
### Who's been paid (`js/payouts.js`, `css/plus.css` 18)

* `booking.settlement.paid` is `{ personId: { at: 'YYYY-MM-DD', how: 'cash'|'bank'|'app', amount } }`: `amount` is the share when it
  was ticked (`model.settle(b).payouts`, your currency). A share that changes later is never rewritten: the row says
  "$20 more to pay" or "$20 paid too much", and ticking again brings `amount` up (or down) to the share. Not paid removes it.
* `paidTick(b, payout, sym)` is the tick on a person's share in the Settlement box, from the show's day on (or once it has figures
  or is settled), only where something is due to them or was paid. It opens "Mark as paid", which starts from how the last one was paid.
* `paidLine(b)` ends the box's closed line: "2 of 4 paid" once settled, only while someone is owed ("still to pay" with one person).
* `owedTo(personId, { year })` is what someone is still to be paid from settled shows, cancelled ones left out (0 for no one).
  What was paid too much on one show is not taken off another. The Money page's Payouts per person shows it for the year on show.
* A settled show more than 60 days past with no tick at all counts as not known, so it says nothing in the closed box, `owedTo` or
  Money (`tracked`, the one place for the rule). Its rows still offer the tick; the first one brings the others back.
* `paidAllItem(b, sym)` is the settlement's More row "Everyone's been paid", once settled and while two or more are owed: how and
  the day once, each one still owed ticked with their share in one write.
* Deleting a person removes them from `paid` on every booking (`js/store.js` `remove`).
* `tests/specs/x18-paid.cjs`.

<!-- end 18 -->

<!-- 19 profit -->
### Profit by show (`js/profit.js`, `openProfit({ year })`, Money → ⋯ More)

Nothing is stored. A year's shows that are done or settled, as Money's "earned" counts them: kept = `bookingIncome` (the invoice,
else the deal) + `settle(b).merch` − `settle(b).costs` (the Costs box and the night's own, once each) − mileage (`tripsOf`), one sum
per currency. So:

* With no trips, the shows' part is the profit By act gives on Money; mileage is only here, and the sheet says so.
* A mileage rate covers fuel: the show's costs with the category Fuel are taken off its mileage (never below nothing, and only in
  your currency), and the show says so. The costs line always stays the settlement's.
* Shares and `settlement.paid` split the profit; they are never taken off. One line says how the settlement shares it and why its
  profit differs (it goes by the deal, not the invoice; it leaves out mileage).
* No cost and no mileage: "no costs entered", with no percentage. Shows still to come do not count; "Not counted" names played shows
  not marked done, and what cancelled ones cost (which Costs & receipts does count).
* Tours (only when one has a show done that year) add up those shows, "4 of 6 shows"; `tourTotals(t).agreed` has the ones to come too.
* Shows with money in another currency are listed after the others, since two currencies cannot be ranked.
* `tests/specs/x19-profit.cjs`.

<!-- end 19 -->

<!-- 20 merch report -->
### Merch report (`js/merch-report.js`, `openMerchReport()`, Merch → ⋯ More)

Nothing is stored or written. The inventory in view when it opens (`currentAct()` for a producer and a manager, else every item).

* **The period** (30 days, This year, All; it opens on the first with sales) goes by when each sale was recorded. The sums are
  `model.merchSales({ itemIds, since })`, so All is what the Merch page's stats say. `shows` in its result is the sales made at
  each show: the average per show is over shows with a sale; per head, over those with a count (`report.attendance`, else the
  settlement's tickets and comps).
* Merch counted by hand on a settlement takes nothing off the stock and has no item, so it is left out, and one line says how much.
* **To reorder** never changes with the period. An item (or a size) is listed when the last 30 days' sales would use up what is
  left within 30 days, or when `LOW` or fewer are left and it sold in the past year. The number is enough for 60 days: twice
  the last 30 days' sales, or a sixth of the year's if more, never under `2 × LOW`, less what is left. Low and not sold in a year is named in one line instead.
* `tests/specs/x20-merch-report.cjs`.


<!-- end 20 -->

<!-- 21 chords -->

**Chord transpose** (`js/chords.js`, inside a song sheet's Lyrics & chords fold: `chordFold(song, sub)`; a song with no chords
shows only its words). What is shown moves; `song.lyrics` and `song.key` change only with Save in this key (`patch`).

* `chordsIn(text)`, `transpose(text, semitones, { key })`, `moveKey(key, n)` (a stored key moved, one of `KEYS`), `keyName(key)`
  ("Am", "A♭"). Nothing to move gives back the same text, letter for letter.
* A chord counts on a line that holds nothing else (a label, bar lines, x2, N.C. and a note in round brackets aside) and in
  brackets in the words: `[Am7]`, `(Am7)`. A lone `[A]` is a section's name unless the song has other chords in square brackets;
  `(C)` counts only beside chords like `(Am7)`, or with more than two in round brackets. Tab is left alone.
* Spelling follows the key (with none, the key its chords fit best); a slash bass is spelt from its chord (D/F#, E/G#). Signs
  come out as the song is typed, `#` and `b` or `♯` and `♭`. Chords stay over their words: the next wide gap takes up the difference.
* The song's key is the key it sounds in: with a capo on n the chords shown are n semitones below it.
* `localStorage` `tourbook-chords` `{ songId: { k, c, from } }` (semitones up, capo, and the song's key and first chord then: a
  song since saved in another key starts from there). Not in the database, so not in backups; Erase clears it.
* `tests/specs/x21-chords.cjs`.

<!-- end 21 -->

<!-- 22 releases -->

#### Releases (`js/releases.js`)

`openReleases()`: jobs that are late or due within three days (**Do next**), then the releases to come, next first, then **Out
already**, folded. A record is `{ id, title, type, actId, date, songIds, tasks: [{ id, t, due, done }], notes }`. A new release
gets the jobs in `JOBS`, each dated back from its day and never before today; one already out gets none. A change of date moves
the jobs still open by as many days, never into the past. `releaseJobs(r)` and `releaseJobsDue()` are in `js/bookings-kit.js`: they
read whatever is stored, decide what is due in one place, and let Songs show its one `dueLine` (`#sg-releases`, for a role
that has the tool) without fetching this file. A release out for over 30 days stops asking. The sheet's More saves the jobs
still to come and the release days as all-day events (`daysIcs` in `js/ics.js`). Spec `x22`.

<!-- end 22 -->

<!-- 23 royalties -->
### Royalty checklist (`js/royalties.js`, `css/plus.css` 23)

* `song.reg` `{ pro, mlc, exchange, content }`: a key is `true` once the song is registered there (performing rights, mechanicals,
  sound recording, YouTube Content ID) and absent otherwise; any other key is kept. `REG` and `regCount(song)` (`js/pages/songs.js`)
  are the four and how many are ticked; only `true` counts. `song.regNote` is reserved and shown nowhere yet.
* `openRoyalties()` (Songs → More). Done means all four, splits that add up to 100% and an ISRC: the total, the list and the Done
  fold all count by it, so they always agree. Released songs come first; a tick never changes the order, only moves a finished
  song into Done (a tick off brings it back).
* The song sheet's facts gain Registered ("In 2 of 4") once anything is ticked. The bodies are named, never linked.
* `tests/specs/x23-royalties.cjs`.

<!-- end 23 -->

<!-- 24 mix notes -->

**Mix notes** (`js/mixnotes.js`; Notes on each row of the Deliverables box). `db.mixnotes` `{ id, bookingId, itemId, version, sec,
text, done }`: `sec: null` is about the whole mix. A note answers to its booking **and** its deliverable, because a copied booking
keeps its deliverables' ids. `openMixNotes(b, itemId)` opens the sheet (behind `gateWork`) on the newest version with notes; a new
version is only stored by its first note. `readTime('123')` is 1:23, for a phone's number pad (`parseDur` would say 2:03).
`toFix(bookingId, itemIds)` is the count on the row and the closed box; `dropMixNotes` goes with a deleted deliverable, a tombstone
each; `mixNotesText` is the text for the engineer. `tests/specs/x24-mixnotes.cjs`.

<!-- end 24 -->

<!-- 25 session recall -->

#### Session recall (`js/blocks/recall.js`)

A box on every studio session (`recall`, order 37, Music): `db.recalls { id, bookingId, songId, source, mic, pre, chain,
settings, notes }`, one record per source, read as text whatever is stored and shown in the order noted (`createdAt`). The
closed line counts them; past nine, the first eight and Show all. A row opens its form: source, mic, preamp, settings and
photos in view, the rest under More details (`foldFields`, `js/blocks/travel.js`). Photos are files with `of: 'recall'`: a new
source's are kept once it is saved, an existing one's as they are added. `store.remove` drops both with the session.

Under the box's More, each only when it applies: **Copy from another session** (sessions with the same act, or the same typed
client, the newest first; sources already here are skipped, photos are not copied, a song only when it is on this session too)
and **Print recall sheet** (columns nobody filled in are left out; the photos follow). `tests/specs/x25-recall.cjs`.

<!-- end 25 -->

<!-- 26 gear care -->

**Gear care** (`js/gear-care.js`). `db.care` holds `{ id, gearId, kind: 'strings' | 'service' | 'repair' | 'other', date, nextDue,
note, cost }`, with its own currency (`mineFields()`) once it has a cost. A *job* is an item and a kind (for `'other'`, its note
too): only a job's latest record says when it is due, so logging it again answers the date before it, and one left with no
`nextDue` ends it.

* `openGearCare({ gearId })`: Backline → ⋯ More (`js/plus.js`), or one item's care only, from the line on its sheet. Due now, due
  within 30 days, the last three, then what is due later, folded. Done opens the form with the item and the work filled in.
* `logCare({ gearId, kind, note })`, or a stored record to edit: the form. The gap planned the last time is filled in as the next
  date; a gap only found between the last two times is offered as a chip, never filled in. A gap picked moves with the day done.
* `careText(gearId)`: "Strings: 6 weeks ago · due 3 Feb" for the item's sheet, `''` with no care. `careLine()`: the page's
  `dueLine` while something is late or due within 7 days, else `null`.
* The item's sheet has a ⋯ More (`openGearNow` in `js/pages/backline.js`, a plain `moreButton` list): a tool for one item adds a row.
* Deleting an item deletes its care (`js/store.js` `remove`). The cost is shown only where money is (`moneyShown()`), and is not
  part of any total. `tests/specs/x26-gear-care.cjs`.

<!-- end 26 -->

<!-- 27 gear photos -->

**Gear photos** (`js/gear-photos.js`). An item's photos are `db.files` records with `of: 'gear'` (`js/files.js`), the oldest first.

* `photoFold(gearId)`: a function the item's sheet calls at each redraw for its closed **Photos (2)** fold (`fileStrip`, pictures
  only, drawn once it is opened); it stays open, and keeps the focus inside, across redraws.
* `cardPhoto(gearId)`: the first photo as a 48 px picture on the item's card, `null` with none. Read only when the card comes
  near the screen, made small once and kept for the visit; its box has its size from the start.
* `openTheftReport(gearId)`: the sheet's ⋯ More → **Theft report**: photos, make, model, serial, value, owner and three lines to
  fill in by hand, to print or save as a web page (the photos inside it, as `data:` addresses).
* Inventory → **With photos** (only once gear in view has any): `loadPhotos(items)`, then `inventoryPhotos(items, pics)` after the
  table, each item under its number. `printWithPhotos(doc, css)` prints once every picture can be drawn.
* Deleting an item deletes its photos (`js/store.js` `remove`). `tests/specs/x27-gear-photos.cjs`.

<!-- end 27 -->

<!-- 28 contacts import -->

**Import contacts** (`js/contacts-import.js`, People's ⋯ More, `openContactsImport()`). One sheet, a step at a time: choose a file
(or, where `navigator.contacts` exists, **Pick from my phone**), the columns only when a spreadsheet's can't be told, then
the list with ticks. The file is read in the page and nothing is requested from any server.

* `readFile(file)` gives `{ list }` (a vCard file) or `{ table }` (a spreadsheet), or rejects with a sentence to show
  (`kind: true`). UTF-8, UTF-16 and Windows-1252 are told apart from the bytes.
* `readVcf(text)`: vCard 2.1, 3 and 4; folded lines (2.1 keeps the space it folds at), quoted-printable with its character
  set, `item1.` prefixes. A mobile comes before the preferred number, then the rest; faxes, pagers, pictures and group cards
  are left out. Further numbers and addresses go into the notes. Tourbook's own cards give the instruments back.
* `readTable(csvRows(text))`: `{ map, rows, heads, sure }`. Google's, Outlook's and plain English headings are known by name (`HEAD`).
  `sure` is false with no column of names, or a phone found only by its look: then the person picks, from that first guess.
* `finder(people)(contact)`: who is here already, by email, then phone (`samePhone`: with or without the country's code), then
  name. They start folded and unticked; a tick fills in only what is blank (`gaps`). `joinTwins` makes one of a person
  who is in the file twice.
* New people start ticked, `MOST` (500) at once; the same file again brings the rest, as the first are here by then. The
  group for all starts at Industry contacts.
* `save` is one `store.update`; its Undo (`.rp-toast`, as Repeat's) is one more, with tombstones: it takes the new ones out,
  through `store.remove` for one already put on something, and empties what was filled in if it has not changed since.

Checked by `tests/specs/x28-contacts.cjs`.

<!-- end 28 -->

<!-- 29 year in gigs -->
### Your year in gigs (`js/year.js`, `openYear()`, Acts → ⋯ More: a scout, the Audiophile, Jack of Trades)

Nothing is stored: every figure comes from `act.seen` (`seenOf`, `ratingOf`, `seenWhere`), days that exist and have come. The row is on
More once a time is logged; reading it asks nothing of the licence.

* A gig is a day at a place, so several bands on one bill are one gig; a time without a place joins that day's gig. Venues are
  counted by name, whatever the capitals.
* Only years with a time seen are offered. It opens on the latest with three gigs or more. Under three (`ENOUGH`): a kind line, no picture.
* Top five: each band once, by its best score. With no scores that year, the bands by times seen. New bands: not seen in an earlier
  year; nothing is said in the first year logged, when all of them would be.
* `drawPicture` is a 1080 × 1350 canvas in the theme's own colours and the page's font; `saveFile` shares it (a touch device that shares
  files) or saves it. On it: bands, places, scores and days. The first name goes on only when ticked, and the tick is not remembered.
  Never put a note, an address or a last name on it.

<!-- end 29 -->

<!-- 30 wish list -->

#### Wish list (`js/wishes.js`)

`openWishes()` (Acts → More; scout, Audiophile, Jack of Trades, free with the Audiophile): the bands to see, newest wish first, each with
its next show on the calendar; those seen since are folded with the score. A wish is `act.wish = { at, note }` (`at` in ms, or a
date) and is read only through `model.wishOf(a)`: `{ at, day, note, seen }`, `seen` being the latest time seen on a later day, or
logged later that day. Taken off, the key is deleted. A band wished for again gets a new `at`.

* `setWish(actId, on, note?)`: the one write. True, or false when the licence refused it.
* `onWishList(a)` in `js/pages/acts.js`: still to see, in a role that has the tool (`plusItems`). It decides the ⭐ on a card, the
  row under an act's More, and “On your wish list!” when a new show of theirs, today or later, is added.
* A new name typed in + Band makes the act (`addActNamed`). Two acts of that name: the form waits for a pick.
* `tests/specs/x30-wishes.cjs`.

<!-- end 30 -->

### The next thirty (`js/plus.js`; `docs/layout.md`)

Thirty more tools (owner, 23 December 2026), built the same way as the thirty above: each in a file of its own, none a new section.
Their lines in `js/plus.js` are numbered 31 to 60. New lists: `docs` (when documents run out), `cases` (what is packed in what) and
`loans` (gear lent and borrowed). The rest is kept on the record it belongs to, and `store.remove` clears a deleted record from each.

<!-- b01 scrolling lyrics -->
### 01. Scrolling lyrics (`js/lyrics-scroll.js`)

`lyricsControl(getSong)` is Stage view's Lyrics button, beside Click and told the same way (`stage-song`, `stage-close`). It is
hidden for a song with no words. On, a panel (`.sl`) lies over the song's title and the two tap areas; the next song and
the arrows stay under it. It stays on from song to song: another item starts from the top by itself, and a song without words
shows its title as before. `getSong()` also gives `item` (the setlist row, so the same song twice starts again), `dur` and `note`.

- **The words** come from `shownRows(song)` in `js/chords.js`: the lines in the key and capo this device shows. A line of chords
  and the line under it are one row, so each chord stays over its word when the line wraps; `[Am]` in the words stays there.
- **The time**: `t` is seconds into the song at speed 1, and the scroll is `t / length` of the way, so the last line arrives as the
  song ends. The setlist's own length counts first, then the song's; with neither, 4 seconds a sung line (1 to 7 minutes), shown with ~.
- **`song.scroll`** is the speed, 0.3 to 3 (1 = as timed; anything else reads as 1), written by − and +. A hand on the words
  moves `t` with them.
- Reduced motion (`data-motion=off`) starts paused and moves a whole line at a time. Spec `y01`.

<!-- end b01 -->

<!-- b02 setlist filler -->

**Setlist filler (`js/set-fill.js`).** “Fill the time” under the setlist editor's ⋯ More (`js/setlist.js` `fillTime`, `#sl-fill`; left out
with no songs): `openSetFill(setlistId, { target, bookingId, onAdd })`.

* The length is the editor's Slot, else the set length of the show it was opened from or of the next show with this setlist.
* `repertoire(list)`: the act's songs and those on its other setlists, not in this set yet (a setlist with no act: every song).
* `pickMix(list, minutes, { booking, skip, seen, prev })`: song ids in playing order, never over the time by
  `model.setlistLength`. It looks at many random mixes and keeps the best: the time first, then changes of key and tempo.
* Not picked, but listed with the reason under **Other songs**: no length, still an idea or being written, asked not to be played
  (`booking.requests`), or not known (`song.ready` 0) by someone on the line-up, else in the act.
* Added at the end, or before the encore (an ENCORE break, or the last items marked encore). Nothing there is moved. It keeps nothing
  of its own.
* `tests/specs/y02-set-fill.cjs`.

<!-- end b02 -->

<!-- b03 setlist flow check -->

#### 03 Setlist flow check (`js/set-flow.js`)

The setlist editor's ⋯ More → **Check the flow**, once there are two songs. It reads and never writes, and keeps nothing.

* `flowFindings(list, { target, bookingId })` → `[{ kind, id, text }]`, `id` the setlist item to go to. Kinds: `over`, `under`
  (`fitNote`), `length`, `slow` (three or more under 90 BPM), `key` (three or more), `tempo` (50 BPM or more), `tuning`, `capo`.
* Only a library song straight after another is compared: a set break, the start of the encore, a free item (a drum solo) or a
  deleted song resets everything. A song with no BPM or key ends a run and is counted in “Not checked”.
* A song has no capo field: it is read from the item's note (“capo 2”), then from the tuning.
* The slot is the editor's. With none, and not opened from a booking, it is the next show's that uses the setlist, and says so.
* `tests/specs/y03-set-flow.cjs`.

<!-- end b03 -->

<!-- b04 last played here -->
**Last played here** (`js/last-played.js`). One quiet line in a show’s Setlist box (`lastPlayedLine`, called by `js/blocks/setlist.js`),
only when the act has played the same venue before with songs in its setlist: “Last here 3 May: 9 of these songs”. It stores nothing.
`lastPlayed(b)` answers `{ show, list }` or null: the latest past show before this one, not cancelled and not a hold or an offer (they
never happened, as `waitingShows` reads them), at the same venue record, or at the same name when either venue was only typed. The
setlist is read as it is now, so changes made to it since show. The sheet lists that set in order, ticks the songs in this show’s set
(by song, or by title when a song was deleted), and with no setlist yet copies it under new ids (`copyOfSet`) into a new setlist.

<!-- end b04 -->

<!-- b05 rehearsal planner -->
#### 05 Rehearsal planner (`js/rehearsal-plan.js`)

Bookings → ⋯ More → Rehearsal planner: `openRehearsalPlan(b?)`, on the next rehearsal or the one passed. The plan is
`booking.plan` `[{ id, songId, title, minutes, note }]`; `title` is kept only on a line with no song. Read it through
`planOf(b)`, which leaves out what cannot be read. A duplicated or repeated rehearsal keeps its plan.

* `planSummary(b)` (“6 songs · 2h 10m”) and `planList(b)`: the Songs box (`js/blocks/worksongs.js`) of a rehearsal, which
  is there only once it has a plan.
* Suggest: the set of the act's next show that has one, least ready first (`song.ready`, among the act's members), then up to
  three new songs (on no setlist, not released), then the songs everyone knows, as many as fit the time left (two hours when
  the rehearsal has no finish time). 20 minutes for a song under half ready or new, 10 for the others, one run through (at least 5) once everyone knows it.
* `tests/specs/y05-rehearsal-plan.cjs`.


<!-- end b05 -->

<!-- b06 song readiness -->

**Song readiness** (`js/readiness.js`; Songs → More). `song.ready` is `{ personId: 0|1|2 }`: not yet, nearly, knows it. Anything
else, or no key, is "not marked"; only the act's members now are counted, so a mark left by someone who has gone does no harm.
`openReadiness()` opens on the act of the next show (else the one with the most songs): how many songs everyone knows, the others
least ready first (by the marks added up), the ready ones folded. The Next show's set chip shows only while a coming show of the act
has songs in its setlist, and takes that setlist's songs, whoever's they are. A tapped song has the three choices for each member;
Next song follows the list as it was when tapped.

| Export | What it gives |
| --- | --- |
| `readyOf(song, act)` | `{ state, who }`. act: the act or its id, else the song's own. `state`: null when nobody is marked, else the lowest mark with no mark counting as 0 (2: everyone knows it). `who`: `[{ id, name, level }]`, those who don't know it yet, least ready first; `level` is null for someone not marked, 0 for someone marked Not yet |
| `knownBy(song)` | The song sheet's fact Known by: "Everyone", "2 of 4", or '' until a member is marked |

`tests/specs/y06-readiness.cjs`.

<!-- end b06 -->

<!-- b07 songbook -->
### Songbook (`js/songbook.js`, `css/plus.css` b07)

* `openSongbook({ setlistId, bookingId })` (Songs → More; the setlist editor's More passes both). With neither, it starts on the next
  booking's setlist, else the one changed last, else on songs picked by hand. Nothing is stored; the choices last until the page is loaded again.
* `bookOf({ list, songs, chords, bare })` → the entries in order (`{ n, title, kind, song, text, page }`), and `bookDoc(entries, …)` the document:
  contents, then a page each. `page` is 0 for a song left out and for a free item, which the contents still list. The contents go by
  the setlist's numbers, not page numbers, as a long song flows over. A song played twice in one key is printed once.
* Key: the setlist item's own `key` when it has one, else the key this device shows the song in (`viewOf` in `js/chords.js`, with its capo).
* A line of chords and the words under it are cut together, in small unbreakable pieces, so they stay lined up at any width.
* `js/chords.js` gives it `chordRows`, `viewOf` and `wordsOnly` (Chords off: chords and tab out, labels kept).
* `tests/specs/y07-songbook.cjs`.


<!-- end b07 -->

<!-- b08 song requests -->

**Song requests** (`js/requests.js`; under More in the Setlist box, on a show only, before or after it has a setlist).
`booking.requests` is `[{ id, title, songId, kind: 'must'|'dont'|'moment', moment, note }]`: `moment` is the moment's name, and a
moment may wait for its song. `openRequestsNow(id)` is the sheet (its way in, `requestsItem(b)`, goes through `gateWork`): a quick
add over three lists. A typed title is matched to the song of that title in Songs, whatever its capitals, accents and punctuation;
of two, to the one by the show's own act. It is matched again each time it is read, so a song added to Songs later, or deleted and
added again, is found. "In the set" is the same song or the same title. Add to set puts a matched song at the end of the setlist
and says when other bookings use that setlist too. A song is never both asked for and not to be played from the quick add.
`requestsCount(b)` gives the closed box its "3 requests"; `requestsWarning(b)` is the box's line, or null, when a do-not-play song
is in the set. Nothing of it goes on a day sheet. `tests/specs/y08-requests.cjs`.

<!-- end b08 -->

<!-- b09 personal call sheets -->

#### Personal call sheets (`js/call-sheets.js`)

A booking's ⋯ More → **Call sheets** (`openCallSheets(booking)`): each person's call, first in first. `booking.calls
{ personId: { at, place, note } }`, each part only when set (nothing set: no entry, and no `calls`); no time of their own means
the load-in, else the day's first time. A person's sheet is `daySheetData` with only what is for them left on it, drawn by the
day sheet's own `renderDaySheet` and `daySheetTextFrom` under its own heading. Off it: money, the booking's, journeys', hotels'
and rooms' notes, care details, and other people's calls. Their room comes from `booking.rooms`; another hotel for the same
night is then left out. References follow the day sheet's own choice. Share needs `navigator.share`; without it Copy text is
the main button. `tests/specs/y09-call-sheets.cjs`.

<!-- end b09 -->

<!-- b10 rooming list -->

**Rooming list** (`js/rooming.js`; Rooms on a hotel's row in the Travel & hotels box, `js/blocks/travel.js`). `booking.rooms` holds
`{ id, stayId, name, type: 'single' | 'twin' | 'double' | 'other', people: [personId], note }`; `stayId` is the hotel's id in
`booking.stay`, and deleting the hotel deletes its rooms.

* `openRooms(bookingId, stayId)`: who has no room yet, the rooms, and under More the list for the hotel as text or printed.
* `roomsLine(b, stayId)`: the row's words, "4 rooms · 1 person without", or "Rooms" while there are none.
* Everything goes by the night. Someone in another hotel of the booking has a bed that night; someone in two rooms on one night is
  warned. A hotel with no check-in shares its nights with no other. Hotels on other bookings are not looked at.
* The hotel's list carries names and room types only: never the note, the room's number, the reference or a price. A room of type
  "other" is called by its name (Family suite). `tests/specs/y10-rooming.cjs`.

<!-- end b10 -->

<!-- b11 care details -->
**11 Care details** (`js/care-details.js`). `person.care { diet, allergies, access, contactName, contactPhone, notes }`, all text,
read through `careOf(p)`. `js/pages/people.js` puts `careFields()` in its form (keys `care_*`, moved into one closed fold by
`foldCare`, taken off again by `readCare`) and `careLine(p)` on the person's sheet, only once something is noted. The Line-up
box's People part has a ⋯ More with Care details: `openCareDetails(bookingId)`, allergies first, then diets counted, emergency
contacts, and `cateringText(b, names)`, which names nobody unless `names`. It is health information: nothing but this file and the
whole-database backups may read `person.care`. Never add it to a day sheet, call sheet, contact card, share link, message, search
or CSV; `tests/specs/y11-care.cjs` fills it in and looks for it in each.

<!-- end b11 -->

<!-- b12 document expiry dates -->

**Documents** (`js/documents.js`). `db.docs` holds `{ id, personId, kind: 'passport' | 'visa' | 'permit' | 'licence' | 'other', name,
country, expires, notes }`, when a person's document runs out. Never its number: there is no box for one, and the form says so.

* `openDocuments()`: People → ⋯ More (`js/plus.js`). What has run out and what is next, then the list, expired first; renewing one
  is a tap and a new date. A record with no real date, or of a person no longer in People, is left out.
* `documentsLine()`: People's `dueLine` while something has run out or will within its warning time (6 calendar months for a
  passport, 60 days for the rest; the last day still counts as valid), for a role that has the tool, else `null`.
* A booking abroad is not checked against them: Tourbook cannot know which document it needs.
* Deleting a person deletes theirs (`js/store.js` `remove`). `tests/specs/y12-documents.cjs`.

<!-- end b12 -->

<!-- b13 stand-in list -->

**Stand-in list** (`js/stand-ins.js`, People → More; working roles). `openStandIns({ bookingId })`: who can cover, searched by what they
play (or a name) and by an act or a booking still to come. `bookingId` opens it for that booking, with what the one person away plays
already typed: the line-up's away warning has **Find a stand-in** (`js/blocks/lineup.js`, through `runPlus('px-standins', …)`), only
while someone on it is away.

* Kept on the person: `person.standin = { on, plays, songIds, note }`. Taken off the list is `on: false`, so their songs are there when
  they are put back. `+ Stand-in` with a new name also makes the person (Session players).
* The songs to know are the booking's setlist's (else its act's), each counted once; one deleted from Songs still counts.
* Free means not away (`awayOn`), on no other live booking (`personClash`) and not on this line-up. Free ones come first, then the most
  songs known, then the name.
* Adding someone ticks the songs Song readiness says they know (`song.ready[personId] === 2`), once.
* `tests/specs/y13-stand-ins.cjs`.

<!-- end b13 -->

<!-- b14 sunset time -->

#### Sunset time (`js/sun.js`)

A booking outdoors with a venue on the map has one quiet line under its times, until its day is over: “Sunset 19:38 · golden hour
from 18:54”. Nothing is stored but where it is: `venue.outdoor: true` (the venue form's tick) and `booking.outdoor: true | false`
(a show's or diary entry's form), which wins. Both are under the form's closed More details.

* `sunrise`, `sunset`, `goldenHour(date, lat, lon)`: a `Date` to the minute, or `null` when there is none that day. NOAA's equations,
  offline, within two minutes. The evening is the day's own, even where the sun sets after midnight. The golden hour starts at 6 degrees.
* `sunOf(booking)`: `{ set, golden, n }`, `{ stays: 'light' | 'dark' }`, or `null`. Times are on the device's clock; `yours: true` when the
  venue's reads differently (`sameClock`: boxes on the map for Europe, North America and Australia, then the country the address
  names, then the longitude), and the line then ends “(your time)”.
* The day sheet has `sun` only outdoors and only on the venue's clock (`sheetSun`), absent otherwise, so older fingerprints hold.
  `sigOf` counts being outdoors, not the times, which depend on the device's clock. `sunWords` (`js/daysheet-doc.js`) says it everywhere.
* `tests/specs/y14-sun.cjs`.

<!-- end b14 -->

<!-- b15 case list -->

**Case list** (`js/cases.js`). `db.cases` holds `{ id, name, gearIds, empty, notes }`: `empty` is the case's own weight in kg (`''`
while it is not known, 0 for one that weighs next to nothing). `gear.weight` is one item's weight in kg. A case holds every one of
an item that is owned (`qtyOf`), so four SM58s weigh four times; ones packed apart are two items in Backline.

* `openCases()`: Backline → ⋯ More. The answer ("6 cases · 84 kg · 2 over 23 kg"), the limit, the cases over it first and then by
  name, and gear in no case, folded. What is not weighed is always said ("so far"), and an item in two cases is named: it counts in each.
* `weightUnit()`: `'lb'` where people weigh in pounds, else `'kg'` (Britain drives in miles, `js/legs.js` `unit()`, but weighs in kg).
  Everything is stored in kg; `weightShown(kg)` and `weightTyped(value, was)` go to a form and back, and a weight left as it was
  keeps the stored figure exactly. The limits are what airlines say in each unit: 23 and 32 kg, 50 and 70 lb.
* The limit picked is this device's: `localStorage` `tourbook-case-limit` (`'light'`, `'heavy'` or `'none'`).
* `weightText(g)` and `casesText(id)`: the item's sheet, only when set. The gear form keeps Weight and Notes in a closed fold.
* ⋯ More → Print or copy: each case with contents, serials and weights. Values only when ticked, and only where money is shown
  (`moneyShown()`); an item in two cases counts once in the total value. `tests/specs/y15-cases.cjs`.

<!-- end b15 -->

<!-- b16 loan log -->

**Loan log** (`js/loans.js`, 46). `db.loans` holds `{ id, dir: 'out' | 'in', gearId, what, personId, who, qty, from, due, back, notes }`: gear lent
out or borrowed. `gearId` or a typed `what`; `personId` or a typed `who`; `qty` only matters for an item owned more than once. A loan
is open until `back` is a day. A borrowed item has no `gearId`: it is not the band's own.

* `openLoans()`: Backline → ⋯ More, or the On loan line on an item's sheet. Late first, then by the day due; Back stamps today and offers Undo.
* `loanText(gearId)`: "With Jo until 3 Jan" for the item's card and sheet, only while it is out, else `''`. `loanLine()`: the page's
  `dueLine` while a loan is late or due within 2 days, else `null`.
* `loanClash(b, g)`: why an item is short for a live booking still to come, counting how many are owned and lent. The day due counts as lent;
  a late loan, or one with no day, counts until it is back. `gearClashText` (`js/blocks/lineup.js`) says it with its other clashes.
* `tests/specs/y16-loans.cjs`.

<!-- end b16 -->

<!-- b17 tour budget -->
### Tour budget (`js/tour-budget.js`, a tour's own ⋯ More → Budget)

`tour.budget = { income, currency, code, country, lines: [{ id, cat, amount }] }` is the plan only, one line per category
(`BUDGET_CATS`, and "On the night" for the settlement's own costs); deleting the budget takes the field away. It is stamped with
your currency each time it is saved. `tourBudget(tour)` puts it against the tour's shows, or gives null without one:

* Costs are `figures(b)` of `js/profit.js` for every show on the tour, cancelled ones too (the money was spent): the Costs box by
  category, the night's costs, and mileage under Fuel, less the fuel already in that show's costs, so fuel counts once.
* Fees are `tourTotals(tour).agreed` (holds and offers are not counted, and the fold says how many). Merch is not in it.
* Only the budget's currency is compared. Fees and mileage in another are listed apart; a budget no longer in your currency shows
  its plan, says why nothing is compared, and is in yours once edited.

`budgetLine(tour)` is the one line in the tour's totals ("Budget: $300 over"; with only fees planned, "Budget: fees $500 short").
`tests/specs/y17-tour-budget.cjs`.

<!-- end b17 -->

<!-- b18 compare offers -->
### Compare offers (`js/compare.js`, `openCompare()`, Bookings → ⋯ More)

Nothing is stored. Two or three shows ahead, holds and offers first (the second pick is the same act's when it has one). Left for you =
`dealPays` at the tickets typed (never more than the room: the deal's capacity, else the booking's, else the venue's) − `settle(b).costs`,
so it is what the settlement would say with no merch. So:

* The deal decides while the show has one, unless its invoice or quote is in another currency: that amount is then what is offered, flat.
* A show with no deal, or a door deal with no ticket price, stops the comparison and says what to add.
* Money in more than one currency is shown per show, and never subtracted.
* Who is ahead is counted ticket by ticket from none to the largest room (500 when a room's size is not known).
* How far is `legLine` from the act's agreed show just before, else from Mileage's starting place: `leg` takes `{ geo }` for that.
* `tests/specs/y18-compare.cjs`.

<!-- end b18 -->

<!-- b19 commission -->
#### Commission (`js/commission.js`, `openCommission({ year })`, Money → ⋯ More)

A rate is `{ name, rate, on: 'gross'|'net', from }`: `db.billing.commission` for every show, `act.commission` for one act (0% is how an
act has none), and `booking.commission` for one show (the same, or `{ none: true }`). `from` is a day: shows before it are left out,
so setting a rate does not make years of old shows owed. It starts as 1 January; a show's own rate has none.

* `commissionOf(b)` is the one sum: the rate on `bookingIncome` (the invoice, else the deal; never merch), less `settle(b).costs` when
  on net, never below nothing, in the invoice's currency. Costs in another currency than the fee are not taken off, and it says so.
* Owed: shows done or settled, of any year, not paid. Paid writes the rate of the day to `booking.commission` with `paidAt`, `paid`
  `{ amount, currency, code, country }` and `usual: true` when the show had no rate of its own (Undo then removes it). A rate changed
  later leaves it alone; a fee that grew owes the rest. `copyOf` (js/pages/bookings.js) never copies a payment.
* `commissionLine(b)` is the Settlement box's line. The settlement's profit, its shares and the sheet sent to the promoter are before
  commission. Profit by show takes it off, with a line, a phrase and a CSV column only where a show has one.
* For the manager role a rate with no name, or the profile's own, reads "due to you".
* `commissionRows(year)`: rows for a CSV, the header first, by show date (the Tax pack).

<!-- end b19 -->

<!-- b20 tax pack -->
### Tax pack (`js/tax-pack.js`, `openTaxPack({ year })`, Money → ⋯ More)

One `.zip` for a tax year: `summary.html`, `invoices.csv`, `shows.csv`, `costs.csv`, `mileage.csv`, `merch-sales.csv`,
`commission.csv` and `receipts/` (the files' own bytes, named by the booking's day and what the cost was). A file with no
rows is left out.

* The rows are the pages' own, exported for it: `invoiceSheet(list)` and `showSheet(shows)` (`js/pages/money.js`),
  `costSheet(list)` with `costsIn(year, inYear)` (`js/costs.js`) and `tripSheet(list)` (`js/mileage.js`). In the pack, a
  cost's row also names its receipt files. A merch sale made at a show counts on the show's day, as in the show's own row.
* The commission goes in when `js/commission.js` exports `commissionRows(year)`: rows, headings first, one heading `Date` or
  `Show date`. A tax year that does not start on 1 January takes the rows of both calendar years that fall in it.
* `db.billing.taxYear` is `'01-01'`, `'04-01'`, `'04-06'` or `'07-01'` (none: 1 January). `taxYear(year)` gives `{ from, to, name,
  file, has(iso) }`. Billing merges whole, the newer winning, so picking the day in billing never filled in here moves
  `updatedAt` by 1 only: another device's bank details still win.
* `zip([{ name, data }])` writes a stored (not compressed) zip with UTF-8 names; `crc32(bytes)`.
* The summary has a column per currency and no profit line. "Paid to you on invoices" goes by the day of each payment; the ones on
  another year's invoices are listed, since they are in no spreadsheet. A receipt not on this device is left out and said.
* `tests/specs/y20-tax-pack.cjs` opens the file with the computer's `unzip`.

<!-- end b20 -->

<!-- b21 payment plans -->
**21. Payment plans** (`js/payment-plan.js`; `tests/specs/y21-payment-plan.cjs`). `invoice.plan` is `[{ id, due, amount }]`: 2, 3 or
4 equal parts, or a deposit and the rest (`splitTotal`; the last part takes the pennies). `openPlan(bookingId)` is the sheet, under
the invoice's ⋯ More; `partText(doc, money)` is "Part 2 of 3 due 4 Feb". Reading a plan is pure and lives in `js/money-doc.js`, as
the client's page (invoice.html) uses it and never loads the store: `planOf(doc)` (each part with what is paid, filled in order;
`fits` false once the total has changed, the last part then taking the difference so the parts always add up), `planNow(doc)` (the
next unpaid part, or all those past their date together), `dueOf(doc)` (the day money is next due) and `askFor(doc)` (how much
then). With no plan the last two are `doc.due` and the balance: use them wherever an invoice's due date or overdue amount is read.
A plan leaves `invoice.due` alone, so taking it off goes back to it. An invoice's snapshot has `plan` only when it has one.

<!-- end b21 -->

<!-- b22 ticket sales -->
### Ticket sales (`js/ticket-sales.js`, `openTicketSales({ id })`, Deal & fee → ⋯ More, shows only)

`booking.sales = [{ id, date, sold }]`: one running total a day; adding again on the same day replaces that day's.

* `salesOf(b)`: the counts that can be read, one a day, oldest first. `salesLine(b)`: "142 of 300 sold" for the closed Deal box,
  or '' with no counts, or once `settlement.tickets` holds the night's own count.
* The room is `deal.capacity`, else the venue's. With neither, no percentage.
* `forecast(list, date, room)`: the last count plus the tickets a day of its last week, for the days left, rounded and never over the
  room. Nothing with one count, after the show, when the count went down or when it is sold out. The page always says "about".
* A door, versus or plus deal says what it pays at the last count: `dealPays(deal, sold × ticketPrice)`.
* The line to copy names the show, the count and its day, never the deal.
* Without a deal the box has More only when counts are kept (the deal was removed). A cancelled show has the tool only with counts.
* `tests/specs/y22-ticket-sales.cjs`.

<!-- end b22 -->

<!-- b23 performance list -->
### Performance list (`js/performances.js`, `css/plus.css` b23)

* `openPerformances()` (Songs → More): the songs played live, for a claim to a performing-rights society. A show counts when it is
  past (or done or settled today), not cancelled, not on hold or an offer, and its setlist has songs. Each playing of a song
  counts; breaks and free items do not (`setlistLength`'s rule). A song deleted since then counts by the title its setlist kept.
* `booking.claimedAt` `'YYYY-MM-DD'`, the day it was marked as claimed (`''` once taken back; anything else counts as not claimed).
  The total, Copy and Print hold what is still to claim; the spreadsheet has both, with the day. `copyOf` drops it.
* Missing lists the past shows not counted, with the reason. The set length is the booking's, else the setlist's running time.
  Writers are the split sheet's names, publishers left out. The songs are read from the setlist as it stands, never a copy of it.
* No society's deadline is ever named: the sheet says to check their rules.
* `tests/specs/y23-performances.cjs`.

<!-- end b23 -->

<!-- b24 show poster -->

#### Show poster (`js/poster.js`, `openPoster(booking)`, a show's ⋯ More: the working roles)

`drawPoster({ d, style, hue, shape, img, qr }, scale)` → a canvas, 1080 across: `square` (1080), `story` (1920, words kept clear of the
phone's own buttons) or `print` (A4's shape, saved at twice the size). `d` is `words(b)`: the act (else the client, else the title), the
days, doors (else on stage), the venue and its town (`townOf(address)`: never the street), who else plays (the running order's acts,
until typed), the person's own line and the ticket link. Never put the fee, a contact or a note on it.

* Four styles in `DRAW`: `type`, `spotlight`, `record`, `playbill`. Each places its foot first, then what is above it, and the name takes
  what is left. Text only goes through `fit()` (smaller, then wrapped, then broken, then …), `fitName()` or `stack()`, so nothing leaves
  its space. `reads()` moves a colour until it reads on what is under it.
* Kept in `booking.poster`: `{ of, style, hue, pic, acts, town, line }`. `of` is the booking's id: a duplicate's is not its own, so a
  copy starts afresh. The ticket link is the show's own `booking.ticketLink`, which Next shows text reads and writes too; here it is read
  through `ticketLinkOf(b)` (http or https, else '').
* The picture is one of the show's files (`pic`, its file id) or one from the device, held only while the sheet is open unless
  Keep with this show puts it with the show's files (`addFiles`).
* A phone that shares files has Share and Save picture; elsewhere Save picture is the main button. Print shows for the A4 shape.
* `tests/specs/y24-poster.cjs`.

<!-- end b24 -->

<!-- b25 next shows text -->

#### Next shows text (`js/next-shows.js`)

`openNextShows()`, from the calendar's ⋯ More (working roles): shows with a status of confirmed, advanced, done or settled that are
still to come (`model.comingUp`), as text to paste. Holds, offers, cancelled shows and every other kind of booking stay out.
* `showsText(list, style, act)`: `'short'`, `'social'` or `'web'` (plain HTML, every value escaped). `act` is the one act they are
  all by, or `''`, when each show says its own.
* Never a street address, money or a note. `townOf(address)` gives the town, or `''` when it can't tell.
* There is no "private" on a booking: `isPrivate` reads the title, venue, notes and the contact's role (wedding, private, corporate,
  bride…). Such a show starts unticked, does not use up one of "The next 5", and when ticked says only “Private event”. A show with a
  ticket link is never private.
* `booking.ticketLink`: a full http(s) address, or `''`, set in the sheet's Ticket links fold. What is ticked is not stored.
* `tests/specs/y25-next-shows.cjs`.

<!-- end b25 -->

<!-- b26 tip jar QR code -->

#### Tip jar (`js/tip-jar.js`, `openTipJar()`; My card and Merch → ⋯ More)

A QR code of the person's own payment link, to show on a phone, print or save. Tourbook takes no part in the payment and sends nothing.

* Kept in `db.billing.tip`: `{ url, line, from }`. `from` is the id of one of the Pay buttons' links (`payButtons`, `js/money-pay.js`), and
  the address is then read from the payment details each time, so a corrected PayPal name is never left behind on the code; without `from`,
  `url` is the link as typed. With nothing chosen, the first Pay button is used. A payment page with `{amount}` in it is no choice: a tip has none.
* `linkOf(typed)` → `{ url, site }` or null: https only, no name or password in it, 300 characters at most. `site` goes under every code.
* The full screen is My card's (`openBig` in `js/pages/card.js`: wake lock, Back, Escape), but a stray tap does not close it.
* Print: a card of A5 or A6, or four to an A4 or Letter page, each with a dashed edge to cut. The picture is a 1080 × 1350 canvas, always white.
* `tests/specs/y26-tip-jar.cjs` reads the code back from the pixels on the screen, on the printed card and in the picture.

<!-- end b26 -->

<!-- b27 album board -->
### Album board (`js/album-board.js`, `css/plus.css` b27)

* `openAlbumBoard({ releaseId })` (Songs → More; `#rl-board` on a release's sheet once songs are picked for it). A release with
  songs, an album typed on songs, or all songs; the next release is up first. An album that is also a release is listed once.
* `song.stage` is `demo`, `writing`, `recording`, `mixing`, `mastering` or `done`. It and `song.status` are one fact: a move writes
  both (mastering is Status Mixing, done is Mastered), and `stageOf(song)` believes the status when the two disagree, because the
  status was then changed elsewhere since. Always read a stage through `stageOf`. An idea reads as Demo, a released song as Done.
* Undo puts back the stage and the status as they were, and goes once the song is changed again.
* Mix notes: what is still to fix on the deliverables of sessions with these songs. A deliverable that names songs of its session
  is about those only; one that names none is about them all. Cancelled sessions are left out.
* `tests/specs/y27-album-board.cjs`.

<!-- end b27 -->

<!-- b28 scouting board -->

**Scouting board** (`js/scouting.js`; under More on Acts, for a scout, a producer, a manager and Jack of Trades). An act on the board
has `act.scout = { stage, next, by, notes, town, followers, draw }`: `stage` is `'watching'`, `'talking'`, `'offer'`, `'signed'` or
`'passed'`, `by` a day, the rest text, and a blank one is not kept. It is read only through `scoutOf(a)` in `js/bookings-kit.js`
(safe on damaged data; `null` when the act is not on the board; an unknown stage reads as Watching). `openScouting()` is the board:
by stage, the next step due first, Signed and Passed folded. Compare ticks two or three and shows them side by side, leaving out a
measure nobody has. The draw is the one typed, else the crowd at the act's latest counted show (`report.attendance`, else
`settlement.tickets`). `openScout(id)` is one act, also opened by the line "Scouting: Talking" on that act's own page. None of it is
on the press kit or the rider. `tests/specs/y28-scouting.cjs`.

<!-- end b28 -->

<!-- b29 gig buddies -->

#### Gig buddies (`js/buddies.js`)

Acts → ⋯ More for the roles that go to gigs (`FANS`), and one line in the Audiophile's Tickets box (`buddyLine`).
`booking.buddies` is `[{ id, personId, name, owes, paid, currency, code, country }]`; `buddiesOf(b)` reads whatever is stored
and every write goes through it. `owes` stays once `paid` is ticked; its currency is the one it was split in (`docCur`: none
stored is yours), and sums are kept per currency. The even split counts you as one of the group. A person deleted from People
leaves the name behind (js/store.js); a duplicated booking has no buddies. "Seen n gigs with" counts a day at a place once, up to
today. `seenWith(a, s)` names who a time seen was with, never what they owe. `tests/specs/y29-buddies.cjs`.

<!-- end b29 -->

<!-- b30 recently deleted -->
#### 30 Recently deleted (`js/trash.js`, `js/store.js`)
`store.remove(list, id)` and `store.removeEntry(list, id, field, entryId)` (a booking's ticket, a time seen, a take) keep what they took out in localStorage
`tourbook-trash`, for 30 days: the newest 100, about 1 MB, and 40 MB of files. On this device only: never in a backup file or Google Drive; Erase removes it.
* **What is kept.** The whole database is compared before and after, so a new link needs no code here: `recs` are the records that went (the one deleted
  first, then its cascade), `links` the changed fields of every record that stayed, before and after. The entry's shape is above `BIN` in `js/store.js`.
* **`restore(id)`** puts the records back at their place and takes back each change where the field is still as the deletion left it; a list gets the lost
  entry back, and later edits stay. Tombstones go and everything touched is stamped after them, so `mergeDb` keeps it. A link to something deleted since
  is cleared, and comes back with that. Returns `'ok'`, `'owner'` (it was part of something gone), `'gone'` or null (the licence refused).
* **Files.** `js/tickets.js` keeps a deleted file's bytes while `store.binFiles()` names it.
* **Undo.** `store.js` calls `offerUndo` (`js/util.js`); the `toast()` said in the same turn gets an Undo button, unless a sheet is open.
* **`{ keep: false }`** is for a change taken back (an Undo, the sample) and for parts of something that is not a record (a cost's receipts, a deliverable's
  notes). Parts removed with `update()` (a cost, a guest, an invoice) are not kept: their questions still say so. A question about a kept one says `store.KEPT`.
* **Storage full.** The database is written first; when it does not fit, the oldest entries give way. A deletion is never refused.

<!-- end b30 -->


### Feedback and What's new (`js/feedback.js`, `js/release-notes.js`, `js/whats-new.js`)

The owner (27 Nov 2026): "A feedback button in settings and it should be obvious and separate from the rest of
settings. Use Vdex as a reference." "Patch notes message when opening but have an easy way to close if people want to
ignore it." Notes are simple bullets, grammar-checked, with anything long under "and more".

* **Settings' first card** (`#se-fb`, right under the heading, outside the sections): "💬 Report a problem or send
  feedback…" (`#se-feedback`) and "📝 What’s new" (`#se-whats-new`). Both modules are fetched on the first tap.
* **`openFeedback()`** (`js/feedback.js`; the top bar's menu may call it too): a sheet "Report a problem or send
  feedback" with the kind (`input[name=fb-kind]`: `problem`, `idea`, `other`, which set the subject), a box
  (`#fb-text`) and `a#fb-send`, a `mailto:` to `SUPPORT` (support@crowmade.app) with the message, then `details()`: the
  version and build, the role's name, where it runs (website, installed app, desktop app), the browser, the window and
  screen, the display choices, the language and time zone, online or not. Never a record, the profile or anything typed
  into Tourbook; Tourbook sends nothing. When the page neither loses the focus nor is hidden within 2 seconds of the tap,
  no email app opened: `.fb-fallback` says "Couldn’t open your email app?" with the address and Copy (`#fb-copy`: To,
  Subject, the message and the details). It has a walkthrough (`sheetTutorial`).
* **`NOTES`** (`js/release-notes.js`): `[{ id, date, bullets, more }]`, newest first, the id one more per publish.
  Before each publish the release adds its entry at the top (CLAUDE.md, Publishing).
* **`whatsNewAtOpen({ first })`**, called once by `js/app.js` as Tourbook opens: on a first run (the welcome tour not
  seen, or a start under way) it only marks the latest as seen. Otherwise the entries newer than `tourbook-seen-release`
  (all of them for a device with no key, which used Tourbook before the notes), at most the 3 latest, show in one sheet
  "What’s new": each entry's bullets (`.wn-list`), its `more` folded under "and more" (`details.wn-more`), a big Close
  (`#wn-close`), ✕ and Escape, any of which marks the latest seen. It waits until no sheet, walkthrough card or start
  (`tourbook-start`) is on screen, twice in a row 400 ms apart, so it never covers "Who’s using Tourbook?", the start,
  the terms or "Did you see them?".
* **`showWhatsNew()`**: every entry, whenever asked (Settings, the top bar's menu).
* `tests/helpers.cjs` `open()` and every spec that makes its own context with the welcome tour done seed
  `tourbook-seen-release` as `'9999'`, so the card never opens over a spec's own work. `72-feedback-notes` checks the
  card's place, the email (address, details, no records), the fallback, What's new against `NOTES` (so a new entry
  never breaks it), first runs, sheets, cards and starts, 320 px with Extra large text, and Erase.

## The licence (`js/licence-state.js`, `js/licence.js`, `js/licence-web.js`; decisions §9)

The Audiophile is free for good, for personal use: the terms say it is not for work, which needs a working role (decisions
§21; nothing in the code checks what a person uses it for). Every other role, Jack of Trades included, has **30 free
days on each device** from the first time a working role is used there, then needs a licence: 20 USD once plus the tax
where the buyer lives, for up to 3 of their devices. Without one a working role is **read-only** and the Audiophile keeps its own sections (the
calendar, Bands, Venues, Tools, My card, Settings: `FREE_SECTIONS` in `js/roles.js`; My card is free in every role); nothing is ever deleted. A licence covers
every role on its device. Google Drive is free for everyone, licence or not.

**The two switches, and what "off" means.** The website's licence is on only where `LICENCE_SITES`
(`js/licence-config.js`) lists the page's host name (`[]` in the repository); the desktop app's only while
`desktop/licence-on.json` is `{ "on": true }` **and** `desktop/licence-keys.json` holds key 1. Off, every answer is
"open", nothing about a licence is shown or asked, and **no request at all goes to the licence server**; every spec
passes unchanged (the off leg). Only the publish and the release the owner approves flip them (`docs/go-live.md`);
`07-groundwork` fails while either is flipped without its expectation. Once live, only a fresh JSON `{ on: false }`
from `GET /licence/web/status` (less than 12 hours old) pauses the licence (the owner's emergency switch,
`WEB_SIGN_IN`); no answer, a blocked request, an HTML page or an error counts as on, and a pause never moves the free
days. Never write code that treats "no answer" as off.

**The state** (`licenceNow()`, synchronous, never throws): `{ kind: 'web' | 'desktop', mode, canEdit, started, first,
trialLeft, trialEnds, licence, seats }`, with `mode` one of `off`, `unstarted`, `trial`, `ended`, `clock`, `licensed`,
`pending`, `released`, `cancelled`, `expired`, `offline`, `away`. The website computes it from `tourbook-licence`; the
desktop app's comes over the bridge (`desktop/licence.cjs`, kept as `tourbook-licence-cache` to draw the menu before the
bridge answers). `licenceReady()` resolves once the IndexedDB copy is joined in and the sign-in's signature checked;
the sheets at opening and `startFreeDays()` wait for it.

| Export | What it answers |
|---|---|
| `mayOpen(sectionId)` / `mayWork()` / `mayPickRole(roleId)` | `'open'`, `'start'` (an Audiophile before its free days: opening starts them, the terms sheet first) or `'locked'` (the offer), for a section, for any working box or paid record, for a role in the picker. A working role in use always gets `'open'` (read-only after its free days: the store's gate refuses the change). |
| `gateWork(fn)` | **The one line for every opener of a working box or a paid record** reached from a free section (the More boxes fold, a band's member card and + Add member, the song, setlist, gear, stage pack and take log sheets, the session clock's strip): `fn()` at once while it may open (once the terms are agreed when `termsFirst` asks them), after the free days start on `'start'`, never on `'locked'` (the offer, or the away sheet). `FREE_KEEPS_WORK = false` is the owner's answer to question 6. `gateWork(fn, kind)` with a booking's kind `'session'` or `'rehearsal'` when the tap is on that booking itself (its Edit, Delete, Duplicate or status, and the page note's own Get a licence… / Start my 30 free days): the offer is then "Studio sessions need a licence" or "Rehearsals need a licence", in the page note's words. |
| `canWrite()` | The store gate's answer: a working role after its free days, or after this visit's terms sheet was closed (`termsDeclined()`, only while the terms are still due), may not change things; the Audiophile's own writes always pass. |
| `workMark()` / `sectionMark(id)` / `roleBadge(id)` | The marks and words of §9.2-9.3 ("30 days free", "🔒 Licence"), `null` or `''` while off. |
| `startFreeDays()` / `toastStarted()` | Starts the free days (after the status, so a pause is respected; the terms sheet first) / says so once per start. Once they have started, or with a licence, it asks the terms again of a working role in use while they are due (changed since they were agreed: "The terms have changed"); the role picker asks them before a working role is set. Not now: read-only for the visit. |
| `freeDaysFrom()` / `adoptFreeDaysFrom(t)` / `freeDaysWith(t)` | This device's start, for Google Drive's copies and backup files (0 while off, paused or not started) / an earlier start from Drive or from a backup file brought back, taken without asking the terms ([S-39]), during the owner's pause too; they are asked at the next opening in a working role, and before a free role's first working section, box or record (`termsFirst`) / what taking `t` would do here, for the bring-back chooser's line: `null` when nothing the person would notice changes, else `{ first, started, trialLeft, trialEnds }`, during a pause as they will be once it ends, with the last day as the state gives it (a local day on the website, a UTC one from the desktop bridge). |
| `termsFirst(id)` | A free role's working section (`id`), box or record on a device whose free days started without the terms sheet (a start taken from Drive or a backup file) or whose terms changed since: the sheet first ([S-37]). Resolves `false` only when it was closed without agreeing (nothing opens; asked again next time). `window.logiGo` and `gateWork` ask it. |
| `serverTime(ms)` / `refreshLicence()` / `onLicenceChange(fn)` / `LICENCE_EVENT` | The licence server's time from a JSON answer's `Date` header / recompute now / every change, also as the window event `tourbook-licence`. |

Rules: a page never compares `roleId()` to decide the licence: it asks these. `window.logiGo(id)` resolves `true` once
the section is drawn and `false` when the licence refused it, or its terms sheet was closed without agreeing
(`termsFirst`; callers that went on to open a record stop). A role
change or the free days ending leaves a locked section for the calendar, and when the working boxes close for the role
in use (Carry on free as an Audiophile, the free days running out, a pause ending) every sheet still open goes too but
the licence's own (`util.closeSheets`), so a working form left open cannot save. Without the working roles
(`workMark()` set) an Audiophile adds only shows (+ New, a day's, a venue's or a link's, and Duplicate), keeps sessions
and rehearsals to look at, sees no Fee on a diary entry, and a show it duplicates carries nothing of the working boxes
or the money (`copyOf`). Erase this device keeps `tourbook-licence`,
`tourbook-terms` and the IndexedDB copy. The free-days-over sheet comes at every opening (and after 3 hours out of sight)
while a working role is read-only, before "Did you see them?", which is not asked then.

**The guards.** The free days are kept in two places on the website (`tourbook-licence` and IndexedDB `tourbook` / `kv` /
`licence-days`; joined as the earlier `first` and the later `seen`), and on the desktop in `licence.json` and its
mirror in `desktop-state.json`, so deleting one starts nothing again ([S-27]). The website never takes a later start
than one it has known in a visit (a start only ever moves earlier), so emptying or editing `tourbook-licence` with Tourbook open
starts nothing either, and its writes to the IndexedDB copy keep the earlier start. A device whose clock puts the start more
than a day ahead, or has seen a time more than two days ahead, counts its days as over (`clock`) until the clock is
right; the `Date` header of the licence server's JSON answers puts the stored values right, keeping the days used
([S-38]). A website sign-in counts only once `readWebNote(token)` (`js/licence-note.js`: Ed25519, prefix `TOURBOOK-WEB\0`,
key 2 from `js/licence-keys.js`) verifies it and its `ref` and email match; one that fails is removed ([S-40]). A page
on `localhost` at a port in 47861-47880 without `window.tourbookDesktop` is the desktop app's files in a browser: mode
`away`, every working section and role locked, Google Drive refused ([S-42]).

**Backup files carry the free days** (the owner, 15 November 2026: "Backups should carry the free days"; `docs/go-live.md`,
Answered). A whole-database file Tourbook writes (Save a backup, the locked one inside its encryption, the copy kept in
a file: `fileText()` in `js/backup.js`) is the database's own keys, then `freeDaysFrom`, this device's start, as Google
Drive's copy is; while licences are off or paused, or before the days start, there is none and the file is exactly
`store.exportJSON()`. The copy kept in a file is written again when the start changes with no change to the data.
Bringing a file back (the chooser, for a backup file and a daily copy alike) takes the field out first, only from a file
that says `app: 'tourbook'` (a file saved under the app's old name never carried one; anything else's is dropped
unread). When `freeDaysWith(t)` says the count changes, a line under the file's card says so before anything is chosen
(`.se-imp-days`: from which day, the days left and the last day, or a warning that they are over and the working roles
become read-only). It names the device the backup was saved on, or for a daily copy "a device connected to this Google
Drive" (the copy carries the earliest of them all); with Drive linked it adds that every connected device counts from
that day too at its next sync, which carries the earlier start to them all. Once the person has merged or replaced, the
start goes to `adoptFreeDaysFrom` (the same plausibility rules as Drive's: from 2026, at most a day ahead): never on
Cancel or Escape, a refused file, a change the gate refuses or Drive unread. During the owner's pause a start is still
taken, as Drive's is, and the line counts as the licence will once the pause ends; a file saved during a pause carries
none. A free role on a device whose start was taken this way agrees to the terms before its first working section, box
or record (`termsFirst`). `normalise` drops the field, so the database never holds it. A plain backup is text anyone can
edit: this stops the easy way round the free days (a private window with a backup brought back), not a determined one,
and a backup given to someone else carries its giver's start. Checks in `93-backup-days`, `07-groundwork`,
`70-settings`, `78-licence-desktop-ui`, `09-from-gdex` and `83-legal-pages`.

**When the licence server is asked** ([S-43]), and only where licences are live: the status at most every 6 hours, and
only while a working role is in use, the free days have started, or the browser is signed in; the price only where a
Buy button is drawn in those same cases (an Audiophile who never used a working role, and took no start from a backup
file or Drive, sees "20 USD" and sends nothing);
the daily check only when signed in; sign-in and Delete my licence records when the person asks. The service worker
never answers `/buy` or `/licence/*` (`WORKER_ROUTES`, the same in `sw.js` and `tools/site-files.mjs`). The server's
contract is in `docs/licence-server.md` (for the developer).

## Google Drive (`js/drive.js`, `js/sync.js`; `docs/drive.md`)

* Free for every role, licence or not. On in the repository since 15 November 2026 (on the website since that day's publish,
  the desktop app from its first release): the owner's client id (Tourbook's own Google Cloud project Tourbook) is in
  `js/cloud-config.js` (`CLOUD_APPS.google`), and `90-drive` checks the repository carries exactly it and that the app
  opened with that file asks Google with it. A build with it empty says "Not set up yet" in the Backups panel's Drive
  card and loads nothing about Google; the other tests stand in an id of their own (or an empty one) for the file.
  Google's sign-in script is loaded only when the connect sheet opens (a tap on Connect Google Drive…) or Drive is
  already linked; the desktop app never loads it (`window.tourbookDesktop.googleSignIn` opens the sign-in in the web
  browser).
* One scope, `drive.appdata` (the desktop app accepts no other). Files in the hidden app folder: `tourbook-db.json` (the
  shared copy: the database plus one top-level field `freeDaysFrom`, the earliest free-days start of any device on that
  Drive) and the daily copies `tourbook-backup-<mon…sun>.json` and `tourbook-backup-YYYY-MM.json` (the last 12 months). A
  shared copy Tourbook can't read stops the sync but not the daily copy (written from this device); Put this device's copy
  in its place keeps the bad one as `tourbook-db-unreadable-YYYY-MM-DD.json` (`replaceUnreadable()` in `js/sync.js`).
* `store.afterWrite(fn)` runs after `update`, `replaceAll` and `mergeIn` (never after `adopt`): `js/sync.js` syncs
  800 ms after the last change. A sync reads Drive's copy, merges it (`store.mergeDb`), takes in what changed with
  `store.adopt(data)` (no new `updatedAt`, no `afterWrite`, never asks the licence's gate: Drive keeps flowing in a
  read-only role; it redraws with reason `'sync'`) and writes only when Drive lacks something. The two copies are
  compared after `normalise`, with records, times seen and takes in id order.
* The merge: each record follows its newer copy, so **every edit stamps `updatedAt`: with Drive it decides which
  device wins**; a tie goes the same way on every device (the copy whose JSON sorts last). A tombstone in `db.deleted`
  later than a record's `updatedAt` removes it. An act's `seen` and a log's `takes` are joined entry by entry; removing
  one writes a tombstone for its id. `replaceAll(data, { everywhere: true })` (Replace with Drive linked) stamps every
  restored record now and tombstones every record, time seen and take the backup lacks, so every connected device
  follows. The chooser syncs first, from the tap, so the records other devices have put in Drive are tombstoned too;
  when Drive can't be read it replaces nothing and says why. A record another device has not copied to Drive yet stays.
* **This device's clock against Google's** (the lead's decision 3): each write asks for `fields=id,modifiedTime`, and an
  answer's `Date` header counts too where the browser lets the page read it; `clockSkew()` in `js/drive.js` is this
  device's time minus Google's (below 0: slow), from the last answer that said it, and `driveState().clock` carries it.
  More than two minutes off, the Drive card has `p.se-bk-drive-clock[role=status]` under its status line: how far
  behind or ahead, what that can undo (a slow clock: what is changed or deleted here; a fast one: what is changed on the
  other devices), and to let the date and time set themselves. Checks in `90-drive`.
* `freeDaysFrom` is taken out of every copy read and handed to `adoptFreeDaysFrom`; it is written back as the earliest
  known; `normalise` drops it, so it never enters the database. A backup file carries this device's start the same way
  ("Backup files carry the free days", under "The licence").
* Drive's state goes to `onDriveChange(fn)` listeners only (`js/backup.js`: the menu's Backups row, its status, the dot on ☰ and the panels), never
  through the store's redraw, so a sync never redraws the page or moves the focus.
* **Tickets** (the Audiophile's, "Audiophile tickets" below): one file each beside the shared copy,
  `tourbook-ticket-<id>.json` (`{ app: 'tourbook', id, type, data }`, the file in base64), made once by a device that has
  the file, read by one that lacks it, deleted once the ticket has a tombstone (`syncTickets` in `js/sync.js`, after the
  shared copy). `tourbook-drive-tickets` keeps the ids this device knows are in Drive, so a sync with nothing new asks
  Drive nothing more about them. The shared copy and the daily copies carry only the list on the booking.
* Erase this device first syncs from the tap (`driveBehind()` in `js/backup.js`: `syncNow({ ask: true })`, so a sign-in
  opens when Google's hour is up). When Drive still lacks a change made here (not synced, and `db.updatedAt` after
  `tourbook-sync-at`), nothing is erased: the section says so with Try again or Sign in again and Save a backup, and the
  button becomes Erase anyway. Then `beforeErase` disconnects Drive; the copy in Drive stays.

## The desktop app (`desktop/`; `docs/desktop.md`)

The same files in an Electron window. `desktop/main.cjs` serves them from a small server at `http://localhost:47861`
(47862-47880 when another program holds it, with Google's sign-in refused there), an address fixed for good at the
first release: it is where Chromium keeps the data and one of the Google client's JavaScript origins. Each run makes
a random `X-Tourbook-App` value that the main process adds to every request of the window
(`session.webRequest.onBeforeSendHeaders`); the server answers 403 to anything without it, except Google's sign-in page
`/__tourbook/google` (its own one-time keys), so the same address in a web browser loads nothing, and `/licence/…` is a JSON
404 there. The window gets the microphone (audio only), the File System Access API, clipboard writing, full screen and
the screen wake lock (`'screen-wake-lock'`, as Electron names it); location only on a Mac (on Windows and Linux Chromium
would ask Google's location service, so there the venue form's "📡 I’m here now" says to use Find from address or a
map link, `js/form.js`); the camera and everything else are refused. The spellchecker is the Mac's own on
a Mac and off with no languages on Windows and Linux, where Electron would otherwise download Hunspell dictionaries
from Google at every start. `tests/desktop.mjs` runs the app behind a recording proxy and fails on any host but
`localhost` and `127.0.0.1`.

**The bridge** (`window.tourbookDesktop`, `desktop/preload.cjs`; every IPC handler answers only Tourbook's own page, and each
caller tests for the member it uses, because specs stand in for parts of it):

| Member | Answers |
|---|---|
| `platform` | `'win32'`, `'darwin'` or `'linux'` |
| `checkForUpdates()`, `updateState()`, `installUpdate()`, `openDownload()`, `onStatus(cb)` | the update state `{ status, version, available, progress, url, error }` (`js/update.js` `desktop()`) |
| `googleSignIn({ client, scope, hint })` | Google's token answer, or `{ error: 'access_denied' \| 'popup_closed' \| 'timed_out' \| 'replaced' \| 'address_taken' \| 'failed' \| 'refused' }`; only `drive.appdata` with a `….apps.googleusercontent.com` client |
| `licence.state()` | the state with `kind: 'desktop'`, `enabled`, `buyUrl`, `os`, `seats`, `mode`, `canEdit`, `started`, `first`, `trialLeft`, `trialEnds` and `licence` (null without a code, else with `issued`); a pending state adds `daysLeft`; `'off'` has `started: false`, `first: 0`; in mode `clock`, decide by the mode, not `trialLeft` |
| `licence.start()`, `licence.adopt(t)` | start the free days / take an earlier start from Drive or from a backup file brought back: the new state, also sent as `licence:changed` |
| `licence.enter(code, { release })` | the state (with `offline: true` when the server did not answer), `{ error }`, `{ error: 'expired', expires }` (an ended code: the page writes the date as About does), or `{ error: 'full', computers, swapsLeft, seats }`; while off `{ error: 'This version of Tourbook does not use licence codes yet: every role is free.' }` |
| `licence.recheck()`, `licence.release()`, `licence.code()`, `licence.buy()`, `licence.localPrice()`, `licence.onChange(cb)` | as Vdex's; `localPrice()` is `null` while off and asks nothing; `release()` while off keeps the code and asks nothing |

The desktop app contacts nothing while its licence is off and Google Drive is not linked, but for OpenStreetMap when a
venue's map or Find from address is used, and its update checks once installed (`desktop/updater.cjs`, `https://tourbook-download.crowmade.app/`, Tourbook's own bucket; the same address in
`package.json`'s `build.publish` and the feed, and, from the first public release, `download.html`'s links, kept equal by
`86-download-page`; until then the page links no installer and says the app is coming). It is built by hand
(`.github/workflows/desktop.yml`) and uploads nothing.

## Shared modules (core)

* `util.js`: `h(tag, attrs, ...kids)` (attrs: `class`, `onclick`…, `aria-*`, `data-*`, `html` for trusted markup
  only), `nodes`, `uid`, `pad`, `ymd`, `todayISO`, `parseISO`, `fmtLong`, `fmtShort`, `fmtTime`, `daysUntil`,
  `groupBy`, `toast(msg)`, `announce(msg)`, `sheet(title, body, { onClose, dismissOnBackdrop })` → `{ el, close }` (a dialog that takes
  the focus itself 100 ms after it opens, unless something in it already has it: place your own focus sooner, as
  forms do at 50 ms and the track list at 60 ms, and only when nothing in the sheet has it yet (someone quick, or a check
  under load, may already be typing in another box: the running order's Build, the input list and the passphrase sheet
  check this too); Escape or ✕ gives it back to the opener (to `#page` when it opened with nothing focused, as the
  terms and the free-days-over sheet do as Tourbook opens, and no other sheet is left open), and so does a tap on its dim
  backdrop, which closes it on the click, never on the press, and only when the press began and ended on the
  backdrop: the click stops there, so nothing under it is pressed, and the press never takes the focus out of the
  sheet; with `dismissOnBackdrop: false`, as forms and "Did you see them?" have, the tap closes nothing and the focus
  stays where it was; `08-sheets` checks it with a finger and a mouse), `mapsUrl`, `telUrl`,
  `safeUrl` (always use it for user-typed links), `empty(msg, action)`, `backBtn(label, fn)`, `hold(el, ms, fn)` /
  `wasHeld(el)` (press and hold), `rateText(c, sym)`, `personRate(c)`.
* `form.js` `openForm({ title, fields, values, onSave(values), onDelete, saveLabel, confirmDelete, onReady(formEl) })`. Field `type`s: `text` (default),
  `tel`, `email`, `url`, `number` (`min`, `step`), `date`, `time`, `textarea` (`rows`), `select` (`options`: values or
  `[value, label]`), `checks` (`options: [{ value, label, group, hint }]`, returns an array), `rows` (`columns: [{ key,
  label, type, list }]`, returns an array of objects with string values), `place` (lat/lon with lookup; key `geo`),
  `combo` (a box to type a name in, with the saved records that match listed under it: `items()` `[{ id, name, names,
  sub, group }]`, `textKey` (the key that gets the name as typed when it is none of them; `key` gets the record's id, `''`
  for none), `words: { many }` and `placeholder`; `js/combo.js`, "The band and venue boxes" below).
  `list: [...]` gives a text box suggestions. `required`, `placeholder`, `hint`.
* `map.js`: `hasGeo(geo)`, `miniMap(venue)`, `mapButtons(venue)`, `directionsUrl(venue)`, `geocode(address)`.
* `qr.js`: `qrSvg(text)` → a Promise of the SVG markup (UTF-8; put it in with `h('div', { class: 'qr', html: await qrSvg(t) })`).
* `link-pack.js`: `pack(obj)` → string for a URL fragment; `unpack(str)` → obj.
* `version.js`: `VERSION`, `shareBase()` (where share pages live: build links as `shareBase() + 'daysheet.html#' + packed`).
* `print.js`: see above. Documents use the classes in `doc-css.js` (`.cs-doc`, `.cs-head`, `.cs-brand`, `.cs-kicker`,
  `.cs-when`, `.cs-times`/`.cs-time`, `.cs-sec`, `.cs-kv`, `table`, `.money-parties`, `.money-totals`, `.cs-foot`).
* `a11y.js`: `haptic()` (nothing before the page's first tap, `navigator.userActivation.hasBeenActive`: the browser
  refuses a vibration then with an error in the console, and the start's card moves through the section menu as
  Tourbook opens), `menuStyle()` (`'record'`, `'tape'` or `'digital'`), `menuWords()` (the section menu in its
  own words: `{ list, tap, Tap }`), `applyPrefs()` (sets `data-palette`, `data-scheme`, `data-text`, `data-contrast`,
  `data-motion`, `data-targets` and `data-menu` on `html`). `tour.js`: `runTour(steps)`, `sheetTutorial()`.

## Styles

* Colours only from the theme tokens: `--bg`, `--bg2`, `--card`, `--line`, `--text`, `--muted`, `--accent`,
  `--accent-ink`, `--paper`, `--paper-ink`, `--danger`, `--ok`, `--amber`, `--blue`; sizes `--radius`, `--pad`, `--hit` (44px
  minimum touch target). Never hard-code colours in a page; every theme has a light and a dark scheme.
* Existing components (in `styles.css`): `.page-head`, `.btn` (`.primary`, `.ghost`, `.danger`, `.small`),
  `.icon-btn`, `.card` (`.tap` clickable), `.card-row`, `.grow`, `.list`, `.stats`/`.stat`, `.kv`, `.pill` (+ `st-*`
  tones), `.chip`, `.muted`, `.small`, `.warn`, `.empty`, `.actions`, `.stack`, `.seg` (segmented buttons), `.twirl`,
  `.qr`, `.meter`, `.form`, `.field`, `.sheet`.
* Your own styles go in **your** `css/<feature>.css` only, with class names prefixed for your feature
  (`.bk-`, `.sh-`, `.ds-`, `.mn-`, `.st-` is taken by status pills so studio uses `.sd-`, `.sg-` songs, `.ac-` acts,
  `.pp-` people, `.bl-` backline, `.vn-` venues, `.tl-` tools, `.se-` settings, `.ins-` insurance, `.srch-` search, `.cd-` My card, `.mc-` merch).
* The keyboard's focus ring is a 3 px outline in `--focus`: a light blue on dark pages and a dark blue on light ones;
  with high contrast yellow on dark and navy on light. It stands out 3:1 or better from `--bg`, `--bg2` and `--card`
  in every theme (`05-deck` measures all forty). A sheet itself has no ring when it holds the focus.
* Small grey words on `--bg2` (the calendar's panel, a show's house rules) use
  `color-mix(in srgb, var(--muted) 70%, var(--text))`: plain `--muted` there is under 4.5:1 in several light themes.
* Phone first (360–430px wide), and it must also look right on a laptop (the page widens past 900px).
* Forms (`form.js`): the Save bar stays at the foot of the sheet, and `styles.css` gives every sheet with one a
  `scroll-padding-bottom`, so a control reached with Tab is scrolled clear of it (a tall notes box at least to its
  first line). At 340 px and narrower Delete, Cancel and Save share the row instead of forcing the form wider.
* A toast (`util.js` `toast()`) sits at the foot of the screen for nearly three seconds and lets taps through to
  what is under it (`pointer-events: none`): the next row's Yes and No in "Did you see them?", a card. It is as wide as
  its words, centred, up to the screen's width less 16 px a side (`width: max-content`), so a short one stays on one line
  and a long one wraps across the screen rather than into a tall blob. While a forced card is up (the start's) a toast
  waits until it has gone.
* A name beside a status pill (a Coming up card, a booking's header) lets the pill drop under it where
  the name would be squeezed, so no word is broken in two. The display choices (`.pref > .seg.wide`) do the same on a
  narrow phone with large text: a row that cannot hold every choice puts the last on a line of its own.

## Share pages

`invoice.html` (money) and `daysheet.html` (daysheet) open a document packed into the URL fragment
(`link-pack.js`), so nothing reaches a server. They load their own script (`js/invoice-page.js`,
`js/daysheet-page.js`) with `<script type="module" src=…>`: **no inline scripts** (the CSP forbids them). They must
never show private numbers that are not meant for the reader (a day sheet for the band never shows the deal, fees,
settlement or budget).

## Writing for people

Tourbook is used by musicians on a phone, often in a dark venue or a studio. Write the way Vdex does: plain words,
short sentences, no jargon a musician would not use, helpful empty states, labels on every control, confirmation
before anything destructive, and a toast after a save that isn't visible otherwise. Use music words people know:
load-in, soundcheck, doors, set, curfew, changeover, guarantee, door split, settlement, rider, input list, stage plot,
backline, take, comp, stems, split sheet.

## Tests

* `tests/helpers.cjs`: `const { open, ok, sleep, go, topSheet, toMonth } = require('../helpers.cjs');`
  `menuRow(page, id)` opens ☰ and clicks a row (`helpBtn`, `installBtn`, `displayBtn`, `cloudBtn`, `menuSettings`);
  `searchFor(page, q)` opens the search with 🔍 and types; `moreTool(page, name, scope)` and `moreNames(page, scope)` use a page's ⋯ More.
  `const { browser, page, errors } = await open({ sample: true, tab: 'songs' });` Each `ok(name, condition, extra)`
  prints a PASS or FAIL line. End every spec with `ok('no errors in the console', errors.length === 0, …)` and
  `await browser.close()`, and wrap the whole spec in `(async () => { … })().catch(e => { console.log('FAIL … crashed — ' + e.message); process.exit(1); })`.
* `open({ touch: true })` emulates a touch screen (`page.touchscreen.tap`; the mouse still works).
* `typePick(scope, key, text, name)` (`tests/helpers.cjs`) types in the booking form's band or venue box and taps the
  option named `name` (`null`: leaves the text as typed).
* `passStart(page, { role, band, venue })` (`tests/helpers.cjs`) takes a role's start as a person does (the act, the
  place and the booking, each through its own form, the act and the place picked by typing; the terms sheet agreed
  first when a working role's pick brought it), for a spec that picks the role at "Who’s using Tourbook?" on a device
  with nothing in it (the Audiophile when no role is given); it resolves with the tour that follows at its first card.
  `START_WORDS` holds each role's cards' titles, forms' names and last card's title.
* `open()` marks the welcome tour done, dismisses the role card and turns "Did you see them?" off (`tourbook-ask-seen`
  `'off'`, set again on every load), so no sheet opens over a spec's own work. A spec about the question opens with
  `open({ ask: true })`, which leaves the key alone; it seeds its shows, then reloads.
* Tourbook opens on the calendar on every load: after `page.reload()`, `go(page, id)` to be anywhere else. `toMonth(page)`
  goes from a booking's page or any calendar view to the Month view.
* The whole suite takes about an hour on one machine for each leg (`04-start`, `13-calendar`, `43-ask` and `56-rules` are
  the longest). `TOURBOOK_PART=2/3 node tests/run.mjs` runs the second of three parts, every third spec. CI
  (`.github/workflows/tests.yml`) and a publish (`.github/workflows/publish.yml`) run both legs' three parts side by side,
  each stopped after 60 minutes; a publish goes on only when all six pass. A run GitHub shows as
  cancelled after exactly its limit ran out of time: raise the limit, never cut checks. `43-ask` has `clockKit(page)` for a page whose clock is set by hand (coming back after hours).
* **Dates.** The test browser is `en-US` (`fmtShort` gives `Thu, Nov 12`). A check never hard-codes a month or weekday
  name or the order of day and month: it compares with the same formatter run in the page, or reads `data-date`.
* **The hour of the run.** No check may depend on the hour it runs. Seed past shows at least two days back and coming
  ones at least two days on, stepping a `Date` with `setDate` (never `Date.now() ± n × 864e5`), and test "is it over"
  through `model.showOver(b, now)` with a fixed `now`. A check that must use today's date gives the same result at
  00:10 and at 23:50.
* **Both legs.** CI runs the suite twice: as the repository is (licences off) and with `TOURBOOK_LICENCE=on`, where the
  test server serves `js/licence-config.js` with `localhost` live and the status `{ on: true }`, sends no `Date` header
  on `/licence/*` (a spec's clock is its own), and `open()` seeds, before the first page, free days already under way
  and the terms agreed (only when absent). A context a spec makes itself takes `licenceLeg(ctx)`; a page whose clock a
  spec moved years on takes `licenceAt(page, sel)`, which seeds them in the page's own time and loads the page again, since
  an open Tourbook never takes a later start than one it has known (both from `tests/helpers.cjs`; nothing in the off leg). The specs
  that read differently in the on leg, and why:

  | Spec | In the on leg |
  |---|---|
  | `06-roles`, `26-currency`, `43-ask`, `47-genres`, `70-settings` | their own contexts take `licenceLeg`; only in the on leg, 26 checks that a read-only role's currency chooser changes nothing, and 70 that a saved backup carries `freeDaysFrom` (none in the off leg). 06's welcome-tour contexts have a person on them (`used`), so the role's start does not come first |
  | `13-calendar`, `46-search`, `43-ask` | Playwright's clock puts the page years on: the free days are seeded again in the page's own time (`licenceAt`, which 43's `setClock` calls the first time it sets the clock, and checks) |
  | `07-groundwork` | its checks that nothing is asked or shown while off run only in the off leg (`LEG`) |
  | `14-typed-names` | its read-only check (free days over: Add brings the licence's sheet, no question) runs only in the on leg |
  | `04-start` | its own contexts take no licence seed: the Audiophile's start must start nothing (unstarted all through, no terms, nothing sent); a working role's pick asks the terms and starts its free days, and its start then adds freely (20); its "never a trap" checks (free days over before or during a start, the terms refused at the pick, the terms asked while a card is up and refused for the visit, the licence bar standing aside at 320 px through the tour after the start: 21) run only in the on leg; no toast is ever over a card's spotlight or buttons (`t-cover`, both legs: 16, 20); README's start paragraph is held to the cards' words (22); its check of every role's words (19) opens with the leg's seed (`open()`), so the working roles can add |
  | `90-drive` | its own contexts take the same seed |
  | `09-from-gdex` | seeds Gdex's keys, which the copy brings over: in the on leg also Gdex's free days under way, and checks that what it brings only ever moves the start of the free days earlier, never later, and that free days over under Gdex stay over |
  | `75`-`79`, `80`-`83`, `85`, `86`, `91`, `92`, `93` | set their own state, or none: the same in both legs |

* The licence's own specs stand the licence server in with Playwright routes (75-78, with a `Date` header and a
  throw-away Ed25519 key), or run the real one in Miniflare (79, 81: `npm ci --prefix cloudflare`; SKIP without it,
  FAIL under CI). Specs that read `cloudflare/` or `desktop/` read them from the repository, never the scratch copy.
* Spec files by owner: `00-smoke` (core), `04-start` (core: every role's start), `05-deck` and `06-roles` (core), `07-groundwork` (core: the model and the
  contracts under the calendar, the question, the menus and house rules), `08-sheets` (core: a sheet's dim backdrop,
  tapped with a finger and clicked), `09-from-gdex` (core: the one-time copy from Gdex's names, and the old name nowhere
  else), `10-bookings`, `11-order` (same-day order and
  the overlap note), `12-roles-bookings`, `13-calendar`, `14-typed-names` (the band and venue boxes and "Add to your
  lists?"), `15-show`, `20-daysheet`, `25-money`, `26-currency` (the
  currency by country: the chooser, the region first, what was stored before, a document's own, totals per currency),
  `30-studio`,
  `35-songs`, `40-acts`, `41-seen`, `42-roles-acts`, `43-ask`, `44-formerly` (a renamed act), `45-people`,
  `46-search`, `47-genres` (main genres: the model's table and the list in groups), `48-song-folds` (a song's album
  and the songs list in folds), `49-my-card`, `50-backline`, `52-merch` (merch: the roles, the model's stock and sales, the page, a show's box and its settlement, backups, Drive's merge, read-only), `50-sample-qr` (an act's sample work: the model's
  reading of the link, the form, the card's code, Show big, Share link, every role, 320 px), `51-band-gear` (each
  band's gear in a fold, with your investment: the model's sums, the form, the folds, every role, 320 px), `57-tickets`
  (the Audiophile's tickets: the box, a photo made smaller, a PDF, the limits, the viewer, delete, duplicate and delete a
  gig, backups and the copy kept in a file, Erase, the merge, Google Drive's files, no other role), `55-venues`,
  `56-rules`, `60-tools`, `62-roles-pages`, `65-insurance`, `70-settings`, `71-settings-folds` (Settings' sections closed
  again after 3 minutes away), `72-feedback-notes` (feedback and What's new); the licence's `75-licence-off`,
  `76-licence-roles`, `77-licence-web`, `78-licence-desktop-ui`, `79-licence-e2e` (the real Worker under the real page,
  and the real desktop licence against it); the server's `80-licence-codes`, `81-licence-worker`, `82-site-publish`,
  `83-legal-pages`; the desktop's `85-desktop-licence`, `86-download-page` and `tests/desktop.mjs` (Electron under
  xvfb, behind a recording proxy that fails on any outside host); Drive's `90-drive`, `91-drive-merge`,
  `92-drive-desktop`; `93-backup-days` (backup files carry the free days: licence and backups); and the shell's
  `94-more-menu` (⋯ More) and `95-menu` (the top bar and the ☰ menu).
* Test what a person does: open the section, tap the buttons, fill the forms, check what shows and what is stored.
* `window.tourbookAudioState()` (from `js/audio.js`) reports live audio (context, microphone tracks, tuner, metronome,
  meter, timer, wake lock): a spec can check that leaving a page leaves nothing listening.
* `00-smoke` must keep passing: every section opens with and without the sample, with no console errors.

## Who owns which files

Only edit files you own. Core files (`index.html`, `styles.css`, `js/app.js`, `js/store.js`, `js/model.js`,
`js/util.js`, `js/form.js`, `js/deck.js`, `js/menu.js`, `js/more-menu.js`, `js/a11y.js`, `js/roles.js`, `js/role-pick.js`, `js/tour.js`, `js/tutorials.js`, `js/print.js`, `js/blocks/index.js`,
`js/bookings-kit.js`, `js/combo.js`, `js/start.js`, `sw.js`, `tools/`, `tests/lib.mjs`, `tests/run.mjs`, `tests/helpers.cjs`, `tests/specs/00-smoke.cjs`,
`tests/specs/04-start.cjs`, `tests/specs/07-groundwork.cjs`, `tests/specs/08-sheets.cjs`, `js/from-gdex.js`, `tests/specs/09-from-gdex.cjs`) belong to the integrator: if you
need a change there, describe it in your report instead.

| Feature | Files |
|---|---|
| bookings | `js/pages/bookings.js`, `js/bookings-cal.js` (the calendar's views), `js/blocks/advance.js`, `js/blocks/lineup.js`, `js/blocks/notes.js`, `js/ics.js`, `css/bookings.css`, `tests/specs/10-bookings.cjs`, `tests/specs/11-order.cjs`, `tests/specs/12-roles-bookings.cjs`, `tests/specs/13-calendar.cjs`, `tests/specs/14-typed-names.cjs` |
| show | `js/blocks/deal.js`, `js/blocks/running.js`, `js/blocks/guests.js`, `js/blocks/settlement.js`, `css/show.css`, `tests/specs/15-show.cjs` |
| daysheet | `js/daysheet.js`, `js/blocks/daysheet.js`, `daysheet.html`, `js/daysheet-page.js`, `css/daysheet.css`, `tests/specs/20-daysheet.cjs` |
| money | `js/money.js`, `js/money-currency.js` (the currency, chosen by country), `js/blocks/money.js`, `js/blocks/budget.js`, `js/pages/money.js`, `invoice.html`, `js/invoice-page.js`, `css/money.css`, `tests/specs/25-money.cjs`, `tests/specs/26-currency.cjs` |
| studio | `js/clock.js`, `js/blocks/clock.js`, `js/blocks/takes.js`, `js/blocks/worksongs.js`, `js/blocks/deliverables.js`, `js/pages/sessions.js`, `css/studio.css`, `tests/specs/30-studio.cjs` |
| songs | `js/pages/songs.js`, `js/setlist.js`, `js/blocks/setlist.js`, `css/songs.css`, `tests/specs/35-songs.cjs`, `tests/specs/48-song-folds.cjs` |
| acts | `js/pages/acts.js`, `js/acts-ask.js` ("Did you see them?"), `js/acts-sample.js` (sample work), `css/acts.css`, `tests/specs/40-acts.cjs`, `tests/specs/41-seen.cjs`, `tests/specs/42-roles-acts.cjs`, `tests/specs/43-ask.cjs`, `tests/specs/44-formerly.cjs`, `tests/specs/47-genres.cjs`, `tests/specs/50-sample-qr.cjs` |
| people | `js/pages/people.js`, `js/pages/insurance.js`, `css/people.css`, `tests/specs/45-people.cjs`, `tests/specs/65-insurance.cjs` |
| backline | `js/pages/backline.js`, `js/pages/venues.js`, `js/venues-rules.js` (house rules), `css/backline.css`, `tests/specs/50-backline.cjs`, `tests/specs/51-band-gear.cjs`, `tests/specs/55-venues.cjs`, `tests/specs/56-rules.cjs` |
| tools | `js/pages/tools.js`, `js/audio.js`, `css/tools.css`, `tests/specs/60-tools.cjs`, `tests/specs/62-roles-pages.cjs` (with songs, people, money) |
| settings | `js/pages/settings.js`, `js/backup.js`, `js/feedback.js`, `js/release-notes.js`, `js/whats-new.js`, `css/settings.css`, `tests/specs/70-settings.cjs`, `tests/specs/71-settings-folds.cjs`, `tests/specs/72-feedback-notes.cjs` |
| search | `js/search.js`, `css/search.css`, `tests/specs/46-search.cjs` |
| card | `js/pages/card.js`, `css/card.css`, `tests/specs/49-my-card.cjs` |
| merch | `js/merch.js`, `js/pages/merch.js`, `js/blocks/merch.js`, `css/merch.css`, `tests/specs/52-merch.cjs` |
| licence | `js/licence-state.js`, `js/licence.js`, `js/licence-web.js`, `js/licence-note.js`, `js/terms.js`, `css/licence.css`, and the licence's lines in the pages it gates (the free days in `js/backup.js`'s files and chooser among them); `tests/specs/75`–`79`, `93`. Nobody but the owner's publish changes `js/licence-config.js` or `desktop/licence-on.json`. |
| server | `cloudflare/*`, `tools/stage-site.mjs`, `tools/build-generator.mjs`, `tools/licence-generator*.html`, `docs/licence-server.md`, `docs/go-live.md`, `.github/workflows/publish.yml`, `terms.html`, `privacy.html`; `tests/specs/80`–`83` |
| desktop | `desktop/*`, `.github/workflows/desktop.yml` and the tests workflow's `desktop` job, `package.json`, `package-lock.json`, `js/version.js`, `js/update.js`, `js/install.js`, `js/daysheet-page.js`, `download.html`, `docs/desktop.md`, `tests/desktop.mjs`; `tests/specs/85`, `86` |
| tickets | `js/tickets.js`, `js/ticket-view.js`, `js/blocks/tickets.js`, `css/tickets.css`, and the tickets' lines in `js/backup.js`, `js/sync.js` and `js/drive.js`; `tests/specs/57-tickets.cjs` |
| drive | `js/drive.js`, `js/sync.js`, `js/cloud-config.js`, the Drive parts of `js/backup.js` and `css/settings.css` (`.se-bk-drive*`, `.se-bk-connect*`, `.se-bk-copy*`), `store.mergeDb`, `docs/drive.md`; `tests/specs/90`–`92` |

A feature may add new files of its own under `js/` (named after the feature) if it needs them.
