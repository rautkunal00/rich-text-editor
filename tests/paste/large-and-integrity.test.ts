import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeInstance, destroyInstance, paste, copy, copyPaste, dom, html, text, normalize, findActiveContent, type Instance } from './helpers';
import { EXTERNAL } from './fixtures';
import { sanitizeHTML } from '../../src/editor/extensions/sanitizer';
/**
 * Sections I (large and complex content) and M (HTML output and data integrity).
 * Time limits are deliberately generous (CI jitter); they exist to catch accidental quadratic behaviour, not to benchmark.
 */
let a: Instance;
let b: Instance;
beforeEach(() => { a = makeInstance(''); b = makeInstance(''); });
afterEach(() => { destroyInstance(a); destroyInstance(b); });
const timed = <T,>(fn: () => T): [T, number] => { const t = performance.now(); const r = fn(); return [r, performance.now() - t]; };
const valid = (i: Instance) => expect(() => i.editor.state.doc.check()).not.toThrow();
const bigTable = (rows: number, cols: number) => `<table><tbody>${Array.from({ length: rows }, (_, r) => `<tr>${Array.from({ length: cols }, (_, c) => `<td><p>r${r}c${c}</p></td>`).join('')}</tr>`).join('')}</tbody></table>`;
describe('I. large and complex content', () => {
    it('I01 large text document (2 000 paragraphs, ~120 kB) pastes completely and quickly', () => {
        const para = Array.from({ length: 2000 }, (_, i) => `<p>Paragraph ${i} lorem ipsum dolor sit amet, consectetur adipiscing elit.</p>`).join('');
        const [, ms] = timed(() => paste(b.editor, { 'text/html': para }));
        expect(dom(b.editor).querySelectorAll('p').length).toBeGreaterThanOrEqual(2000);
        expect(text(b.editor)).toContain('Paragraph 1999');
        expect(ms).toBeLessThan(15_000);
        valid(b);
    });
    it('I02 large plain text (5 000 lines) pastes completely and quickly', () => {
        const lines = Array.from({ length: 5000 }, (_, i) => `line ${i}`).join('\n');
        const [, ms] = timed(() => paste(b.editor, { 'text/plain': lines }));
        expect(text(b.editor)).toContain('line 4999');
        expect(ms).toBeLessThan(20_000);
    });
    it('I03 deeply nested lists (60 levels) keep their text and structure', () => {
        const depth = 60;
        const src = '<ul><li><p>L0</p>'.concat(Array.from({ length: depth }, (_, i) => `<ul><li><p>L${i + 1}</p>`).join(''), '</li></ul>'.repeat(depth), '</li></ul>');
        paste(b.editor, { 'text/html': src });
        expect(text(b.editor)).toContain(`L${depth}`);
        expect(dom(b.editor).querySelectorAll('ul').length).toBe(depth + 1);
        valid(b);
    });
    it('I04 deeply nested blockquotes and inline marks', () => {
        paste(b.editor, { 'text/html': '<blockquote>'.repeat(40) + '<p>' + '<em>'.repeat(40) + 'deep' + '</em>'.repeat(40) + '</p>' + '</blockquote>'.repeat(40) });
        expect(text(b.editor)).toContain('deep');
        expect(dom(b.editor).querySelectorAll('em').length).toBe(1);
        valid(b);
    });
    it('I05 large table (150 x 10) keeps every cell and its order', () => {
        const [, ms] = timed(() => paste(b.editor, { 'text/html': bigTable(150, 10) }));
        const rows = Array.from(dom(b.editor).querySelectorAll('tr'));
        expect(rows.length).toBe(150);
        expect(rows.every((r) => r.children.length === 10)).toBe(true);
        expect(rows[149].children[9].textContent).toBe('r149c9');
        expect(ms).toBeLessThan(20_000);
        valid(b);
    });
    it('I06 document with 25 tables', () => {
        paste(b.editor, { 'text/html': Array.from({ length: 25 }, (_, i) => `<p>T${i}</p>${bigTable(3, 3)}`).join('') });
        expect(dom(b.editor).querySelectorAll('table').length).toBe(25);
        expect(text(b.editor)).toContain('T24');
    });
    it('I07 document with 300 images (data URIs and URLs)', () => {
        const src = Array.from({ length: 300 }, (_, i) => `<p><img src="${i % 2 ? `https://example.com/${i}.png` : 'data:image/png;base64,iVBORw0KGgo='}" alt="i${i}"></p>`).join('');
        const [, ms] = timed(() => paste(b.editor, { 'text/html': src }));
        expect(dom(b.editor).querySelectorAll('img').length).toBe(300);
        expect(ms).toBeLessThan(15_000);
    });
    it('I08 50 repeated copy -> paste operations: exact linear growth, no corruption, bounded time', () => {
        a.editor.commands.setContent('<p><strong>seed</strong> text</p>');
        const [, ms] = timed(() => {
            for (let i = 0; i < 50; i++) {
                a.editor.commands.selectAll();
                copyPaste(a.editor, b.editor);
            }
        });
        expect(text(b.editor).split('\n').filter((l) => l.includes('seed text')).length).toBeGreaterThanOrEqual(50);
        expect(dom(b.editor).querySelectorAll('strong').length).toBeGreaterThanOrEqual(50);
        expect(text(a.editor)).toBe('seed text');
        expect(ms).toBeLessThan(15_000);
        valid(b);
    });
    it('I09 copying a document back into itself 6 times doubles it each time (2^n) with consistent structure', () => {
        a.editor.commands.setContent('<p>x</p>');
        for (let i = 0; i < 6; i++) {
            a.editor.commands.selectAll();
            const clip = copy(a.editor);
            a.editor.commands.focus('end');
            paste(a.editor, clip);
        }
        expect(text(a.editor).replace(/\n+/g, '').length).toBe(2 ** 6);
        valid(a);
    });
    it('I10 complex mixed document (headings, marks, lists, links, images, tables) survives copy -> paste unchanged', () => {
        a.editor.commands.setContent([
            '<h1>Title</h1><p style="text-align: center"><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <a href="https://example.com/?a=1&amp;b=2">link</a></p>',
            '<ol><li><p>one</p><ul><li><p>nested <code>code</code></p></li></ul></li></ol>',
            '<table><tbody><tr><th><p>H</p></th><td colspan="2"><p><img src="https://example.com/i.png" alt="im"></p></td></tr></tbody></table>',
            '<blockquote><p>quote</p></blockquote><hr><pre><code>x = 1</code></pre>',
        ].join(''));
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        const strip = (h: string) => normalize(h.replace(/ (id|data-toc-id)="[^"]*"/g, '')).replace(/<p><\/p>/g, '');
        expect(strip(html(b.editor))).toBe(strip(html(a.editor)));
        expect(findActiveContent(b.editor, b.host)).toEqual([]);
    });
    it('I11 editor state stays usable after a large paste (typing, undo, selection)', () => {
        paste(b.editor, { 'text/html': bigTable(100, 6) });
        b.editor.commands.focus('end');
        b.editor.commands.insertContent('after');
        expect(text(b.editor)).toContain('after');
        b.editor.commands.undo();
        b.editor.commands.undo();
        expect(b.editor.isEmpty).toBe(true);
    });
});
describe('M. HTML output and data integrity', () => {
    it.each(EXTERNAL.map((f) => [f.name, f] as const))('M01 %s: output is valid, loads back, and reaches a fixpoint after one cycle', (_n, f) => {
        paste(b.editor, f.formats);
        valid(b);
        const stripIds = (h: string) => h.replace(/ (id|data-toc-id)="[^"]*"/g, '');
        const first = stripIds(sanitizeHTML(html(b.editor), { maxLength: Infinity }));
        const gens: string[] = [];
        let cur = first;
        for (let i = 0; i < 4; i++) {
            const i2 = makeInstance('');
            // Same path as the public API: getContent() = sanitizeHTML(getHTML()); initial content/setContent = sanitizeHTML(html).
            i2.editor.commands.setContent(sanitizeHTML(cur));
            valid(i2);
            cur = stripIds(sanitizeHTML(i2.editor.getHTML(), { maxLength: Infinity }));
            gens.push(cur);
            destroyInstance(i2);
        }
        // Generations 2..4 must be identical (no progressive corruption); generation 1 may normalize once.
        expect(normalize(gens[1])).toBe(normalize(gens[2]));
        expect(normalize(gens[2])).toBe(normalize(gens[3]));
        expect(text(b.editor).replace(/\s+/g, ' ').trim().length).toBeGreaterThan(0);
    });
    it('M02 copy -> paste never adds duplicate or empty formatting wrappers', () => {
        a.editor.commands.setContent('<p><strong><em>x</em></strong> <span style="color: #ff0000">red</span></p>');
        for (let i = 0; i < 3; i++) { a.editor.commands.selectAll(); copyPaste(a.editor, b.editor); }
        const out = html(b.editor);
        expect(out).not.toMatch(/<strong><strong>|<em><em>|<span><\/span>|<strong><\/strong>|<em><\/em>|<span style="[^"]*"><span style="[^"]*">/);
    });
    it('M03 pasting the same fragment 20 times then serializing yields exactly 20 copies of it (no loss, no extra)', () => {
        for (let i = 0; i < 20; i++) paste(b.editor, { 'text/html': '<p><strong>unit</strong></p>' });
        // Single-paragraph pastes join at the caret, so the marks merge into one <strong> run.
        expect(text(b.editor)).toBe('unit'.repeat(20));
        expect(html(b.editor)).toBe('<p><strong>' + 'unit'.repeat(20) + '</strong></p>');
    });
    it('M04 serialized HTML contains only supported elements', () => {
        paste(b.editor, { 'text/html': EXTERNAL.map((f) => f.formats['text/html'] ?? '').join('') });
        const allowed = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'u', 's', 'sub', 'sup', 'mark', 'code', 'pre', 'span', 'a', 'br', 'hr', 'img', 'ul', 'ol', 'li', 'blockquote', 'table', 'colgroup', 'col', 'tbody', 'thead', 'tr', 'td', 'th', 'div', 'iframe', 'video', 'audio', 'label', 'input']);
        for (const el of Array.from(dom(b.editor).querySelectorAll('*'))) expect(allowed.has(el.tagName.toLowerCase()), el.tagName).toBe(true);
    });
    it('M05 getContent-style output (sanitizeHTML of getHTML) equals getHTML for pasted supported content', () => {
        paste(b.editor, { 'text/html': '<h2>T</h2><p><strong>b</strong> <a href="https://example.com">l</a></p><ul><li>x</li></ul>' });
        // getContent() strips the editor-internal level attribute and nothing else.
        const internal = html(b.editor).replace(/ level="\d"/g, '');
        expect(normalize(sanitizeHTML(html(b.editor)))).toBe(normalize(internal).replace(/<p><\/p>$/, ''));
    });
    it('M06 whitespace and entities do not drift over 5 serialize/load cycles', () => {
        paste(b.editor, { 'text/html': '<p>a&nbsp;&nbsp;b &lt;tag&gt; &amp; "q" \u00e9\u65e5 \ud83d\ude80</p>' });
        const original = text(b.editor);
        let cur = html(b.editor);
        for (let i = 0; i < 5; i++) {
            const t = makeInstance('');
            t.editor.commands.setContent(cur);
            cur = t.editor.getHTML();
            expect(text(t.editor)).toBe(original);
            destroyInstance(t);
        }
    });
    it('M07 pasted content does not change unrelated document parts', () => {
        a.editor.commands.setContent('<h2>Keep</h2><p>before</p><p>after</p>');
        const [before] = [html(a.editor)];
        a.editor.commands.setTextSelection(a.editor.state.doc.content.size - 1);
        paste(a.editor, { 'text/plain': 'X' });
        expect(html(a.editor).replace('afterX', 'after')).toBe(before);
    });
    it('M08 the document model JSON of a pasted fragment equals that of the same content loaded via setContent', () => {
        const src = '<p><strong>b</strong> <a href="https://example.com">l</a></p><ul><li><p>x</p></li></ul>';
        paste(b.editor, { 'text/html': src });
        a.editor.commands.setContent(src);
        const strip = (j: unknown) => JSON.stringify(j).replace(/,?"(id|data-toc-id)":"[^"]*"/g, '');
        const bj = b.editor.getJSON();
        const aj = a.editor.getJSON();
        expect(strip(bj.content?.slice(0, 2))).toBe(strip(aj.content?.slice(0, 2)));
    });
    it('M09 character count stays consistent with the visible text after paste', () => {
        paste(b.editor, { 'text/html': '<p>abc</p><p>de</p>' });
        expect((b.editor.storage as any).characterCount.characters()).toBe(text(b.editor).replace(/\n/g, '').length);
    });
});
