# Rebuild notes (never merged into main)

On 13 Dec the session's container was replaced and every unpushed branch was lost (the December release, the More menu,
and the menu redesign in progress). The owner said: "Please rebuild everything and release as soon as you can."

Rule from now on: every work branch is pushed to origin as soon as it has a commit, and after every later commit.

Branches (all from main 07afc79 unless noted; each pushed):
- Phase 1, in parallel: `merch`, `tickets`, `feedback-notes`, `shell` (top bar menu + search button + More helper and
  More on Bookings calendar, Backline, People).
- Merge: `dec-release` = main + the four, conflicts resolved, release note id 2.
- Phase 2, from dec-release: `rd-booking` (booking page), `rd-boxes` (More inside boxes, Money/Studio log/Act/My card heads).
- Merge into dec-release, full suite both legs, screenshots, then publish (owner already said release).
- After the publish: 10 site pictures from the live app for the Cloudflare session, on branch `site-pictures`.

Specs for each part: see the other files here.
