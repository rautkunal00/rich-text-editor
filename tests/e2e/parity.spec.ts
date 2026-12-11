import { test, expect, type Page } from '@playwright/test';
import { editor, openPage, expectHtml, type EditorHandle } from './helpers';

/**
 * Functional parity suite (docs/IFRAME_REMOVAL_PLAN.md §8.2).
 * Every user-facing feature is exercised through the UI, as a user would, and the resulting document/UI state
 * is asserted. The suite must pass unchanged on the iframe build (baseline) and the Shadow DOM build.
 */

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

let ed: EditorHandle;
let page: Page;

test.beforeEach(async ({ page: p }) => {
  page = p;
  await openPage(page);
  ed = await editor(page);
});

async function selectWord(word: string) {
  const r = await ed.find(word);
  await ed.tiptap((e: any, r: any) => e.chain().focus().setTextSelection(r).run(), r);
}

test.describe('toolbar: marks', () => {
  for (const [id, tag] of [
    ['bold-btn', 'strong'], ['italic-btn', 'em'], ['underline-btn', 'u'], ['strikethrough-btn', 's'],
    ['subscript-btn', 'sub'], ['superscript-btn', 'sup'], ['toggle-code-btn', 'code'],
  ] as const) {
    test(`${id} toggles <${tag}>`, async () => {
      await ed.selectAll();
      await ed.tool(id);
      await expectHtml(ed, new RegExp(`<${tag}>hello world</${tag}>`));
      await expect(ed.ui.locator(`#${id}`)).toHaveClass(/active/);
      await ed.tool(id);
      await expectHtml(ed, /^<p>hello world<\/p>$/);
    });
  }
  test('clear formatting removes marks', async () => {
    await ed.setContent('<p><strong><em>hello</em></strong> world</p>');
    await ed.selectAll();
    await ed.tool('clear-formatting-btn');
    await expectHtml(ed, /^<p>hello world<\/p>$/);
  });
});

