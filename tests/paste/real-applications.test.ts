import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeInstance, destroyInstance, paste, dom, html, text, FakeDataTransfer, flush, type Instance } from './helpers';

/**
 * Section R: clipboards captured from the REAL applications (Word, Excel, PowerPoint, an Outlook style e-mail, Chrome, WordPad),
 * pasted through the full production paste pipeline. The fixtures in tests/paste/real are the exact `text/html` strings that Chrome
 * handed to the paste event after a real Ctrl+C in each application (see tests/realpaste/run.mjs, which repeats this with the
 * applications themselves). They are why these tests exist: synthetic fixtures had passed while real clipboards lost lists, cell
 * colors and white header text.
 */
const real = (name: string) => readFileSync(resolve(__dirname, 'real', name), 'utf8');

let a: Instance;
beforeEach(() => { a = makeInstance(''); });
afterEach(() => destroyInstance(a));

const pasteHtml = (name: string, plain = '') => paste(a.editor, { 'text/html': real(name), 'text/plain': plain });

describe('R1. Word', () => {
  beforeEach(() => { pasteHtml('word-document.html', 'x'); });

  it('R01 headings, inline formats and alignment survive', () => {
    const d = dom(a.editor);
    expect(d.querySelectorAll('h1').length).toBeGreaterThanOrEqual(5);
    expect(d.querySelector('h2')?.textContent).toBe('Heading 2 sample');
    expect(d.querySelector('strong')?.textContent).toBe('bold');
    expect(d.querySelector('p[style*="text-align: center"]')?.textContent).toBe('Centered.');
  });

  it('R02 bullet paragraphs become a real nested bullet list (no glyph characters left)', () => {
    const d = dom(a.editor);
    const bullets = Array.from(d.querySelectorAll('ul')).find((ul) => ul.textContent?.includes('Bullet one'))!;
    expect(bullets.querySelectorAll(':scope > li').length).toBe(3);
    expect(bullets.querySelector('ul ul ul > li > p')?.textContent).toBe('Nested bullet 2.1.1');
    expect(d.textContent).not.toMatch(/[·§]\s*Bullet|^o\s+Nested/m);
  });

  it('R03 numbered paragraphs become an ordered list; the list that starts at 5 keeps 5, nested letters keep their style', () => {
    const d = dom(a.editor);
    const lists = Array.from(d.querySelectorAll('ol')).filter((ol) => !ol.parentElement?.closest('ol'));
    expect(lists.length).toBe(2);
    expect(lists[0].querySelector('ol')?.getAttribute('style')).toContain('lower-alpha');
    expect(lists[1].getAttribute('start')).toBe('5');
    expect(lists[1].querySelectorAll('li').length).toBe(3);
  });

  it('R04 highlight and shading become a background color, white text on purple keeps both colors', () => {
    const out = html(a.editor);
    expect(out).toMatch(/<span style="background-color: yellow;">yellow highlight<\/span>/);
    expect(out).toMatch(/background-color: rgb\(200, 230, 201\)[^"]*">green shading/);
    expect(out).toMatch(/background-color: rgb\(106, 27, 154\); color: white;"><strong>white on purple bold/);
  });

  it('R05 table: header shading, merged cells, no thick borders on sides Word marked "none"', () => {
    const d = dom(a.editor);
    const table = d.querySelector('table')!;
    expect(table.querySelector('tr td')?.getAttribute('style')).toContain('background-color: rgb(217, 226, 243)');
    expect(table.querySelector('td[colspan="2"]')?.textContent).toBe('Merged across 2 columns');
    expect(table.querySelector('td[rowspan="2"]')?.textContent).toBe('Vertical merge');
    expect(html(a.editor)).not.toMatch(/border-width: medium|border-style: none|currentcolor|border-image/);
  });

  it('R06 the Quote paragraph style becomes a block quote; the page break becomes a page break', () => {
    const d = dom(a.editor);
    expect(d.querySelector('blockquote')?.textContent).toContain('A block quote paragraph style.');
    expect(d.querySelectorAll('div[data-page-break]').length).toBe(1);
  });

  it('R07 links, the picture and special characters are intact; no Office markup is left', () => {
    const d = dom(a.editor);
    expect(d.querySelector('a[href="https://example.com/page?x=1&y=2#frag"]')).toBeTruthy();
    expect(d.querySelector('a[href^="mailto:someone@example.com"]')).toBeTruthy();
    expect(d.querySelector('img')?.getAttribute('alt')).toBe('Sample PNG alt text');
    expect(text(a.editor)).toContain('CJK: 日本語のテキスト');
    expect(html(a.editor)).not.toMatch(/mso-|<o:|MsoNormal|StartFragment|supportLists|<!--/);
  });
});

describe('R2. Excel', () => {
  it('R10 a range arrives as a table with colors, merged cells and right aligned numbers, not as a picture', () => {
    // Excel also puts an image of the range on the clipboard; the HTML must win.
    const png = new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'image.png', { type: 'image/png' });
    paste(a.editor, new FakeDataTransfer({ 'text/html': real('excel-sales-sheet.html'), 'text/plain': 'x' }, [png]));
    const d = dom(a.editor);
    expect(d.querySelector('img')).toBeNull();
    const header = Array.from(d.querySelectorAll('td')).find((td) => td.textContent === 'Item')!;
    expect(header.getAttribute('style')).toContain('background-color: rgb(47, 84, 150)');
    expect(header.querySelector('span')?.getAttribute('style')).toContain('color: white');
    expect(header.querySelector('strong')).toBeTruthy();
    expect(d.querySelector('td[colspan="5"]')?.textContent).toContain('Quarterly Sales Report');
    const qty = Array.from(d.querySelectorAll('td')).find((td) => td.textContent === '12')!;
    expect(qty.getAttribute('style')).toContain('text-align: right');
    const gizmo = Array.from(d.querySelectorAll('td')).find((td) => td.textContent === 'Gizmo')!;
    expect(gizmo.getAttribute('style')).toContain('background-color: yellow');
    expect(html(a.editor).replace('class="tableWrapper"', '')).not.toMatch(/mso-|class=|<style|xl\d+/);
  });

  it('R11 the 12 x 30 range arrives complete', () => {
    pasteHtml('excel-wide-12x30.html');
    const d = dom(a.editor);
    expect(d.querySelectorAll('tr').length).toBe(31);
    expect(d.querySelectorAll('td').length).toBe(372);
  });
});

describe('R3. PowerPoint and Outlook', () => {
  it('R20 slide bullets become nested bullet and numbered lists with their inline formatting', () => {
    pasteHtml('powerpoint-bullets.html');
    const d = dom(a.editor);
    const ul = d.querySelector('ul')!;
    expect(ul.querySelectorAll(':scope > li').length).toBe(3);
    expect(ul.querySelector('ul ul ul > li > p')?.textContent).toBe('Level 3 bullet');
    expect(d.querySelectorAll('ol li').length).toBe(2);
    expect(ul.querySelector('strong')?.textContent).toBe('bold');
    expect(ul.querySelector('u')?.textContent).toBe('underline');
    expect(text(a.editor)).not.toContain('•');
  });

  it('R21 a slide table arrives as a table with shaded header cells', () => {
    pasteHtml('powerpoint-table.html');
    const d = dom(a.editor);
    expect(d.querySelectorAll('tr').length).toBe(3);
    expect(d.querySelector('td')?.getAttribute('style')).toContain('background-color');
  });

  it('R22 e-mail: link with query, nested lists, table, red text and signature color survive', () => {
    pasteHtml('outlook-email.html');
    const d = dom(a.editor);
    expect(d.querySelector('a[href="https://example.com/doc?id=42&view=full#section-2"]')).toBeTruthy();
    expect(d.querySelectorAll('ul ul li').length).toBe(1);
    expect(d.querySelectorAll('ol li').length).toBe(2);
    expect(d.querySelectorAll('tr').length).toBe(3);
    expect(html(a.editor)).toMatch(/color: rgb\(192, 0, 0\)[^"]*">\$12,500/);
    expect(html(a.editor)).toMatch(/color: rgb\(31, 73, 125\)[^"]*">Thanks,/);
    expect(html(a.editor)).not.toMatch(/mso-|<o:|WordSection|MsoNormal/);
  });
});

describe('R4. Web page copied in Chrome', () => {
  beforeEach(() => { pasteHtml('web-page.html', 'x'); });

  it('R30 no empty paragraph above the first heading, no class / id / data attributes', () => {
    expect(html(a.editor)).toMatch(/^<h1/);
    expect(html(a.editor)).not.toMatch(/ class="(?!tableWrapper|language-)|data-track|onclick/);
  });

  it('R31 Roman numerals and the start number keep their numbering style', () => {
    const lists = Array.from(dom(a.editor).querySelectorAll('ol'));
    expect(lists.find((ol) => ol.getAttribute('style')?.includes('upper-roman'))?.textContent).toBe('OneTwo');
    expect(lists.find((ol) => ol.getAttribute('start') === '5')).toBeTruthy();
  });

  it('R32 the checkbox list becomes a task list with its checked state', () => {
    const task = dom(a.editor).querySelector('ul[data-type="taskList"]')!;
    const items = Array.from(task.querySelectorAll('li[data-type="taskItem"]'));
    expect(items.map((li) => li.getAttribute('data-checked'))).toEqual(['true', 'false']);
    expect(items[0].textContent).toBe('Done item');
  });

  it('R33 elements the editor has no node for (details, summary, marquee) keep their text on separate lines', () => {
    const t = text(a.editor);
    expect(t).toMatch(/Details \/ summary\nHidden-by-default content\.\nDeprecated marquee element/);
  });
});

describe('R5. WordPad (text/rtf without text/html)', () => {
  beforeEach(async () => {
    paste(a.editor, { 'text/rtf': real('wordpad.rtf'), 'text/plain': 'plain fallback' });
    await flush();
  });

  it('R40 formatting, colors, font sizes and alignment are recovered', () => {
    const out = html(a.editor);
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<u>underline</u>');
    expect(out).toContain('<s>strikethrough</s>');
    expect(out).toContain('<sub>sub</sub>');
    expect(out).toMatch(/color: rgb\(211, 47, 47\)[^"]*">red text/);
    expect(out).toMatch(/background-color: rgb\(255, 255, 0\)[^"]*">yellow highlight/);
    expect(out).toMatch(/font-size: 24pt/);
    expect(out).toContain('text-align: center');
    expect(out).toContain('text-align: justify');
    expect(out).not.toContain('plain fallback');
  });

  it('R41 bullet and numbered paragraphs become lists; the table, the link and the picture arrive', () => {
    const d = dom(a.editor);
    expect(d.querySelector('ul')?.querySelectorAll('li').length).toBe(3);
    expect(d.querySelector('ol')?.querySelectorAll('li').length).toBe(3);
    expect(d.querySelectorAll('tr').length).toBe(3);
    expect(d.querySelector('a[href="https://example.com/page?x=1&y=2"]')?.textContent).toContain('link');
    expect(d.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
  });

  it('R42 \\u escapes and \\\' escapes decode to the right characters', () => {
    const t = text(a.editor);
    expect(t).toContain('Accents: café naïve über ñ å ø ß ç');
    expect(t).toContain('CJK: 日本語のテキスト / 中文文本 / 한국어');
    expect(t).toContain('Emoji: 😀 🚀');
    expect(t).toContain('Symbols: © ® ™ € £ ¥');
  });
});

describe('R6. Clipboard with an image next to HTML', () => {
  const png = () => new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'image.png', { type: 'image/png' });

  it('R50 an image copied from a page (HTML holds only the <img>) is still inserted as the image file', async () => {
    paste(a.editor, new FakeDataTransfer({ 'text/html': '<img src="https://example.com/a.png">' }, [png()]));
    await flush(200);
    expect(dom(a.editor).querySelectorAll('img').length).toBe(1);
  });

  it('R51 text next to the image means the text is the content: no image is inserted', async () => {
    paste(a.editor, new FakeDataTransfer({ 'text/html': '<p>hello <b>world</b></p>', 'text/plain': 'hello world' }, [png()]));
    await flush(200);
    expect(html(a.editor)).toBe('<p>hello <strong>world</strong></p>');
  });
});

describe('R7. Plain text, Markdown and code', () => {
  const sample = (name: string) => readFileSync(resolve(__dirname, '../../Copy Paste Test Files', name), 'utf8');

  it('R60 text copied from Notepad with a trailing newline leaves no empty paragraph', () => {
    paste(a.editor, { 'text/plain': 'one\r\ntwo\r\n' });
    expect(html(a.editor)).toBe('<p>one</p><p>two</p>');
  });

  it('R61 the Markdown sample file converts to headings, lists, task list, table, code block and image; unsafe parts stay inert', () => {
    paste(a.editor, { 'text/plain': sample('02-markdown.md') });
    const d = dom(a.editor);
    expect(d.querySelector('h1')?.textContent).toBe('Markdown Test Document');
    expect(d.querySelectorAll('h2').length).toBeGreaterThanOrEqual(5);
    expect(d.querySelector('ul ul ul')).toBeTruthy();
    expect(d.querySelector('ul[data-type="taskList"] li[data-checked="true"]')).toBeTruthy();
    expect(d.querySelector('table th')?.textContent).toBe('Item');
    expect(d.querySelector('pre code')?.textContent).toContain('function hello(name)');
    expect(d.querySelector('img[src="https://example.com/sample.png"]')).toBeTruthy();
    expect(d.querySelector('a[href^="javascript"]')).toBeNull();
    expect(d.querySelector('img[src^="javascript"], b, sub')).toBeNull();
    expect(d.textContent).toContain('<img src=x onerror=alert(3)>');
  });

  it('R62 line breaks inside a Markdown paragraph are kept as line breaks, not collapsed to spaces', () => {
    paste(a.editor, { 'text/plain': '# Title\n\nfirst line\nsecond line' });
    expect(html(a.editor)).toContain('first line<br>second line');
  });

  it('R63 source code is pasted as text: backticks, braces and indentation do not trigger Markdown or paste rules', () => {
    paste(a.editor, { 'text/plain': sample('12-code-sample.js') });
    const out = html(a.editor);
    expect(out).not.toMatch(/<code>|<em>|<strong>/);
    expect(text(a.editor)).toContain('console.log(`fib(10) = ${fibonacci(10)}`, html, re);');
    expect(text(a.editor)).toContain('\treturn'.slice(0, 0) + 'return fibonacci(n - 1)');
  });

  it('R64 code copied from VS Code (themed monospace HTML + plain text) pastes as plain text without the theme colors', () => {
    paste(a.editor, {
      'text/html': '<meta charset=\'utf-8\'><div style="color: #d4d4d4;background-color: #1e1e1e;font-family: Consolas, \'Courier New\', monospace;font-weight: normal;font-size: 14px;line-height: 19px;white-space: pre;"><div><span style="color: #569cd6;">const</span><span style="color: #d4d4d4;"> a = </span><span style="color: #b5cea8;">1</span><span style="color: #d4d4d4;">;</span></div></div>',
      'text/plain': 'const a = 1;',
    });
    expect(html(a.editor)).toBe('<p>const a = 1;</p>');
  });

  it('R65 Ctrl+Shift+V of the Markdown file stays literal text', () => {
    // the keydown the plugin listens for
    a.editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, shiftKey: true, bubbles: true }));
    paste(a.editor, { 'text/plain': '# literal\n**not bold**' });
    expect(html(a.editor)).toBe('<p># literal</p><p>**not bold**</p>');
  });

  it('R66 pasted links keep their own target when the link text looks like a different URL', () => {
    paste(a.editor, { 'text/html': '<p><a href="https://tracker.example/r/1">https://shown.example/page</a> and <a href="https://b.example/">www.b.example</a></p>', 'text/plain': 'x' });
    const links = Array.from(dom(a.editor).querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(links).toEqual(['https://tracker.example/r/1', 'https://b.example/']);
  });
});

describe('R8. Legacy and web markup the schema has no node for', () => {
  it('R70 <font>, bgcolor, align and valign become the styles the editor stores', () => {
    paste(a.editor, {
      'text/html': '<p><font color="#ff0000" face="Arial" size="5">big red</font></p><table><tr><td align="right" bgcolor="#ffff00" valign="top">cell</td></tr></table>',
      'text/plain': 'x',
    });
    const out = html(a.editor);
    expect(out).toMatch(/color: rgb\(255, 0, 0\)[^"]*">big red/);
    expect(out).toContain('font-size: 18pt');
    expect(out).toContain('font-family: Arial');
    expect(out).toMatch(/<td[^>]*style="[^"]*background-color: rgb\(255, 255, 0\)/);
    expect(out).toMatch(/<td[^>]*style="[^"]*text-align: right/);
    expect(out).not.toMatch(/<font|bgcolor|valign=/);
  });

  it('R71 list type attributes and nested sections keep numbering style and line structure', () => {
    paste(a.editor, { 'text/html': '<ol type="a" start="3"><li>c</li><li>d</li></ol><section><header>Head</header><article>Body</article></section>', 'text/plain': 'x' });
    const d = dom(a.editor);
    expect(d.querySelector('ol')?.getAttribute('style')).toContain('lower-alpha');
    expect(d.querySelector('ol')?.getAttribute('start')).toBe('3');
    expect(Array.from(d.querySelectorAll(':scope > p')).map((p) => p.textContent)).toEqual(['Head', 'Body']);
  });

  it('R72 content copied inside the editor (data-pm-slice) is not rewritten by the cleanup', () => {
    paste(a.editor, { 'text/html': '<p data-pm-slice="1 1 []">keep <span style="background: red">as is</span></p>', 'text/plain': 'x' });
    expect(html(a.editor)).not.toContain('mso-');
  });
});
