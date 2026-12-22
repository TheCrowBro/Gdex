// Show report (docs/layout.md; docs/developers.md, The thirty).
import { h } from '../util.js';

export default {
  id: 'report', title: 'Show report', icon: '📝', order: 92, kinds: ['show'], ready: false,
  summary() { return ''; },
  render() { return h('p', { class: 'muted' }, ''); },
};
