import { test, expect, type Page } from '@playwright/test';
import { editor, openPage, expectHtml, type EditorHandle } from './helpers';

/**
 * Multi-instance isolation suite (docs/IFRAME_REMOVAL_PLAN.md §8.4, acceptance criterion A5).
 * Page: tests/e2e/pages/multi.html with editors a, b (identical config) and c (character limit 200).
 * Every action on one editor must leave the others untouched.
 */

let page: Page;
let A: EditorHandle;
let B: EditorHandle;
let C: EditorHandle;

test.beforeEach(async ({ page: p }) => {
  page = p;
  await openPage(page, 'multi.html');
  [A, B, C] = await Promise.all([editor(page, 'a'), editor(page, 'b'), editor(page, 'c')]);
});

/**
 * Multi-instance test. Strict in every build: the Phase 0 baseline allowance for the 16 conflicts caused by the
 * page-wide singletons was removed when the per-instance EditorContext (Phase 1) fixed them.
 */
function mt(title: string, body: () => Promise<void>) {
  test(title, body);
}

async function snapshot(ed: EditorHandle) {
  return {
    html: await ed.html(),
    popups: await ed.ui.locator('.tiptap-popup, .toolbar-dropdown-menu, .wolken-table-grid-dropdown, #color-picker-container, #editor-preview-overlay, .wolken-list-style-dropdown').count(),
    active: await ed.ui.locator('.toolbar .active').count(),
    fullscreen: await ed.ui.locator('.editor-container.fullscreen-mode').count(),
  };
}
async function expectUnchanged(ed: EditorHandle, before: Awaited<ReturnType<typeof snapshot>>) {
  expect(await snapshot(ed), `editor "${ed.id}" must not change`).toEqual(before);
}

mt('bold on A changes only A', async () => {
  const b = await snapshot(B), c = await snapshot(C);
  await A.selectAll();
  await A.tool('bold-btn');
  await expectHtml(A, /<strong>alpha text<\/strong>/);
  await expect(A.ui.locator('#bold-btn')).toHaveClass(/active/);
  await expectUnchanged(B, b);
  await expectUnchanged(C, c);
});

mt('heading select on B changes only B', async () => {
  const a = await snapshot(A);
  await B.focusEnd();
  await B.pick('heading-select', 'Heading 2');
  await expectHtml(B, /<h2[^>]*>bravo text<\/h2>/);
  await expectUnchanged(A, a);
});

