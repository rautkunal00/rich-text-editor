import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Editor } from '@tiptap/core';
import { createEditor } from '../src/editor/header';
import { createContext, getContext, type EditorContext } from '../src/editor/context';
import { sanitizeHTML } from '../src/editor/extensions/sanitizer';

/**
 * Editor-level tests: the real extension set (src/editor/extensions.ts) running in jsdom.
 * These cover what sanitizeHTML alone cannot: the ProseMirror schema path used by paste, drop,
 * Markdown and programmatic commands, plus functional regressions of formatting and tables.
 */

// jsdom has no ClipboardEvent; ProseMirror's view.pasteHTML() only needs the constructor.
if (typeof (globalThis as any).ClipboardEvent === 'undefined') {
    (globalThis as any).ClipboardEvent = class extends Event { clipboardData = null; };
}

let editor: Editor;
let host: HTMLElement;
let ctx: EditorContext;

/** Creates an editor the way coreInit does: with its own per-instance context. */
function makeEditor(element: HTMLDivElement): { editor: Editor; ctx: EditorContext } {
    const c = createContext({ host: element, win: window, doc: document, root: document, container: document.body, overlayLayer: document.body, styleRoot: document.head, config: {} });
    return { editor: createEditor(element, {}, c), ctx: c };
}

beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    ({ editor, ctx } = makeEditor(host as HTMLDivElement));
});

afterEach(() => {
    editor.destroy();
    ctx.destroy();
    host.remove();
});

const parse = (html: string) => {
    const d = document.implementation.createHTMLDocument('');
    d.body.innerHTML = html;
    return d.body;
};
const allAttrs = (root: Element) =>
    [root, ...Array.from(root.querySelectorAll('*'))].flatMap((el) => Array.from(el.attributes).map((a) => [el.tagName, a.name, a.value]));

/** Everything the user can see or export: the editable DOM and getHTML(). */
const surfaces = () => [host, parse(editor.getHTML())];

