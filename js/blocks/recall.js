// Session recall (docs/layout.md; docs/developers.md, The thirty).
import { h } from '../util.js';

export default {
  id: 'recall', title: 'Session recall', icon: '🎚️', order: 37, kinds: ['session'], ready: false,
  summary() { return ''; },
  render() { return h('p', { class: 'muted' }, ''); },
};
