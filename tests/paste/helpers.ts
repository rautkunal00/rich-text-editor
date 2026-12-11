import { Editor } from '@tiptap/core';
import { createEditor } from '../../src/editor/header';
import { createContext, type EditorContext } from '../../src/editor/context';
import { allowBase64Images } from '../../src/editor/extensions/images';
/**
 * Shared utilities for the copy-paste suites (tests/paste/*.test.ts).
 *
 * jsdom has no DataTransfer or ClipboardEvent, so FakeDataTransfer models the subset ProseMirror and the editor's
 * own paste handlers read (getData/setData/clearData/types/items/files). Events are dispatched on the real
 * editable DOM so the complete plugin chain runs: handlePaste (images, Markdown), clipboardTextParser,
 * transformPastedHTML (sanitizer), schema parse and the paste transaction.
 */
// jsdom has no layout: ProseMirror/Tiptap scroll-into-view code calls these. Empty rect lists are enough.
const emptyRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
const zeroRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as any[]) {
    if (!proto.getClientRects) proto.getClientRects = emptyRects;
    if (!proto.getBoundingClientRect) proto.getBoundingClientRect = zeroRect;
}export interface Instance { editor: Editor; ctx: EditorContext; host: HTMLDivElement }
export class FakeDataTransfer {
    private store = new Map<string, string>();
    files: File[] = [];
    itemList: { kind: string; type: string; getAsFile: () => File | null; getAsString?: (cb: (s: string) => void) => void }[] = [];
    constructor(formats: Record<string, string> = {}, files: File[] = []) {
        for (const [type, value] of Object.entries(formats)) this.setData(type, value);
        this.files = files;
        this.itemList = files.map((file) => ({ kind: 'file', type: file.type, getAsFile: () => file }));
    }
    get types(): string[] { return [...this.store.keys(), ...(this.files.length ? ['Files'] : [])]; }
    get items() { return this.itemList; }
    getData(type: string): string { return this.store.get(type === 'text' ? 'text/plain' : type) ?? ''; }
    setData(type: string, value: string) { this.store.set(type, value); }
    clearData() { this.store.clear(); }
    formats(): Record<string, string> { return Object.fromEntries(this.store); }
}
/** Creates an editor wired like the production one (core init + paste image handler from initMenu). */
export function makeInstance(content = '', config: Record<string, unknown> = {}): Instance {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ctx = createContext({ host, win: window, doc: document, root: document, container: document.body, overlayLayer: document.body, styleRoot: document.head, config: {} });
    const editor = createEditor(host, { content, ...config }, ctx);
    allowBase64Images(editor);
    return { editor, ctx, host };
}
export function destroyInstance(i: Instance) {
    i.editor.destroy();
    i.ctx.destroy();
    i.host.remove();
}
function fire(editor: Editor, type: 'paste' | 'copy' | 'cut', data: FakeDataTransfer): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    editor.view.dom.dispatchEvent(event);
    return event;
}
/** Dispatches a paste event with the given clipboard formats. Returns whether the editor consumed it. */
export function paste(editor: Editor, formats: Record<string, string> | FakeDataTransfer, files: File[] = []): boolean {
    const data = formats instanceof FakeDataTransfer ? formats : new FakeDataTransfer(formats, files);
    return fire(editor, 'paste', data).defaultPrevented;
}
/** Runs the editor's copy handler and returns the clipboard it produced. */
export function copy(editor: Editor): FakeDataTransfer {
    const data = new FakeDataTransfer();
    fire(editor, 'copy', data);
    return data;
}
export function cut(editor: Editor): FakeDataTransfer {
    const data = new FakeDataTransfer();
    fire(editor, 'cut', data);
    return data;
}
/** Copies from `from` (its current selection) and pastes the produced html/plain into `to`. */
export function copyPaste(from: Editor, to: Editor): FakeDataTransfer {
    const clip = copy(from);
    paste(to, clip);
    return clip;
}
export const parse = (html: string): HTMLElement => {
    const d = document.implementation.createHTMLDocument('');
    d.body.innerHTML = html;
    return d.body;
};
/** Normalizes serialization noise (attribute order, whitespace between tags, quotes) for stable comparison. */
export function normalize(html: string): string {
    const root = parse(html);
    const walk = (node: Node): string => {
        if (node.nodeType === 3) return (node.textContent ?? '').replace(/\s+/g, ' ');
        if (node.nodeType !== 1) return '';
        const el = node as Element;
        const attrs = Array.from(el.attributes)
            .map((a) => `${a.name}="${a.name === 'style' ? a.value.replace(/\s*;\s*$/, '').replace(/\s*:\s*/g, ':').replace(/;\s*/g, ';') : a.value}"`)
            .sort()
            .join(' ');
        const inner = Array.from(el.childNodes).map(walk).join('');
        return `<${el.tagName.toLowerCase()}${attrs ? ' ' + attrs : ''}>${inner}</${el.tagName.toLowerCase()}>`;
    };
    return Array.from(root.childNodes).map(walk).join('').replace(/>\s+</g, '><');
}
export const html = (e: Editor) => e.getHTML();
export const dom = (e: Editor) => parse(e.getHTML());
export const text = (e: Editor) => e.getText({ blockSeparator: '\n' });
/** Selects the text range of the first occurrence of `needle` in the document. */
export function selectText(editor: Editor, needle: string): void {
    let found: { from: number; to: number } | null = null;
    editor.state.doc.descendants((node, pos) => {
        if (found || !node.isText) return;
        const i = (node.text ?? '').indexOf(needle);
        if (i >= 0) found = { from: pos + i, to: pos + i + needle.length };
    });
    if (!found) throw new Error(`text not found: ${needle}`);
    editor.commands.setTextSelection(found);
}
export const cursorAtEnd = (editor: Editor) => editor.commands.focus('end');
export const cursorAtStart = (editor: Editor) => editor.commands.focus('start');
/** Counts every element/attribute that could execute or become active, in both the live DOM and getHTML(). */
export function findActiveContent(editor: Editor, host: HTMLElement): string[] {
    const problems: string[] = [];
    for (const [label, root] of [['dom', host], ['html', dom(editor)]] as const) {
        if (root.querySelector('script, object, embed, svg, math, form, base, meta, link, style')) problems.push(`${label}: active element`);
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            for (const a of Array.from(el.attributes)) {
                if (/^on/i.test(a.name) || a.name === 'srcdoc') problems.push(`${label}: ${el.tagName} ${a.name}`);
                if (['href', 'src', 'poster', 'xlink:href', 'action', 'formaction'].includes(a.name)
                    && /^(javascript|vbscript|data:text|data:image\/svg)/i.test(a.value.replace(/[\s\u0000-\u001f]/g, ''))) problems.push(`${label}: ${el.tagName} ${a.name}=${a.value}`);
                if (a.name === 'style' && /url\s*\(|expression|@import|position\s*:\s*fixed/i.test(a.value)) problems.push(`${label}: style=${a.value}`);
            }
        }
        for (const f of Array.from(root.querySelectorAll('iframe'))) {
            if (!/^https:\/\/(www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)/.test(f.getAttribute('src') ?? '')) problems.push(`${label}: iframe ${f.getAttribute('src')}`);
        }
    }
    return problems;
}
export const flush = (ms = 20) => new Promise((r) => setTimeout(r, ms));
