import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { makeInstance, destroyInstance, paste, copyPaste, dom, html, text, selectText, flush, findActiveContent, type Instance } from './helpers';
import { PNG_B64, PNG_DATA_URI, pngFile } from './fixtures';
import { MAX_INLINE_IMAGE_BYTES } from '../../src/editor/security/imageFiles';
/** Section E: images and links. */
let a: Instance;
let b: Instance;
beforeEach(() => { a = makeInstance(''); b = makeInstance(''); });
afterEach(() => { destroyInstance(a); destroyInstance(b); });
const imgs = (i: Instance) => Array.from(dom(i.editor).querySelectorAll('img'));
const fileOf = (type: string, name: string, bytes = 8) => new File([new Uint8Array(bytes)], name, { type });
describe('E. images', () => {
    it('E01 an image copied inside the editor keeps src, alt and size when pasted into another editor', () => {
        a.editor.commands.setContent('<p><img src="https://example.com/a.png" alt="Alt text" width="120" height="80"></p>');
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        const [img] = imgs(b);
        expect(img.getAttribute('src')).toBe('https://example.com/a.png');
        expect(img.getAttribute('alt')).toBe('Alt text');
        expect(img.getAttribute('width')).toBe('120');
        expect(img.getAttribute('height')).toBe('80');
    });
    it('E02 pasted HTML from a web page keeps the supported image attributes and drops tracking attributes', () => {
        paste(b.editor, { 'text/html': '<img src="https://example.com/i.png" alt="Pic" width="120" height="80" data-src="x" srcset="a 2x" onclick="x()">' });
        const [img] = imgs(b);
        expect(img.getAttribute('src')).toBe('https://example.com/i.png');
        expect(img.getAttribute('alt')).toBe('Pic');
        expect(img.hasAttribute('srcset')).toBe(false);
        expect(img.hasAttribute('onclick')).toBe(false);
    });
    it('E03 base64 raster data URI inside HTML is kept', () => {
        paste(b.editor, { 'text/html': `<p><img src="${PNG_DATA_URI}" alt="inline"></p>` });
        expect(imgs(b)[0]?.getAttribute('src')).toBe(PNG_DATA_URI);
    });
    it.each(['jpeg', 'gif', 'webp', 'bmp'])('E04 data:image/%s URI is accepted', (type) => {
        paste(b.editor, { 'text/html': `<img src="data:image/${type};base64,${PNG_B64}">` });
        expect(imgs(b)[0]?.getAttribute('src')).toBe(`data:image/${type};base64,${PNG_B64}`);
    });
    it.each([
        ['svg data URI', 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'],
        ['html data URI', 'data:text/html,<script>1</script>'],
        ['javascript URI', 'javascript:alert(1)'],
        ['vbscript URI', 'vbscript:msgbox(1)'],
        ['file URI', 'file:///etc/passwd'],
    ])('E05 unsafe image source (%s) never reaches the document', (_n, src) => {
        paste(b.editor, { 'text/html': `<p>t</p><img src="${src}">` });
        expect(imgs(b).every((i) => !i.getAttribute('src')?.startsWith(src.slice(0, 6)))).toBe(true);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
        expect(text(b.editor)).toContain('t');
    });
    it('E06 a broken image URL is kept as a normal image reference (no network access, no crash)', () => {
        paste(b.editor, { 'text/html': '<img src="https://broken.invalid/missing.png" alt="gone">' });
        expect(imgs(b)[0]?.getAttribute('src')).toBe('https://broken.invalid/missing.png');
        expect(imgs(b)[0]?.getAttribute('alt')).toBe('gone');
    });
    it('E07 an image with no src is dropped', () => {
        paste(b.editor, { 'text/html': '<p>a</p><img alt="nosrc">' });
        expect(imgs(b).length).toBe(0);
    });
    it('E08 image alignment/float style is limited to the supported values', () => {
        paste(b.editor, { 'text/html': '<img src="https://example.com/i.png" style="float: left; position: fixed; top:0; width: 50%">' });
        const style = imgs(b)[0]?.getAttribute('style') ?? '';
        expect(style).not.toMatch(/position\s*:\s*fixed/);
    });
    it('E09 clipboard image file (png) is inserted as a data URI at the paste position', async () => {
        const consumed = paste(b.editor, {}, [pngFile()]);
        expect(consumed).toBe(true);
        await flush(200);
        expect(imgs(b).length).toBe(1);
        expect(imgs(b)[0].getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    });
    it.each(['image/jpeg', 'image/gif', 'image/webp', 'image/bmp'])('E10 clipboard image file %s is accepted', async (type) => {
        paste(b.editor, {}, [fileOf(type, 'x')]);
        await flush(200);
        expect(imgs(b)[0]?.getAttribute('src')).toMatch(new RegExp(`^data:${type.replace('/', '\\/')}`));
    });
    it.each(['image/tiff', 'image/x-icon', 'image/heic', 'image/'])('E11 unsupported clipboard image type %s is rejected without changing the document', async (type) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        paste(b.editor, {}, [fileOf(type, 'x')]);
        await flush(200);
        expect(imgs(b).length).toBe(0);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
    it('E12 an SVG clipboard file is never stored as SVG markup or data:image/svg', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        paste(b.editor, {}, [new File(['<svg onload="x()"></svg>'], 'a.svg', { type: 'image/svg+xml' })]);
        await flush(200);
        expect(html(b.editor)).not.toMatch(/svg/i);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
        warn.mockRestore();
    });
    it('E13 an image larger than the inline limit is rejected', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        paste(b.editor, {}, [fileOf('image/png', 'big.png', MAX_INLINE_IMAGE_BYTES + 1)]);
        await flush(100);
        expect(imgs(b).length).toBe(0);
        expect(String(warn.mock.calls[0]?.[1] ?? '')).toMatch(/larger than/);
        warn.mockRestore();
    });
    it('E14 an image of exactly the limit is accepted', async () => {
        paste(b.editor, {}, [fileOf('image/png', 'edge.png', MAX_INLINE_IMAGE_BYTES)]);
        await flush(400);
        expect(imgs(b).length).toBe(1);
    });
    it('E15 several clipboard images are all inserted, rejected ones skipped', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        paste(b.editor, {}, [pngFile('1.png'), fileOf('image/tiff', '2.tif'), pngFile('3.png')]);
        await flush(250);
        expect(imgs(b).length).toBe(2);
        warn.mockRestore();
    });
    it('E16 image file together with text/html that has content (Excel, PowerPoint, Word): the HTML wins, the picture of it is not inserted', async () => {
        paste(b.editor, { 'text/html': '<p>caption</p>', 'text/plain': 'caption' }, [pngFile()]);
        await flush(200);
        expect(imgs(b).length).toBe(0);
        expect(text(b.editor)).toBe('caption');
    });
    it('E16b an image copied from a web page (HTML is only the <img>) still inserts the image file', async () => {
        paste(b.editor, { 'text/html': '<img src="https://example.com/a.png">' }, [pngFile()]);
        await flush(200);
        expect(imgs(b).length).toBe(1);
    });
    it('E17 the image is inserted where the paste happened even if the caret moved while it was converting', async () => {
        b.editor.commands.setContent('<p>abc</p>');
        b.editor.commands.setTextSelection(2);
        paste(b.editor, {}, [pngFile()]);
        b.editor.commands.setTextSelection(4);
        await flush(200);
        const p = dom(b.editor).querySelector('p')!;
        expect(p.textContent).toBe('abc');
        const idx = Array.from(p.childNodes).findIndex((n) => (n as Element).tagName === 'IMG');
        expect(p.childNodes[idx - 1]?.textContent).toBe('a');
    });
    it('E18 an image pasted then undone is removed', async () => {
        paste(b.editor, {}, [pngFile()]);
        await flush(200);
        expect(imgs(b).length).toBe(1);
        b.editor.commands.undo();
        expect(imgs(b).length).toBe(0);
    });
    it('E19 many images (50) in one document survive a copy -> paste', () => {
        a.editor.commands.setContent(Array.from({ length: 50 }, (_, i) => `<p><img src="https://example.com/${i}.png" alt="i${i}"></p>`).join(''));
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        expect(imgs(b).map((i) => i.getAttribute('alt'))).toEqual(Array.from({ length: 50 }, (_, i) => `i${i}`));
    });
});
const hrefOf = (i: Instance) => dom(i.editor).querySelector('a')?.getAttribute('href');
describe('E. links', () => {
    it('E20 a link with formatted text keeps href and nested marks through copy -> paste', () => {
        a.editor.commands.setContent('<p><a href="https://example.com/p"><strong>bold</strong> and <em>italic</em></a></p>');
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        const links = Array.from(dom(b.editor).querySelectorAll('a'));
        expect(links.length).toBe(1);
        expect(links[0].getAttribute('href')).toBe('https://example.com/p');
        expect(links.map((l) => l.textContent).join('')).toBe('bold and italic');
        expect(dom(b.editor).querySelector('a strong')?.textContent).toBe('bold');
    });
    it.each([
        ['query + fragment', 'https://example.com/a?x=1&y=2#frag', 'https://example.com/a?x=1&y=2#frag'],
        ['encoded characters', 'https://example.com/a%20b?q=%E2%9C%93', 'https://example.com/a%20b?q=%E2%9C%93'],
        ['mailto with subject', 'mailto:me@example.com?subject=Hi%20there', 'mailto:me@example.com?subject=Hi%20there'],
        ['tel', 'tel:+15551234567', 'tel:+15551234567'],
        ['in-page anchor', '#section-1', '#section-1'],
        ['relative path', '/docs/page', '/docs/page'],
        ['http', 'http://example.com/', 'http://example.com/'],
    ])('E21 link href with %s is preserved', (_n, input, expected) => {
        paste(b.editor, { 'text/html': `<p><a href="${input.replace(/&/g, '&amp;')}">l</a></p>` });
        expect(hrefOf(b)).toBe(expected);
    });
    it('E22 unicode in link text and href is preserved', () => {
        paste(b.editor, { 'text/html': '<p><a href="https://example.com/caf\u00e9?q=\u65e5\u672c">\u65e5\u672c\u8a9e \u2013 caf\u00e9 \ud83d\ude80</a></p>' });
        expect(dom(b.editor).querySelector('a')?.textContent).toBe('\u65e5\u672c\u8a9e \u2013 caf\u00e9 \ud83d\ude80');
        expect(decodeURI(hrefOf(b)!)).toBe('https://example.com/caf\u00e9?q=\u65e5\u672c');
    });
    it('E23 special characters in link text are not interpreted as markup', () => {
        paste(b.editor, { 'text/html': '<p><a href="https://example.com">&lt;b&gt;x&lt;/b&gt; &amp; "q"</a></p>' });
        expect(dom(b.editor).querySelector('a b')).toBeNull();
        expect(dom(b.editor).querySelector('a')?.textContent).toBe('<b>x</b> & "q"');
    });
    it.each([
        ['javascript:', 'javascript:alert(1)'],
        ['mixed case', 'JaVaScRiPt:alert(1)'],
        ['leading whitespace', '  javascript:alert(1)'],
        ['embedded tab/newline', 'java\tscr\nipt:alert(1)'],
        ['entity-encoded colon', 'javascript&colon;alert(1)'],
        ['entity-encoded letters', '&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;:alert(1)'],
        ['hex entity', '&#x6A;avascript:alert(1)'],
        ['vbscript:', 'vbscript:msgbox(1)'],
        ['data:text/html', 'data:text/html,<script>alert(1)</script>'],
        ['data:text/html base64', 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='],
        ['file:', 'file:///C:/Windows/win.ini'],
        ['control char prefix', '\u0001javascript:alert(1)'],
    ])('E24 unsafe link protocol (%s) is rejected; the link text stays', (_n, href) => {
        paste(b.editor, { 'text/html': `<p><a href="${href}">click</a></p>` });
        const h = hrefOf(b);
        expect(h === undefined || h === null || !/^\s*(javascript|vbscript|data|file)/i.test(h.replace(/[\s\u0000-\u001f]/g, ''))).toBe(true);
        expect(text(b.editor)).toBe('click');
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('E25 target and rel from the source page: target=_blank always comes with rel noopener', () => {
        paste(b.editor, { 'text/html': '<p><a href="https://example.com" target="_blank">l</a></p>' });
        const a1 = dom(b.editor).querySelector('a')!;
        if (a1.getAttribute('target') === '_blank') expect(a1.getAttribute('rel') ?? '').toMatch(/noopener/);
    });
    it('E26 a link pasted over selected text is a pasted link (the selection is replaced)', () => {
        b.editor.commands.setContent('<p>replace me</p>');
        b.editor.commands.selectAll();
        paste(b.editor, { 'text/html': '<p><a href="https://example.com">new</a></p>' });
        expect(text(b.editor)).toBe('new');
        expect(hrefOf(b)).toBe('https://example.com');
    });
    it('E27 plain-text URL paste is linked or kept as text, never as an active unsafe URL', () => {
        paste(b.editor, { 'text/plain': 'https://example.com/path?a=1 and javascript:alert(1)' });
        expect(text(b.editor)).toBe('https://example.com/path?a=1 and javascript:alert(1)');
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('E28 paste of a URL over selected text turns the selection into a link (Tiptap link paste) or replaces it, never loses the text', () => {
        b.editor.commands.setContent('<p>docs</p>');
        b.editor.commands.selectAll();
        paste(b.editor, { 'text/plain': 'https://example.com/docs' });
        expect(text(b.editor)).toMatch(/docs|https:\/\/example\.com\/docs/);
    });
});
