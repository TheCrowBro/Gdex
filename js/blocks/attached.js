// Files on a booking (docs/developers.md, The thirty, 08): the contract, the stage plan or the parking pass, kept as
// pictures and PDFs with the booking (js/files.js). Opened, a file shows its size and date and can be renamed.
import { h } from '../util.js';
import { filesOf, fileStrip, FILE_LIMITS } from '../files.js';

export default {
  id: 'attached', title: 'Files', icon: '📎', order: 90, kinds: ['show', 'session', 'rehearsal', 'other'],
  summary(b) { const n = filesOf('booking', b.id).length; return n ? (n === 1 ? '1 file' : `${n} files`) : 'No files yet'; },
  render(b) {
    const strip = fileStrip('booking', b.id, { key: 'bk-files', empty: 'Keep the contract, stage plan or parking pass here, as a photo or a PDF.', label: 'Files on this booking' });
    if (filesOf('booking', b.id).length >= FILE_LIMITS.perOwner) strip.append(h('p', { class: 'small muted' }, `That’s ${FILE_LIMITS.perOwner} files, as many as fit here. Delete one to add another.`));
    return strip;
  },
  tutorial: [
    { title: 'Files', text: 'Keep the contract, stage plan or parking pass with the booking: take a photo, or add a picture or a PDF. Tap one to open or rename it.', target: ['#bk-files-photo-btn', '#blk-attached .fl-list', '#blk-attached'] },
  ],
};
