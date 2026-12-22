// Travel & hotels (docs/layout.md; docs/developers.md, The thirty).
import { h } from '../util.js';

export default {
  id: 'travel', title: 'Travel & hotels', icon: '🧳', order: 18, kinds: ['show', 'session', 'rehearsal', 'other'], ready: false,
  summary() { return ''; },
  render() { return h('p', { class: 'muted' }, ''); },
};
