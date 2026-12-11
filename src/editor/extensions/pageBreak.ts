import { Node, mergeAttributes, Command } from '@tiptap/core';
import { TextSelection } from 'prosemirror-state';

export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: false,

  parseHTML() {
    // Above the default rule priority (50): the paragraph node also parses every <div>.
    return [{ tag: 'div[data-page-break]', priority: 60 }];
  },

  // An atom (leaf) node must not render a content hole ("0"): with it, getHTML()/getContent() threw
  // "Content hole not allowed in a leaf node spec" as soon as a page break was in the document.
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, {
      'data-page-break': '',
      class: 'page-break',
    })];
  },

  addCommands() {
    return {
      insertPageBreak:
        (): Command =>
        ({ state, dispatch }) => {
          const { $from } = state.selection;
          const position = $from.after();

          const pageBreakNode = this.type.create();
          const paragraphNode = state.schema.nodes.paragraph?.create();

          if (!paragraphNode) {
            console.error('Paragraph node is not available in the schema.');
            return false;
          }

          let tr = state.tr
            .insert(position, pageBreakNode)
            .insert(position + pageBreakNode.nodeSize, paragraphNode);

          const resolvedPos = tr.doc.resolve(position + pageBreakNode.nodeSize + 1);
          tr = tr.setSelection(TextSelection.near(resolvedPos));

          dispatch?.(tr);
          return true;
        },
    };
  },
});