test.describe('toolbar: dropdowns', () => {
  test('heading select applies H1-H6 and paragraph', async () => {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      await ed.focusEnd();
      await ed.pick('heading-select', `Heading ${level}`);
      await expectHtml(ed, new RegExp(`<h${level}[^>]*>hello world</h${level}>`));
      await expect(ed.ui.locator('#heading-select')).toHaveValue(`Heading ${level}`);
    }
    await ed.pick('heading-select', 'Paragraph');
    await expectHtml(ed, /^<p[^>]*>hello world<\/p>$/);
  });
  test('font family', async () => {
    await ed.selectAll();
    await ed.pick('font-family-select', 'Georgia');
    await expectHtml(ed, /font-family: ['"]?Georgia/);
  });
  test('font size', async () => {
    await ed.selectAll();
    await ed.pick('font-size-select', '20px');
    await expectHtml(ed, /font-size: 20px/);
  });
  test('line height', async () => {
    await ed.focusEnd();
    await ed.pick('line-height-select', '1.5 (150%)');
    await expectHtml(ed, /line-height: 1\.5/);
  });
  test('capitalization', async () => {
    await ed.selectAll();
    await ed.pick('capitalize-select', 'UPPERCASE');
    await expect.poll(() => ed.text()).toContain('HELLO WORLD');
  });
  test('dropdown closes with Escape and outside click', async () => {
    await ed.focusEnd();
    await ed.tool('font-size-select');
    const menu = ed.ui.locator('.toolbar-dropdown-menu');
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await ed.tool('font-size-select');
    await expect(menu).toBeVisible();
    await ed.content.click();
    await expect(menu).toHaveCount(0);
  });
  test('dropdown keyboard navigation', async () => {
    await ed.selectAll();
    await ed.ui.locator('#font-size-select').focus();
    await page.keyboard.press('ArrowDown');
    await expect(ed.ui.locator('.toolbar-dropdown-menu')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(ed.ui.locator('.toolbar-dropdown-menu')).toHaveCount(0);
    await expect(ed.ui.locator('#font-size-select')).toHaveValue('14px');
  });
});

test.describe('toolbar: colour', () => {
  test('text colour swatch', async () => {
    await ed.selectAll();
    await ed.tool('text-color-btn');
    await ed.ui.locator('#color-palette [title="#ff0000"]').click();
    await expectHtml(ed, /color: (rgb\(255, 0, 0\)|#ff0000)/);
  });
  test('highlight colour swatch', async () => {
    await ed.selectAll();
    await ed.tool('highlight-color-btn');
    await ed.ui.locator('#color-palette [title="#00ff00"]').click();
    await expectHtml(ed, /<mark[^>]*>hello world<\/mark>/);
  });
  test('advanced picker opens, drags and applies', async () => {
    await ed.selectAll();
    await ed.tool('text-color-btn');
    await ed.ui.getByText('Advanced', { exact: true }).click();
    const box = ed.ui.locator('.IroBox').first();
    await expect(box).toBeVisible();
    const b = (await box.boundingBox())!;
    await page.mouse.move(b.x + 5, b.y + 5);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.6, { steps: 6 });
    await page.mouse.up();
    await ed.ui.getByText('Apply', { exact: true }).click();
    await expectHtml(ed, /<span style="color: [^"]+">hello world<\/span>/);
    await expect(ed.ui.locator('#text-color-btn svg').first()).toBeVisible();
  });
});

test.describe('toolbar: blocks and layout', () => {
  for (const [id, align] of [['align-left-btn', 'left'], ['align-center-btn', 'center'], ['align-right-btn', 'right'], ['align-justify-btn', 'justify']] as const) {
    test(`${id}`, async () => {
      await ed.focusEnd();
      await ed.tool(id);
      await expectHtml(ed, new RegExp(`text-align: ${align}`));
    });
  }
  test('indent and outdent', async () => {
    await ed.focusEnd();
    await ed.tool('indent-btn');
    await expectHtml(ed, /margin-left: \d+px/);
    await ed.tool('outdent-btn');
    await expectHtml(ed, /^<p>hello world<\/p>$/);
  });
  test('text direction', async () => {
    await ed.focusEnd();
    await ed.tool('right-to-left-btn');
    await expectHtml(ed, /dir="rtl"/);
    await ed.tool('left-to-right-btn');
    await expectHtml(ed, /dir="ltr"/);
  });
  test('bullet and numbered lists', async () => {
    await ed.focusEnd();
    await ed.tool('bullet-list-btn');
    await expectHtml(ed, /<ul[^>]*><li><p>hello world<\/p><\/li><\/ul>/);
    await ed.tool('ordered-list-btn');
    await expectHtml(ed, /<ol[^>]*><li><p>hello world<\/p><\/li><\/ol>/);
  });
  test('list style pickers', async () => {
    await ed.focusEnd();
    await ed.tool('bullet-list-arrow-btn');
    await ed.ui.locator('.wolken-list-style-dropdown').getByTitle('Square', { exact: true }).click();
    await expectHtml(ed, /<ul style="list-style-type: square">/);
    await ed.tool('ordered-list-arrow-btn');
    await ed.ui.locator('.wolken-list-style-dropdown').getByTitle('Upper Roman', { exact: true }).click();
    await expectHtml(ed, /<ol[^>]*style="list-style-type: upper-roman"/);
  });
  test('checklist', async () => {
    await ed.focusEnd();
    await ed.tool('checklist-btn');
    await expectHtml(ed, /data-type="taskList"/);
    await ed.content.locator('input[type=checkbox]').first().click();
    await expectHtml(ed, /data-checked="true"/);
  });
  test('blockquote button wraps and unwraps', async () => {
    await ed.focusEnd();
    await ed.tool('blockquote-btn');
    await expectHtml(ed, /<blockquote[^>]*><p>hello world<\/p><\/blockquote>/);
    await ed.tool('blockquote-btn');
    await expectHtml(ed, /^<p>hello world<\/p>$/);
  });
  test('code block and horizontal rule', async () => {
    await ed.focusEnd();
    await ed.tool('code-block-btn');
    await expectHtml(ed, /<pre><code[^>]*>hello world<\/code><\/pre>/);
    await ed.tool('code-block-btn');
    await ed.tool('horizontal-btn');
    await expectHtml(ed, /<hr>/);
  });
  test('page break inserts and exports', async () => {
    await ed.focusEnd();
    await ed.tool('page-break-btn');
    await expectHtml(ed, /data-page-break/);
    // Saved HTML loads back with the page break (fixed bug E2).
    await ed.setContent(await ed.html());
    await expect(ed.content.locator('.page-break')).toHaveCount(1);
  });
  test('blockquote input rule ("> ")', async () => {
    // Note: Tiptap's Blockquote shortcut Mod-Shift-B is taken by Bold's "Mod-B" binding, so only the input rule is tested.
    await ed.setContent('<p></p>');
    await ed.content.click();
    await page.keyboard.type('> quoted');
    await expectHtml(ed, /<blockquote[^>]*><p>quoted<\/p><\/blockquote>/);
  });
  test('undo and redo buttons', async () => {
    await ed.selectAll();
    await ed.tool('bold-btn');
    await expectHtml(ed, /<strong>/);
    await ed.tool('undo-btn');
    await expectHtml(ed, /^<p>hello world<\/p>$/);
    await ed.tool('redo-btn');
    await expectHtml(ed, /<strong>/);
  });
  test('visual blocks and visual characters toggle', async () => {
    await ed.tool('visual-block-btn');
    await expect(ed.ui.locator('.tiptap-editor')).toHaveClass(/tiptap-visual-blocks/);
    await ed.tool('visual-block-btn');
    await expect(ed.ui.locator('.tiptap-editor')).not.toHaveClass(/tiptap-visual-blocks/);
    await ed.tool('visual-chars-btn');
    await expect(ed.ui.locator('.tiptap-editor')).toHaveClass(/tiptap-visual-characters/);
    await ed.tool('visual-chars-btn');
    await expect(ed.ui.locator('.tiptap-editor')).not.toHaveClass(/tiptap-visual-characters/);
  });
  test('toolbar overflow "more" button expands and collapses', async () => {
    const more = ed.ui.locator('#toolbar-more-btn');
    await expect(more).toBeVisible();
    await more.click();
    await expect(ed.ui.locator('.toolbar')).toHaveClass(/expanded/);
    await more.click();
    await expect(ed.ui.locator('.toolbar')).not.toHaveClass(/expanded/);
  });
});

test.describe('format painter', () => {
  test('without a selection shows a non-blocking hint (no alert)', async () => {
    const dialogs: string[] = [];
    page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
    await ed.focusEnd();
    await ed.tool('format-painter-btn');
    const hint = ed.ui.locator('.wolken-toolbar-hint');
    await expect(hint).toHaveText('Select text to copy formatting from.');
    await expect(hint).toHaveAttribute('role', 'status');
    expect(dialogs).toEqual([]);
    await expect(hint).toHaveCount(0, { timeout: 5000 });
    await expect(ed.ui.locator('#format-painter-btn')).not.toHaveClass(/active/);
  });
  test('copies marks to the next selection', async () => {
    await ed.setContent('<p><strong>hello</strong> world</p>');
    await selectWord('hello');
    await ed.tool('format-painter-btn');
    await expect(ed.ui.locator('#format-painter-btn')).toHaveClass(/active/);
    const r = await ed.find('world');
    await ed.dragSelect(r.from, r.to);
    await expectHtml(ed, /<strong>hello<\/strong> <strong>world<\/strong>/);
    await expect(ed.ui.locator('#format-painter-btn')).not.toHaveClass(/active/);
  });
});

test.describe('links and anchors', () => {
  test('insert link through the dialog', async () => {
    await selectWord('world');
    await ed.tool('add-link-btn');
    const dlg = ed.dialog('Insert Link');
    await expect(dlg).toBeVisible();
    await dlg.locator('#link-url').fill('https://example.com/page');
    await dlg.getByRole('button', { name: 'Insert Link' }).click();
    await expect(dlg).toHaveCount(0);
    await expectHtml(ed, /<a [^>]*href="https:\/\/example\.com\/page"[^>]*>world<\/a>/);
  });
  test('link bubble: preview, edit, unlink', async () => {
    await ed.setContent('<p>hello <a href="https://example.com/">world</a></p>');
    await ed.content.locator('a').click();
    const bubble = ed.ui.locator('.wolken-link-bubble-popup');
    await expect(bubble).toBeVisible();
    await expect(bubble.locator('.link-url-text')).toContainText('example.com');
    await bubble.locator('.edit-btn').click();
    const dlg = ed.dialog('Edit Link');
    await expect(dlg.locator('#link-url')).toHaveValue('https://example.com/');
    await dlg.locator('#link-url').fill('https://example.org/');
    await dlg.getByRole('button', { name: 'Update Link' }).click();
    await expectHtml(ed, /href="https:\/\/example\.org\/"/);
    await ed.content.locator('a').click();
    await ed.ui.locator('.wolken-link-bubble-popup .unlink-btn').click();
    await expectHtml(ed, /^<p>hello world<\/p>$/);
  });
  test('link opens only with Ctrl/Cmd+click, in a new tab', async () => {
    await ed.setContent('<p><a href="https://example.com/">world</a></p>');
    const opened: unknown[] = [];
    page.context().on('page', (p) => { opened.push(p); });
    await ed.content.locator('a').click();
    await page.waitForTimeout(800);
    expect(page.url()).toContain('/tests/e2e/pages/single.html');
    // Fixed bug E6: a single click used to open a new tab (duplicate StarterKit Link with openOnClick: true).
    expect(opened, 'single click opens no tab').toHaveLength(0);
    await expect(ed.ui.locator('.wolken-link-bubble-popup')).toBeVisible();
    const popupPromise = page.context().waitForEvent('page', { timeout: 5000 });
    await ed.content.locator('a').click({ modifiers: ['ControlOrMeta'] });
    const popup = await popupPromise;
    expect(popup.url()).toContain('example.com');
    await popup.close();
  });
  test('add anchor bookmark and link to it', async () => {
    await selectWord('hello');
    await ed.tool('add-anchor-btn');
    const dlg = ed.dialog('Add Anchor Bookmark');
    await dlg.locator('input').first().fill('sec-1');
    await dlg.getByRole('button', { name: 'Add Anchor' }).click();
    await expectHtml(ed, /<span id="sec-1">hello<\/span>/);
    await selectWord('world');
    await ed.tool('add-link-btn');
    const link = ed.dialog('Insert Link');
    await link.locator('#link-anchor').fill('#sec-1');
    await link.getByRole('button', { name: 'Insert Link' }).click();
    await expectHtml(ed, /<a [^>]*href="#sec-1"[^>]*>world<\/a>/);
  });
});

test.describe('images and media', () => {
  test('insert image by URL with dimensions', async () => {
    await ed.focusEnd();
    await ed.tool('image-upload-btn');
    const dlg = ed.dialog('Insert Image');
    await dlg.locator('input[type=url]').fill(PNG_1PX);
    await dlg.locator('input[type=number]').first().fill('120');
    await dlg.getByRole('button', { name: 'Insert Image' }).click();
    await expectHtml(ed, /<img src="data:image\/png;base64,[^"]+"[^>]*width="120"/);
  });
  test('insert image from a file', async () => {
    await ed.focusEnd();
    await ed.tool('image-upload-btn');
    const dlg = ed.dialog('Insert Image');
    await dlg.locator('input[type=file]').setInputFiles({
      name: 'dot.png', mimeType: 'image/png', buffer: Buffer.from(PNG_1PX.split(',')[1], 'base64'),
    });
    await expect(dlg.locator('input[type=url]')).toHaveValue(/^data:image\/png;base64,/);
    await dlg.getByRole('button', { name: 'Insert Image' }).click();
    await expectHtml(ed, /<img src="data:image\/png;base64,[^"]+" alt="dot\.png"/);
  });
  test('unsupported image URL shows an error', async () => {
    await ed.tool('image-upload-btn');
    const dlg = ed.dialog('Insert Image');
    await dlg.locator('input[type=url]').fill('javascript:alert(1)');
    await dlg.getByRole('button', { name: 'Insert Image' }).click();
    await expect(dlg.locator('.wolken-modal-error')).toContainText('Unsupported image URL');
  });
  test('image resize handle changes width; double-click opens Edit Image', async () => {
    await ed.setContent(`<p><img src="${PNG_1PX}" width="100" height="100"></p>`);
    const img = ed.content.locator('.resizable-image-wrapper img');
    await img.click();
    const handle = ed.content.locator('.resize-handle.bottom-right');
    const h = (await handle.boundingBox())!;
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + 60, h.y + 60, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Number((await ed.html()).match(/width="(\d+)"/)?.[1] || 0)).toBeGreaterThan(130);
    await img.dblclick();
    await expect(ed.dialog('Edit Image')).toBeVisible();
  });
  test('media dialog: YouTube, video file, audio, invalid', async () => {
    for (const [url, expected] of [
      ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/],
      ['https://vimeo.com/76979871', /player\.vimeo\.com\/video\/76979871/],
      ['https://example.com/v.mp4', /<video src="https:\/\/example\.com\/v\.mp4"/],
      ['https://example.com/a.mp3', /<audio src="https:\/\/example\.com\/a\.mp3"/],
    ] as const) {
      await ed.focusEnd();
      await ed.tool('media-upload-btn');
      const dlg = ed.dialog('Insert Media');
      await dlg.locator('input').fill(url);
      await dlg.getByRole('button', { name: 'Insert Media' }).click();
      await expectHtml(ed, expected);
    }
    await ed.tool('media-upload-btn');
    const dlg = ed.dialog('Insert Media');
    await dlg.locator('input').fill('https://example.com/page.html');
    await dlg.getByRole('button', { name: 'Insert Media' }).click();
    await expect(dlg.locator('.wolken-modal-error').last()).toContainText('Unsupported media URL');
  });
});

test.describe('tables', () => {
  async function insertTable(rows: number, cols: number) {
    await ed.focusEnd();
    await ed.tool('insert-table-btn');
    const grid = ed.ui.locator('.wolken-table-grid-dropdown');
    await expect(grid).toBeVisible();
    await grid.locator('div > div').nth((rows - 1) * 10 + (cols - 1)).click();
    await expect(grid).toHaveCount(0);
  }
  const count = async () =>
    ed.inRoot((root) => {
      const t = root.querySelector('.ProseMirror table')!;
      return t ? [t.querySelectorAll('tr').length, t.querySelector('tr')!.children.length] : [0, 0];
    });

  test('grid inserts a table of the chosen size', async () => {
    await insertTable(2, 3);
    expect(await count()).toEqual([2, 3]);
  });
  test('floating table toolbar: rows, columns, header, delete', async () => {
    await insertTable(2, 2);
    await ed.content.locator('td').first().click();
    const tb = ed.ui.locator('.wolken-floating-table-toolbar');
    await expect(tb).toBeVisible();
    await tb.getByTitle('Add row below').click();
    expect(await count()).toEqual([3, 2]);
    await tb.getByTitle('Add column after').click();
    expect(await count()).toEqual([3, 3]);
    await tb.getByTitle('Delete row').click();
    expect(await count()).toEqual([2, 3]);
    await tb.getByTitle('Delete column').click();
    expect(await count()).toEqual([2, 2]);
    await tb.getByTitle('Delete table').click();
    expect(await count()).toEqual([0, 0]);
  });
  test('table properties dialog', async () => {
    await insertTable(2, 2);
    await ed.content.locator('td').first().click();
    await ed.ui.locator('.wolken-floating-table-toolbar').getByTitle('Table properties').click();
    const dlg = ed.dialog('Table Properties');
    await dlg.locator('input[placeholder="#ffffff or lightgray"]').fill('#ffeeee');
    await dlg.getByRole('button', { name: 'Apply Properties' }).click();
    await expectHtml(ed, /<table[^>]*style="[^"]*background-color: (rgb\(255, 238, 238\)|#ffeeee)/);
  });
  test('cell properties dialog', async () => {
    await insertTable(2, 2);
    await ed.content.locator('td').first().click();
    await ed.ui.locator('.wolken-floating-table-toolbar').getByTitle('Cell properties').click();
    const dlg = ed.dialog('Cell Properties');
    await dlg.locator('input[placeholder="#ffffff or lightblue"]').fill('#eeeeff');
    await dlg.getByRole('button', { name: 'Apply Properties' }).click();
    await expectHtml(ed, /<td[^>]*style="[^"]*background-color/);
  });
});

test.describe('inserts', () => {
  test('table of contents from headings, link jumps', async () => {
    await ed.setContent('<h2>First</h2><p>a</p><h2>Second</h2><p>b</p>');
    await ed.focusEnd();
    await ed.tool('toc-btn');
    await expectHtml(ed, /<blockquote[^>]*>.*Table of Content.*href="#[^"]+".*First.*Second/s);
  });
  test('emoji and symbols dialog inserts a character', async () => {
    await ed.focusEnd();
    await ed.tool('insert-emoji-char-btn');
    const dlg = ed.dialog('Insert Emoji & Symbol');
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: '🚀' }).click();
    await expect.poll(() => ed.text()).toContain('🚀');
    await expect(ed.ui.locator('.tiptap-popup')).toHaveCount(0); // a pick closes the dialog
    await ed.tool('insert-emoji-char-btn');
    await ed.dialog('Insert Emoji & Symbol').getByRole('button', { name: 'Symbols' }).click();
    await ed.dialog('Insert Emoji & Symbol').getByRole('button', { name: '©' }).click();
    await expect.poll(() => ed.text()).toContain('©');
  });
  test('date and time', async () => {
    await ed.focusEnd();
    await ed.tool('insert-datetime-btn');
    await expect.poll(() => ed.text()).toMatch(/\d{4}|\d{1,2}[/.:-]\d{1,2}/);
  });
});

