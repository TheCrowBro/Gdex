// Every block a booking page can show, in one list (docs/developers.md → Booking blocks). js/pages/bookings.js draws the
// ones whose kinds include the booking's kind, sorted by order: the ones the role uses as boxes, and the ones it hides in
// one closed "More boxes" fold below them.
import { blockShown, blockFolded } from '../roles.js';
import lineup from './lineup.js';
import advance from './advance.js';
import notes from './notes.js';
import deal from './deal.js';
import running from './running.js';
import guests from './guests.js';
import settlement from './settlement.js';
import daysheet from './daysheet.js';
import setlist from './setlist.js';
import money from './money.js';
import budget from './budget.js';
import clock from './clock.js';
import takes from './takes.js';
import worksongs from './worksongs.js';
import deliverables from './deliverables.js';
import tickets from './tickets.js'; // the Audiophile's own (js/roles.js ticketsShown): no other role sees it
import merch from './merch.js';
import travel from './travel.js';
import attached from './attached.js';
import report from './report.js';
import recall from './recall.js';

export const BLOCKS = [lineup, advance, notes, deal, running, guests, settlement, daysheet, setlist, money, budget, clock, takes, worksongs, deliverables, tickets, merch, travel, attached, report, recall].filter(x => x.ready !== false).sort((a, b) => a.order - b.order);
// The boxes for a kind of booking, without the ones the role does not use (js/roles.js: hide). Their data stays.
// A block with when(b) is drawn only for the bookings it answers for (a show report, once the show is over): pass the booking.
const fits = (x, b) => !b || !x.when || x.when(b);
export const blocksFor = (kind, b = null) => BLOCKS.filter(x => (x.kinds || []).includes(kind) && blockShown(x.id) && fits(x, b));
// The boxes for a kind that the role keeps under "More boxes" (still drawn, closed, in the fold). A money box for a role
// without money is not among them: it is left off the page altogether (js/roles.js: blockFolded).
export const foldedFor = (kind, b = null) => BLOCKS.filter(x => (x.kinds || []).includes(kind) && blockFolded(x.id) && fits(x, b));
// Every box for a kind that is not among the shown ones: the folded ones and the ones left off.
export const hiddenFor = kind => BLOCKS.filter(x => (x.kinds || []).includes(kind) && !blockShown(x.id));

// The headings a booking's boxes go under (Vdex's foldGroup look, quiet h3s that do not fold), in the default order
// (Jack of Trades'): a role may put them in its own order (js/roles.js pages.bookings.groups) or have none (false).
// Each block's group is set here, by its id, so the block files stay as they are; a block of its own may carry one.
export const GROUPS = [['day', 'The day'], ['music', 'Music'], ['people', 'People & gear'], ['delivery', 'Delivery'], ['money', 'Money'], ['notes', 'Notes & tickets']];
const GROUP_OF = {
  advance: 'day', running: 'day', daysheet: 'day', clock: 'day', travel: 'day',
  setlist: 'music', worksongs: 'music', takes: 'music', recall: 'music',
  lineup: 'people', guests: 'people',
  deliverables: 'delivery',
  deal: 'money', settlement: 'money', merch: 'money', budget: 'money', money: 'money',
  tickets: 'notes', attached: 'notes', report: 'notes', notes: 'notes',
};
for (const x of BLOCKS) if (!x.group) x.group = GROUP_OF[x.id] || 'notes';
