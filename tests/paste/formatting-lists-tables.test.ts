import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeInstance, destroyInstance, paste, copy, cut, copyPaste, dom, html, normalize, text, selectText, cursorAtEnd, type Instance } from './helpers';
/**
 * Sections B (formatting), C (lists) and D (tables).
 * Round trip tests copy from editor `a` through the real copy handler and paste into editor `b`;
 * input tests paste HTML straight into `b`. Both compare against normalized HTML / the DOM structure.
 */
let a: Instance;
let b: Instance;
beforeEach(() => { a = makeInstance(''); b = makeInstance(''); });
afterEach(() => { destroyInstance(a); destroyInstance(b); });
const roundTrip = (source: string) => {
    a.editor.commands.setContent(source);
    a.editor.commands.selectAll();
    copyPaste(a.editor, b.editor);
};
describe('B. formatting preservation', () => {
    it.each([
        ['bold', '<p><strong>t</strong></p>', 'strong'],
        ['italic', '<p><em>t</em></p>', 'em'],
        ['underline', '<p><u>t</u></p>', 'u'],
        ['strikethrough', '<p><s>t</s></p>', 's'],
        ['highlight', '<p><mark style="background-color: #ffff00" data-color="#ffff00">t</mark></p>', 'mark'],
        ['subscript', '<p><sub>t</sub></p>', 'sub'],
        ['superscript', '<p><sup>t</sup></p>', 'sup'],
        ['inline code', '<p><code>t</code></p>', 'code'],
    ])('B01 %s survives copy -> paste', (_n, source, selector) => {
        roundTrip(source);
        expect(dom(b.editor).querySelector(selector)?.textContent).toBe('t');
        expect(normalize(html(b.editor))).toBe(normalize(html(a.editor)));
    });
    it('B02 highlight keeps its colour', () => {
        roundTrip('<p><mark style="background-color: #ffff00" data-color="#ffff00">t</mark></p>');
        expect(dom(b.editor).querySelector('mark')?.getAttribute('style')).toMatch(/background-color:\s*(#ffff00|rgb\(255, 255, 0\))/);
    });
    it.each([1, 2, 3, 4, 5, 6])('B03 heading h%i survives copy -> paste', (level) => {
        roundTrip(`<h${level}>Title</h${level}>`);
        const h = dom(b.editor).querySelector(`h${level}`)!;
        expect(h.textContent).toBe('Title');
        expect(h.getAttribute('level')).toBe(String(level));
    });
    it('B03b a copied heading pasted into the same editor gets a new unique id (table of contents anchors stay unique)', () => {
        a.editor.commands.setContent('<h2>Head</h2><p>x</p>');
        a.editor.commands.selectAll();
        const clip = copy(a.editor);
        cursorAtEnd(a.editor);
        paste(a.editor, clip);
        const ids = Array.from(dom(a.editor).querySelectorAll('h2')).map((h) => h.getAttribute('id'));
        expect(ids.length).toBe(2);
        expect(new Set(ids).size).toBe(2);
    });
    it.each([1, 2, 3, 4, 5, 6])('B04 pasted <h%i> HTML becomes a heading of that level', (level) => {
        paste(b.editor, { 'text/html': `<h${level}>H</h${level}>` });
        expect(dom(b.editor).querySelector(`h${level}`)?.textContent).toBe('H');
    });
    it('B05 paragraphs and line breaks', () => {
        roundTrip('<p>one<br>two</p><p>three</p>');
        expect(dom(b.editor).querySelectorAll('p').length).toBe(2);
        expect(dom(b.editor).querySelectorAll('br').length).toBe(1);
    });
    it.each(['left', 'center', 'right', 'justify'])('B06 text-align %s on paragraph and heading', (align) => {
        roundTrip(`<p style="text-align: ${align}">p</p><h2 style="text-align: ${align}">h</h2>`);
        const d = dom(b.editor);
        expect(d.querySelector('p')?.getAttribute('style')).toMatch(new RegExp(`text-align:\\s*${align}`));
        expect(d.querySelector('h2')?.getAttribute('style')).toMatch(new RegExp(`text-align:\\s*${align}`));
    });
    it('B07 font family, font size, text colour and background colour', () => {
        roundTrip('<p><span style="font-family: Arial, sans-serif; font-size: 18px; color: #ff0000; background-color: #00ff00">styled</span></p>');
        const style = dom(b.editor).querySelector('span')?.getAttribute('style') ?? '';
        expect(style).toMatch(/font-family:\s*Arial/);
        expect(style).toMatch(/font-size:\s*18px/);
        expect(style).toMatch(/(?<!background-)color:\s*(#ff0000|rgb\(255, 0, 0\))/);
        expect(style).toMatch(/background-color:\s*(#00ff00|rgb\(0, 255, 0\))/);
    });
    it('B08 inline formatting across multiple paragraphs', () => {
        roundTrip('<p><strong>a</strong> <em>b</em></p><p><u>c</u> <s>d</s></p>');
        const d = dom(b.editor);
        expect(d.querySelectorAll('p').length).toBe(2);
        expect(['strong', 'em', 'u', 's'].map((t) => d.querySelector(t)?.textContent)).toEqual(['a', 'b', 'c', 'd']);
    });
    it('B09 formatting applied to a partial selection only covers that part', () => {
        a.editor.commands.setContent('<p>plain <strong>bold</strong> plain</p>');
        const from = a.editor.state.doc.textContent.indexOf('old plain') + 1;
        a.editor.commands.setTextSelection({ from, to: from + 'old plain'.length });
        copyPaste(a.editor, b.editor);
        expect(html(b.editor)).toBe('<p><strong>old</strong> plain</p>');
    });
    it('B10 nested formatting keeps every mark', () => {
        roundTrip('<p><strong><em><u>deep</u></em></strong></p>');
        const p = dom(b.editor).querySelector('p')!;
        expect(['strong', 'em', 'u'].every((t) => p.querySelector(t)?.textContent === 'deep')).toBe(true);
    });
    it('B11 adjacent differently formatted runs are not merged or reordered', () => {
        roundTrip('<p><strong>a</strong><em>b</em><u>c</u>d</p>');
        expect(text(b.editor)).toBe('abcd');
        expect(normalize(html(b.editor))).toBe(normalize(html(a.editor)));
        expect(dom(b.editor).querySelector('strong')?.textContent).toBe('a');
        expect(dom(b.editor).querySelector('em')?.textContent).toBe('b');
    });
    it('B12 empty paragraphs between content are kept when pasted', () => {
        paste(b.editor, { 'text/html': '<p>a</p><p></p><p>b</p>' });
        expect(dom(b.editor).querySelectorAll('p').length).toBe(3);
    });
    it('B13 a paragraph that contains only formatted text', () => {
        roundTrip('<p><strong><em>only</em></strong></p>');
        expect(dom(b.editor).querySelector('p')?.textContent).toBe('only');
    });
    it('B14 unsupported formatting is dropped, its text kept (font tag, mso styles, class, unknown css)', () => {
        paste(b.editor, { 'text/html': '<p class="x" style="mso-line-height-rule:exactly;text-shadow:1px 1px red;color:#00f"><font face="Comic Sans" size="7" color="red">legacy</font> <span style="mso-bidi-font-weight:bold;float:left;column-count:3">t</span></p>' });
        const out = html(b.editor);
        expect(text(b.editor)).toBe('legacy t');
        expect(out).not.toMatch(/mso-|text-shadow|column-count|<font|face=|size=/i);
    });
    it('B15 plain-text paste inherits the formatting at the caret (stored marks) without adding block formatting', () => {
        a.editor.commands.setContent('<p><strong>bold</strong></p>');
        cursorAtEnd(a.editor);
        paste(a.editor, { 'text/plain': '!' });
        expect(html(a.editor)).toBe('<p><strong>bold!</strong></p>');
    });
    it('B16 pasting formatted content over a differently formatted selection replaces its formatting', () => {
        a.editor.commands.setContent('<p><em>old</em></p>');
        a.editor.commands.selectAll();
        paste(a.editor, { 'text/html': '<p><strong>new</strong></p>' });
        expect(text(a.editor)).toBe('new');
        expect(dom(a.editor).querySelector('strong')?.textContent).toBe('new');
    });
    it('B17 line-height and indent survive copy -> paste', () => {
        a.editor.commands.setContent('<p>x</p>');
        a.editor.commands.selectAll();
        (a.editor.commands as any).setLineHeight('2');
        copyPaste(a.editor, b.editor);
        expect(html(b.editor)).toMatch(/line-height:\s*2/);
    });
    it('B18 text direction (rtl) survives', () => {
        roundTrip('<p dir="rtl">\u0645\u0631\u062d\u0628\u0627</p>');
        expect(dom(b.editor).querySelector('p')?.getAttribute('dir')).toBe('rtl');
    });
});
describe('C. lists', () => {
    const items = (e: Instance, sel = 'li') => Array.from(dom(e.editor).querySelectorAll(sel)).map((li) => (li.firstElementChild?.tagName === 'P' ? li.firstElementChild.textContent : li.childNodes[0]?.textContent));
    it.each([['ul'], ['ol']])('C01 %s survives copy -> paste with item order', (tag) => {
        roundTrip(`<${tag}><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></${tag}>`);
        expect(dom(b.editor).querySelectorAll(`${tag} > li`).length).toBe(3);
        expect(items(b)).toEqual(['one', 'two', 'three']);
    });
    it('C02 nested multi-level list keeps its structure', () => {
        roundTrip('<ul><li><p>l1</p><ul><li><p>l2</p><ul><li><p>l3</p></li></ul></li></ul></li></ul>');
        const d = dom(b.editor);
        expect(d.querySelectorAll('ul').length).toBe(3);
        expect(d.querySelector('ul ul ul li')?.textContent).toBe('l3');
        expect(normalize(html(b.editor))).toBe(normalize(html(a.editor)));
    });
    it('C03 mixed ordered and unordered nesting', () => {
        roundTrip('<ol><li><p>n1</p><ul><li><p>b1</p></li></ul></li><li><p>n2</p></li></ol>');
        const d = dom(b.editor);
        expect(d.querySelector('ol > li > ul > li')?.textContent).toBe('b1');
        expect(d.querySelectorAll('ol > li').length).toBe(2);
    });
    // Regression for CP-DEF-01: ExtendedOrderedList must keep Tiptap's `start` attribute.
    it('C04 ordered list start number is preserved', () => {
        roundTrip('<ol start="5"><li><p>five</p></li><li><p>six</p></li></ol>');
        expect(dom(b.editor).querySelector('ol')?.getAttribute('start')).toBe('5');
    });
    it('C05 list style type is preserved', () => {
        roundTrip('<ol style="list-style-type: lower-roman"><li><p>i</p></li></ol>');
        expect(html(b.editor)).toMatch(/list-style-type:\s*lower-roman/);
    });
    it('C06 partial list: two of three items', () => {
        a.editor.commands.setContent('<ul><li><p>one</p></li><li><p>two</p></li><li><p>three</p></li></ul>');
        a.editor.commands.setTextSelection({ from: a.editor.state.doc.textBetween(0, 0).length + 5, to: 1 });
        selectText(a.editor, 'two');
        const from = a.editor.state.selection.from;
        selectText(a.editor, 'three');
        a.editor.commands.setTextSelection({ from, to: a.editor.state.selection.to });
        copyPaste(a.editor, b.editor);
        expect(items(b)).toEqual(['two', 'three']);
        expect(dom(b.editor).querySelectorAll('ul').length).toBe(1);
    });
    it('C07 partial text inside one list item pastes as inline text', () => {
        a.editor.commands.setContent('<ul><li><p>abcdef</p></li></ul>');
        b.editor.commands.setContent('<p>x</p>');
        cursorAtEnd(b.editor);
        selectText(a.editor, 'cde');
        copyPaste(a.editor, b.editor);
        expect(text(b.editor)).toBe('xcde');
        expect(dom(b.editor).querySelector('li')).toBeNull();
    });
    it('C08 list with formatted text, link and image', () => {
        roundTrip('<ul><li><p><strong>b</strong> <a href="https://example.com/x?a=1&amp;b=2">link</a> <img src="https://example.com/i.png" alt="i"></p></li></ul>');
        const d = dom(b.editor);
        expect(d.querySelector('li strong')?.textContent).toBe('b');
        expect(d.querySelector('li a')?.getAttribute('href')).toBe('https://example.com/x?a=1&b=2');
        expect(d.querySelector('li img')?.getAttribute('alt')).toBe('i');
    });
    it('C09 pasting a list into an empty paragraph', () => {
        paste(b.editor, { 'text/html': '<ul><li>a</li><li>b</li></ul>' });
        expect(dom(b.editor).querySelectorAll('ul > li').length).toBe(2);
        expect(dom(b.editor).querySelectorAll('ul > li > p').length).toBe(2);
    });
    // Q1 (fixed): the first pasted item used to merge into the paragraph at the caret (introa).
    it('C10 pasting a list at the end of a paragraph inserts the whole list after it; the paragraph is untouched', () => {
        b.editor.commands.setContent('<p>intro</p>');
        cursorAtEnd(b.editor);
        paste(b.editor, { 'text/html': '<ul><li>a</li><li>b</li></ul>' });
        const d = dom(b.editor);
        expect(d.querySelector('p')?.textContent).toBe('intro');
        expect(Array.from(d.querySelectorAll('ul > li')).map((li) => li.textContent)).toEqual(['a', 'b']);
    });
    it('C10b a list pasted in the MIDDLE of paragraph text keeps the default split behavior and loses nothing', () => {
        b.editor.commands.setContent('<p>abcdef</p>');
        b.editor.commands.setTextSelection(4);
        paste(b.editor, { 'text/html': '<ul><li>x</li><li>y</li></ul>' });
        // Default split: first item joins the left half, the last item's text the right half. Nothing is lost.
        expect(html(b.editor)).toBe('<p>abcx</p><ul><li><p>ydef</p></li></ul><p></p>');
    });
    // Q2 (fixed): a list pasted below a list used to restart numbering at 1.
    it('C11 an ordered list pasted below an ordered list continues its numbering (start = previous count + 1)', () => {
        b.editor.commands.setContent('<ol><li><p>one</p></li><li><p>two</p></li></ol>');
        b.editor.commands.focus('end');
        paste(b.editor, { 'text/html': '<ol><li><p>three</p></li><li><p>four</p></li></ol>' });
        const lists = Array.from(dom(b.editor).querySelectorAll('ol'));
        expect(lists.length).toBe(2);
        expect(lists[0].getAttribute('start')).toBeNull();
        expect(lists[1].getAttribute('start')).toBe('3');
        expect(Array.from(lists[1].querySelectorAll('li')).map((li) => li.textContent)).toEqual(['three', 'four']);
    });
    it('C11b the second list is not renumbered when it carries its own start number', () => {
        b.editor.commands.setContent('<ol><li><p>one</p></li></ol>');
        b.editor.commands.focus('end');
        paste(b.editor, { 'text/html': '<ol start="7"><li><p>seven</p></li></ol>' });
        const lists = Array.from(dom(b.editor).querySelectorAll('ol'));
        expect(lists.length).toBe(2);
        expect(lists[1].getAttribute('start')).toBe('7');
    });
    it('C11c pasting into the last item of a list continues that same list', () => {
        const t = makeInstance('<ol><li><p>one</p></li><li><p>two</p></li></ol>');
        selectText(t.editor, 'two');
        t.editor.commands.setTextSelection(t.editor.state.selection.to);
        paste(t.editor, { 'text/html': '<ol><li><p>three</p></li><li><p>four</p></li></ol>' });
        expect(dom(t.editor).querySelectorAll('ol').length).toBe(1);
        expect(dom(t.editor).querySelectorAll('ol > li').length).toBe(3);
        expect(text(t.editor)).toContain('four');
        destroyInstance(t);
    });
    it('C11d a bullet list pasted below an ordered list is not given a start attribute', () => {
        b.editor.commands.setContent('<ol><li><p>one</p></li></ol>');
        b.editor.commands.focus('end');
        paste(b.editor, { 'text/html': '<ul><li><p>dot</p></li></ul>' });
        expect(html(b.editor)).not.toMatch(/<ul[^>]*start=/);
    });
    // Q3 (re-diagnosed): the old test put the caret in Tiptap's trailing paragraph. With the caret really inside a list item,
    // multi-line text stays in that item: first line joins the item, the rest become further paragraphs of the same item.
    it('C12 multi-line plain text pasted at the end of a list item stays inside that item, nothing lost', () => {
        const t = makeInstance('<ul><li><p>a</p></li></ul>');
        selectText(t.editor, 'a');
        t.editor.commands.setTextSelection(t.editor.state.selection.to);
        paste(t.editor, { 'text/plain': 'x\ny' });
        expect(dom(t.editor).querySelectorAll('ul > li').length).toBe(1);
        expect(dom(t.editor).querySelector('li')?.textContent).toBe('axy');
        destroyInstance(t);
    });
    it('C12b multi-line plain text pasted after a list (caret in the paragraph below it) is paragraphs below the list', () => {
        b.editor.commands.setContent('<ul><li><p>a</p></li></ul>');
        b.editor.commands.focus('end');
        paste(b.editor, { 'text/plain': 'x\ny' });
        expect(dom(b.editor).querySelector('ul > li')?.textContent).toBe('a');
        expect(text(b.editor).replace(/\n+/g, '|')).toMatch(/a\|?x\|?y/);
    });    it('C13 task list checked state survives', () => {
        roundTrip('<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li><li data-type="taskItem" data-checked="false"><p>todo</p></li></ul>');
        const li = Array.from(dom(b.editor).querySelectorAll('li'));
        expect(li.map((l) => l.getAttribute('data-checked'))).toEqual(['true', 'false']);
    });
    it('C14 list items with indent/outdent (nested lists) can still be changed after paste', () => {
        paste(b.editor, { 'text/html': '<ul><li>a</li><li>b</li></ul>' });
        selectText(b.editor, 'b');
        expect(b.editor.can().sinkListItem('listItem')).toBe(true);
        b.editor.commands.sinkListItem('listItem');
        expect(dom(b.editor).querySelectorAll('ul ul li').length).toBe(1);
    });
    it('C15 invalid list markup (li outside list, ul directly in ul) is repaired into valid lists', () => {
        paste(b.editor, { 'text/html': '<li>orphan</li><ul><ul><li>deep</li></ul></ul>' });
        expect(text(b.editor)).toContain('orphan');
        expect(text(b.editor)).toContain('deep');
        for (const ul of Array.from(dom(b.editor).querySelectorAll('ul, ol'))) {
            expect(Array.from(ul.children).every((c) => c.tagName === 'LI')).toBe(true);
        }
    });
});
const table = (rows: string[][], extra = '') => `<table ${extra}><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td><p>${c}</p></td>`).join('')}</tr>`).join('')}</tbody></table>`;
const cellsOf = (e: Instance) => Array.from(dom(e.editor).querySelectorAll('tr')).map((tr) => Array.from(tr.children).map((c) => c.textContent));
describe('D. tables', () => {
    it('D01 complete table survives copy -> paste into an empty document', () => {
        roundTrip(table([['a', 'b', 'c'], ['d', 'e', 'f']]));
        expect(cellsOf(b)).toEqual([['a', 'b', 'c'], ['d', 'e', 'f']]);
        expect(normalize(dom(b.editor).querySelector('table')!.outerHTML)).toBe(normalize(dom(a.editor).querySelector('table')!.outerHTML));
    });
    it('D02 header cells stay header cells', () => {
        roundTrip('<table><tbody><tr><th><p>h1</p></th><th><p>h2</p></th></tr><tr><td><p>1</p></td><td><p>2</p></td></tr></tbody></table>');
        expect(dom(b.editor).querySelectorAll('th').length).toBe(2);
        expect(dom(b.editor).querySelectorAll('td').length).toBe(2);
    });
    it('D03 a selected row pastes as a row-only fragment into a table (cell content, no extra table)', () => {
        a.editor.commands.setContent(table([['r1a', 'r1b'], ['r2a', 'r2b']]));
        selectText(a.editor, 'r2a');
        const from = a.editor.state.selection.from;
        selectText(a.editor, 'r2b');
        (a.editor.commands as any).setCellSelection({ anchorCell: a.editor.state.doc.resolve(from).before(-1), headCell: a.editor.state.doc.resolve(a.editor.state.selection.from).before(-1) });
        const clip = copy(a.editor);
        expect(clip.getData('text/plain')).toContain('r2a');
        expect(clip.getData('text/plain')).not.toContain('r1a');
        paste(b.editor, clip);
        expect(text(b.editor)).toContain('r2a');
        expect(text(b.editor)).toContain('r2b');
        expect(text(b.editor)).not.toContain('r1a');
    });
    it('D04 a selected column copies only that column', () => {
        a.editor.commands.setContent(table([['c1r1', 'c2r1'], ['c1r2', 'c2r2']]));
        selectText(a.editor, 'c2r1');
        const top = a.editor.state.doc.resolve(a.editor.state.selection.from).before(-1);
        selectText(a.editor, 'c2r2');
        const bottom = a.editor.state.doc.resolve(a.editor.state.selection.from).before(-1);
        (a.editor.commands as any).setCellSelection({ anchorCell: top, headCell: bottom });
        const clip = copy(a.editor);
        expect(clip.getData('text/plain')).toContain('c2r1');
        expect(clip.getData('text/plain')).toContain('c2r2');
        expect(clip.getData('text/plain')).not.toContain('c1r1');
        paste(b.editor, clip);
        expect(dom(b.editor).querySelectorAll('tr').length).toBe(2);
        expect(cellsOf(b).map((r) => r.length)).toEqual([1, 1]);
    });
    it('D05 a single selected cell', () => {
        a.editor.commands.setContent(table([['x', 'y']]));
        selectText(a.editor, 'y');
        const pos = a.editor.state.doc.resolve(a.editor.state.selection.from).before(-1);
        (a.editor.commands as any).setCellSelection({ anchorCell: pos, headCell: pos });
        copyPaste(a.editor, b.editor);
        expect(text(b.editor)).toContain('y');
        expect(text(b.editor)).not.toContain('x');
    });
    it('D06 partial cell content (text inside one cell) pastes as text, not a table', () => {
        a.editor.commands.setContent(table([['abcdef', 'other']]));
        selectText(a.editor, 'cde');
        copyPaste(a.editor, b.editor);
        expect(text(b.editor)).toBe('cde');
        expect(dom(b.editor).querySelector('table')).toBeNull();
    });
    it('D07 table with formatted text, links and images', () => {
        roundTrip('<table><tbody><tr><td><p><strong>b</strong> <a href="https://example.com/?q=\u00fc">l</a></p></td><td><p><img src="https://example.com/i.png" alt="x" width="30"></p></td></tr></tbody></table>');
        const d = dom(b.editor);
        expect(d.querySelector('td strong')?.textContent).toBe('b');
        expect(d.querySelector('td a')?.getAttribute('href')).toMatch(/^https:\/\/example\.com\/\?q=(\u00fc|%C3%BC)$/);
        expect(d.querySelector('td img')?.getAttribute('alt')).toBe('x');
    });
    it('D08 paste a table into an empty document: exactly one table and a trailing paragraph to keep typing', () => {
        paste(b.editor, { 'text/html': table([['1', '2']]) });
        expect(dom(b.editor).querySelectorAll('table').length).toBe(1);
        expect(cellsOf(b)).toEqual([['1', '2']]);
        expect(b.editor.state.doc.lastChild?.type.name).toBe('paragraph');
    });
    it('D09 paste a table after an existing paragraph', () => {
        b.editor.commands.setContent('<p>before</p>');
        cursorAtEnd(b.editor);
        paste(b.editor, { 'text/html': table([['1']]) });
        const d = dom(b.editor);
        expect(d.querySelector('p')?.textContent).toBe('before');
        expect(d.querySelectorAll('table').length).toBe(1);
    });
    it('D10 pasting a table into a table cell overwrites cells from the target on and does not nest or corrupt the grid', () => {
        // Initial content, so the undo below is not merged with a setContent history entry.
        destroyInstance(b);
        b = makeInstance(table([['keep1', 'keep2'], ['keep3', 'keep4']]));
        selectText(b.editor, 'keep1');
        paste(b.editor, { 'text/html': table([['new1', 'new2']]) });
        // prosemirror-tables semantics: pasted cells overwrite the cells from the target cell on; the rest is untouched.
        expect(cellsOf(b)).toEqual([['new1', 'new2'], ['keep3', 'keep4']]);
        expect(dom(b.editor).querySelectorAll('table').length).toBe(1);
        b.editor.commands.undo();
        expect(cellsOf(b)).toEqual([['keep1', 'keep2'], ['keep3', 'keep4']]);
    });
    it('D11 empty cells are kept', () => {
        roundTrip('<table><tbody><tr><td><p>a</p></td><td><p></p></td></tr><tr><td><p></p></td><td><p>d</p></td></tr></tbody></table>');
        expect(cellsOf(b)).toEqual([['a', ''], ['', 'd']]);
    });
    it('D12 merged cells (colspan/rowspan) keep their spans', () => {
        roundTrip('<table><tbody><tr><td colspan="2"><p>wide</p></td></tr><tr><td rowspan="2"><p>tall</p></td><td><p>x</p></td></tr><tr><td><p>y</p></td></tr></tbody></table>');
        const d = dom(b.editor);
        expect(d.querySelector('td[colspan="2"]')?.textContent).toBe('wide');
        expect(d.querySelector('td[rowspan="2"]')?.textContent).toBe('tall');
        expect(normalize(d.querySelector('table')!.outerHTML)).toBe(normalize(dom(a.editor).querySelector('table')!.outerHTML));
    });
    it('D13 nested table inside a cell is kept or flattened without losing text', () => {
        paste(b.editor, { 'text/html': '<table><tbody><tr><td><table><tbody><tr><td>inner</td></tr></tbody></table></td><td>outer</td></tr></tbody></table>' });
        expect(text(b.editor)).toContain('inner');
        expect(text(b.editor)).toContain('outer');
    });
    it('D14 different column widths (colwidth / col style) survive', () => {
        roundTrip('<table><tbody><tr><td colwidth="120"><p>a</p></td><td colwidth="300"><p>b</p></td></tr></tbody></table>');
        const widths = Array.from(dom(b.editor).querySelectorAll('td')).map((c) => c.getAttribute('colwidth'));
        expect(widths).toEqual(['120', '300']);
    });
    it('D15 supported table attributes (background, border, alignment) survive', () => {
        roundTrip('<table style="width: 80%; background-color: rgb(255, 0, 0); border-width: 2px; border-style: solid; margin-left: auto; margin-right: auto"><tbody><tr><td style="background-color: rgb(0, 255, 0)"><p>c</p></td></tr></tbody></table>');
        const style = dom(b.editor).querySelector('table')?.getAttribute('style') ?? '';
        expect(style).toMatch(/width:\s*80%/);
        expect(style).toMatch(/background-color/);
        expect(style).toMatch(/border-width:\s*2px/);
        expect(style).toMatch(/margin-left:\s*auto/);
        expect(html(b.editor)).toMatch(/<td[^>]*style="[^"]*background-color/);
    });
    it('D16 malformed table (tr without tbody, td outside tr, unclosed cells) is repaired', () => {
        paste(b.editor, { 'text/html': '<table><tr><td>a<td>b<tr><td>c</table><td>stray' });
        expect(text(b.editor)).toContain('a');
        expect(text(b.editor)).toContain('b');
        expect(text(b.editor)).toContain('c');
        expect(text(b.editor)).toContain('stray');
        for (const tr of Array.from(dom(b.editor).querySelectorAll('tr'))) {
            expect(Array.from(tr.children).every((c) => /^T[DH]$/.test(c.tagName))).toBe(true);
        }
    });
    it('D17 table editing commands still work on a pasted table', () => {
        paste(b.editor, { 'text/html': table([['1', '2'], ['3', '4']]) });
        selectText(b.editor, '1');
        b.editor.commands.addRowAfter();
        b.editor.commands.addColumnAfter();
        expect(dom(b.editor).querySelectorAll('tr').length).toBe(3);
        expect(dom(b.editor).querySelector('tr')!.children.length).toBe(3);
    });
    it('D18 cut of a whole table leaves a valid document', () => {
        // Built as initial content so the undo below is not merged with the setContent history entry.
        const t = makeInstance(table([['a', 'b']]) + '<p>after</p>');
        destroyInstance(a);
        a = t;
        a.editor.commands.selectAll();
        const clip = cut(a.editor);
        expect(clip.getData('text/html')).toContain('<table');
        expect(a.editor.getText().trim()).toBe('');
        a.editor.commands.undo();
        expect(dom(a.editor).querySelectorAll('td').length).toBe(2);
    });
    // Regression for Q4: a closed slice that starts with a table used to leave the empty target paragraph in front of it.
    it('D19 copying a document that starts with a table and pasting into an empty editor leaves no stray empty paragraph', () => {
        roundTrip(table([['a', 'b']]) + '<p>after</p>');
        expect(b.editor.state.doc.firstChild?.type.name).toBe('table');
        expect(text(b.editor)).toContain('after');
    });
    it('D20 the same paste is one undo step', () => {
        const t = makeInstance('');
        const before = html(t.editor);
        a.editor.commands.setContent(table([['a', 'b']]) + '<p>after</p>');
        a.editor.commands.selectAll();
        copyPaste(a.editor, t.editor);
        t.editor.commands.undo();
        expect(html(t.editor)).toBe(before);
        destroyInstance(t);
    });
    it('D21 pasting a table-first slice into a NON-empty paragraph keeps that paragraph', () => {
        b.editor.commands.setContent('<p>keep</p>');
        cursorAtEnd(b.editor);
        a.editor.commands.setContent(table([['a']]) + '<p>after</p>');
        a.editor.commands.selectAll();
        copyPaste(a.editor, b.editor);
        expect(dom(b.editor).querySelector('p')?.textContent).toContain('keep');
        expect(dom(b.editor).querySelectorAll('table').length).toBe(1);
    });});
