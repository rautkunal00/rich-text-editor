import { describe, it, expect } from 'vitest';
import { MAX_HTML_LENGTH, sanitizeHTML, sanitizeStyle } from '../src/editor/extensions/sanitizer';
import { sanitizeUrl, safeImageSrc } from '../src/editor/security/urlPolicy';
import { imageFileToDataUrl, MAX_INLINE_IMAGE_BYTES } from '../src/editor/security/imageFiles';

/**
 * Security tests for sanitizeHTML (src/editor/extensions/sanitizer.ts).
 * Payloads are inert strings; nothing is sent over the network. jsdom does not
 * execute scripts or load resources by default.
 */

const out = (html: string) => sanitizeHTML(html);
const doc = (html: string) => {
    const d = document.implementation.createHTMLDocument('');
    d.body.innerHTML = html;
    return d.body;
};
const hasEventHandler = (root: Element) =>
    [root, ...Array.from(root.querySelectorAll('*'))].some(el =>
        Array.from(el.attributes).some(a => /^on/i.test(a.name)));

describe('script and event handlers', () => {
    it('removes <script> tags', () => {
        expect(out('<p>a</p><script>alert(1)</script>')).not.toMatch(/<script/i);
    });
    it('removes inline event handlers, including ones not in a deny list', () => {
        const html = out('<img src="https://e.test/a.png" onerror="x()" onpointerdown="x()" onanimationstart="x()"><div onwheel="x()">t</div>');
        expect(hasEventHandler(doc(html))).toBe(false);
    });
    it('removes handlers on SVG', () => {
        expect(hasEventHandler(doc(out('<svg onload="x()"><circle onclick="x()"/></svg>')))).toBe(false);
    });
});

describe('URL protocols', () => {
    const attrOf = (html: string, sel: string, attr: string) => doc(out(html)).querySelector(sel)?.getAttribute(attr) ?? null;
    it('rejects javascript: in href (incl. obfuscated)', () => {
        for (const href of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', '&#106;avascript:alert(1)']) {
            const v = attrOf(`<a href="${href}">x</a>`, 'a', 'href');
            expect(v === null || !/^\s*javascript:/i.test(v.replace(/[\t\n\r]/g, ''))).toBe(true);
        }
    });
    it('rejects vbscript: in href', () => {
        const v = attrOf('<a href="vbscript:msgbox(1)">x</a>', 'a', 'href');
        expect(v === null || !/vbscript:/i.test(v)).toBe(true);
    });
    it('rejects data:text/html in href', () => {
        const v = attrOf('<a href="data:text/html,<script>1</script>">x</a>', 'a', 'href');
        expect(v).toBeNull();
    });
    it('rejects javascript: in img src', () => {
        const v = attrOf('<img src="javascript:alert(1)">', 'img', 'src');
        expect(v === null || !/javascript:/i.test(v)).toBe(true);
    });
    it('rejects data:text/html and data:image/svg+xml in img src', () => {
        expect(attrOf('<img src="data:text/html,x">', 'img', 'src')).toBeNull();
        expect(attrOf('<img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=">', 'img', 'src')).toBeNull();
    });
    it('rejects unapproved custom schemes', () => {
        expect(attrOf('<a href="evil-scheme://x">x</a>', 'a', 'href')).toBeNull();
    });
    it('keeps https, mailto, tel links', () => {
        expect(attrOf('<a href="https://example.com/a?b=1">x</a>', 'a', 'href')).toBe('https://example.com/a?b=1');
        expect(attrOf('<a href="mailto:a@b.co">x</a>', 'a', 'href')).toBe('mailto:a@b.co');
        expect(attrOf('<a href="tel:+123">x</a>', 'a', 'href')).toBe('tel:+123');
    });
    it('keeps https images and safe raster data: images', () => {
        expect(attrOf('<img src="https://example.com/a.png">', 'img', 'src')).toBe('https://example.com/a.png');
        expect(attrOf('<img src="data:image/png;base64,iVBORw0KGgo=">', 'img', 'src')).not.toBeNull();
    });
});

describe('dangerous elements', () => {
    it('removes arbitrary iframes and srcdoc', () => {
        const html = out('<iframe src="https://evil.test/"></iframe><iframe srcdoc="<script>1</script>"></iframe>');
        expect(html).not.toMatch(/<iframe/i);
        expect(html).not.toMatch(/srcdoc/i);
    });
    it('removes object, embed, form controls, base, link, meta, style', () => {
        const html = out('<object data="x"></object><embed src="x"><button>b</button><input><form action="x"></form><base href="//e"><link rel=stylesheet href=//e><meta http-equiv=refresh content=0><style>@import url(//e);</style>');
        expect(html).not.toMatch(/<(object|embed|button|input|form|base|link|meta|style)\b/i);
    });
    it('removes SVG and MathML', () => {
        const html = out('<svg><script>1</script><a xlink:href="javascript:1"><text>x</text></a></svg><math><mi xlink:href="javascript:1">x</mi></math>');
        expect(html).not.toMatch(/<(svg|math|script)\b/i);
        expect(html).not.toMatch(/javascript:/i);
    });
});

