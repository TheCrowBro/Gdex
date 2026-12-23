// The tools under ⋯ More, page by page, in one list (docs/layout.md: a page keeps its key facts and one main button; a tool
// used now and then goes under More, with a line saying what it does). A page asks plusItems(place) and adds them to its
// own More; plusSteps(place) is its walkthrough's one step about them. Each tool's code is fetched when it is opened.
//   { n, place, id, ico, label, sub, roles (the roles that have it: a layout, not the licence), file, fn, when(ctx), ready }
// ready: false keeps a tool that is not built yet off every menu. ctx: what the page passes (a booking's page: the booking).
import { h, toast, byName } from './util.js';
import { roleId, moneyShown, merchOn } from './roles.js';
import { gateWork } from './licence-state.js';
import { db } from './store.js';
import { moreButton } from './more-menu.js';

const WORK = ['all', 'producer', 'manager', 'band', 'solo'], FANS = ['all', 'scout', 'audiophile'];
export const PLUS = [
  { n: 1, place: 'calendar', id: 'px-tours', ico: '🚐', label: 'Tours', sub: 'Shows grouped into one run, with its totals', roles: WORK, file: './tours.js', fn: 'openTours', ready: true },
  { n: 9, place: 'calendar', id: 'px-pitches', ico: '📮', label: 'Pitches', sub: 'Venues you’ve asked, and who to chase', roles: WORK, file: './pitches.js', fn: 'openPitches', ready: true },
  { n: 10, place: 'calendar', id: 'px-import', ico: '📥', label: 'Import a calendar', sub: 'Dates from Google, Apple or Outlook', roles: null, file: './cal-import.js', fn: 'openCalImport', ready: true },
  { n: 6, place: 'booking', id: 'px-repeat', ico: '🔁', label: 'Repeat…', sub: 'The same booking every week or month', roles: null, when: b => !!b.date, file: './repeat.js', fn: 'openRepeat', ready: true },
  { n: 13, place: 'booking', id: 'px-loadout', ico: '📦', label: 'Load-out', sub: 'Tick the gear in, and back into the van', roles: WORK, when: b => (b.gear || []).length > 0, file: './loadout.js', fn: 'openLoadout', ready: true },
  { n: 28, place: 'people', id: 'px-contacts', ico: '📥', label: 'Import contacts', sub: 'From your phone or a spreadsheet', roles: null, file: './contacts-import.js', fn: 'openContactsImport', ready: true },
  { n: 4, place: 'people', id: 'px-away', ico: '🌴', label: 'Who’s away', sub: 'Dates people can’t play or work', roles: WORK, file: './away.js', fn: 'openAway', ready: true },
  { n: 22, place: 'songs', id: 'px-releases', ico: '💿', label: 'Releases', sub: 'Dates and jobs for each release', roles: WORK, file: './releases.js', fn: 'openReleases', ready: true },
  { n: 23, place: 'songs', id: 'px-royalties', ico: '©️', label: 'Royalty checklist', sub: 'Which songs are registered, and where', roles: WORK, when: () => db.songs.length > 0, file: './royalties.js', fn: 'openRoyalties', ready: true },
  { n: 26, place: 'backline', id: 'px-care', ico: '🔧', label: 'Gear care', sub: 'Strings, repairs and what’s due', roles: null, when: () => db.gear.length > 0, file: './gear-care.js', fn: 'openGearCare', ready: true },
  { n: 16, place: 'money', id: 'px-costs', ico: '🧾', label: 'Costs & receipts', sub: 'Every cost this year, with its receipt', roles: WORK, file: './costs.js', fn: 'openCosts', ready: true },
  { n: 17, place: 'money', id: 'px-mileage', ico: '🚗', label: 'Mileage', sub: 'Trips at your rate, for the accountant', roles: WORK, file: './mileage.js', fn: 'openMileage', ready: true },
  { n: 19, place: 'money', id: 'px-profit', ico: '📈', label: 'Profit by show', sub: 'What you kept after costs', roles: WORK, file: './profit.js', fn: 'openProfit', ready: true },
  { n: 20, place: 'merch', id: 'px-merch-report', ico: '📊', label: 'Merch report', sub: 'Best sellers and what to reorder', roles: null, when: () => merchOn() && db.merch.length > 0, file: './merch-report.js', fn: 'openMerchReport', ready: true },
  { n: 30, place: 'acts', id: 'px-wishes', ico: '⭐', label: 'Wish list', sub: 'Bands you want to see', roles: FANS, file: './wishes.js', fn: 'openWishes', ready: true },
  { n: 29, place: 'acts', id: 'px-year', ico: '🎆', label: 'Your year in gigs', sub: 'Bands, venues and top scores, to share', roles: FANS, when: () => db.acts.some(a => a && Array.isArray(a.seen) && a.seen.length > 0), file: './year.js', fn: 'openYear', ready: true },
  // The next thirty (docs/developers.md).
  { n: 35, place: 'calendar', id: 'px-rehearse', ico: '🎯', label: 'Rehearsal planner', sub: 'What to run next time, and for how long', roles: WORK, file: './rehearsal-plan.js', fn: 'openRehearsalPlan', ready: true },
  { n: 48, place: 'calendar', id: 'px-compare', ico: '⚖️', label: 'Compare offers', sub: 'Two deals side by side, and which leaves you more', roles: WORK, file: './compare.js', fn: 'openCompare', ready: true },
  { n: 55, place: 'calendar', id: 'px-next', ico: '📣', label: 'Next shows text', sub: 'Your dates, ready to paste anywhere', roles: WORK, file: './next-shows.js', fn: 'openNextShows', ready: true },
  { n: 39, place: 'booking', id: 'px-calls', ico: '🪪', label: 'Call sheets', sub: 'Each person’s times, travel and room, to send', roles: WORK, when: b => (b.people || []).length > 0 && b.status !== 'cancelled', file: './call-sheets.js', fn: 'openCallSheets', ready: true },
  { n: 54, place: 'booking', id: 'px-poster', ico: '🖼️', label: 'Show poster', sub: 'A picture of this show to share', roles: WORK, when: b => b.kind === 'show' && !!b.date && b.status !== 'cancelled', file: './poster.js', fn: 'openPoster', ready: false },
  { n: 42, place: 'people', id: 'px-documents', ico: '🛂', label: 'Documents', sub: 'When passports, visas and permits run out', roles: WORK, file: './documents.js', fn: 'openDocuments', ready: true },
  { n: 43, place: 'people', id: 'px-standins', ico: '🙋', label: 'Stand-ins', sub: 'Who can cover, and the songs they know', roles: WORK, file: './stand-ins.js', fn: 'openStandIns', ready: true },
  { n: 36, place: 'songs', id: 'px-ready', ico: '🚦', label: 'Song readiness', sub: 'Who knows which songs', roles: WORK, when: () => db.songs.length > 0, file: './readiness.js', fn: 'openReadiness', ready: true },
  { n: 37, place: 'songs', id: 'px-songbook', ico: '📖', label: 'Songbook', sub: 'Print a whole set’s words and chords', roles: WORK, when: () => db.songs.length > 0, file: './songbook.js', fn: 'openSongbook', ready: true },
  { n: 53, place: 'songs', id: 'px-performed', ico: '📜', label: 'Performance list', sub: 'Songs played live, for royalty claims', roles: WORK, when: () => db.setlists.length > 0, file: './performances.js', fn: 'openPerformances', ready: true },
  { n: 57, place: 'songs', id: 'px-album', ico: '🎚️', label: 'Album board', sub: 'Each song from demo to mastered', roles: WORK, when: () => db.songs.length > 0, file: './album-board.js', fn: 'openAlbumBoard', ready: false },
  { n: 45, place: 'backline', id: 'px-cases', ico: '🧳', label: 'Case list', sub: 'What’s in each case, and what it weighs', roles: WORK, when: () => db.gear.length > 0, file: './cases.js', fn: 'openCases', ready: false },
  { n: 46, place: 'backline', id: 'px-loans', ico: '🤝', label: 'Loan log', sub: 'Who has your gear, and when it’s due', roles: null, when: () => db.gear.length > 0, file: './loans.js', fn: 'openLoans', ready: true },
  { n: 49, place: 'money', id: 'px-commission', ico: '🤵', label: 'Commission', sub: 'What a manager or agent is owed', roles: WORK, file: './commission.js', fn: 'openCommission', ready: false },
  { n: 50, place: 'money', id: 'px-tax', ico: '🗂️', label: 'Tax pack', sub: 'The year’s records in one download', roles: WORK, file: './tax-pack.js', fn: 'openTaxPack', ready: true },
  { n: 56, place: 'card', id: 'px-tip', ico: '💸', label: 'Tip jar', sub: 'A QR code for the stage or merch table', roles: WORK, file: './tip-jar.js', fn: 'openTipJar', ready: true },
  { n: 56, place: 'merch', id: 'px-tip-merch', ico: '💸', label: 'Tip jar', sub: 'A QR code to show or print for the table', roles: WORK, when: () => merchOn() && db.merch.length > 0, file: './tip-jar.js', fn: 'openTipJar', ready: true },
  { n: 58, place: 'acts', id: 'px-scouting', ico: '🔭', label: 'Scouting board', sub: 'Acts side by side, from watching to signed', roles: ['all', 'scout', 'producer', 'manager'], when: () => db.acts.length > 0, file: './scouting.js', fn: 'openScouting', ready: true },
  { n: 59, place: 'acts', id: 'px-buddies', ico: '🍻', label: 'Gig buddies', sub: 'Who you went with, and who owes what', roles: FANS, file: './buddies.js', fn: 'openBuddies', ready: true },
];
const MONEY = ['money'];
const shown = (p, place, ctx) => p.ready && p.place === place && (!p.roles || p.roles.includes(roleId())) && (!MONEY.includes(place) || moneyShown()) && (!p.when || p.when(ctx));
export function runPlus(id, ctx) {
  const p = PLUS.find(x => x.id === id); if (!p) return;
  const go = () => import(p.file).then(m => m[p.fn](ctx), e => { console.error(e); toast('That could not be loaded. Check the connection and try again.'); });
  if (p.roles === WORK) return gateWork(go);
  return go();
}
// The rows for a page's More (js/more-menu.js, which puts them in order by name).
export const plusItems = (place, ctx) => PLUS.filter(p => shown(p, place, ctx)).map(p => ({ ico: p.ico, label: p.label, sub: p.sub, id: p.id, onclick: () => runPlus(p.id, ctx) }));
// The page's walkthrough step about them, or nothing: [ { title, text, target } ].
export function plusSteps(place, target, ctx) {
  const list = byName(PLUS.filter(p => shown(p, place, ctx)), p => p.label);
  return list.length ? [{ title: list.length === 1 ? list[0].label : 'More tools', text: `Under More: ${list.map(p => `${p.label} (${p.sub.charAt(0).toLowerCase()}${p.sub.slice(1)})`).join('; ')}.`, target: [target] }] : [];
}
// One line that shows only when something is due (docs/layout.md): a page draws it under its head, and nothing otherwise.
export const dueLine = (text, onclick, id) => (text ? h('button', { type: 'button', class: 'due-line', id, onclick }, h('span', null, text), h('span', { 'aria-hidden': 'true' }, '›')) : null);
// A page head's end for a page whose More holds only these tools: the main button, with More before it when there is any.
export function withMore(place, name, fk, main) {
  const more = moreButton(plusItems(place), { name, fk });
  return more ? h('div', { class: 'more-head' }, more, main) : main;
}
