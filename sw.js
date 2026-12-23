// Tourbook service worker: makes the app work offline and carries updates. Every deploy stamps a new BUILD (see
// tools/stamp-build.mjs), which gives a new cache: the app's files are fetched once into it and served cache-first,
// so one deploy is one consistent set of files, and the old set is dropped when the new worker takes over. The page
// (js/update.js) then offers to reload. Only caches named tourbook-… are ever touched, and the gdex-… ones the app
// left while it was still called Gdex (decisions §19), which go with the old sets.
const BUILD = 'dev'; // stamped with the commit on deploy
const CACHE = 'tourbook-' + BUILD;
const SHELL = [
  './', 'index.html', 'invoice.html', 'daysheet.html', 'privacy.html', 'terms.html', 'download.html', 'styles.css', 'manifest.webmanifest', 'js/a11y.js', 'js/acts-ask.js', 'js/acts-docs.js', 'js/acts-rider.js', 'js/acts-sample.js', 'js/album-board.js', 'js/app.js', 'js/audio.js', 'js/away.js', 'js/backup.js', 'js/blocks/advance.js', 'js/blocks/attached.js', 'js/blocks/budget.js', 'js/blocks/clock.js', 'js/blocks/daysheet.js', 'js/blocks/deal.js', 'js/blocks/deliverables.js', 'js/blocks/guests.js', 'js/blocks/index.js', 'js/blocks/lineup.js', 'js/blocks/merch.js', 'js/blocks/money.js', 'js/blocks/notes.js', 'js/blocks/recall.js', 'js/blocks/report.js', 'js/blocks/running.js', 'js/blocks/setlist.js', 'js/blocks/settlement.js', 'js/blocks/takes.js', 'js/blocks/tickets.js', 'js/blocks/travel.js', 'js/blocks/worksongs.js', 'js/bookings-cal.js', 'js/bookings-kit.js', 'js/buddies.js', 'js/cal-import.js', 'js/call-sheets.js', 'js/care-details.js', 'js/cases.js', 'js/chords.js', 'js/clock.js', 'js/cloud-config.js', 'js/combo.js', 'js/commission.js', 'js/compare.js', 'js/contacts-import.js', 'js/contract.js', 'js/costs.js', 'js/crypto.js', 'js/daysheet-doc.js', 'js/daysheet-page.js', 'js/daysheet.js', 'js/deck.js', 'js/doc-css.js', 'js/documents.js', 'js/door.js', 'js/drive.js', 'js/feedback.js', 'js/files.js', 'js/form.js', 'js/from-gdex.js', 'js/gear-care.js', 'js/gear-photos.js', 'js/holds.js', 'js/ics.js', 'js/install.js', 'js/invoice-page.js', 'js/kv.js', 'js/last-played.js', 'js/legs.js', 'js/licence-config.js', 'js/licence-keys.js', 'js/licence-note.js', 'js/licence-state.js', 'js/licence-web.js', 'js/licence.js', 'js/link-pack.js', 'js/loadout.js', 'js/loans.js', 'js/lyrics-scroll.js', 'js/map.js', 'js/menu.js', 'js/merch-report.js', 'js/merch.js', 'js/mileage.js', 'js/mixnotes.js', 'js/model.js', 'js/money-currency.js', 'js/money-doc.js', 'js/money-pay.js', 'js/money.js', 'js/more-menu.js', 'js/next-shows.js', 'js/pages/acts.js', 'js/pages/backline.js', 'js/pages/bookings.js', 'js/pages/card.js', 'js/pages/insurance.js', 'js/pages/merch.js', 'js/pages/money.js', 'js/pages/people.js', 'js/pages/sessions.js', 'js/pages/settings.js', 'js/pages/songs.js', 'js/pages/tools.js', 'js/pages/venues.js', 'js/payment-plan.js', 'js/payouts.js', 'js/performances.js', 'js/pitches.js', 'js/plus.js', 'js/poster.js', 'js/prepaint.js', 'js/print.js', 'js/profit.js', 'js/qr.js', 'js/readiness.js', 'js/rehearsal-plan.js', 'js/release-notes.js', 'js/releases.js', 'js/repeat.js', 'js/requests.js', 'js/role-pick.js', 'js/roles.js', 'js/rooming.js', 'js/royalties.js', 'js/scouting.js', 'js/search-dates.js', 'js/search.js', 'js/set-fill.js', 'js/set-flow.js', 'js/setlist.js', 'js/show-common.js', 'js/songbook.js', 'js/stage-click.js', 'js/stage.js', 'js/stand-ins.js', 'js/start.js', 'js/store.js', 'js/sun.js', 'js/sync.js', 'js/tax-pack.js', 'js/tax.js', 'js/terms.js', 'js/ticket-sales.js', 'js/ticket-view.js', 'js/tickets.js', 'js/tip-jar.js', 'js/tools-meter.js', 'js/tools-metronome.js', 'js/tools-tempo.js', 'js/tools-timer.js', 'js/tools-tuner.js', 'js/tools-ui.js', 'js/tour-budget.js', 'js/tour.js', 'js/tours.js', 'js/trash.js', 'js/tutorials.js', 'js/update.js', 'js/util.js', 'js/venues-rules.js', 'js/version.js', 'js/whats-new.js', 'js/wishes.js', 'js/year.js', 'css/acts.css', 'css/backline.css', 'css/bookings.css', 'css/card.css', 'css/daysheet.css', 'css/licence.css', 'css/menu.css', 'css/merch.css', 'css/money.css', 'css/more.css', 'css/people.css', 'css/plus.css', 'css/search.css', 'css/settings.css', 'css/show.css', 'css/songs.css', 'css/studio.css', 'css/tickets.css', 'css/tools.css', 'vendor/qrcode.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-256.png', 'icons/icon-512.png', 'icons/icon-64.png', 'icons/icon.svg',
];
const shellKeys = new Set(SHELL.map(p => new URL(p, self.registration.scope).href));
// Addresses the site's Worker answers (cloudflare/worker.mjs): never the app, never cached. The same list as
// WORKER_ROUTES in tools/site-files.mjs (07-groundwork checks).
const WORKER_ROUTES = ['/buy', '/licence/*'];
const workerRoute = u => { const base = new URL(self.registration.scope).pathname.replace(/\/$/, ''); return u.origin === location.origin && WORKER_ROUTES.some(r => (r.endsWith('/*') ? u.pathname.startsWith(base + r.slice(0, -1)) : u.pathname === base + r)); };
const keyOf = req => { const u = new URL(req.url); u.search = ''; u.hash = ''; return u.href; };

