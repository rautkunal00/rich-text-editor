import { Node, mergeAttributes } from '@tiptap/core'
import { IFRAME_ALLOW, IFRAME_SANDBOX, createPlayerIframe, createVideoCard, parseVideoUrl } from './video'

/**
 * Legacy `iframe` node (kept so existing JSON content and the `insertMedia({ type: 'video' })` command keep working).
 *
 * SECURITY: this node used to accept any `<iframe>` with any `src` and a `sandbox` of
 * `allow-scripts allow-same-origin ...`. A pasted `<iframe src="javascript:...">` then ran script in the editor's
 * document, which has the host page's origin (the editor lives in a shadow root of the host page).
 * Now:
 *  - only YouTube-nocookie / Vimeo player URLs normalized by `parseVideoUrl` are accepted, on parse AND on render
 *    (so programmatic or stored JSON content cannot bypass the check);
 *  - `sandbox`, `allow` and `referrerpolicy` are fixed constants and are never read from content.
 * Do not widen the accepted URLs or read `sandbox`/`srcdoc` from content without a security review.
 */
const safeEmbedSrc = (src: unknown): string | null => {
    if (typeof src !== 'string') return null
    const parsed = parseVideoUrl(src)
    return parsed && parsed.kind === 'iframe' ? parsed.src : null
}

export const IframeNode = Node.create({
    name: 'iframe',
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
        return {
            src: {
                default: '',
                parseHTML: (element: HTMLElement) => safeEmbedSrc(element.getAttribute('src')) ?? '',
            },
            frameborder: { default: 0 },
            allowfullscreen: { default: true },
        }
    },
    parseHTML() {
        return [{
            tag: 'iframe',
            // Reject (drop) any iframe whose src is not an allow-listed video player URL.
            getAttrs: (element) => (safeEmbedSrc((element as HTMLElement).getAttribute('src')) ? null : false),
        }]
    },
    renderHTML({ node }) {
        const src = safeEmbedSrc(node.attrs.src)
        if (!src) return ['div', { 'data-video-invalid': '' }]
        return ['iframe', mergeAttributes({
            src,
            frameborder: '0',
            allowfullscreen: 'true',
            allow: IFRAME_ALLOW,
            sandbox: IFRAME_SANDBOX,
            referrerpolicy: 'strict-origin-when-cross-origin',
            loading: 'lazy',
        })]
    },
    // Click-to-play in the editor (IFRAME_REMOVAL_PLAN §14): a card of the size the bare player iframe had
    // (300 x 150, the browser default). Stored HTML (renderHTML above) is unchanged.
    addNodeView() {
        if (typeof document === 'undefined') return null
        return ({ node }) => {
            const src = safeEmbedSrc(node.attrs.src)
            const box = document.createElement('div')
            box.setAttribute('data-video-embed', '')
            box.style.cssText = 'display: inline-block; position: relative; width: 300px; height: 150px; max-width: 100%;'
            if (!src) {
                box.setAttribute('data-video-invalid', '')
                return { dom: box }
            }
            const card = createVideoCard(document, src, () => card.replaceWith(createPlayerIframe(document, src, true)))
            box.appendChild(card)
            const button = card.querySelector('.wolken-video-play') as HTMLElement
            return {
                dom: box,
                stopEvent: (event: Event) => button.isConnected && button.contains(event.target as globalThis.Node),
                ignoreMutation: () => true,
            }
        }
    },
})