mt('colour palette on B applies to B only', async () => {
  const a = await snapshot(A);
  await B.selectAll();
  await B.tool('text-color-btn');
  await B.ui.locator('#color-palette [title="#0000ff"]').click();
  await expectHtml(B, /color: (rgb\(0, 0, 255\)|#0000ff)/);
  await expectUnchanged(A, a);
});

mt('link dialog opens in A and inserts into A', async () => {
  const b = await snapshot(B), c = await snapshot(C);
  const r = await A.find('text');
  await A.tiptap((e: any, r: any) => e.chain().focus().setTextSelection(r).run(), r);
  await A.tool('add-link-btn');
  const dlg = A.dialog('Insert Link');
  await expect(dlg).toBeVisible();
  await dlg.locator('#link-url').fill('https://example.com/a');
  await dlg.getByRole('button', { name: 'Insert Link' }).click();
  await expectHtml(A, /href="https:\/\/example\.com\/a"/);
  await expectUnchanged(B, b);
  await expectUnchanged(C, c);
});

mt('dialogs open in A and B at the same time; Escape closes only the focused one', async () => {
  await A.tool('add-link-btn');
  await B.tool('media-upload-btn');
  await expect(A.dialog('Insert Link')).toBeVisible();
  await expect(B.dialog('Insert Media')).toBeVisible();
  await B.dialog('Insert Media').locator('input').focus();
  await page.keyboard.press('Escape');
  await expect(B.ui.locator('.tiptap-popup')).toHaveCount(0);
  await expect(A.dialog('Insert Link')).toBeVisible();
});

mt('closing a dialog in A does not close the dialog in B', async () => {
  await A.tool('add-link-btn');
  await B.tool('add-link-btn');
  await A.dialog('Insert Link').locator('.wolken-modal-close').click();
  await expect(A.ui.locator('.tiptap-popup')).toHaveCount(0);
  await expect(B.dialog('Insert Link')).toBeVisible();
});

mt('table grid in A inserts into A', async () => {
  const b = await snapshot(B);
  await A.focusEnd();
  await A.tool('insert-table-btn');
  await A.ui.locator('.wolken-table-grid-dropdown div > div').nth(11).click();
  await expectHtml(A, /<table/);
  await expectUnchanged(B, b);
});

mt('format painter armed in A does not paint in B', async () => {
  await A.setContent('<p><strong>alpha</strong> text</p>');
  const r = await A.find('alpha');
  await A.tiptap((e: any, r: any) => e.chain().focus().setTextSelection(r).run(), r);
  await A.tool('format-painter-btn');
  const b = await snapshot(B);
  const rb = await B.find('bravo');
  await B.dragSelect(rb.from, rb.to);
  expect(await B.html()).toBe(b.html);
  const ra = await A.find('text');
  await A.dragSelect(ra.from, ra.to);
  await expectHtml(A, /<strong>alpha<\/strong> <strong>text<\/strong>/);
});

mt('find & replace in A replaces only in A', async () => {
  const b = await snapshot(B);
  await A.tool('open-search-dialog-btn');
  const dlg = A.dialog('Find & Replace');
  await dlg.locator('input[placeholder^="Find"]').fill('text');
  await dlg.locator('input[placeholder^="Replace"]').fill('word');
  await dlg.getByRole('button', { name: 'Replace All' }).click();
  await expectHtml(A, /^<p>alpha word<\/p>$/);
  expect((await snapshot(B)).html).toBe(b.html);
});

mt('find & replace remembers search terms per editor', async () => {
  await A.tool('open-search-dialog-btn');
  await A.dialog('Find & Replace').locator('input[placeholder^="Find"]').fill('alpha');
  await A.dialog('Find & Replace').getByRole('button', { name: 'Close', exact: true }).click();
  await B.tool('open-search-dialog-btn');
  await expect(B.dialog('Find & Replace').locator('input[placeholder^="Find"]')).toHaveValue('');
});

mt('source editor in C saves to C', async () => {
  const a = await snapshot(A);
  // C sits at the bottom of the page. Its dialog is positioned inside the editor box, and Chrome does not scroll
  // the page to reveal it, so bring the whole editor into view first, as a user would.
  await C.host.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await C.tool('source-code-btn');
  const dlg = C.dialog('Edit HTML Source');
  await dlg.locator('.ace_content').click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('<p>from c source</p>');
  await dlg.getByRole('button', { name: 'Save HTML' }).click();
  await expectHtml(C, /^<p>from c source<\/p>$/);
  await expectUnchanged(A, a);
});

mt('preview in B shows B content', async () => {
  await B.tool('preview-btn');
  const preview = B.ui.locator('#editor-preview-overlay #preview-content');
  await expect(preview).toContainText('bravo text');
  await expect(preview).not.toContainText('alpha');
  await expect(A.ui.locator('#editor-preview-overlay')).toHaveCount(0);
});

mt('fullscreen on A leaves B and C unchanged', async () => {
  const b = await snapshot(B);
  await A.tool('fullscreen-btn');
  await expect(A.ui.locator('.editor-container')).toHaveClass(/fullscreen-mode/);
  await expectUnchanged(B, b);
  await A.tool('fullscreen-btn');
  await expect(A.ui.locator('.editor-container')).not.toHaveClass(/fullscreen-mode/);
});

mt('disable() on A leaves B editable', async () => {
  await page.evaluate(() => (document.getElementById('a') as any).disable());
  await expect(A.content).toHaveAttribute('contenteditable', 'false');
  await expect(A.ui.locator('#bold-btn')).toBeDisabled();
  await expect(B.content).toHaveAttribute('contenteditable', 'true');
  await expect(B.ui.locator('#bold-btn')).toBeEnabled();
  await B.selectAll();
  await B.tool('bold-btn');
  await expectHtml(B, /<strong>bravo text<\/strong>/);
});

mt('word count is per editor', async () => {
  await A.focusEnd();
  await page.keyboard.type(' more words here');
  await expect(A.ui.locator('#word-count')).toContainText('Words: 5');
  await expect(B.ui.locator('#word-count')).toContainText('Words: 2');
});

mt('character limit applies only to C', async () => {
  const long = 'x'.repeat(260);
  await A.focusEnd();
  await A.tiptap((e: any, t: string) => e.commands.insertContent(t), long);
  await C.focusEnd();
  await C.tiptap((e: any, t: string) => e.commands.insertContent(t), long);
  expect((await A.text()).length).toBeGreaterThan(260);
  expect((await C.text()).length).toBeLessThanOrEqual(200);
});

mt('callbacks fire only for the editor that changed', async () => {
  await A.clearEvents();
  await B.clearEvents();
  await A.focusEnd();
  await page.keyboard.type('!');
  await expect.poll(() => A.events()).toContain('onUpdate');
  expect(await B.events()).not.toContain('onUpdate');
});

mt('quick actions bar shows in A only', async () => {
  const r = await A.find('alpha');
  await A.dragSelect(r.from, r.to);
  await expect(A.ui.locator('.wolken-quick-actions-bar')).toBeVisible();
  await expect(B.ui.locator('.wolken-quick-actions-bar')).toBeHidden();
  await A.ui.locator('.wolken-quick-actions-bar').getByTitle('Bold (Ctrl+B)').click();
  await expectHtml(A, /<strong>alpha<\/strong>/);
});

mt('link bubble in B belongs to B', async () => {
  await B.setContent('<p>bravo <a href="https://example.com/b">link</a></p>');
  await B.content.locator('a').click();
  await expect(B.ui.locator('.wolken-link-bubble-popup .link-url-text')).toContainText('example.com/b');
  await B.ui.locator('.wolken-link-bubble-popup .unlink-btn').click();
  await expectHtml(B, /^<p>bravo link<\/p>$/);
  await expect(A.ui.locator('.wolken-link-bubble-popup:visible')).toHaveCount(0);
});

mt('emoji dialog in B inserts into B', async () => {
  const a = await snapshot(A);
  await B.focusEnd();
  await B.tool('insert-emoji-char-btn');
  await B.dialog('Insert Emoji & Symbol').getByRole('button', { name: '🚀' }).click();
  await expect.poll(() => B.text()).toContain('🚀');
  await expectUnchanged(A, a);
});

mt('image dialog in C inserts into C', async () => {
  const a = await snapshot(A);
  await C.focusEnd();
  await C.tool('image-upload-btn');
  const dlg = C.dialog('Insert Image');
  await dlg.locator('input[type=url]').fill('https://example.com/c.png');
  await dlg.getByRole('button', { name: 'Insert Image' }).click();
  await expectHtml(C, /<img src="https:\/\/example\.com\/c\.png"/);
  await expectUnchanged(A, a);
});

mt('removing A leaves B fully working', async () => {
  await page.evaluate(() => document.getElementById('a')!.remove());
  await B.selectAll();
  await B.tool('bold-btn');
  await expectHtml(B, /<strong>bravo text<\/strong>/);
  await B.tool('add-link-btn');
  await expect(B.dialog('Insert Link')).toBeVisible();
});

mt('an editor added later does not take over earlier editors', async () => {
  await page.evaluate(() => (window as any).__harness.create('d', { 'data-initial': '<p>delta text</p>' }));
  const D = await editor(page, 'd');
  await expect(D.content).toContainText('delta text');
  await A.selectAll();
  await A.tool('bold-btn');
  await expectHtml(A, /<strong>alpha text<\/strong>/);
  expect(await D.html()).not.toMatch(/<strong>/);
  await D.selectAll();
  await D.tool('italic-btn');
  await expectHtml(D, /<em>/);
  expect(await A.html()).not.toMatch(/<em>/);
});
mt('playing a video in A does not start or change the one in B', async () => {
  const yt = '<p><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></p>';
  await A.setContent(yt);
  await B.setContent(yt);
  const frames = (ed: EditorHandle) => ed.inRoot((root) => root.querySelectorAll('iframe').length);
  const htmlB = await B.html();
  await A.content.getByRole('button', { name: 'Play video (YouTube)' }).click();
  await expect.poll(() => frames(A)).toBe(1);
  expect(await frames(B)).toBe(0);
  await expect(B.content.locator('.wolken-video-card')).toBeVisible();
  expect(await B.html()).toBe(htmlB);
});
