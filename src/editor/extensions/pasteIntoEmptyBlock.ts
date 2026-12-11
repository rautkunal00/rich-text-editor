import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
/**
 * Pastes a closed slice (a copied document or block range: the slice is not open at its start) INTO an empty
 * paragraph by replacing that paragraph. Without this, ProseMirror keeps the empty paragraph and fits the slice around it,
 * so copying a document that contains a table and pasting it into an empty editor leaves a stray empty paragraph.
 * Open slices (inline text, partial paragraphs) keep the default behavior.
 */
export const PasteIntoEmptyBlock = Extension.create({
  name: 'pasteIntoEmptyBlock',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pasteIntoEmptyBlock'),
        props: {
          handlePaste: (view, _event, slice) => {
            const { selection } = view.state;
            const { $from } = selection;
            const parent = $from.parent;
            if (!selection.empty || parent.type.name !== 'paragraph' || parent.content.size !== 0 || $from.depth !== 1) return false;
            if (slice.openStart !== 0 || slice.openEnd !== 0 || slice.content.childCount < 2) return false;
            const first = slice.content.firstChild!;
            // Only block content that cannot merge into the paragraph (tables, lists, ...): a heading/paragraph start fits fine.
            if (first.isTextblock) return false;
            const tr = view.state.tr.replaceRange($from.before(), $from.after(), slice);
            if (!tr.docChanged) return false;
            view.dispatch(tr.scrollIntoView().setMeta('uiEvent', 'paste'));
            return true;
          },
        },
      }),
    ];
  },
});
