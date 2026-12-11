import { Extension } from '@tiptap/core';
import { Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
const LIST_TYPES = new Set(['bulletList', 'orderedList', 'taskList']);
/**
 * List behavior of paste.
 *
 * 1. A pasted list that starts with a list item used to merge its first item's text into the paragraph at the caret
 *    (`intro` + list `a, b` gave `introa` + list `b`), because the slice is open at its start. When the caret is at the end of a
 *    top-level, non-empty paragraph the list is now inserted after that paragraph as a whole.
 * 2. A pasted ordered list that lands directly after another ordered list starts at 1, so numbering restarted. It now continues
 *    the previous list (start = previous start + previous item count) unless the pasted list carries its own start number.
 */
export const PasteLists = Extension.create({
  name: 'pasteLists',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pasteListsFit'),
        props: {
          handlePaste: (view, event, slice) => {
            // Content copied from a ProseMirror editor carries its exact openness (data-pm-slice): copying part of a list item
            // must still paste as text. Only foreign HTML (web pages, Word, Docs) is fitted as whole lists.
            if (event.clipboardData?.getData('text/html').includes('data-pm-slice')) return false;
            const { selection } = view.state;
            const { $from } = selection;
            const first = slice.content.firstChild;
            if (!first || !LIST_TYPES.has(first.type.name) || slice.openStart === 0) return false;
            if (!selection.empty || $from.depth !== 1 || $from.parent.type.name !== 'paragraph') return false;
            if ($from.parent.content.size === 0 || $from.parentOffset !== $from.parent.content.size) return false;
            const closed = new Slice(slice.content, 0, 0);
            const tr = view.state.tr.replace($from.after(), $from.after(), closed);
            if (!tr.docChanged) return false;
            view.dispatch(tr.scrollIntoView().setMeta('uiEvent', 'paste'));
            return true;
          },
        },
      }),
      new Plugin({
        key: new PluginKey('pasteListsContinue'),
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((tr) => tr.getMeta('uiEvent') === 'paste' && tr.docChanged)) return null;
          // Range touched by the paste, in new-document coordinates.
          let from = Infinity;
          let to = -Infinity;
          for (const tr of transactions) {
            tr.mapping.maps.forEach((map, i) => {
              map.forEach((_a, _b, newStart, newEnd) => {
                // Map through the steps that follow this one in the same group.
                const mapped = tr.mapping.slice(i + 1);
                from = Math.min(from, mapped.map(newStart, -1));
                to = Math.max(to, mapped.map(newEnd, 1));
              });
            });
          }
          if (!Number.isFinite(from)) return null;
          const tr = newState.tr;
          newState.doc.nodesBetween(Math.max(0, from - 1), Math.min(newState.doc.content.size, to + 1), (node, pos, parent, index) => {
            if (node.type.name !== 'orderedList' || !parent || index === 0) return;
            const prev = tr.doc.nodeAt(pos - tr.doc.resolve(pos).parent.child(index - 1).nodeSize);
            const current = tr.doc.nodeAt(pos);
            if (!prev || !current || prev.type.name !== 'orderedList' || prev.type !== current.type) return;
            // Only a list that has no start number of its own continues the previous one.
            if ((current.attrs.start ?? 1) !== 1) return;
            const start = (prev.attrs.start ?? 1) + prev.childCount;
            tr.setNodeMarkup(pos, undefined, { ...current.attrs, start });
          });
          return tr.docChanged ? tr : null;
        },
      }),
    ];
  },
});
