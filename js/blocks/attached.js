// Files (docs/layout.md; docs/developers.md, The thirty).
import { h } from '../util.js';

export default {
  id: 'attached', title: 'Files', icon: '📎', order: 90, kinds: ['show', 'session', 'rehearsal', 'other'], ready: false,
  summary() { return ''; },
  render() { return h('p', { class: 'muted' }, ''); },
};
