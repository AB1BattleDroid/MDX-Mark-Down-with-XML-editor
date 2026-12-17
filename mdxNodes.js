import { Node } from '@tiptap/core';

export const PageBreakNode = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-mdx-page-break="true"]' }];
  },
  renderHTML() {
    return ['div', { 'data-mdx-page-break': 'true', class: 'mdx-page-break' }, 'PAGE BREAK (</>)'];
  },
});

export const SizeStepNode = Node.create({
  name: 'sizeStep',
  group: 'inline',
  inline: true,
  content: 'inline*',
  addAttributes() {
    return {
      delta: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-size-delta') || 0),
        renderHTML: (attrs) => ({
          'data-size-delta': String(attrs.delta),
          style: `font-size: calc(1em + (${attrs.delta}) * 1pt);`,
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-size-delta]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});
