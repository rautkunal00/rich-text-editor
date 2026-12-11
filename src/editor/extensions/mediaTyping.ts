import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, NodeSelection, TextSelection } from '@tiptap/pm/state';

const MEDIA_NODES = new Set(['resizableImage', 'image', 'video', 'iframe', 'audio']);

/**
 * Typing while an image or video is selected (a NodeSelection — e.g. right
 * after clicking it) would, by ProseMirror's default, *replace* the media with
 * the typed character. Instead, keep the media and put the text right after it:
 *
 * - inline media (images and videos): the text goes directly after it, on the
 *   same line;
 * - block media: the text goes into a paragraph after it.
 *
 * Backspace/Delete still remove selected media; only character input changes.
 */
export const KeepMediaOnType = Extension.create({
  name: 'keepMediaOnType',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('keepMediaOnType'),
        props: {
          handleTextInput: (view, _from, _to, text) => {
            const { state } = view;
            const { selection } = state;
            if (!(selection instanceof NodeSelection) || !MEDIA_NODES.has(selection.node.type.name)) return false;

            const after = selection.to;
            const tr = state.tr;

            if (selection.node.isInline) {
              tr.insertText(text, after);
              tr.setSelection(TextSelection.create(tr.doc, after + text.length));
            } else {
              const next = state.doc.resolve(after).nodeAfter;
              if (next && next.type.name === 'paragraph' && next.content.size === 0) {
                // Reuse an empty paragraph right after the block (e.g. the trailing one).
                tr.insertText(text, after + 1);
                tr.setSelection(TextSelection.create(tr.doc, after + 1 + text.length));
              } else {
                const paragraph = state.schema.nodes.paragraph.create(null, state.schema.text(text));
                tr.insert(after, paragraph);
                tr.setSelection(TextSelection.create(tr.doc, after + 1 + text.length));
              }
            }
            view.dispatch(tr.scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});
