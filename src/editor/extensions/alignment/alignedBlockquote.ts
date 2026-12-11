import Blockquote from '@tiptap/extension-blockquote'
import { mergeAttributes } from '@tiptap/core'
import { alignmentAttributes } from './alignAttributes'

/**
 * Blockquote with a text-align attribute.
 *
 * Extends Tiptap's Blockquote (instead of a bare `Node.create`) so the node keeps its commands
 * (`setBlockquote`, `toggleBlockquote`, `unsetBlockquote`), the Mod-Shift-B shortcut and the `> ` input rule.
 * The previous bare node had no commands, so the toolbar Blockquote button and the quick-actions "Quote"
 * style threw "toggleBlockquote is not a function".
 */
export const AlignedBlockquote = Blockquote.extend({
  addAttributes() {
    return alignmentAttributes
  },
  parseHTML() {
    return [
      {
        tag: 'blockquote',
        getAttrs: element => ({
          textAlign: (element as HTMLElement).style.textAlign || null,
        }),
      },
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['blockquote', mergeAttributes(HTMLAttributes), 0]
  },
})
