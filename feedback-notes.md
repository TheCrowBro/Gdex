# Feedback button and What's new (owner list 27 Nov, items 2 and 4)

Owner: "A feedback button in settings and it should be obvious and separate from the rest of settings. Use Vdex as a
reference." "Yes for the email questions" (emails go to support@crowmade.app). "Patch notes message when opening but have
an easy way to close if people want to ignore it." Standing rule for notes: "No need to show them to me just push them.
Always perform a grammar check and keep the notes as simple bullets. Anything too long to explain shove under a and more".

What was built before (rebuild it):
- Feedback (js/feedback.js): Settings starts with a separate, obvious card: primary button "Report a problem or send
  feedback…" and a "What's new" button. Look at Vdex's feedback in Settings for reference (read-only:
  `git -C /home/user/Logi-Video-Production-app- show origin/main:js/pages/settings.js`, grep feedback). It opens a small
  sheet (kind: problem / idea / other; a text box) and then a mailto: to support@crowmade.app with the text and the app
  details (version/build, role, browser/device, screen, language), never any records. Tourbook sends nothing itself. If no
  mail app opens: "Couldn’t open your email app" with a Copy button and the address. css in css/settings.css.
- Release notes (js/release-notes.js): `export const NOTES = [ { id, date, bullets: [...], more: [...] } ]`, newest first,
  id up by one per publish. Entry id 1 (dated 2026-12-03) covers the changes already live but never announced: the forced
  start for every role (add an act, a venue and a show), typeable band and venue boxes with "Add to your lists?", backup
  days, and round 1's fixes; long items under `more`. Leave id 2 for the release manager (do not add it).
- What's new (js/whats-new.js): after an update, a returning device sees one card listing the unseen entries' bullets
  (newest first, at most the 3 latest entries) with "and more" folding the `more` items; one big Close button and ✕ and
  Escape; never on a first run, never over a sheet, the welcome tour, a forced start or the role picker (wait until they
  close). The last seen id is kept under `tourbook-seen-release` (per device, not in backups, removed by Erase). Settings'
  "What's new" button shows the latest notes on demand.
- CLAUDE.md: one line under Publishing: before each publish add a release-notes entry (simple bullets, grammar-checked,
  long items under more).
- Spec tests/specs/72-feedback-notes.cjs (check the free number): the card is first in Settings and separate; the mailto
  has the right address and details and no records; the What's new card shows once after an update, not on first run,
  not over a sheet or start; it follows NOTES (load NOTES by dynamic import, `LATEST = String(NOTES[0].id)`, and compare
  the card's items with `NOTES.slice(0,3).flatMap(n => n.bullets)`), so adding an entry later does not break the spec;
  Erase removes the key; both legs; no console errors.
