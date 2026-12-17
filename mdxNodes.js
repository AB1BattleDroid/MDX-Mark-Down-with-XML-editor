import { Node, Mark } from '@tiptap/core';

export const PageBreakNode = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-mdx-page-break="true"]' }];
  },
  renderHTML() {
    return [
      'div',
      { 'data-mdx-page-break': 'true', class: 'mdx-page-break' },
      'PAGE BREAK (</>)',
    ];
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

export const HighlightMark = Mark.create({
  name: 'mdxHighlight',
  addAttributes() {
    return {
      color: {
        default: '#fef08a',
        parseHTML: (el) => el.getAttribute('data-highlight') || el.style.backgroundColor || '#fef08a',
        renderHTML: (attrs) => ({
          'data-highlight': attrs.color,
          style: `background-color: ${attrs.color}; padding: 0 0.15em; border-radius: 2px;`,
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'mark[data-highlight]' }, { tag: 'span[data-highlight]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', HTMLAttributes, 0];
  },
});
