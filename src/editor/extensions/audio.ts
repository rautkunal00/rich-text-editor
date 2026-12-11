import { Node, mergeAttributes } from '@tiptap/core'
import { sanitizeUrl } from '../security/urlPolicy'

/**
 * SECURITY: `src` is validated with the shared URL policy (http/https/relative only) when parsed from HTML and
 * again when rendered, so pasted HTML, stored JSON and programmatic commands cannot store `javascript:` or
 * `data:` audio sources. Only the `src` and `controls` attributes are ever rendered.
 */
const safeAudioSrc = (src: unknown): string | null => {
  const safe = sanitizeUrl(src, 'media')
  return safe ? safe : null
}

export const AudioNode = Node.create({
  name: 'audio',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (element: HTMLElement) => safeAudioSrc(element.getAttribute('src')) ?? '',
      },
      controls: { default: true },
    }
  },
  parseHTML() {
    return [{
      tag: 'audio',
      getAttrs: (element) => (safeAudioSrc((element as HTMLElement).getAttribute('src')) ? null : false),
    }]
  },
  renderHTML({ node }) {
    const src = safeAudioSrc(node.attrs.src)
    if (!src) return ['div', { 'data-audio-invalid': '' }]
    return ['audio', mergeAttributes({ src, controls: node.attrs.controls === false ? null : 'true' })]
  },
})
