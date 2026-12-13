import { Node, mergeAttributes, InputRule } from '@tiptap/core';
import { ResizableImageView } from '../plugin/resizableImageView';
import { NodeSelection } from 'prosemirror-state';
import { safeImageSrc } from '../security/urlPolicy';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    resizableImage: {
      /** Inserts an image node into the document */
      setImage: (attrs: { src: string; alt?: string; title?: string; width?: number | null; height?: number | null }) => ReturnType;
      /** Updates attributes of the active or selected image */
      updateImage: (attrs: { src?: string; alt?: string; title?: string; width?: number | null; height?: number | null }) => ReturnType;
    };
  }
}

export interface ResizableImageOptions {
    allowBase64: boolean;
}

/*
 * SECURITY: every image source goes through safeImageSrc (src/editor/security/urlPolicy.ts). The check runs when
 * parsing HTML, when rendering, in the node view, in the setImage/updateImage commands and in the Markdown input
 * rule, so paste, Markdown, stored JSON and API calls all hit the same check. Do not bypass it when adding new ways
 * to create images.
 */
export { safeImageSrc };

/** Width/height are rendered as attributes; only positive integers are written. */
const toDimension = (value: unknown): number | null => {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

const imageInputRegex = /(?:^|\s)(!\[([^\]]*)\]\((\S+?)(?:\s+["'](\S+)["'])?\))$/;

export const ResizableImage = Node.create<ResizableImageOptions>({
    name: 'resizableImage',

    group: 'inline',
    inline: true,
    draggable: true,
    selectable: true,

    addOptions() {
        return {
            allowBase64: true,
        };
    },

    addAttributes() {
        return {
            src: {
                default: null,
                // Re-validated at render time: updateAttributes() and JSON content bypass parseHTML.
                renderHTML: (attributes: Record<string, unknown>) => {
                    const src = safeImageSrc(attributes.src, this.options.allowBase64);
                    return src ? { src } : {};
                },
            },
            alt: {
                default: null,
            },
            title: {
                default: null,
            },
            width: {
                default: null,
                renderHTML: (attributes: Record<string, unknown>) => {
                    const width = toDimension(attributes.width);
                    return width ? { width } : {};
                },
            },
            height: {
                default: null,
                renderHTML: (attributes: Record<string, unknown>) => {
                    const height = toDimension(attributes.height);
                    return height ? { height } : {};
                },
            },
        };
    },

    // Markdown `![alt](src "title")`. Pasted Markdown used to lose its images (only the alt text arrived).
    markdownTokenName: 'image',

    parseMarkdown(token, helpers) {
        const src = safeImageSrc(token.href, this.options.allowBase64);
        // An unsafe source keeps the alt text, like an unsafe link keeps its text.
        if (!src) return token.text ? { type: 'text', text: token.text } : [];
        return helpers.createNode(this.name, { src, alt: token.text || null, title: token.title || null });
    },

    renderMarkdown(node) {
        const { src, alt, title } = node.attrs ?? {};
        if (!src) return '';
        const safeAlt = String(alt ?? '').replace(/[\[\]]/g, '');
        const safeTitle = String(title ?? '').replace(/["\n]/g, '');
        return `![${safeAlt}](${src}${safeTitle ? ` "${safeTitle}"` : ''})`;
    },

    parseHTML() {
        return [
            {
                tag: 'img[src]',
                getAttrs: (element) => {
                    const el = element as HTMLImageElement;
                    const src = safeImageSrc(el.getAttribute('src'), this.options.allowBase64);
                    // Images with an unsafe source are dropped instead of kept with a dangerous src.
                    if (!src) return false;
                    const widthAttr = el.getAttribute('width');
                    const heightAttr = el.getAttribute('height');
                    const styleWidth = el.style.width ? parseInt(el.style.width, 10) : null;
                    const styleHeight = el.style.height && el.style.height !== 'auto' ? parseInt(el.style.height, 10) : null;

                    return {
                        src,
                        alt: el.getAttribute('alt'),
                        title: el.getAttribute('title'),
                        width: widthAttr ? parseInt(widthAttr, 10) : styleWidth,
                        height: heightAttr ? parseInt(heightAttr, 10) : styleHeight,
                    };
                },
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        return ['img', mergeAttributes(HTMLAttributes)];
    },

    addInputRules() {
        return [
            new InputRule({
                find: imageInputRegex,
                handler: ({ state, range, match }) => {
                    const [full, syntax, alt, src, title] = match;
                    if (!syntax || !src || !safeImageSrc(src, this.options.allowBase64)) return null;
                    const from = range.from + full.lastIndexOf(syntax);
                    state.tr.replaceWith(from, range.to, this.type.create({ src, alt, title: title ?? null }));
                    state.tr.scrollIntoView();
                    return undefined;
                },
            }),
        ];
    },

    addNodeView() {
        return ({ node, editor, getPos, view }) => {
            return new ResizableImageView({ node, editor, getPos: getPos as () => number, view });
        };
    },

    addCommands() {
        return {
            setImage:
                (attrs) =>
                    ({ commands }) => {
                        const src = safeImageSrc(attrs.src, this.options.allowBase64);
                        if (!src) return false;
                        return commands.insertContent({
                            type: this.name,
                            attrs: {
                                ...attrs,
                                src,
                                width: attrs.width ?? null,
                                height: attrs.height ?? null,
                            },
                        });
                    },
            updateImage:
                (attrs) =>
                    ({ state, commands }) => {
                        if (attrs.src !== undefined && !safeImageSrc(attrs.src, this.options.allowBase64)) return false;
                        const { selection } = state;
                        if (selection instanceof NodeSelection && selection.node.type.name === this.name) {
                            return commands.updateAttributes(this.name, attrs);
                        }

                        const { $from } = state.selection;
                        const node = $from.nodeAfter;
                        if (node?.type.name === this.name) {
                            return commands.updateAttributes(this.name, attrs);
                        }

                        const pos = state.selection.from;
                        return commands.updateAttributes(this.name, attrs) && commands.setNodeSelection(pos);
                    },
        };
    },
});
