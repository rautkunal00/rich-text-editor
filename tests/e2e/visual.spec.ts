import { test, expect, type Page } from '@playwright/test';
import { editor, openPage, type EditorHandle } from './helpers';

/**
 * Visual parity suite (docs/IFRAME_REMOVAL_PLAN.md §8.3, acceptance criterion A3).
 * Reference screenshots are recorded on the current iframe build (Phase 0) with `--update-snapshots`, then the
 * Shadow DOM build must match them (tolerance in playwright.config.ts). Screenshots are taken of the editor host
 * element, so dialogs and dropdowns are captured exactly as far as they are visible inside the editor box.
 */

const DOC = '<h2>Visual parity</h2><p>Some <strong>bold</strong>, <em>italic</em>, <u>underline</u> and <a href="https://example.com">a link</a>.</p>'
  + '<ul><li><p>First item</p></li><li><p>Second item</p></li></ul>'
  + '<table style="width: 100%"><tbody><tr><th><p>Head</p></th><th><p>Head</p></th></tr><tr><td><p>Cell</p></td><td><p>Cell</p></td></tr></tbody></table>';

let page: Page;
let ed: EditorHandle;

test.beforeEach(async ({ page: p }) => {
  page = p;
  await openPage(page);
  ed = await editor(page);
  await ed.setContent(DOC);
  await page.mouse.move(1090, 790);
});

const shot = async (name: string, mask: string[] = []) => {
  await page.waitForTimeout(250);
  await expect(ed.host).toHaveScreenshot(`${name}.png`, { mask: mask.map((s) => ed.ui.locator(s)) });
};

test('idle', async () => shot('idle'));
test('toolbar expanded', async () => { await ed.ui.locator('#toolbar-more-btn').click(); await shot('toolbar-expanded'); });
test('heading dropdown', async () => { await ed.focusEnd(); await ed.tool('heading-select'); await shot('heading-dropdown'); });
test('font family dropdown', async () => { await ed.focusEnd(); await ed.tool('font-family-select'); await shot('font-family-dropdown'); });
test('list style dropdown', async () => { await ed.focusEnd(); await ed.tool('bullet-list-arrow-btn'); await shot('list-style-dropdown'); });
test('colour palette', async () => { await ed.focusEnd(); await ed.tool('text-color-btn'); await shot('colour-palette'); });
test('table grid', async () => {
  await ed.focusEnd();
  await ed.tool('insert-table-btn');
  // The grid highlights the last hovered cell; hover a fixed one (3 rows × 4 columns) so the image is deterministic.
  await ed.ui.locator('.wolken-table-grid-dropdown div > div').nth(2 * 10 + 3).hover();
  await shot('table-grid');
});
test('link dialog', async () => { await ed.tool('add-link-btn'); await shot('link-dialog'); });
test('image dialog', async () => { await ed.tool('image-upload-btn'); await shot('image-dialog'); });
test('media dialog', async () => { await ed.tool('media-upload-btn'); await shot('media-dialog'); });
test('find dialog', async () => { await ed.tool('open-search-dialog-btn'); await shot('find-dialog'); });
test('emoji dialog', async () => { await ed.focusEnd(); await ed.tool('insert-emoji-char-btn'); await shot('emoji-dialog'); });
test('anchor dialog', async () => { await ed.tool('add-anchor-btn'); await shot('anchor-dialog'); });
test('source dialog', async () => {
  await ed.tool('source-code-btn');
  await expect(ed.ui.locator('.ace_content')).toContainText('Visual parity');
  // Ace's blinking cursor and active-line marker are not deterministic; text and gutter are still compared.
  await shot('source-dialog', ['.ace_cursor-layer', '.ace_marker-layer']);
});
test('preview', async () => { await ed.tool('preview-btn'); await shot('preview'); });
test('table toolbar', async () => {
  await ed.content.locator('td').first().click();
  await expect(ed.ui.locator('.wolken-floating-table-toolbar')).toBeVisible();
  await shot('table-toolbar');
});
test('link bubble', async () => {
  await ed.content.locator('a').click();
  await expect(ed.ui.locator('.wolken-link-bubble-popup')).toBeVisible();
  await shot('link-bubble');
});
test('quick actions bar', async () => {
  const r = await ed.find('italic');
  await ed.dragSelect(r.from, r.to);
  await expect(ed.ui.locator('.wolken-quick-actions-bar')).toBeVisible();
  await page.mouse.move(1090, 790);
  await shot('quick-actions');
});
test('read-only', async () => {
  await page.evaluate(() => (document.getElementById('ed') as any).disable());
  await shot('read-only');
});
test('fullscreen (viewport)', async () => {
  await ed.tool('fullscreen-btn');
  await expect(ed.ui.locator('.editor-container')).toHaveClass(/fullscreen-mode/);
  await page.waitForTimeout(400);
  await expect(page).toHaveScreenshot('fullscreen.png');
});
