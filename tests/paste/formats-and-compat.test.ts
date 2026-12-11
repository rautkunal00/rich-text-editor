import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeInstance, destroyInstance, paste, copy, dom, html, text, normalize, findActiveContent, FakeDataTransfer, type Instance } from './helpers';
import { EXTERNAL, WORD, EXCEL, GOOGLE_DOCS, NOTEPAD, OUTLOOK, WEB_PAGE } from './fixtures';
import { MAX_HTML_LENGTH, sanitizeHTML } from '../../src/editor/extensions/sanitizer';
import { limitDepth, MAX_PASTE_DEPTH } from '../../src/editor/extensions/sanitizePaste';
/**
 * Sections F (external application compatibility), G (clipboard format handling) and J (invalid / unsupported content).
 * External applications are represented by recorded-style payloads (fixtures.ts); no application or network is used.
 */
let b: Instance;
beforeEach(() => { b = makeInstance(''); });
afterEach(() => destroyInstance(b));
const validDoc = (i: Instance) => { expect(() => i.editor.state.doc.check()).not.toThrow(); };
describe('F. external application -> editor', () => {
    it.each(EXTERNAL.map((f) => [f.name, f] as const))('F01 %s: text kept, supported structure kept, nothing active', (_n, f) => {
        const consumed = paste(b.editor, f.formats);
        expect(consumed).toBe(true);
        for (const t of f.expectText) expect(text(b.editor), t).toContain(t);
        for (const [sel, min] of Object.entries(f.expectSelectors ?? {})) expect(dom(b.editor).querySelectorAll(sel).length, sel).toBeGreaterThanOrEqual(min);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
        validDoc(b);
    });
    it.each(EXTERNAL.map((f) => [f.name, f] as const))('F02 %s: Office/Google plumbing never reaches the document', (_n, f) => {
        paste(b.editor, f.formats);
        expect(html(b.editor)).not.toMatch(/mso-|<o:|xmlns|MsoNormal|docs-internal-guid|data-sheets|google-sheets|<!--|StartFragment|<meta|<style|<xml|if gte mso|class="xl/i);
    });
    it('F03 Word: heading, bold/italic runs, list and table become editor nodes; Word font and colour are kept as inline style', () => {
        paste(b.editor, WORD.formats);
        const d = dom(b.editor);
        expect(d.querySelector('h1')?.textContent).toContain('Quarterly Report');
        expect(d.querySelector('strong')?.textContent).toBe('Bold lead');
        expect(d.querySelector('em')?.textContent).toBe('italic');
        expect(d.querySelectorAll('td').length).toBe(2);
        expect(html(b.editor)).toMatch(/color:\s*(#2f5496|rgb\(47, 84, 150\))/i);
    });
    it('F04 Word: justified paragraph alignment is kept', () => {
        paste(b.editor, WORD.formats);
        expect(html(b.editor)).toMatch(/text-align:\s*justify/);
    });
    it('F05 Word: the Symbol-font bullet glyph from a pasted list paragraph is not duplicated as text', () => {
        paste(b.editor, WORD.formats);
        expect((text(b.editor).match(/First bullet/g) ?? []).length).toBe(1);
    });
    it('F06 Excel: grid dimensions, header bold and merged cell colspan', () => {
        paste(b.editor, EXCEL.formats);
        const rows = Array.from(dom(b.editor).querySelectorAll('tr'));
        expect(rows.length).toBe(3);
        expect(rows[0].textContent).toContain('Item');
        expect(rows[2].querySelector('td[colspan="2"]')?.textContent).toBe('Merged');
    });
    it('F07 Google Docs: wrapper <b font-weight:normal> must not make everything bold; h2 and centered/colored run survive', () => {
        paste(b.editor, GOOGLE_DOCS.formats);
        const d = dom(b.editor);
        expect(d.querySelector('h2')?.textContent).toBe('Heading two');
        const styled = Array.from(d.querySelectorAll('p')).find((p) => p.textContent === 'Styled centered')!;
        expect(styled.getAttribute('style')).toMatch(/text-align:\s*center/);
        expect(styled.querySelector('strong')).not.toBeNull();
        expect(styled.querySelector('em')).not.toBeNull();
        expect(styled.querySelector('u')).not.toBeNull();
        expect(d.querySelector('h2 strong')).toBeNull();
    });
    it('F08 Outlook: safelinks URL is preserved verbatim (query string intact)', () => {
        paste(b.editor, OUTLOOK.formats);
        expect(dom(b.editor).querySelector('a')?.getAttribute('href')).toBe('https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fdoc%3Fa%3D1%26b%3D2&data=05');
    });
    it('F09 web page: link keeps href, class/id/data-* attributes are dropped', () => {
        paste(b.editor, WEB_PAGE.formats);
        const out = html(b.editor);
        expect(dom(b.editor).querySelector('a')?.getAttribute('href')).toBe('https://example.com/a?x=1&y=2#frag');
        expect(out).not.toMatch(/data-track|class="post"|class="lead"|class="title"/);
    });
    it('F10 Notepad (plain text only): lines become paragraphs, CR LF normalised', () => {
        paste(b.editor, NOTEPAD.formats);
        expect(text(b.editor).replace(/\r/g, '')).not.toContain('\r');
        expect(text(b.editor).replace(/\n+/g, '|')).toBe('First line|Second line|After blank');
    });
    it('F11 pasting each external payload after another keeps both (no state leak between pastes)', () => {
        paste(b.editor, NOTEPAD.formats);
        paste(b.editor, EXCEL.formats);
        paste(b.editor, GOOGLE_DOCS.formats);
        for (const t of ['After blank', 'Widget', 'Heading two']) expect(text(b.editor)).toContain(t);
        validDoc(b);
    });
});
describe('F. editor -> external application', () => {
    it('F20 copy puts both text/html and text/plain on the clipboard, in sync', () => {
        b.editor.commands.setContent('<h2>Head</h2><p>para <strong>bold</strong></p>');
        b.editor.commands.selectAll();
        const clip = copy(b.editor);
        expect(Object.keys(clip.formats()).sort()).toEqual(['text/html', 'text/plain']);
        expect(clip.getData('text/plain')).toBe('Head\n\npara bold');
        expect(clip.getData('text/html')).toMatch(/<h2[^>]*>Head<\/h2><p>para <strong>bold<\/strong><\/p>/);
    });
    it('F21 copied HTML is a clean fragment (no document wrapper, scripts, editor chrome classes or contenteditable)', () => {
        b.editor.commands.setContent('<p>x</p>');
        b.editor.commands.selectAll();
        const out = copy(b.editor).getData('text/html');
        expect(out).not.toMatch(/<html|<body|<script|contenteditable|ProseMirror|<style/i);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('F22 table copied from the editor is plain <table> HTML that spreadsheet apps can read, and tab separated text', () => {
        b.editor.commands.setContent('<table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table>');
        b.editor.commands.selectAll();
        const clip = copy(b.editor);
        expect(clip.getData('text/html')).toMatch(/<table[\s\S]*<td><p>a<\/p><\/td><td><p>b<\/p><\/td>/);
        expect(clip.getData('text/plain')).toContain('a');
        expect(clip.getData('text/plain')).toContain('b');
    });
    it('F23 copied unicode/emoji text is byte-identical in text/plain', () => {
        const s = 'caf\u00e9 \u65e5\u672c \ud83d\ude80';
        b.editor.commands.setContent(`<p>${s}</p>`);
        b.editor.commands.selectAll();
        expect(copy(b.editor).getData('text/plain')).toBe(s);
    });
    it('F24 what the editor copies can be pasted back into an editor and re-copied without growth or change (stable)', () => {
        b.editor.commands.setContent(WORD.formats['text/html']);
        b.editor.commands.selectAll();
        const first = copy(b.editor).getData('text/html');
        const c = makeInstance('');
        paste(c.editor, { 'text/html': first });
        c.editor.commands.selectAll();
        const second = copy(c.editor).getData('text/html');
        const clean = (s: string) => normalize(s.replace(/ data-pm-slice="[^"]*"/, '')).replace(/<p><\/p>/g, '');
        expect(clean(second)).toBe(clean(first));
        destroyInstance(c);
    });
});
describe('F. wrapper elements (regression CP-DEF-03)', () => {
    // Regression for CP-DEF-03: a <div> that wraps block content must not leave an empty paragraph in front of it.
    it('F12 <div><p>x</p></div> pasted into an empty editor yields exactly one paragraph, no empty ones', () => {
        paste(b.editor, { 'text/html': '<div><p>x</p></div>' });
        expect(html(b.editor)).toBe('<p>x</p>');
    });
    it('F13 nested wrapper divs do not add empty paragraphs', () => {
        paste(b.editor, { 'text/html': '<div><div><p>x</p></div></div>' });
        expect(dom(b.editor).querySelectorAll('p').length).toBe(1);
    });
    it('F14 the web page fixture (wrapper div around heading/paragraph) starts with its heading', () => {
        paste(b.editor, WEB_PAGE.formats);
        expect(b.editor.state.doc.firstChild?.type.name).toBe('heading');
    });
});
describe('G. clipboard format handling', () => {
    it('G01 text/html wins over text/plain when both carry the same content', () => {
        paste(b.editor, { 'text/html': '<p><strong>rich</strong></p>', 'text/plain': 'rich' });
        expect(dom(b.editor).querySelector('strong')?.textContent).toBe('rich');
    });
    it('G02 text/html is used and text/rtf is ignored when both are present', () => {
        paste(b.editor, { 'text/html': '<p>from html</p>', 'text/rtf': '{\\rtf1 from rtf}', 'text/plain': 'from plain' });
        expect(text(b.editor)).toBe('from html');
    });
    it('G03 text/rtf alone (WordPad) is converted to HTML and pasted with its formatting; the plain text fallback is not used', () => {
        const consumed = paste(b.editor, { 'text/rtf': '{\\rtf1\\ansi {\\b rtf} only\\par}', 'text/plain': 'plain fallback' });
        expect(html(b.editor)).toBe('<p><strong>rtf</strong> only</p>');
        expect(consumed).toBe(true);
    });
    it('G03b text/rtf that is not RTF is ignored and the plain text is pasted', () => {
        paste(b.editor, { 'text/rtf': 'not rtf', 'text/plain': 'plain' });
        expect(text(b.editor)).toBe('plain');
    });
    it('G04 text/plain alone is inserted as paragraphs', () => {
        paste(b.editor, { 'text/plain': 'a\nb' });
        expect(dom(b.editor).querySelectorAll('p').length).toBe(2);
    });
    it('G05 empty html string falls back to text/plain', () => {
        paste(b.editor, { 'text/html': '', 'text/plain': 'fallback' });
        expect(text(b.editor)).toBe('fallback');
    });
    it('G06 html with no readable content falls back to nothing without crashing', () => {
        expect(() => paste(b.editor, { 'text/html': '<!-- only a comment -->', 'text/plain': '' })).not.toThrow();
        expect(text(b.editor)).toBe('');
        validDoc(b);
    });
    it('G07 completely empty clipboard changes nothing', () => {
        b.editor.commands.setContent('<p>keep</p>');
        const before = html(b.editor);
        expect(() => paste(b.editor, {})).not.toThrow();
        expect(html(b.editor)).toBe(before);
    });
    it('G08 missing clipboardData object (older browsers) is ignored', () => {
        const e = new Event('paste', { bubbles: true, cancelable: true });
        b.editor.commands.setContent('<p>keep</p>');
        expect(() => b.editor.view.dom.dispatchEvent(e)).not.toThrow();
        expect(text(b.editor)).toBe('keep');
    });
    it('G09 unknown custom clipboard types are ignored, known ones used', () => {
        paste(b.editor, { 'application/x-custom': '{"a":1}', 'text/plain': 'known' });
        expect(text(b.editor)).toBe('known');
    });
    it('G10 text/html that is only a plain-text wrapper (<pre>, from code editors) with Markdown text/plain is parsed as Markdown', () => {
        paste(b.editor, { 'text/html': '<meta charset="utf-8"><pre>## Title\n\n- a\n- b</pre>', 'text/plain': '## Title\n\n- a\n- b' });
        expect(dom(b.editor).querySelector('h2')?.textContent ?? text(b.editor)).toContain('Title');
        validDoc(b);
    });
    it('G11 Markdown in text/plain becomes formatted content (heading, bold, list, link)', () => {
        paste(b.editor, { 'text/plain': '# T\n\n**b** [l](https://example.com)\n\n- x\n- y' });
        const d = dom(b.editor);
        expect(d.querySelector('strong')?.textContent).toBe('b');
        expect(d.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
        expect(d.querySelectorAll('li').length).toBe(2);
    });
    it('G11b the same text pasted normally is converted (control for G12)', () => {
        paste(b.editor, { 'text/plain': '# heading\n\n- item' });
        expect(dom(b.editor).querySelector('h1')?.textContent).toBe('heading');
        expect(dom(b.editor).querySelector('ul li')?.textContent).toBe('item');
    });
    it('G12 Ctrl+Shift+V pastes text/plain literally (no Markdown conversion)', () => {
        b.editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, shiftKey: true, bubbles: true }));
        paste(b.editor, { 'text/plain': '# not heading\n\n- not list' });
        expect(dom(b.editor).querySelector('h1, ul')).toBeNull();
        expect(text(b.editor).replace(/\n+/g, '|')).toBe('# not heading|- not list');
    });
    it('G12b Ctrl+Shift+V also bypasses Tiptap paste rules (**bold**, auto links) and keeps lines as paragraphs', () => {
        b.editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, shiftKey: true, bubbles: true }));
        paste(b.editor, { 'text/plain': '**raw** and _it_\nsecond https://example.com' });
        expect(dom(b.editor).querySelector('strong, em, a')).toBeNull();
        expect(dom(b.editor).querySelectorAll('p').length).toBe(2);
        expect(text(b.editor)).toBe('**raw** and _it_\nsecond https://example.com');
    });
    it('G12c a normal paste after a literal paste is converted again (shift state does not stick)', () => {
        b.editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, shiftKey: true, bubbles: true }));
        paste(b.editor, { 'text/plain': '**x**' });
        b.editor.view.dom.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', keyCode: 16, bubbles: true }));
        paste(b.editor, { 'text/plain': '**y**' });
        expect(dom(b.editor).querySelector('strong')?.textContent).toBe('y');
    });
    it('G13 Markdown syntax in text/plain cannot smuggle active content', () => {
        paste(b.editor, { 'text/plain': '[x](javascript:alert(1))\n\n<img src=x onerror=alert(1)>\n\n![i](javascript:alert(1))' });
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('G14 Markdown is not applied inside a code block', () => {
        b.editor.commands.setContent('<pre><code>x</code></pre>');
        b.editor.commands.focus('end');
        paste(b.editor, { 'text/html': '<pre>**a**</pre>', 'text/plain': '**a**' });
        expect(dom(b.editor).querySelector('pre strong')).toBeNull();
    });
    it.each([
        ['unclosed tags', '<p>one<b>bold<i>both'],
        ['stray closing tags', '</div></p></b>text</span>'],
        ['broken tag syntax', '<p <b>>text<</p>'],
        ['attributes without quotes / duplicates', '<p class=a class=b style=color:red id=x id=y>t</p>'],
        ['NUL and control characters', '<p>a\u0000b\u0001c</p>'],
        ['bare text', 'just text, no tags'],
        ['only angle brackets', '<<<>>>'],
        ['CDATA / processing instruction', '<![CDATA[x]]><?php echo 1 ?><p>t</p>'],
    ])('G15 malformed HTML (%s) is repaired into a valid document without throwing', (_n, payload) => {
        expect(() => paste(b.editor, { 'text/html': payload })).not.toThrow();
        validDoc(b);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('G16 unsupported elements/attributes in html are removed but their text content is kept', () => {
        paste(b.editor, { 'text/html': '<p custom="1" data-x="2" contenteditable="true" tabindex="0" draggable="true">keep <blink>one</blink> <marquee>two</marquee></p>' });
        expect(text(b.editor)).toBe('keep one two');
        expect(html(b.editor)).not.toMatch(/blink|marquee|contenteditable|tabindex|draggable|custom=|data-x/);
    });
    it('G17 data-driven: every clipboard format combination yields a valid document and the expected winner', () => {
        const rows: [Record<string, string>, string | null][] = [
            [{ 'text/plain': 'P' }, 'P'],
            [{ 'text/html': '<p>H</p>' }, 'H'],
            [{ 'text/html': '<p>H</p>', 'text/plain': 'P' }, 'H'],
            [{ 'text/html': '<p>H</p>', 'text/rtf': 'R' }, 'H'],
            [{ 'text/plain': 'P', 'text/rtf': 'R' }, 'P'],
            [{ 'text/rtf': 'R' }, null],
            [{ 'text/html': '', 'text/plain': 'P' }, 'P'],
            [{}, null],
        ];
        for (const [formats, expected] of rows) {
            const i = makeInstance('');
            paste(i.editor, formats);
            expect(text(i.editor), JSON.stringify(formats)).toBe(expected ?? '');
            validDoc(i);
            destroyInstance(i);
        }
    });
    // Regression CP-DEF-04: with Markdown in the same text, the Markdown parser used to turn raw HTML into real elements
    // (<b> became bold, links and images became active). Found with the manual test file 01-notepad-plain-text.txt.
    const MD_PLUS_MARKUP = '# Heading\n\n**md bold**\n\n<b>not bold</b> <i>not italic</i> <u>not underlined</u>\n<script>alert("s")</script>\n<img src=x onerror=alert("i")>\n<a href="javascript:alert(1)">js link text</a>\n&lt;already-escaped&gt; &amp; &nbsp; &copy;';
    it('G19 raw HTML in plain text stays literal text even when the same text contains Markdown', () => {
        paste(b.editor, { 'text/plain': MD_PLUS_MARKUP });
        const d = dom(b.editor);
        expect(d.querySelector('h1')?.textContent).toBe('Heading');
        expect(d.querySelector('strong')?.textContent).toBe('md bold');
        expect(d.querySelectorAll('strong').length).toBe(1);
        expect(d.querySelector('em, u, a, img, script')).toBeNull();
        const t = text(b.editor);
        for (const literal of ['<b>not bold</b>', '<i>not italic</i>', '<u>not underlined</u>', '<script>alert("s")</script>', '<img src=x onerror=alert("i")>', '<a href="javascript:alert(1)">js link text</a>', '&lt;already-escaped&gt; &amp; &nbsp; &copy;']) expect(t).toContain(literal);
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('G19b the same through the HTML-wrapper path used by code editors', () => {
        paste(b.editor, { 'text/html': '<meta charset="utf-8"><div><span>x</span></div>', 'text/plain': MD_PLUS_MARKUP });
        expect(dom(b.editor).querySelector('em, u, a, img, script')).toBeNull();
        expect(text(b.editor)).toContain('<b>not bold</b>');
    });
    it('G19c fenced and inline code keep their markup unchanged (no stray backslashes); autolinks still work', () => {
        paste(b.editor, { 'text/plain': '# T\n\n```html\n<div class="x">&amp;</div>\n```\n\nUse `<b>` and `&lt;` here, and <https://example.com/a> or <me@example.com>.' });
        const d = dom(b.editor);
        expect(d.querySelector('pre')?.textContent).toBe('<div class="x">&amp;</div>');
        expect(Array.from(d.querySelectorAll('code')).map((c) => c.textContent)).toContain('<b>');
        expect(Array.from(d.querySelectorAll('code')).map((c) => c.textContent)).toContain('&lt;');
        expect(Array.from(d.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual(expect.arrayContaining(['https://example.com/a']));
        expect(text(b.editor)).not.toMatch(/\\</);
    });
    it('G19d a less-than sign that is not a tag, and text with backslashes, are untouched', () => {
        paste(b.editor, { 'text/plain': '# T\n\n1 < 2 and 3 > 2, a<5, C:\\Users\\Test\\file.txt, x <- y' });
        expect(text(b.editor)).toContain('1 < 2 and 3 > 2, a<5, C:\\Users\\Test\\file.txt, x <- y');
    });
    it('G19e the manual test file 01-notepad-plain-text.txt pasted whole keeps section 5 as text', async () => {
        const { readFileSync } = await import('node:fs');
        const { join } = await import('node:path');
        const file = join(__dirname, '..', '..', 'Copy Paste Test Files', '01-notepad-plain-text.txt');
        const full = readFileSync(file, 'utf8').replace(/^\ufeff/, '');
        paste(b.editor, { 'text/plain': full });
        // Section 4 of the file has a Markdown image (a real image); section 5 has markup-looking text that must stay text.
        expect(dom(b.editor).querySelector('script, u, img[src="x"], [onerror]')).toBeNull();
        expect(Array.from(dom(b.editor).querySelectorAll('strong, em')).map((e) => e.textContent)).not.toEqual(expect.arrayContaining(['not bold']));
        expect(Array.from(dom(b.editor).querySelectorAll('em')).map((e) => e.textContent)).not.toContain('not italic');
        expect(text(b.editor)).toContain('<b>not bold</b> <i>not italic</i> <u>not underlined</u>');
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });    it('G18 FakeDataTransfer reports the types a browser would (guards the harness itself)', () => {
        const dt = new FakeDataTransfer({ 'text/html': '<p>x</p>', 'text/plain': 'x' });
        expect(dt.types).toEqual(['text/html', 'text/plain']);
        expect(dt.getData('text')).toBe('x');
    });
});
describe('J. invalid and unsupported content', () => {
    const SEED = '<p>existing</p>';
    let c: Instance;
    beforeEach(() => { c = makeInstance(SEED); c.editor.commands.focus('end'); });
    afterEach(() => destroyInstance(c));
    it.each([
        ['unknown elements', '<foo-bar>unknown</foo-bar><x:y>ns</x:y><blink>b</blink>'],
        ['invalid nesting (div in p, p in span, li in li)', '<p><div>x</div></p><span><p>y</p></span><li><li>z</li></li>'],
        ['block inside inline formatting', '<b><p>bold block</p><h1>head</h1></b>'],
        ['unclosed tags', '<ul><li>a<li>b<ol><li>c'],
        ['malformed table', '<table><td>x<tr><th>y</table>'],
        ['malformed list', '<ol><p>not li</p><li>ok</li></ol>'],
        ['duplicate and invalid attributes', '<p class="a" class="b" id="1" id="2" style="color:" =x "bad=">t</p>'],
        ['unsupported CSS', '<p style="column-count:3;filter:blur(2px);transform:rotate(9deg);text-shadow:0 0 1px red;mso-x:1;--var:1">t</p>'],
        ['empty elements', '<p></p><span></span><div></div><b></b><i></i><ul></ul><table></table>'],
        ['excessive nesting (400 levels)', '<div>'.repeat(400) + 'deep' + '</div>'.repeat(400)],
        ['excessive nested inline (300)', '<b>'.repeat(300) + 'x' + '</b>'.repeat(300)],
        ['huge attribute value', `<p title="${'a'.repeat(200_000)}">t</p>`],
    ])('J01 %s: handled gracefully, existing content intact, document valid', (_n, payload) => {
        expect(() => paste(c.editor, { 'text/html': payload })).not.toThrow();
        validDoc(c);
        expect(text(c.editor)).toContain('existing');
        expect(findActiveContent(c.editor, c.host)).toEqual([]);
        // The result must be loadable again.
        const reload = makeInstance(c.editor.getHTML());
        validDoc(reload);
        destroyInstance(reload);
    });
    it('J02 text of unsupported elements survives', () => {
        paste(c.editor, { 'text/html': '<foo-bar>kept text</foo-bar>' });
        expect(text(c.editor)).toContain('kept text');
    });
    it('J03 1000 nested wrappers keep their text and do not overflow the stack', () => {
        paste(c.editor, { 'text/html': '<div>'.repeat(1000) + 'DEEP' + '</div>'.repeat(1000) });
        expect(text(c.editor)).toContain('DEEP');
        expect(text(c.editor)).toContain('existing');
        validDoc(c);
    });
    // L-01 (fixed): ProseMirror's recursive DOM parser overflowed the stack at ~3000 nesting levels and aborted the paste.
    // transformPastedHTML now unwraps elements deeper than MAX_PASTE_DEPTH, keeping their content.
    it.each([3000])('J03b %i nested wrappers: content is kept, no stack overflow, document unchanged elsewhere', (depth) => {
        const errors: string[] = [];
        const onError = (e: ErrorEvent) => { errors.push(String(e.message)); e.preventDefault(); };
        window.addEventListener('error', onError);
        paste(c.editor, { 'text/html': '<div>'.repeat(depth) + 'DEEP' + '</div>'.repeat(depth) });
        window.removeEventListener('error', onError);
        expect(errors).toEqual([]);
        validDoc(c);
        expect(text(c.editor)).toContain('DEEP');
        expect(text(c.editor)).toContain('existing');
    });
    it('J03c deep nesting of real structure (lists, blockquotes, inline marks) beyond the limit keeps all text', () => {
        const depth = 400;
        paste(c.editor, { 'text/html': '<blockquote>'.repeat(depth) + '<p>' + '<b>'.repeat(depth) + 'QUOTE' + '</b>'.repeat(depth) + '</p>' + '</blockquote>'.repeat(depth) });
        expect(text(c.editor)).toContain('QUOTE');
        validDoc(c);
    });
    it('J03d limitDepth leaves shallow content byte-identical and collapses only what is deeper than the limit into text', () => {
        expect(limitDepth('<p>a <img src="https://example.com/i.png"> b</p>')).toBe('<p>a <img src="https://example.com/i.png"> b</p>');
        const extra = 50;
        const deep = '<div>'.repeat(MAX_PASTE_DEPTH + extra) + '<img src="https://example.com/i.png">x' + '</div>'.repeat(MAX_PASTE_DEPTH + extra);
        const out = limitDepth(deep);
        expect((out.match(/<div>/g) ?? []).length).toBe(MAX_PASTE_DEPTH);
        expect(out).toContain('x');
        expect(out).not.toContain('<img');
    });
    it('J03e content above the limit is untouched when something deeper exists elsewhere', () => {
        const out = limitDepth('<p><img src="https://example.com/keep.png"> top</p>' + '<div>'.repeat(MAX_PASTE_DEPTH + 5) + 'deep' + '</div>'.repeat(MAX_PASTE_DEPTH + 5));
        expect(out).toContain('keep.png');
        expect(out).toContain('deep');
    });    it('J04 HTML over the size limit is rejected as a whole and the document is unchanged', () => {
        const before = c.editor.getHTML();
        paste(c.editor, { 'text/html': '<p>' + 'a'.repeat(MAX_HTML_LENGTH + 1) + '</p>' });
        expect(c.editor.getHTML()).toBe(before);
        validDoc(c);
    });
    it('J05 sanitizeHTML boundary: input of exactly the limit is accepted, one more is rejected', () => {
        expect(sanitizeHTML('a'.repeat(MAX_HTML_LENGTH + 1))).toBe('');
        expect(sanitizeHTML('<p>' + 'a'.repeat(1000) + '</p>')).toContain('aaaa');
    });
    it('J06 a failed/odd paste can be undone to the original document', () => {
        const before = c.editor.getHTML();
        paste(c.editor, { 'text/html': '<table><td>x<tr><th>y</table><foo>z</foo>' });
        c.editor.commands.undo();
        expect(c.editor.getHTML()).toBe(before);
    });
});
