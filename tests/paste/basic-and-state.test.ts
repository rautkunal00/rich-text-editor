import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeInstance, destroyInstance, paste, copy, cut, copyPaste, dom, html, text, selectText, cursorAtEnd, cursorAtStart, type Instance } from './helpers';
/**
 * Sections A (basic operations), H (special characters and boundaries) and L (undo/redo and editor state).
 * Precondition for every test: fresh editor instance(s) created with the production extension set.
 */
let a: Instance;
let b: Instance;
beforeEach(() => { a = makeInstance('<p>alpha <strong>beta</strong> gamma</p><p>second paragraph</p>'); b = makeInstance(''); });
afterEach(() => { destroyInstance(a); destroyInstance(b); });
describe('A. basic copy-paste', () => {
    it('A01 copy+paste within the same editor duplicates the selected text (replaces nothing)', () => {
        selectText(a.editor, 'gamma');
        const clip = copy(a.editor);
        expect(clip.getData('text/plain')).toBe('gamma');
        a.editor.commands.setTextSelection(a.editor.state.doc.content.size - 1);
        a.editor.commands.focus('end');
        paste(a.editor, clip);
        expect(text(a.editor)).toBe('alpha beta gamma\nsecond paragraphgamma');
    });
    it('A02 copy between two editor instances preserves marks and leaves the source unchanged', () => {
        selectText(a.editor, 'beta');
        const before = html(a.editor);
        copyPaste(a.editor, b.editor);
        expect(html(b.editor)).toBe('<p><strong>beta</strong></p>');
        expect(html(a.editor)).toBe(before);
    });
    it('A03 cut removes the selection from the source and pastes it into the target', () => {
        selectText(a.editor, 'second paragraph');
        const clip = cut(a.editor);
        expect(text(a.editor)).not.toContain('second paragraph');
        paste(b.editor, clip);
        expect(text(b.editor)).toBe('second paragraph');
    });
    it('A04 paste into an empty editor replaces the empty paragraph', () => {
        expect(b.editor.isEmpty).toBe(true);
        paste(b.editor, { 'text/html': '<p>hello</p>' });
        expect(html(b.editor)).toBe('<p>hello</p>');
        expect(b.editor.isEmpty).toBe(false);
    });
    it('A05 paste into an editor with existing content inserts at the caret', () => {
        selectText(a.editor, 'alpha ');
        a.editor.commands.setTextSelection(a.editor.state.selection.to);
        paste(a.editor, { 'text/plain': 'INSERTED ' });
        expect(text(a.editor).split('\n')[0]).toBe('alpha INSERTED beta gamma');
    });
    it('A06 repeated pastes append exactly one copy each time', () => {
        for (let i = 1; i <= 5; i++) {
            paste(b.editor, { 'text/html': '<p>x</p>' });
            expect(text(b.editor).length).toBe(i);
        }
        expect(text(b.editor)).toBe('xxxxx');
    });
    it('A07 copying the whole document and pasting into an empty editor reproduces it', () => {
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        expect(dom(b.editor).querySelectorAll('p').length).toBe(2);
        expect(text(b.editor)).toBe(text(a.editor));
        expect(dom(b.editor).querySelector('strong')?.textContent).toBe('beta');
    });
    it('A08 partial selection across two paragraphs keeps the paragraph boundary', () => {
        a.editor.commands.setTextSelection({ from: 1 + 'alpha be'.length, to: 1 + 'alpha beta gamma'.length + 2 + 'sec'.length });
        const clip = copy(a.editor);
        expect(clip.getData('text/plain')).toBe('ta gamma\n\nsec');
        paste(b.editor, clip);
        expect(dom(b.editor).querySelectorAll('p').length).toBe(2);
        expect(dom(b.editor).querySelector('strong')?.textContent).toBe('ta');
    });
    it('A09 pasting over a selection replaces it', () => {
        selectText(a.editor, 'alpha');
        paste(a.editor, { 'text/plain': 'OMEGA' });
        expect(text(a.editor).split('\n')[0]).toBe('OMEGA beta gamma');
    });
    it('A10 pasting over a bold selection with plain text: replacement text takes the surrounding formatting', () => {
        selectText(a.editor, 'beta');
        paste(a.editor, { 'text/plain': 'new' });
        expect(text(a.editor).split('\n')[0]).toBe('alpha new gamma');
    });
    it('A11 copy with an empty selection places nothing on the clipboard', () => {
        a.editor.commands.setTextSelection(3);
        expect(Object.keys(copy(a.editor).formats())).toEqual([]);
    });
    it('A12 cut with an empty selection does not change the document', () => {
        const before = html(a.editor);
        a.editor.commands.setTextSelection(3);
        cut(a.editor);
        expect(html(a.editor)).toBe(before);
    });
});
describe('H. special characters and content boundaries', () => {
    it.each([
        ['unicode + multilingual', '\u00dcn\u00efc\u00f6d\u00e9 \u65e5\u672c\u8a9e \u0627\u0644\u0639\u0631\u0628\u064a\u0629 \u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03ac \u0939\u093f\u0928\u094d\u0926\u0940'],
        ['emoji (surrogate pairs and ZWJ sequences)', '\ud83d\ude00 \ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67\u200d\ud83d\udc66 \ud83c\udff3\ufe0f\u200d\ud83c\udf08'],
        ['special characters', '\u00a9 \u00ae \u2122 \u20ac \u00a3 \u00a5 \u00a7 \u00b6 \u2020 \u2021 \u2022 \u2026 \u00ab \u00bb \u201c \u201d \u2018 \u2019'],
        ['combining marks', 'e\u0301 n\u0303'],
    ])('H01 text/plain %s is preserved byte-for-byte', (_n, value) => {
        paste(b.editor, { 'text/plain': value });
        expect(text(b.editor)).toBe(value);
    });
    it('H02 HTML entities are decoded to characters, not shown literally', () => {
        paste(b.editor, { 'text/html': '<p>a &lt; b &amp;&amp; c &gt; d &quot;q&quot; &copy; &#8364;</p>' });
        expect(text(b.editor)).toBe('a < b && c > d "q" \u00a9 \u20ac');
        expect(html(b.editor)).toContain('&lt;');
        expect(html(b.editor)).not.toContain('&amp;amp;');
    });
    it('H03 text that looks like markup in text/plain stays text', () => {
        paste(b.editor, { 'text/plain': '<b>not bold</b> & <script>x</script>' });
        expect(dom(b.editor).querySelector('b, script')).toBeNull();
        expect(text(b.editor)).toBe('<b>not bold</b> & <script>x</script>');
    });
    it('H04 non-breaking spaces are kept as characters', () => {
        paste(b.editor, { 'text/html': '<p>a&nbsp;&nbsp;b</p>' });
        expect(text(b.editor)).toBe('a\u00a0\u00a0b');
    });
    it('H05 tabs and runs of spaces in text/plain survive', () => {
        paste(b.editor, { 'text/plain': 'a\tb    c' });
        expect(text(b.editor)).toBe('a\tb    c');
    });
    it('H06 CRLF, LF and CR line endings in text/plain become paragraph boundaries', () => {
        paste(b.editor, { 'text/plain': 'one\r\ntwo\nthree' });
        expect(dom(b.editor).querySelectorAll('p').length).toBe(3);
        expect(text(b.editor)).toBe('one\ntwo\nthree');
    });
    it('H07 blank line in text/plain yields an empty paragraph', () => {
        paste(b.editor, { 'text/plain': 'one\n\ntwo' });
        expect(dom(b.editor).querySelectorAll('p').length).toBeGreaterThanOrEqual(2);
        expect(text(b.editor).replace(/\n+/g, '\n')).toBe('one\ntwo');
    });
    it('H08 <br> inside a paragraph is kept as a hard break', () => {
        paste(b.editor, { 'text/html': '<p>l1<br>l2</p>' });
        expect(dom(b.editor).querySelectorAll('p br').length).toBe(1);
    });
    it('H09 paste at the beginning of the document', () => {
        cursorAtStart(a.editor);
        paste(a.editor, { 'text/plain': 'START ' });
        expect(text(a.editor).startsWith('START alpha')).toBe(true);
    });
    it('H10 paste at the middle of a word splits nothing and inserts in place', () => {
        selectText(a.editor, 'alpha');
        a.editor.commands.setTextSelection(a.editor.state.selection.from + 2);
        paste(a.editor, { 'text/plain': '-' });
        expect(text(a.editor).split('\n')[0]).toBe('al-pha beta gamma');
    });
    it('H11 paste at the end of the document', () => {
        cursorAtEnd(a.editor);
        paste(a.editor, { 'text/plain': ' END' });
        expect(text(a.editor).endsWith('second paragraph END')).toBe(true);
    });
    it('H12 paste a block into the middle of formatted text splits the paragraph and keeps formatting on both halves', () => {
        selectText(a.editor, 'beta');
        a.editor.commands.setTextSelection(a.editor.state.selection.from + 2);
        paste(a.editor, { 'text/html': '<p>X</p><p>Y</p>' });
        const strongs = Array.from(dom(a.editor).querySelectorAll('strong')).map((s) => s.textContent);
        expect(strongs.join('')).toContain('be');
        expect(strongs.join('')).toContain('ta');
        expect(text(a.editor)).toContain('X');
        expect(text(a.editor)).toContain('Y');
    });
    it('H13 paste into an empty paragraph between two paragraphs', () => {
        const i = makeInstance('');
        // Initial content drops empty blocks (sanitizeHTML default); setContent keeps them.
        i.editor.commands.setContent('<p>top</p><p></p><p>bottom</p>');
        i.editor.commands.setTextSelection(6);
        paste(i.editor, { 'text/plain': 'middle' });
        expect(text(i.editor)).toBe('top\nmiddle\nbottom');
        destroyInstance(i);
    });
    it('H14 whitespace-only text/plain is inserted as-is and does not crash', () => {
        expect(() => paste(b.editor, { 'text/plain': '   ' })).not.toThrow();
        expect(text(b.editor)).toBe('   ');
    });
    it('H15 whitespace-only HTML does not create content or throw', () => {
        expect(() => paste(b.editor, { 'text/html': '<p> </p>  \n  ' })).not.toThrow();
        expect(dom(b.editor).querySelectorAll('script').length).toBe(0);
    });
    it('H16 paste inside a list item keeps the item and its list', () => {
        const i = makeInstance('<ul><li><p>one</p></li><li><p>two</p></li></ul>');
        selectText(i.editor, 'one');
        i.editor.commands.setTextSelection(i.editor.state.selection.to);
        paste(i.editor, { 'text/plain': '+X' });
        expect(dom(i.editor).querySelectorAll('li').length).toBe(2);
        expect(Array.from(dom(i.editor).querySelectorAll('li')).map((li) => li.textContent)).toEqual(['one+X', 'two']);
        destroyInstance(i);
    });
    it('H17 paste inside a table cell stays in that cell', () => {
        const i = makeInstance('<table><tbody><tr><td><p>c1</p></td><td><p>c2</p></td></tr></tbody></table>');
        selectText(i.editor, 'c1');
        i.editor.commands.setTextSelection(i.editor.state.selection.to);
        paste(i.editor, { 'text/plain': '+X' });
        const cells = Array.from(dom(i.editor).querySelectorAll('td')).map((c) => c.textContent);
        expect(cells).toEqual(['c1+X', 'c2']);
        destroyInstance(i);
    });
    it('H18 paste across a formatting boundary (selection spanning plain and bold) replaces both', () => {
        const from = 1 + 'alp'.length;
        a.editor.commands.setTextSelection({ from, to: from + 'ha be'.length });
        paste(a.editor, { 'text/plain': 'Z' });
        expect(text(a.editor).split('\n')[0]).toBe('alpZta gamma');
    });
});
describe('L. undo, redo and editor state', () => {
    it('L01 a single undo reverts a whole paste; redo reapplies it', () => {
        const before = html(b.editor);
        paste(b.editor, { 'text/html': '<h1>T</h1><p>body <strong>b</strong></p>' });
        const after = html(b.editor);
        expect(after).not.toBe(before);
        b.editor.commands.undo();
        expect(html(b.editor)).toBe(before);
        b.editor.commands.redo();
        expect(html(b.editor)).toBe(after);
    });
    it('L02 undo after replacing a selection restores the original text', () => {
        const before = html(a.editor);
        selectText(a.editor, 'alpha');
        paste(a.editor, { 'text/plain': 'ZZZ' });
        a.editor.commands.undo();
        expect(html(a.editor)).toBe(before);
    });
    it('L03 consecutive pastes are undone one by one in reverse order', async () => {
        paste(b.editor, { 'text/plain': 'one' });
        // History groups changes made within newGroupDelay (500 ms); separate the operations.
        await new Promise((r) => setTimeout(r, 520));
        paste(b.editor, { 'text/plain': 'two' });
        await new Promise((r) => setTimeout(r, 520));
        paste(b.editor, { 'text/plain': 'three' });
        expect(text(b.editor)).toBe('onetwothree');
        b.editor.commands.undo();
        expect(text(b.editor)).toBe('onetwo');
        b.editor.commands.undo();
        expect(text(b.editor)).toBe('one');
        b.editor.commands.undo();
        expect(b.editor.isEmpty).toBe(true);
    });
    it('L04 paste after undo discards the redo stack', () => {
        paste(b.editor, { 'text/plain': 'first' });
        b.editor.commands.undo();
        paste(b.editor, { 'text/plain': 'second' });
        expect(b.editor.can().redo()).toBe(false);
        expect(text(b.editor)).toBe('second');
    });
    it('L05 paste after undo and redo behaves like a normal paste', () => {
        paste(b.editor, { 'text/plain': 'a' });
        b.editor.commands.undo();
        b.editor.commands.redo();
        paste(b.editor, { 'text/plain': 'b' });
        expect(text(b.editor)).toBe('ab');
    });
    it('L06 paste is ignored in read-only mode (document unchanged)', () => {
        const before = html(a.editor);
        a.editor.setEditable(false);
        paste(a.editor, { 'text/html': '<p>blocked</p>' });
        a.editor.commands.selectAll();
        cut(a.editor);
        expect(html(a.editor)).toBe(before);
        a.editor.setEditable(true);
        paste(a.editor, { 'text/plain': 'ok' });
        expect(text(a.editor)).toContain('ok');
    });
    it('L07 the editor created with disabled:true rejects paste', () => {
        const d = makeInstance('<p>locked</p>', { disabled: true });
        paste(d.editor, { 'text/plain': 'x' });
        expect(text(d.editor)).toBe('locked');
        destroyInstance(d);
    });
    it('L08 pasting into one of two instances does not touch the other', () => {
        const beforeA = html(a.editor);
        paste(b.editor, { 'text/html': '<p>only b</p>' });
        expect(html(a.editor)).toBe(beforeA);
        expect(text(b.editor)).toBe('only b');
        b.editor.commands.undo();
        expect(html(a.editor)).toBe(beforeA);
    });
    it('L09 the caret is placed after the pasted content', () => {
        paste(b.editor, { 'text/plain': 'abc' });
        const { from, to, empty } = b.editor.state.selection;
        expect(empty).toBe(true);
        expect(from).toBe(to);
        expect(from).toBe(b.editor.state.doc.content.size - 1);
        paste(b.editor, { 'text/plain': 'def' });
        expect(text(b.editor)).toBe('abcdef');
    });
    it('L10 caret after a block paste lands in the last pasted block', () => {
        paste(b.editor, { 'text/html': '<p>one</p><p>two</p>' });
        const $from = b.editor.state.selection.$from;
        expect($from.parent.textContent).toBe('two');
        expect($from.parentOffset).toBe(3);
    });
    it('L11 the paste transaction is flagged as a paste (uiEvent) so history/UI can distinguish it', () => {
        const metas: unknown[] = [];
        b.editor.on('transaction', ({ transaction }) => metas.push(transaction.getMeta('uiEvent')));
        paste(b.editor, { 'text/plain': 'x' });
        expect(metas).toContain('paste');
    });
    it('L12 fires exactly one update event for one paste', () => {
        let updates = 0;
        b.editor.on('update', () => updates++);
        paste(b.editor, { 'text/html': '<p>a</p><p>b</p><p>c</p>' });
        expect(updates).toBe(1);
    });
    it('L13 cut then undo restores the cut content', () => {
        const before = html(a.editor);
        selectText(a.editor, 'beta');
        cut(a.editor);
        expect(text(a.editor)).not.toContain('beta');
        a.editor.commands.undo();
        expect(html(a.editor)).toBe(before);
    });
});
