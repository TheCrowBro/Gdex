// Tourbook's release notes, newest first: what a person meets that is new or changed, in their words, not the code's.
// Before each publish, add an entry at the top with the next id (one more than the top one) and the day it goes live.
// Keep each bullet short and simple, check the grammar, and put anything too long to explain under `more` (shown
// folded under "and more"). js/whats-new.js shows the entries a device has not seen yet, once, after an update.
//   { id, date: 'YYYY-MM-DD', bullets: ['…'], more: ['…'] }
export const NOTES = [
  {
    id: 5, date: '2026-12-23',
    bullets: [
      'Every menu is now in alphabetical order, so things are easier to find.',
      'Tourbook still opens on your calendar.',
    ],
    more: ['This covers the sections, ☰ Menu, ⋯ More, Settings and Tools.'],
  },
  {
    id: 4, date: '2026-12-22',
    bullets: [
      'Clearer, fuller terms of service and privacy policy. Find both under Settings → About.',
      'On a new device, money starts in your country’s currency. Yours stays as it is.',
      'Stage view warns you about flashing light before its click starts for the first time.',
    ],
    more: [
      'The terms now cover contracts, drive times, costs, royalties, contacts and the other new tools.',
      'The privacy policy now lists the files and photos you keep, and your privacy rights.',
    ],
  },
  {
    id: 3, date: '2026-12-22',
    bullets: [
      'Thirty new tools, mostly tucked under ⋯ More, so your pages stay simple.',
      'Tours: group a run of shows, with its dates, days off, drive times and fees.',
      'Stage view: your setlist one song at a time, large enough to read on stage.',
      'Costs & receipts: keep a photo of the receipt with each cost.',
      'Who’s away: Tourbook warns you when a booking lands on a day someone can’t play.',
      'Your year in gigs: see your year on one card, and share it as a picture.',
    ],
    more: [
      'Pitches: keep track of the venues you’ve asked for a show, and who to chase.',
      'Import a calendar: bring in dates from Google, Apple or Outlook, and choose which to add.',
      'Repeat a booking every week, 2 weeks or month, and undo it if you change your mind.',
      'Holds can be 1st, 2nd or 3rd, with a date to decide by.',
      'Travel & hotels: add vans, flights, trains and hotels to a booking and its day sheet.',
      'Files: keep the contract, stage plan or parking pass with a booking.',
      'Contracts: turn a show’s deal into a plain-language agreement to print and sign.',
      'A click in Stage view: the metronome at each song’s own tempo, or a silent flash.',
      'Load-out: tick the gear back into the van so nothing is left behind.',
      'Door mode: tick guests in with one tap, plus-ones included.',
      'Show report: note how a show went. What to fix comes back next time you play there.',
      'Mileage: log your trips and see what they are worth at your own rate.',
      'Profit by show: see what you kept from each show and tour.',
      'Tick who’s been paid after a show, and see who you still owe.',
      'Merch report: see your best sellers and what to reorder.',
      'Change a song’s key, or pick a capo, and see the chords to play.',
      'Releases: pick a release day and get a short list of jobs with dates.',
      'Royalty checklist: tick where each song is registered.',
      'Mix notes: write what to change at 1:23, and tick it off when it’s fixed.',
      'Session recall: note each source’s mic, preamp and settings, with photos.',
      'Gear care: log new strings and repairs, and see what’s due next.',
      'Gear photos: print them with your inventory, or make a theft report.',
      'Import contacts: bring people in from your phone or a spreadsheet.',
      'Wish list: keep the bands you want to see, and see when one is on your calendar.',
    ],
  },
  {
    id: 2, date: '2026-12-13',
    bullets: [
      'New Merch section: keep your stock and sell at shows. Each sale comes off your stock.',
      'Clothing is counted by size, from S to XXL.',
      'Producers and managers keep separate merch for each act.',
      'Audiophiles can add their ticket to a gig, as a photo or a file.',
      'A simpler top bar: 🔍 to search, and ☰ for the menu.',
      'Send us feedback from the menu or from Settings.',
    ],
    more: [
      'Presets for things usually sold at shows: T-shirts, hoodies, vinyl, CDs, tote bags, posters and more.',
      'Sales from a show’s Merch box are added to that show’s settlement.',
      'A show’s page is tidier: its tools are under ⋯ More, and its boxes sit under short headings.',
      'Tourbook remembers which boxes you leave open on a show’s page.',
      'Less-used tools on many pages and boxes are now under ⋯ More.',
      'Tickets go into your backups and Google Drive with everything else.',
      'What’s new appears after each update, and stays in the menu and in Settings.',
    ],
  },
  {
    id: 1, date: '2026-12-03',
    bullets: [
      'Every role now starts with a short walkthrough: add your first act, venue and show.',
      'Type a band or venue straight into a show. Tourbook asks “Add to your lists?” for a new name.',
      'Google Drive is here: connect it in Settings → Backups to keep Tourbook the same on your phone and computer.',
      'Quotes and invoices use your country’s currency, and each one can have its own.',
      'Backup files now keep the day your free days started.',
    ],
    more: [
      'Each role’s start uses its own words: a producer adds an artist, a studio and a studio session, and an Audiophile adds a band, a venue and a gig.',
      'Already have your data somewhere? Tap “I have a backup file or Google Drive…” on any step to bring it in instead.',
      'Your buttons, forms and messages use your role’s words too, such as “+ New band” or “Gig added”.',
      'Google Drive also keeps a dated copy of your data each day, in a private Tourbook folder in your own Drive.',
      'Bringing back a backup file counts your free days from the earlier start, so they are never counted twice.',
      'Settings closes its sections again when you come back after 3 minutes or more away.',
      'Jack of Trades is now at the top of the list of roles.',
      'Settings no longer offers sample data. If this device has the sample, Settings → Sample data removes it in one go.',
      'Messages and the bars at the bottom of the screen no longer cover the start’s steps.',
      'Fixed two errors that showed in the browser’s console on every page.',
      'Many words across the app are shorter and clearer.',
    ],
  },
];
