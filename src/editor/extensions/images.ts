import { Editor } from "@tiptap/core";
import { imageFileToDataUrl } from "../security/imageFiles";

/**
 * Office applications (Excel, PowerPoint, Word) and some web apps put a rendered picture of the selection on the clipboard
 * (Files) next to the real content (	ext/html). The real content must win: pasting the picture would turn a table or a
 * list of slide text into a bitmap. The picture is used only when the HTML has no content of its own (an image copied
 * from a page, a shape without text).
 */
export function htmlHasOwnContent(html: string): boolean {
    if (!html) return false;
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    if (!body) return false;
    if (body.querySelector('table, ul, ol, pre, blockquote, video, audio, iframe')) return true;
    return (body.textContent ?? '').replace(/[\s\u00a0]+/g, '') !== '';
}

export const allowBase64Images = (editor: Editor) => {
    editor.setOptions({
        editorProps: {
            handlePaste(view, event) {
                const items = event.clipboardData?.items;

                if (!items) return false;

                // Every image item of the paste is handled, not only the first one.
                const files = Array.from(items)
                    .filter((item) => item.type.indexOf('image') === 0)
                    .map((item) => item.getAsFile())
                    .filter((file): file is File => !!file);

                if (files.length === 0) return false;
                if (htmlHasOwnContent(event.clipboardData?.getData('text/html') ?? '')) return false;

                // The conversion is asynchronous: insert where the paste happened, not where the cursor is by then.
                const pastePos = view.state.selection.from;
                const doc = view.dom.ownerDocument;

                // Security: raster types only, SVG rasterized, size-limited (see security/imageFiles.ts).
                Promise.all(files.map((file) => imageFileToDataUrl(file, doc).then(
                    (src) => ({ src }),
                    (error) => {
                        console.warn('WolkenRichTextEditor: pasted image rejected:', error?.message || error);
                        return null;
                    },
                ))).then((results) => {
                    const images = results
                        .filter((result): result is { src: string } => !!result)
                        .map(({ src }) => ({ type: 'resizableImage', attrs: { src } }));
                    if (images.length === 0) return;
                    const pos = Math.min(pastePos, editor.state.doc.content.size);
                    editor.chain().focus().insertContentAt(pos, images).run();
                });
                return true;
            },
        },
    });
}
