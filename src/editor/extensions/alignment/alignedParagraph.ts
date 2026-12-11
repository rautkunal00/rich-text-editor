import Paragraph from '@tiptap/extension-paragraph'
import { mergeAttributes } from '@tiptap/core'
import { alignmentAttributes } from './alignAttributes'

/**
 * Paragraph with a text-align attribute that also parses `<div>` as a paragraph.
 *
 * Extends Tiptap's Paragraph so commands (`setParagraph`), the Mod-Alt-0 shortcut and the node priority come
 * from one definition. Previously StarterKit's paragraph and this node were both registered under the name
 * "paragraph"; the schema used this spec and the commands came from StarterKit's copy.
 */
const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'TABLE', 'BLOCKQUOTE', 'PRE', 'HR'])
// Direct children only: a descendant query is quadratic on deeply nested wrappers.
const hasBlockChild = (element: HTMLElement) => Array.from(element.children).some(child => BLOCK_TAGS.has(child.tagName))
export const AlignedParagraph = Paragraph.extend({
    addAttributes() {
        return alignmentAttributes
    },
    parseHTML() {
        return [
            {
                tag: 'p',
                getAttrs: element => ({
                    textAlign: (element as HTMLElement).style.textAlign || null,
                }),
            },
            {
                tag: 'div',
                // A <div> that wraps block content is only a container (web pages, Outlook, Docs): skipping it lets
                // its children parse as blocks instead of leaving an empty paragraph in front of them.
                getAttrs: element => (
                    hasBlockChild(element as HTMLElement)
                        ? false
                        : { textAlign: (element as HTMLElement).style.textAlign || null }
                ),
            },
        ]
    },
    renderHTML({ HTMLAttributes }) {
        return ['p', mergeAttributes(HTMLAttributes), 0]
    },
})