const assertNoExecutable = () => {
    for (const root of surfaces()) {
        expect(root.querySelector('script, object, embed, svg, math, form, base, meta, link, style')).toBeNull();
        for (const [tag, name, value] of allAttrs(root)) {
            expect(/^on/i.test(name), `${tag} ${name}`).toBe(false);
            expect(name, `${tag} srcdoc`).not.toBe('srcdoc');
            if (['href', 'src', 'poster', 'xlink:href', 'action', 'formaction'].includes(name)) {
                expect(/^\s*(javascript|vbscript|data:text|data:image\/svg)/i.test(value.replace(/[\s\u0000-\u001f]/g, '')), `${tag} ${name}=${value}`).toBe(false);
            }
            if (name === 'style') expect(/url\s*\(|expression|@import|position\s*:\s*fixed/i.test(value), `${tag} style=${value}`).toBe(false);
        }
        for (const frame of Array.from(root.querySelectorAll('iframe'))) {
            expect(frame.getAttribute('src') ?? '', 'iframe src').toMatch(/^https:\/\/(www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/)/);
            expect(frame.getAttribute('sandbox') ?? '', 'iframe sandbox').not.toMatch(/allow-top-navigation|allow-forms|allow-modals/);
        }
    }
};

const ATTACKS: Record<string, string> = {
    'script tag': '<p>a</p><script>window.__x=1</script>',
    'inline handler': '<p onclick="x()">a</p><img src="https://example.com/a.png" onerror="x()">',
    'javascript: link': '<p><a href="javascript:alert(1)">l</a></p>',
    'vbscript: link': '<p><a href="vbscript:msgbox(1)">l</a></p>',
    'javascript: image': '<p><img src="javascript:alert(1)"></p>',
    'svg data image': '<p><img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+"></p>',
    'html data image': '<p><img src="data:text/html,<script>1</script>"></p>',
    'arbitrary iframe': '<iframe src="https://evil.example/"></iframe>',
    'javascript iframe': '<iframe src="javascript:alert(1)"></iframe>',
    'srcdoc iframe': '<iframe srcdoc="<script>1</script>"></iframe>',
    'youtube iframe with sandbox escape': '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" sandbox="allow-top-navigation allow-forms allow-scripts" onload="x()"></iframe>',
    'audio javascript': '<audio src="javascript:alert(1)"></audio>',
    'svg xss': '<svg><script>1</script><a xlink:href="javascript:1"><text>t</text></a></svg>',
    'mathml': '<math><mtext><a href="javascript:1">m</a></mtext></math>',
    'css url in table': '<table style="background:url(https://tracker.example/t.gif)"><tbody><tr><td>c</td></tr></tbody></table>',
    'css overlay in table': '<table style="position:fixed;top:0;left:0;width:100vw;height:100vh"><tbody><tr><td>c</td></tr></tbody></table>',
    'css import': '<style>@import url(https://evil.example/x.css);</style><p>a</p>',
    'mutation xss': '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
    'nested injection': '<div><p><span><a href="https://ok.example"><img src=x onerror=alert(1)></a></span></p></div>',
    'malformed': '<p><a href="https://ok.example"<img src=x onerror=1>>t</p><<script>1//<</script>',
};

describe('security: HTML import via setContent(sanitizeHTML(...)) (public setContent path)', () => {
    it.each(Object.entries(ATTACKS))('%s', (_name, payload) => {
        editor.commands.setContent(sanitizeHTML(payload));
        assertNoExecutable();
    });
});

describe('security: raw schema path (paste, drop, Markdown, programmatic setContent without sanitizeHTML)', () => {
    it.each(Object.entries(ATTACKS))('%s via setContent (unsanitized)', (_name, payload) => {
        editor.commands.setContent(payload);
        assertNoExecutable();
    });
    it.each(Object.entries(ATTACKS))('%s via paste', (_name, payload) => {
        editor.view.pasteHTML(payload);
        assertNoExecutable();
    });
    it('programmatic image/audio/iframe commands cannot store javascript: or arbitrary iframe URLs', () => {
        editor.commands.setImage({ src: 'javascript:alert(1)' });
        editor.commands.insertContent({ type: 'audio', attrs: { src: 'javascript:alert(1)' } });
        editor.commands.insertContent({ type: 'iframe', attrs: { src: 'https://evil.example/', sandbox: 'allow-top-navigation' } });
        assertNoExecutable();
    });
    it('Markdown with raw HTML and javascript: links', () => {
        (editor.commands as any).setContent('[x](javascript:alert(1))\n\n<img src=x onerror=alert(1)>\n\n![i](javascript:alert(1))', { contentType: 'markdown' });
        assertNoExecutable();
    });
});

describe('security: execution canary (vitest jsdom runs scripts and javascript: iframes)', () => {
    const CANARY = [
        '<iframe src="javascript:parent.__pwned=1"></iframe>',
        '<img src="x" onerror="window.__pwned=1">',
        '<p><a href="javascript:window.__pwned=1" id="c">c</a></p>',
        '<svg><script>window.__pwned=1</script></svg>',
        '<script>window.__pwned=1</script>',
        '<audio src="javascript:window.__pwned=1"></audio>',
    ].join('');
    // Vitest's `window` global is a proxy; injected script writes to the real jsdom window.
    const realWindow = (): any => {
        const probe = document.createElement('iframe');
        document.body.appendChild(probe);
        const w = (probe.contentWindow as any).parent;
        probe.remove();
        return w;
    };
    beforeEach(() => { delete realWindow().__pwned; delete (window as any).__pwned; });
    it.each([
        ['setContent(sanitizeHTML())', () => editor.commands.setContent(sanitizeHTML(CANARY))],
        ['setContent() unsanitized', () => editor.commands.setContent(CANARY)],
        ['paste', () => editor.view.pasteHTML(CANARY)],
    ])('%s does not execute payloads', async (_n, run) => {
        run();
        (host.querySelector('a') as HTMLAnchorElement | null)?.click();
        await new Promise((r) => setTimeout(r, 50));
        expect(realWindow().__pwned).toBeUndefined();
        expect((window as any).__pwned).toBeUndefined();
    });
});

describe('security: paste sanitizer plugin', () => {
    it('is registered and sanitizes clipboard HTML before parsing', () => {
        // Same chaining ProseMirror uses in parseFromClipboard.
        let transformed = '<p onclick="x()">a</p><iframe src="https://evil.example/"></iframe><style>p{}</style>';
        editor.view.someProp('transformPastedHTML', (f: (html: string, view: unknown) => string) => {
            transformed = f(transformed, editor.view);
        });
        expect(transformed).toBe('<p>a</p>');
    });
    it('keeps pasted blank lines (empty paragraphs)', () => {
        editor.commands.setContent('<p></p>');
        editor.view.pasteHTML('<p>a</p><p></p><p>b</p>');
        expect(parse(editor.getHTML()).querySelectorAll('p').length).toBeGreaterThanOrEqual(3);
    });
});

describe('security: stored XSS round trip', () => {
    it('getHTML -> sanitize -> setContent -> getHTML stays safe and stable', () => {
        editor.commands.setContent(sanitizeHTML(Object.values(ATTACKS).join('')));
        const first = sanitizeHTML(editor.getHTML());
        editor.commands.setContent(first);
        const second = sanitizeHTML(editor.getHTML());
        expect(second).toBe(first);
        assertNoExecutable();
    });
});

describe('functional regression: formatting', () => {
    beforeEach(() => {
        editor.commands.setContent('<p>hello world</p>');
        editor.commands.selectAll();
    });
    it.each([
        ['bold', () => editor.commands.toggleBold(), 'strong'],
        ['italic', () => editor.commands.toggleItalic(), 'em'],
        ['underline', () => editor.commands.toggleUnderline(), 'u'],
        ['highlight', () => editor.commands.toggleHighlight({ color: '#ffff00' }), 'mark'],
        ['strike', () => editor.commands.toggleStrike(), 's'],
        ['subscript', () => editor.commands.toggleSubscript(), 'sub'],
        ['superscript', () => editor.commands.toggleSuperscript(), 'sup'],
    ])('%s', (_n, run, tag) => {
        run();
        expect(parse(editor.getHTML()).querySelector(tag)).not.toBeNull();
        expect(parse(sanitizeHTML(editor.getHTML())).querySelector(tag)).not.toBeNull();
    });
    it.each([1, 2, 3, 4, 5, 6] as const)('heading h%i', (level) => {
        editor.commands.setHeading({ level });
        expect(parse(sanitizeHTML(editor.getHTML())).querySelector(`h${level}`)).not.toBeNull();
    });
    it('bullet and ordered lists', () => {
        editor.commands.toggleBulletList();
        expect(parse(sanitizeHTML(editor.getHTML())).querySelector('ul li')).not.toBeNull();
        editor.commands.toggleOrderedList();
        expect(parse(sanitizeHTML(editor.getHTML())).querySelector('ol li')).not.toBeNull();
    });
    it.each(['left', 'center', 'right', 'justify'])('text-align %s', (align) => {
        editor.commands.setTextAlign(align);
        expect(sanitizeHTML(editor.getHTML())).toMatch(new RegExp(`text-align:\\s*${align}`));
    });
    it('text color and font styles survive sanitization', () => {
        (editor.commands as any).setTextColor('#ff0000');
        (editor.commands as any).setFontSize('18px');
        (editor.commands as any).setFontFamily('Arial, sans-serif');
        const out = sanitizeHTML(editor.getHTML());
        expect(out).toMatch(/color:\s*(#ff0000|rgb\(255, 0, 0\))/);
        expect(out).toMatch(/font-size:\s*18px/);
        expect(out).toMatch(/font-family:\s*Arial/);
    });
    it('line height survives sanitization', () => {
        (editor.commands as any).setLineHeight('1.5');
        expect(sanitizeHTML(editor.getHTML())).toMatch(/line-height:\s*1\.5/);
    });
    it('Markdown import keeps formatting', () => {
        (editor.commands as any).setContent('# Title\n\n**bold** and [link](https://example.com)\n\n- item', { contentType: 'markdown' });
        const out = parse(sanitizeHTML(editor.getHTML()));
        expect(out.querySelector('h1')?.textContent).toBe('Title');
        expect(out.querySelector('strong')?.textContent).toBe('bold');
        expect(out.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
        expect(out.querySelector('ul li')).not.toBeNull();
    });
    it('undo and redo', () => {
        editor.commands.toggleBold();
        expect(editor.getHTML()).toMatch(/<strong>/);
        editor.commands.undo();
        expect(editor.getHTML()).not.toMatch(/<strong>/);
        editor.commands.redo();
        expect(editor.getHTML()).toMatch(/<strong>/);
    });
});

describe('functional regression: tables', () => {
    it('create, add/delete rows and columns, styles survive sanitization', () => {
        editor.commands.setContent('<p>x</p>');
        editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
        const rows = () => parse(editor.getHTML()).querySelectorAll('tr').length;
        const cols = () => parse(editor.getHTML()).querySelector('tr')!.children.length;
        expect(rows()).toBe(2);
        expect(cols()).toBe(2);
        editor.commands.addRowAfter();
        expect(rows()).toBe(3);
        editor.commands.addColumnAfter();
        expect(cols()).toBe(3);
        editor.commands.deleteRow();
        expect(rows()).toBe(2);
        editor.commands.deleteColumn();
        expect(cols()).toBe(2);
        const out = sanitizeHTML(editor.getHTML());
        expect(parse(out).querySelector('table')?.getAttribute('style') ?? '').toMatch(/width:\s*100%/);
        editor.commands.deleteTable();
        expect(parse(editor.getHTML()).querySelector('table')).toBeNull();
    });
    it('keeps table colors, borders and alignment from imported HTML', () => {
        const html = '<table style="width: 80%; background-color: rgb(255, 0, 0); border-color: rgb(0, 0, 255); border-width: 2px; border-style: solid; margin-left: auto; margin-right: auto"><tbody><tr><td style="background-color: rgb(0, 255, 0)"><p>c</p></td></tr></tbody></table>';
        editor.commands.setContent(sanitizeHTML(html));
        const style = parse(sanitizeHTML(editor.getHTML())).querySelector('table')?.getAttribute('style') ?? '';
        expect(style).toMatch(/width:\s*80%/);
        expect(style).toMatch(/background-color/);
        expect(style).toMatch(/border-width:\s*2px/);
        expect(style).toMatch(/margin-left:\s*auto/);
    });
});

describe('functional regression: links, images, media', () => {
    it('inserts https link and keeps target/rel', () => {
        editor.commands.setContent('<p>link</p>');
        editor.commands.selectAll();
        editor.commands.setLink({ href: 'https://example.com/page', target: '_blank', rel: 'noopener noreferrer' } as any);
        const a = parse(sanitizeHTML(editor.getHTML())).querySelector('a');
        expect(a?.getAttribute('href')).toBe('https://example.com/page');
        expect(a?.getAttribute('rel')).toMatch(/noopener/);
    });
    it('inserts anchor (#id) and mailto links', () => {
        editor.commands.setContent('<p><a href="#section">a</a> <a href="mailto:a@b.co">m</a></p>');
        const out = parse(sanitizeHTML(editor.getHTML()));
        expect(out.querySelector('a[href="#section"]')).not.toBeNull();
        expect(out.querySelector('a[href="mailto:a@b.co"]')).not.toBeNull();
    });
    it('inserts https and base64 raster images', () => {
        editor.commands.setContent('<p>x</p>');
        editor.commands.setImage({ src: 'https://example.com/a.png', alt: 'a', width: 100 });
        editor.commands.setImage({ src: 'data:image/png;base64,iVBORw0KGgo=' });
        const imgs = parse(sanitizeHTML(editor.getHTML())).querySelectorAll('img');
        expect(Array.from(imgs).map((i) => i.getAttribute('src'))).toEqual(['https://example.com/a.png', 'data:image/png;base64,iVBORw0KGgo=']);
        expect(host.querySelectorAll('img:not(.ProseMirror-separator)').length).toBe(2);
    });
    it('keeps YouTube/Vimeo embeds and direct video files', () => {
        editor.commands.setContent('<p>x</p>');
        editor.commands.setVideo({ kind: 'iframe', src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' });
        editor.commands.setVideo({ kind: 'file', src: 'https://example.com/v.mp4' });
        const html = sanitizeHTML(editor.getHTML());
        expect(html).toMatch(/youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
        expect(html).toMatch(/<video[^>]+src="https:\/\/example\.com\/v\.mp4"/);
        editor.commands.setContent(html);
        expect(sanitizeHTML(editor.getHTML())).toBe(html);
    });
    it('shows video embeds as click-to-play cards; play swaps in the sandboxed player without an edit', () => {
        editor.commands.setContent('<p><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe> <iframe src="https://player.vimeo.com/video/76979871"></iframe></p>');
        const before = editor.getHTML();
        const dom = editor.view.dom;
        expect(dom.querySelectorAll('iframe').length).toBe(0);
        const cards = Array.from(dom.querySelectorAll('.wolken-video-card'));
        expect(cards.map((c) => c.getAttribute('data-provider'))).toEqual(['youtube', 'vimeo']);
        expect(cards[0].querySelector('img')?.getAttribute('src')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
        expect(cards[1].querySelector('img')).toBeNull();
        let updates = 0;
        editor.on('update', () => updates++);
        (cards[0].querySelector('.wolken-video-play') as HTMLButtonElement).click();
        const frames = Array.from(dom.querySelectorAll('iframe'));
        expect(frames.map((f) => f.getAttribute('src'))).toEqual(['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1']);
        expect(frames[0].getAttribute('sandbox')).not.toMatch(/allow-top-navigation|allow-forms|allow-modals/);
        expect(editor.getHTML()).toBe(before);
        expect(updates).toBe(0);
    });
    it('keeps https audio', () => {
        editor.commands.setContent('<audio src="https://example.com/a.mp3" controls="true"></audio>');
        expect(parse(sanitizeHTML(editor.getHTML())).querySelector('audio')?.getAttribute('src')).toBe('https://example.com/a.mp3');
    });
    it('keeps task list checkboxes', () => {
        editor.commands.setContent('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>t</p></li></ul>');
        const out = sanitizeHTML(editor.getHTML());
        editor.commands.setContent(out);
        expect(editor.getJSON().content?.[0].type).toBe('taskList');
        expect(out).toMatch(/type="checkbox"/);
    });
});

describe('functional regression: HTML paste', () => {
    it('pasting formatted HTML keeps formatting', () => {
        editor.commands.setContent('<p></p>');
        editor.view.pasteHTML('<h2 style="text-align:center">T</h2><p><strong>b</strong> <em>i</em> <a href="https://example.com">l</a></p><ul><li>x</li></ul>');
        const out = parse(editor.getHTML());
        expect(out.querySelector('h2')).not.toBeNull();
        expect(out.querySelector('strong')).not.toBeNull();
        expect(out.querySelector('a[href="https://example.com"]')).not.toBeNull();
        expect(out.querySelector('ul li')).not.toBeNull();
        expect(editor.getHTML()).toMatch(/text-align:\s*center/);
    });
});

describe('fixes for bugs found in the Phase 0 baseline (IFRAME_REMOVAL_PLAN §15.4)', () => {
    it('E1: blockquote commands exist and wrap/unwrap, keeping text-align', () => {
        editor.commands.setContent('<p style="text-align: right">q</p>');
        editor.commands.setTextSelection(2);
        expect(editor.commands.toggleBlockquote()).toBe(true);
        expect(editor.getHTML()).toMatch(/^<blockquote><p style="text-align: right;?">q<\/p><\/blockquote>/);
        expect(editor.commands.toggleBlockquote()).toBe(true);
        expect(editor.getHTML()).toMatch(/^<p style="text-align: right;?">q<\/p>/);
        editor.commands.setContent('<blockquote style="text-align: center"><p>a</p></blockquote>');
        expect(sanitizeHTML(editor.getHTML())).toMatch(/^<blockquote style="text-align: center"><p>a<\/p><\/blockquote>/);
    });
    it('E2: a page break can be inserted and exported', () => {
        editor.commands.setContent('<p>a</p>');
        editor.commands.setTextSelection(2);
        expect((editor.commands as any).insertPageBreak()).toBe(true);
        expect(() => editor.getHTML()).not.toThrow();
        expect(editor.getHTML()).toMatch(/<div data-page-break="" class="page-break"><\/div>/);
        const out = sanitizeHTML(editor.getHTML());
        editor.commands.setContent(out);
        expect(editor.getJSON().content?.some((n) => n.type === 'pageBreak')).toBe(true);
    });
    it('E3: inline colour / font family / font size produce one span, also after a round trip', () => {
        editor.commands.setContent('<p><span style="color: rgb(255, 0, 0); font-family: Georgia, serif; font-size: 20px">all</span> <span style="color: rgb(0, 0, 255)">blue</span></p>');
        const html = sanitizeHTML(editor.getHTML());
        expect(html).toBe('<p><span style="color: rgb(255, 0, 0); font-family: Georgia, serif; font-size: 20px">all</span> <span style="color: rgb(0, 0, 255)">blue</span></p>');
        editor.commands.setContent(html);
        expect(sanitizeHTML(editor.getHTML())).toBe(html);
        // Content saved by the old version (nested duplicate spans) loads into a single span.
        editor.commands.setContent('<p><span style="color: rgb(255, 0, 0)"><span style="color: rgb(255, 0, 0)">red</span></span></p>');
        expect(sanitizeHTML(editor.getHTML())).toBe('<p><span style="color: rgb(255, 0, 0)">red</span></p>');
    });
    it('E3: setTextColor / unsetTextColor still work (aliases of setColor / unsetColor)', () => {
        editor.commands.setContent('<p>x</p>');
        editor.commands.selectAll();
        expect((editor.commands as any).setTextColor('#00ff00')).toBe(true);
        expect(editor.getHTML()).toMatch(/color: (rgb\(0, 255, 0\)|#00ff00)/);
        expect((editor.commands as any).unsetTextColor()).toBe(true);
        expect(editor.getHTML()).toBe('<p>x</p>');
    });
    it('E3: no duplicate extension names remain', () => {
        const names = editor.extensionManager.extensions.map((e) => e.name);
        const dupes = names.filter((n, i) => names.indexOf(n) !== i);
        expect(dupes).toEqual([]);
    });
    it('E3: heading, paragraph and link keep their effective behavior', () => {
        editor.commands.setContent('<div style="text-align: center">div</div><h3 style="text-align: right">h</h3><p><a href="https://example.com">l</a> <a href="#x">a</a></p>');
        const html = editor.getHTML();
        expect(html).toMatch(/^<p style="text-align: center;?">div<\/p>/);
        expect(html).toMatch(/<h3 id="[\w-]+" data-toc-id="[\w-]+" style="text-align: right;?" level="3">h<\/h3>/);
        expect(html).toMatch(/<a href="https:\/\/example\.com">l<\/a> <a href="#x">a<\/a>/);
        // Commands come from Tiptap's Heading/Paragraph (selection is in the last paragraph).
        expect(editor.commands.toggleHeading({ level: 2 })).toBe(true);
        expect(editor.commands.setParagraph()).toBe(true);
    });
    it('E4: headings are written as Markdown, unless they are the target of a #link', () => {
        editor.commands.setContent('<h2>Title</h2><p><strong>b</strong></p>');
        const md = (editor as any).getMarkdown();
        expect(md).toMatch(/^## Title/);
        expect(md).not.toMatch(/<h2/);
        const id = editor.getJSON().content![0].attrs!.id;
        // Saved HTML carries both id and data-toc-id (the table-of-contents extension reads data-toc-id).
        editor.commands.setContent(`<h2 id="${id}" data-toc-id="${id}">Target</h2><p><a href="#${id}">jump</a></p>`);
        const md2 = (editor as any).getMarkdown();
        expect(md2).toMatch(new RegExp(`<h2 id="${id}"`));
    });
});

describe('per-instance editor context (IFRAME_REMOVAL_PLAN Phase 1)', () => {
    it('binds the context before the editor is created and resolves it from the editor', () => {
        expect(getContext(editor)).toBe(ctx);
        expect(ctx.editor).toBe(editor);
    });
    it('destroy() removes every registered listener and cleanup, and is idempotent', () => {
        let calls = 0;
        const target = new EventTarget();
        ctx.listen(target, 'ping', () => { calls++; });
        let cleaned = 0;
        ctx.onDestroy(() => { cleaned++; });
        target.dispatchEvent(new Event('ping'));
        expect(calls).toBe(1);
        const before = ctx.registrations;
        expect(before).toBeGreaterThanOrEqual(2);
        ctx.destroy();
        ctx.destroy();
        target.dispatchEvent(new Event('ping'));
        expect(calls).toBe(1);
        expect(cleaned).toBe(1);
        expect(ctx.registrations).toBe(0);
        expect(ctx.destroyed).toBe(true);
        expect(() => getContext(editor)).toThrow(/no editor context/);
    });
    it('a listener removed early is not counted any more', () => {
        const target = new EventTarget();
        const before = ctx.registrations;
        const remove = ctx.listen(target, 'x', () => {});
        expect(ctx.registrations).toBe(before + 1);
        remove();
        expect(ctx.registrations).toBe(before);
    });
});
