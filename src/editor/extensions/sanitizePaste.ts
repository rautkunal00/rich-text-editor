import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { sanitizeHTML } from './sanitizer';
import { cleanPastedHTML } from './pasteCleanup';
/**
 * SECURITY: runs every pasted or dropped HTML fragment through sanitizeHTML before ProseMirror parses it.
 *
 * WHAT IT PROTECTS: the clipboard / drag-and-drop path, which does not go through the public setContent API.
 * RISK PREVENTED: clipboard HTML from a malicious page (scripts, handlers, iframes, javascript: URLs, CSS
 * url()/overlays) reaching the editor DOM. The schema-level checks on each node are a second layer.
 * WHY A PLUGIN: `transformPastedHTML` on a plugin keeps working when other code calls
 * `editor.setOptions({ editorProps })` (src/editor/extensions/images.ts does), which would replace a
 * top-level editorProps hook.
 * ProseMirror calls transformPastedHTML for both paste and drop.
 */
/**
 * Deepest element nesting passed to ProseMirror. Its DOM parser is recursive and overflows the JS stack at roughly 3000
 * levels (sanitizeHTML itself copes with far more), which aborted the whole paste. Browsers' HTML parsers stop at 512 anyway.
 * Anything nested deeper than this is replaced by its plain text, in one linear pass (unwrapping level by level is quadratic).
 */
export const MAX_PASTE_DEPTH = 256;
export function limitDepth(html: string): string {
    // A document this shallow cannot reach the limit: every nesting level costs at least 7 characters (<b></b>).
    if (html.length < MAX_PASTE_DEPTH * 7) return html;
    const doc = document.implementation.createHTMLDocument('');
    doc.body.innerHTML = html;
    const tooDeep: Element[] = [];
    // Iterative walk: a recursive one would hit the same stack limit.
    const stack: [Element, number][] = [[doc.body, 0]];
    while (stack.length) {
        const [el, depth] = stack.pop()!;
        for (const child of Array.from(el.children)) {
            if (depth + 1 > MAX_PASTE_DEPTH) tooDeep.push(child);
            else stack.push([child, depth + 1]);
        }
    }
    if (!tooDeep.length) return html;
    for (const el of tooDeep) el.replaceWith(doc.createTextNode(el.textContent ?? ''));
    // Sanitize the re-serialized markup again, so the output is always the product of the sanitizer.
    return sanitizeHTML(doc.body.innerHTML, { dropEmptyBlocks: false });
}export const SanitizePaste = Extension.create({
    name: 'sanitizePaste',
    priority: 1000,
    addProseMirrorPlugins() {
        return [
            new Plugin({
                key: new PluginKey('sanitizePaste'),
                props: {
                    transformPastedHTML: (html: string) => limitDepth(sanitizeHTML(cleanPastedHTML(html), { dropEmptyBlocks: false })),
                },
            }),
        ];
    },
});



