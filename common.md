# Rules for every engineer

- Repo: TheCrowBro/gdex (Tourbook). Read CLAUDE.md and docs/developers.md in your worktree first: they are the contract.
- Work only in your own worktree and branch. **Push your branch after every commit** (`git push -u origin <branch>`,
  retry network errors up to 4 times). A container restart loses anything unpushed.
- Do not touch Vdex (/home/user/Logi-Video-Production-app-); read it only, with `git show origin/main:<path>`.
- Use js/model.js for every money sum, js/store.js for every write, js/licence-state.js for every licence question. Never
  compare roleId() to decide the licence. Storage keys, cache names and IndexedDB names start with `tourbook-`.
- Never change js/licence-config.js or desktop/licence-on.json. Do not edit js/release-notes.js unless your brief says so.
- Write spec checks first and see them fail, then build. Keep every existing spec passing; update a spec only when the
  owner's change really moves what it checks, never weaken it.
- Run specs ONE AT A TIME (other engineers share 4 CPUs; never the full suite):
  `node tests/run.mjs <spec-file-name>` and again with `TOURBOOK_LICENCE=on`. Every spec ends "no errors in the console".
  05-deck has a known wheel-flick timing flake under load.
- If you add or remove a file: `node tools/stamp-build.mjs --dev` and commit sw.js. `node tools/prune-css.mjs` reports
  unused styles (keep it at 7 or fewer).
- Look at what you change: screenshots at 420x900 light and dark (localStorage `tourbook-prefs` `{"scheme":"dark"}`) and
  320px wide with Extra large text, into /tmp/claude-0/s/916419858681/scratchpad/shots-<branch>/. No sideways scroll.
- Words: plain, short, grammar-checked, in the app's voice. Walkthrough ("?") steps for anything you add or move.
- Commits end with:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_013RbmL2GJK575Gd84Cbs2ms
- Nothing is published by you. Report: commits (pushed), what you built, specs run per leg, screenshot paths, anything
  left undone.