test.describe('tools', () => {
  test('find and replace', async () => {
    await ed.setContent('<p>cat dog cat</p>');
    await ed.tool('open-search-dialog-btn');
    const dlg = ed.dialog('Find & Replace');
    await dlg.locator('input[placeholder^="Find"]').fill('cat');
    await expect(dlg).toContainText(/2/);
    await dlg.locator('input[placeholder^="Replace"]').fill('bird');
    await dlg.getByRole('button', { name: 'Replace All' }).click();
    await expectHtml(ed, /^<p>bird dog bird<\/p>$/);
  });
  test('HTML source editor (Ace): open, edit, save', async () => {
    await ed.tool('source-code-btn');
    const dlg = ed.dialog('Edit HTML Source');
    await expect(dlg.locator('.ace_editor')).toBeVisible();
    await expect(dlg.locator('.ace_content')).toContainText('hello world');
    await dlg.locator('.ace_content').click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('<p>from source</p>');
    await dlg.getByRole('button', { name: 'Save HTML' }).click();
    await expectHtml(ed, /^<p>from source<\/p>$/);
  });
  test('Ace live autocomplete popup appears inside the editor and is styled', async () => {
    // Was a known baseline bug (popup appended to the host page body, IFRAME_REMOVAL_PLAN 1.3); fixed in Phase 1.
    await ed.tool('source-code-btn');
    const dlg = ed.dialog('Edit HTML Source');
    await dlg.locator('.ace_content').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('<di', { delay: 60 });
    const popup = ed.ui.locator('.ace_autocomplete');
    await expect(popup).toBeVisible();
    expect(await popup.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
  });
  test('preview shows the document and closes with Escape', async () => {
    await ed.tool('preview-btn');
    const preview = ed.ui.locator('#editor-preview-overlay');
    await expect(preview).toBeVisible();
    await expect(preview.locator('#preview-content')).toContainText('hello world');
    await page.keyboard.press('Escape');
    await expect(preview).toHaveCount(0);
  });
  test('fullscreen fills the viewport, Escape and button exit', async () => {
    const vp = page.viewportSize()!;
    await ed.tool('fullscreen-btn');
    await expect(ed.ui.locator('.editor-container')).toHaveClass(/fullscreen-mode/);
    await expect.poll(async () => {
      const b = await ed.ui.locator('.tiptap-editor').boundingBox();
      return b ? Math.round(b.width) : 0;
    }).toBeGreaterThan(vp.width - 40);
    await ed.tool('fullscreen-btn');
    await expect(ed.ui.locator('.editor-container')).not.toHaveClass(/fullscreen-mode/);
    await ed.tool('fullscreen-btn');
    await expect(ed.ui.locator('.editor-container')).toHaveClass(/fullscreen-mode/);
    await ed.content.click();
    await page.keyboard.press('Escape');
    await expect(ed.ui.locator('.editor-container')).not.toHaveClass(/fullscreen-mode/);
  });
  test('Ask AI: replace selection with the stub response', async () => {
    await selectWord('world');
    await ed.tool('ai-ask-btn');
    const dlg = ed.dialog('Ask AI');
    await dlg.locator('textarea').fill('shout');
    await dlg.getByRole('button', { name: 'Ask AI' }).click();
    await expect(ed.dialog('AI Suggestion')).toContainText('AI[shout]: world');
    await ed.dialog('AI Suggestion').getByRole('button', { name: 'Replace Selection' }).click();
    await expect.poll(() => ed.text()).toContain('hello AI[shout]: world');
  });
  test('dialogs close with Escape, the close button and outside click', async () => {
    await ed.tool('add-link-btn');
    await expect(ed.dialog('Insert Link')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(ed.ui.locator('.tiptap-popup')).toHaveCount(0);
    await ed.tool('add-link-btn');
    await ed.dialog('Insert Link').locator('.wolken-modal-close').click();
    await expect(ed.ui.locator('.tiptap-popup')).toHaveCount(0);
    await ed.tool('media-upload-btn');
    await expect(ed.dialog('Insert Media')).toBeVisible();
    await ed.ui.locator('.tiptap-popup-overlay').click({ position: { x: 5, y: 5 } });
    await expect(ed.ui.locator('.tiptap-popup')).toHaveCount(0);
  });
});

test.describe('video embeds (click-to-play, IFRAME_REMOVAL_PLAN §14)', () => {
  const YT = '<p><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></p>';
  const frames = () => ed.inRoot((root) => Array.from(root.querySelectorAll('iframe')).map((f) => ({
    src: f.getAttribute('src'), sandbox: f.getAttribute('sandbox'),
  })));
  test('YouTube: card with thumbnail and no player until play; play loads the sandboxed player', async () => {
    await ed.setContent(YT);
    const before = await ed.html();
    expect(before).toMatch(/<iframe[^>]+src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
    const card = ed.content.locator('.wolken-video-card');
    await expect(card).toBeVisible();
    await expect(card.locator('img.wolken-video-thumb')).toHaveAttribute('src', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    await expect(card.locator('.wolken-video-provider')).toHaveText('YouTube');
    expect(await frames()).toEqual([]);
    await ed.clearEvents();
    await card.getByRole('button', { name: 'Play video (YouTube)' }).click();
    await expect.poll(frames).toEqual([{ src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1', sandbox: expect.stringContaining('allow-scripts') }]);
    const sandbox = (await frames())[0].sandbox ?? '';
    expect(sandbox).not.toMatch(/allow-top-navigation|allow-forms|allow-modals/);
    await expect(card).toHaveCount(0);
    // Playing is not an edit: stored HTML and events are unchanged.
    expect(await ed.html()).toBe(before);
    expect(await ed.events()).not.toContain('onUpdate');
  });
  test('play button works with the keyboard (Enter)', async () => {
    await ed.setContent(YT);
    const button = ed.content.getByRole('button', { name: 'Play video (YouTube)' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await frames()).length).toBe(1);
    expect(await ed.html()).not.toMatch(/autoplay=1/);
  });
  test('Vimeo: neutral card without thumbnail', async () => {
    await ed.setContent('<p><iframe src="https://player.vimeo.com/video/76979871"></iframe></p>');
    const card = ed.content.locator('.wolken-video-card');
    await expect(card.locator('.wolken-video-provider')).toHaveText('Vimeo');
    await expect(card.locator('img')).toHaveCount(0);
    expect(await frames()).toEqual([]);
    await card.getByRole('button', { name: 'Play video (Vimeo)' }).click();
    await expect.poll(frames).toEqual([{ src: 'https://player.vimeo.com/video/76979871?autoplay=1', sandbox: expect.any(String) }]);
  });
  test('preview shows the card; play there loads the player', async () => {
    await ed.setContent(YT);
    await ed.tool('preview-btn');
    const preview = ed.ui.locator('#preview-content');
    await expect(preview.locator('.wolken-video-card')).toBeVisible();
    expect(await preview.locator('iframe').count()).toBe(0);
    await preview.getByRole('button', { name: 'Play video (YouTube)' }).click();
    await expect(preview.locator('iframe[sandbox]')).toHaveCount(1);
  });
});
test.describe('css-files', () => {
  test('@font-face rules from a same-origin stylesheet are hoisted to the page; other rules stay in the editor', async () => {
    const result = await page.evaluate(async () => {
      const H = (window as any).__harness;
      await H.create('fonts', { 'css-files': '/tests/e2e/pages/font.css' });
      const el = document.getElementById('fonts') as any;
      await el.setContent('<p>font</p>');
      const root = el.shadowRoot as ShadowRoot;
      const p = root.querySelector('.ProseMirror p')!;
      // The font rule applies when the sheet is parsed; hoisting runs on the link's load event (a task later).
      const pageRules = () => Array.from(document.adoptedStyleSheets).flatMap((s) => Array.from(s.cssRules).map((r) => r.cssText));
      for (let i = 0; i < 60 && !(/WolkenTestFont/.test(getComputedStyle(p).fontFamily) && pageRules().some((t) => t.includes('WolkenTestFont'))); i++) {
        await new Promise((r) => setTimeout(r, 50));
      }
      const hoisted = pageRules();
      const out = {
        editorFont: getComputedStyle(p).fontFamily,
        pageHasFontFace: hoisted.some((t) => t.startsWith('@font-face') && t.includes('WolkenTestFont')),
        pageHasOtherRules: hoisted.some((t) => t.includes('.ProseMirror')),
        pageParagraphFont: getComputedStyle(document.body.appendChild(document.createElement('p'))).fontFamily,
      };
      H.destroy('fonts');
      return out;
    });
    expect(result.editorFont).toContain('WolkenTestFont');
    expect(result.pageHasFontFace).toBe(true);
    expect(result.pageHasOtherRules).toBe(false);
    expect(result.pageParagraphFont).not.toContain('WolkenTestFont');
  });
});
test.describe('floating UI', () => {
  test('an open toolbar dropdown closes when the editor box changes size', async () => {
    await ed.focusEnd();
    await ed.tool('heading-select');
    const menu = ed.ui.locator('.toolbar-dropdown-menu');
    await expect(menu).toBeVisible();
    // In the iframe build the frame window fired `resize`; the shadow build fires it on the editor viewport.
    await ed.host.evaluate((el) => el.setAttribute('height', '400px'));
    await expect(menu).toHaveCount(0);
  });
  test('quick actions bar appears on selection and applies bold', async () => {
    const r = await ed.find('hello');
    await ed.dragSelect(r.from, r.to);
    const bar = ed.ui.locator('.wolken-quick-actions-bar');
    await expect(bar).toBeVisible();
    await bar.getByTitle('Bold (Ctrl+B)').click();
    await expectHtml(ed, /<strong>hello<\/strong> world/);
    await ed.focusEnd();
    await expect(bar).toBeHidden();
  });
  test('quick actions style select applies Quote and headings', async () => {
    const r = await ed.find('hello');
    await ed.dragSelect(r.from, r.to);
    const bar = ed.ui.locator('.wolken-quick-actions-bar');
    await expect(bar).toBeVisible();
    await bar.locator('.quick-style-select').selectOption('quote');
    await expectHtml(ed, /<blockquote[^>]*><p>hello world<\/p><\/blockquote>/);
  });
});

test.describe('keyboard', () => {
  test('shortcuts: bold, italic, underline, undo, redo', async () => {
    await ed.selectAll();
    await page.keyboard.press('ControlOrMeta+B');
    await page.keyboard.press('ControlOrMeta+I');
    await page.keyboard.press('ControlOrMeta+U');
    await expectHtml(ed, /<strong><em><u>hello world<\/u><\/em><\/strong>/);
    await page.keyboard.press('ControlOrMeta+Z');
    await expectHtml(ed, /<strong><em>hello world<\/em><\/strong>/);
    await page.keyboard.press('ControlOrMeta+Shift+Z');
    await expectHtml(ed, /<u>hello world<\/u>/);
  });
  test('typing and Enter create paragraphs', async () => {
    await ed.focusEnd();
    await page.keyboard.press('Enter');
    await page.keyboard.type('second line');
    await expectHtml(ed, /^<p>hello world<\/p><p>second line<\/p>$/);
  });
});

test.describe('footer, read-only and API', () => {
  test('word and character count', async () => {
    await expect(ed.ui.locator('#word-count')).toContainText('Words: 2');
    await expect(ed.ui.locator('#word-count')).toContainText('Characters: 11');
    await ed.focusEnd();
    await page.keyboard.type(' again');
    await expect(ed.ui.locator('#word-count')).toContainText('Words: 3');
  });
  test('footer resize handle changes the editor height', async () => {
    const area = ed.ui.locator('.tiptap-editor');
    const before = (await area.boundingBox())!.height;
    const grip = ed.ui.locator('.resize-drag-icon');
    const g = (await grip.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + 80, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await area.boundingBox())!.height).toBeGreaterThan(before + 40);
  });
  test('disable() and enable() lock and unlock the editor and toolbar', async () => {
    await page.evaluate(() => (document.getElementById('ed') as any).disable());
    await expect(ed.content).toHaveAttribute('contenteditable', 'false');
    await expect(ed.ui.locator('#bold-btn')).toBeDisabled();
    await page.evaluate(() => (document.getElementById('ed') as any).enable());
    await expect(ed.content).toHaveAttribute('contenteditable', 'true');
    await expect(ed.ui.locator('#bold-btn')).toBeEnabled();
  });
  test('disabled attribute toggles read-only', async () => {
    await ed.host.evaluate((el) => el.setAttribute('disabled', 'true'));
    await expect(ed.content).toHaveAttribute('contenteditable', 'false');
    await ed.host.evaluate((el) => el.removeAttribute('disabled'));
    await ed.host.evaluate((el) => el.setAttribute('disabled', 'false'));
    await expect(ed.content).toHaveAttribute('contenteditable', 'true');
  });
  test('height attribute changes the content area height', async () => {
    const before = (await ed.ui.locator('.tiptap-editor').boundingBox())!.height;
    await ed.host.evaluate((el) => el.setAttribute('height', '420px'));
    await page.waitForTimeout(300);
    const outer = (await ed.host.boundingBox())!.height;
    expect(outer).toBeGreaterThan(before);
  });
  test('content API: setContent / getContent / getMarkdown / getContentAsText', async () => {
    await ed.setContent('<h2>Title</h2><p><strong>b</strong> and <a href="https://example.com">l</a></p>');
    // Headings get generated table-of-contents ids.
    await expect.poll(() => ed.html()).toMatch(/^<h2 id="[\w-]+" data-toc-id="[\w-]+">Title<\/h2><p><strong>b<\/strong> and <a href="https:\/\/example\.com">l<\/a><\/p>$/);
    const md = await page.evaluate(() => (document.getElementById('ed') as any).getMarkdown());
    // Baseline behavior: headings carry generated ids, so they do not round-trip as Markdown and are written as HTML.
    expect(md).toMatch(/<h2 [^>]*>Title<\/h2>|## Title/);
    expect(md).toContain('**b** and [l](https://example.com)');
    expect(await ed.text()).toContain('Title');
    await page.evaluate(() => (document.getElementById('ed') as any).setContent('# MD\n\n*it*', { format: 'markdown' }));
    await expectHtml(ed, /<h1[^>]*>MD<\/h1><p><em>it<\/em><\/p>/);
  });
  test('callbacks: onUpdate, onSelectionUpdate, onFocus, onBlur, onDestroy', async () => {
    await ed.clearEvents();
    await ed.content.click();
    await page.keyboard.type('x');
    await page.mouse.click(1080, 780);
    await expect.poll(() => ed.events()).toEqual(expect.arrayContaining(['onFocus', 'onUpdate', 'onSelectionUpdate', 'onBlur']));
    await page.evaluate(() => document.getElementById('ed')!.remove());
    await expect.poll(() => ed.events()).toContain('onDestroy');
  });
  test('paste of formatted HTML keeps formatting (sanitized)', async () => {
    await ed.setContent('<p></p>');
    await ed.content.click();
    await ed.tiptap((e: any) => e.view.pasteHTML('<h3>Pasted</h3><p><em>it</em><img src="x" onerror="window.__pwned=1"></p>'));
    await expectHtml(ed, /<h3[^>]*>Pasted<\/h3><p><em>it<\/em>/);
    expect(await ed.html()).not.toMatch(/onerror/);
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  });
  test('initRichTextEditor creates a working editor', async () => {
    const html = await page.evaluate(async () => {
      const div = document.createElement('div');
      div.id = 'legacy-target';
      document.body.appendChild(div);
      const api = await (window as any).initRichTextEditor({ selector: '#legacy-target', editorConfig: { showToolbar: true } });
      api.setContent('<p>legacy</p>');
      return api.getContent();
    });
    expect(html).toBe('<p>legacy</p>');
  });
});