// Precache with cache: 'no-cache': every file is revalidated with the server, never taken from the browser's HTTP cache
// on trust, so a build is never a mix.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});
const dropOld = () => caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('tourbook-') && k !== CACHE) || k.startsWith('gdex-')).map(k => caches.delete(k))));
self.addEventListener('activate', e => { e.waitUntil(dropOld().then(() => self.clients.claim())); });
self.addEventListener('message', e => {
  if (e.data === 'skip-waiting') self.skipWaiting();
  else if (e.data === 'cleanup') e.waitUntil(dropOld());
  else if (e.data === 'build' && e.source) e.source.postMessage({ type: 'build', build: BUILD });
});

let tidied = false;
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (url.pathname.includes('/__tourbook/')) return; // the desktop app's sign-in page, never the app
  if (workerRoute(url)) return;                  // the shop and the licence server always answer for themselves
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const key = keyOf(req);
  if (!tidied) { tidied = true; e.waitUntil(dropOld()); }
  e.respondWith(caches.open(CACHE).then(async c => {
    if (req.mode === 'navigate' || shellKeys.has(key)) {
      // The app's own files: this build's copy, always. New files come with a new build.
      const hit = await c.match(key) || await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && new URL(req.url).pathname.endsWith('/') ? await c.match('./') : null);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok) c.put(key, r.clone()); return r;
    }
    // Anything else of ours: cached copy at once, refreshed in the background.
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
