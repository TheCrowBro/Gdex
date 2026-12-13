// Tourbook's release notes, newest first: what a person meets that is new or changed, in their words, not the code's.
// Before each publish, add an entry at the top with the next id (one more than the top one) and the day it goes live.
// Keep each bullet short and simple, check the grammar, and put anything too long to explain under `more` (shown
// folded under "and more"). js/whats-new.js shows the entries a device has not seen yet, once, after an update.
//   { id, date: 'YYYY-MM-DD', bullets: ['…'], more: ['…'] }
export const NOTES = [
  {
    id: 1, date: '2026-12-03',
    bullets: [
      'Every role now starts with a short walk-through: add your first act, venue and show.',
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
