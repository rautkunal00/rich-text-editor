import Heading from '@tiptap/extension-heading'
import { alignmentAttributes } from './alignAttributes'

/**
 * Heading with a text-align attribute.
 *
 * Extends Tiptap's Heading, so commands, shortcuts (Mod-Alt-1…6), `#` input rules, parse rules (h1–h6) and
 * rendering come from one definition. Previously StarterKit's heading and a bare `Node.create` were both
 * registered under the name "heading": the schema took parse/render rules from StarterKit's copy and the
 * attributes from both. This extension reproduces exactly that effective behavior, including the `level`
 * attribute written by getHTML() (removed again by sanitizeHTML in getContent()). The bare node's
 * "<p> with a large font-size becomes a heading" parse rule was never in effect and is not carried over.
 */
export const AlignedHeading = Heading.extend({
    addAttributes() {
        return {
            ...this.parent?.(),
            ...alignmentAttributes,
            level: {
                default: 1,
                rendered: true,
                parseHTML: (element: HTMLElement) => parseInt(element.tagName.toLowerCase().replace('h', ''), 10),
                renderHTML: (attributes: { level: number }) => ({ level: attributes.level }),
            },
        }
    },
})