describe('mutation XSS and malformed HTML', () => {
    const payloads = [
        '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
        '<svg></p><style><a id="</style><img src=1 onerror=alert(1)>">',
        '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
        '<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>',
        '<a href="x"><div <img src=x onerror=1>>',
        '<<script>alert(1)//<</script>',
        '<img src=x onerror=alert(1)//',
    ];
    it('output has no event handlers after being re-parsed', () => {
        for (const p of payloads) {
            const once = out(p);
            expect(hasEventHandler(doc(once)), p).toBe(false);
        }
    });
    it('is idempotent (re-sanitizing sanitized output does not change it)', () => {
        for (const p of payloads) {
            const once = out(p);
            expect(out(once), p).toBe(once);
        }
    });
    it('output stays safe after a second parse', () => {
        for (const p of payloads) {
            const twice = doc(out(p)).innerHTML;
            expect(hasEventHandler(doc(twice)), p).toBe(false);
        }
    });
});

describe('CSS in style attributes', () => {
    const style = (html: string) => doc(out(html)).querySelector('[style]')?.getAttribute('style') ?? '';
    it('drops url(), @import, expression(), behavior and -moz-binding', () => {
        const s = style('<p style="background:url(https://e.test/t.gif);color:red;width:expression(alert(1));behavior:url(x);-moz-binding:url(x)">x</p>');
        expect(s).not.toMatch(/url\(|expression|behavior|binding|@import/i);
    });
    it('drops position:fixed overlays', () => {
        expect(style('<p style="position:fixed;top:0;left:0;width:100vw;height:100vh;color:red">x</p>')).not.toMatch(/position/i);
    });
    it('keeps legitimate formatting', () => {
        const s = style('<p style="text-align:center;font-weight:bold;color:#ff0000;background-color:rgb(255,255,0)">x</p>');
        expect(s).toMatch(/text-align:\s*center/);
        expect(s).toMatch(/font-weight:\s*bold/);
        expect(s).toMatch(/color:\s*#ff0000/);
        expect(s).toMatch(/background-color/);
    });
});

describe('legitimate formatting is preserved', () => {
    it.each([
        ['bold/italic/underline', '<p><strong>b</strong><em>i</em><u>u</u></p>', ['strong', 'em', 'u']],
        ['headings', '<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6>', ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']],
        ['lists', '<ul><li>a</li></ul><ol><li>b</li></ol>', ['ul', 'ol', 'li']],
        ['table', '<table><tbody><tr><th>h</th><td colspan="2">c</td></tr></tbody></table>', ['table', 'tr', 'th', 'td']],
        ['link', '<p><a href="https://example.com" target="_blank" rel="noopener">l</a></p>', ['a']],
        ['image', '<img src="https://example.com/a.png" alt="a" width="10">', ['img']],
    ])('%s', (_n, html, tags) => {
        const d = doc(out(html));
        for (const t of tags) expect(d.querySelector(t), t).not.toBeNull();
    });
    it('adds rel="noopener noreferrer" to links that open a new browsing context', () => {
        const rel = doc(out('<a href="https://example.com" target="_blank">x</a><a href="https://example.com" target="_blank" rel="nofollow">y</a>'));
        const rels = Array.from(rel.querySelectorAll('a')).map((a) => a.getAttribute('rel') ?? '');
        expect(rels[0]).toMatch(/noopener/);
        expect(rels[0]).toMatch(/noreferrer/);
        expect(rels[1]).toMatch(/nofollow/);
        expect(rels[1]).toMatch(/noopener/);
    });
    it('keeps text alignment', () => {
        expect(out('<p style="text-align: right">x</p>')).toMatch(/text-align:\s*right/);
    });
});

describe('large payloads', () => {
    it('sanitizes 2 MB of nested content in reasonable time without throwing', () => {
        const big = '<div>'.repeat(5000) + 'x'.repeat(2_000_000) + '</div>'.repeat(5000);
        const t = Date.now();
        expect(() => out(big)).not.toThrow();
        expect(Date.now() - t).toBeLessThan(10_000);
    });
    it('rejects payloads above MAX_HTML_LENGTH as a whole (no truncation mid-markup)', () => {
        const huge = '<p>' + 'a'.repeat(MAX_HTML_LENGTH) + '</p>';
        expect(out(huge)).toBe('');
    });
    it('maxLength: Infinity (used by getContent) lifts the limit for editor output', () => {
        const big = '<p>' + 'a'.repeat(1000) + '</p>';
        expect(sanitizeHTML(big, { maxLength: 10 })).toBe('');
        expect(sanitizeHTML(big, { maxLength: Infinity })).toBe(big);
    });
});

describe('URL policy (src/editor/security/urlPolicy.ts)', () => {
    it.each([
        ['javascript:alert(1)', 'link'], [' javascript:alert(1)', 'link'], ['JAVASCRIPT:alert(1)', 'link'],
        ['java\tscript:alert(1)', 'link'], ['java\nscript:alert(1)', 'link'], ['\u0000javascript:alert(1)', 'link'],
        ['java\u200bscript:alert(1)', 'link'], ['vbscript:msgbox(1)', 'link'], ['data:text/html,x', 'link'],
        ['data:text/html,x', 'image'], ['data:image/svg+xml,<svg onload=1>', 'image'], ['data:image/png;base64,@@@', 'image'],
        ['file:///etc/passwd', 'link'], ['ftp://example.com/a.png', 'image'], ['mailto:a@b.co', 'media'],
        ['chrome://settings', 'link'], ['blob:https://example.com/x', 'image'], [12 as any, 'link'],
    ] as const)('rejects %j for %s', (url, kind) => {
        expect(sanitizeUrl(url, kind)).toBeNull();
    });
    it.each([
        ['https://example.com/a?b=1#c', 'link'], ['http://example.com', 'link'], ['mailto:a@b.co', 'link'],
        ['tel:+1234', 'link'], ['#section-1', 'link'], ['/relative/path', 'link'], ['page.html', 'link'],
        ['//cdn.example.com/a.png', 'image'], ['https://example.com/a.png', 'image'],
        ['data:image/png;base64,iVBORw0KGgo=', 'image'], ['data:image/jpeg;base64,/9j/4AAQ', 'image'],
        ['https://example.com/a.mp3', 'media'],
    ] as const)('accepts %j for %s', (url, kind) => {
        expect(sanitizeUrl(url, kind)).not.toBeNull();
    });
    it('safeImageSrc honours allowBase64=false', () => {
        expect(safeImageSrc('data:image/png;base64,iVBORw0KGgo=', false)).toBeNull();
        expect(safeImageSrc('https://example.com/a.png', false)).toBe('https://example.com/a.png');
    });
});

describe('CSS policy (sanitizeStyle)', () => {
    it.each([
        'background: url(https://e.test/x)', 'background-image: url(x)', 'color: red; behavior: url(x.htc)',
        'width: expression(alert(1))', '-moz-binding: url(x)', 'color: red\\;background:url(x)',
        'list-style-image: url(x)', 'cursor: url(x), auto', 'content: "x"', 'position: fixed',
        'font-family: "a</style><script>"', 'color: /* */ red',
    ])('drops %j', (css) => {
        expect(sanitizeStyle(css, false)).not.toMatch(/url|expression|behavior|binding|position|content|script|<|\/\*/i);
    });
    it('position/top/left only inside video embeds', () => {
        expect(sanitizeStyle('position: absolute; top: 0', false)).toBe('');
        expect(sanitizeStyle('position: absolute; top: 0', true)).toBe('position: absolute; top: 0');
        expect(sanitizeStyle('position: fixed', true)).toBe('');
    });
    it('keeps editor formatting declarations', () => {
        const css = 'text-align: center; color: rgb(255, 0, 0); background-color: #ff0; font-weight: bold; font-size: 18px; font-family: "Times New Roman", serif; line-height: 1.5; margin-left: 40px; list-style-type: lower-roman; width: 80%; border-width: 2px; border-style: solid; border-color: #000';
        expect(sanitizeStyle(css, false)).toBe(css);
    });
});

describe('local image files (src/editor/security/imageFiles.ts)', () => {
    const file = (bytes: number, type: string) => new File([new Uint8Array(bytes)], 'f', { type });
    it('inlines raster images as data URIs', async () => {
        expect(await imageFileToDataUrl(file(10, 'image/png'))).toMatch(/^data:image\/png;base64,/);
    });
    it('rejects files above MAX_INLINE_IMAGE_BYTES', async () => {
        await expect(imageFileToDataUrl(file(MAX_INLINE_IMAGE_BYTES + 1, 'image/png'))).rejects.toThrow(/larger than/);
    });
    it('rejects non-image and unknown image types', async () => {
        await expect(imageFileToDataUrl(file(10, 'text/html'))).rejects.toThrow(/Unsupported/);
        await expect(imageFileToDataUrl(file(10, 'image/x-icon'))).rejects.toThrow(/Unsupported/);
    });
});
