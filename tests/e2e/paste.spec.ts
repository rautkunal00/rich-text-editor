import { test, expect, type Page } from '@playwright/test';
import { editor, openPage } from './helpers';
/**
 * Real-browser copy/paste: genuine Ctrl+C / Ctrl+X / Ctrl+V keystrokes against the system clipboard of the browser,
 * through the built bundle with the strict host CSP. Complements tests/paste/*.test.ts (jsdom, synthetic clipboard).
 *
 * Only Chromium-family browsers let a test seed text/html on the clipboard (clipboard-write permission), so the
 * suite is skipped in Firefox and WebKit. Nothing depends on external applications or the network.
 */
// The system clipboard is one shared resource: tests in this file must not run in parallel workers.
test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard-read/write permissions with text/html are Chromium only');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});
async function setClipboard(page: Page, formats: { html?: string; text?: string }) {
  await page.evaluate(async ({ html, text }) => {
    const items: Record<string, Blob> = {};
    if (html !== undefined) items['text/html'] = new Blob([html], { type: 'text/html' });
    if (text !== undefined) items['text/plain'] = new Blob([text], { type: 'text/plain' });
    await navigator.clipboard.write([new ClipboardItem(items)]);
  }, formats);
}
async function pasteInto(page: Page, ed: Awaited<ReturnType<typeof editor>>) {
  await ed.content.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+V');
}
test('rich text/html on the clipboard keeps supported formatting and drops unsupported markup', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await setClipboard(page, {
    html: '<meta charset="utf-8"><div class="x" data-track="1"><h2>Title</h2><p><b>bold</b> <i>it</i> <a href="https://example.com/?a=1&amp;b=2">link</a> <font color="red">legacy</font></p><ul><li>one</li><li>two</li></ul></div>',
    text: 'Title\nbold it link legacy\none\ntwo',
  });
  await pasteInto(page, ed);
  await expect.poll(() => ed.html()).toMatch(/<h2[^>]*>Title<\/h2>/);
  const out = await ed.html();
  expect(out).toMatch(/<strong>bold<\/strong>/);
  expect(out).toMatch(/<em>it<\/em>/);
  expect(out).toMatch(/<a [^>]*href="https:\/\/example\.com\/\?a=1&amp;b=2"/);
  expect(out).toMatch(/<li><p>one<\/p><\/li>/);
  expect(out).not.toMatch(/data-track|class="x"|<font|<meta/);
});
test('malicious clipboard HTML never executes and never reaches the saved content', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await setClipboard(page, {
    html: '<p>safe</p><img src=x onerror="top.__pwned=1"><svg onload="top.__pwned=2"><script>top.__pwned=3</script></svg>'
      + '<a href="javascript:top.__pwned=4">js</a><iframe src="javascript:top.__pwned=5"></iframe><iframe srcdoc="<script>top.__pwned=6</script>"></iframe>'
      + '<p style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:url(https://evil.example/t.gif)" onclick="top.__pwned=7">overlay</p>',
    text: 'safe',
  });
  await pasteInto(page, ed);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  const out = await ed.html();
  expect(out).toContain('safe');
  expect(out).not.toMatch(/onerror|onclick|onload|javascript:|srcdoc|<svg|<script|<iframe|url\(|position:\s*fixed/i);
  const live = await ed.inRoot((root) => root.querySelector('.ProseMirror')!.innerHTML);
  expect(live).not.toMatch(/onerror|onclick|onload|javascript:|srcdoc|<svg|<script|<iframe|url\(|position:\s*fixed/i);
});
test('copy from one editor, paste into another editor on the same page; the source is unchanged; undo reverts the paste', async ({ page }) => {
  await openPage(page, 'multi.html');
  const a = await editor(page, 'a');
  const b = await editor(page, 'b');
  await a.setContent('<h3>Head</h3><p>one <strong>two</strong> <a href="https://example.com/x">three</a></p>');
  await a.selectAll();
  await page.keyboard.press('ControlOrMeta+C');
  // History merges edits made within 500 ms (newGroupDelay); keep the paste apart from the harness's setContent so undo targets only the paste.
  await page.waitForTimeout(700);
  await b.content.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('ControlOrMeta+V');
  await expect.poll(() => b.text()).toContain('one two three');
  const out = await b.html();
  expect(out).toMatch(/<h3[^>]*>Head<\/h3>/);
  expect(out).toMatch(/<strong>two<\/strong>/);
  expect(out).toMatch(/<a [^>]*href="https:\/\/example\.com\/x"/);
  expect(await a.html()).toMatch(/<strong>two<\/strong>/);
  expect(await a.text()).toContain('Head');
  await page.keyboard.press('ControlOrMeta+Z');
  await expect.poll(() => b.text()).toContain('bravo text');
});
test('cut removes the selection and pastes it elsewhere exactly once', async ({ page }) => {
  await openPage(page, 'multi.html');
  const a = await editor(page, 'a');
  const b = await editor(page, 'b');
  await a.selectAll();
  await page.keyboard.press('ControlOrMeta+X');
  await expect.poll(() => a.text()).not.toContain('alpha');
  await b.focusEnd();
  await page.keyboard.press('ControlOrMeta+V');
  await expect.poll(() => b.text()).toContain('alpha text');
  expect(((await b.text()).match(/alpha text/g) ?? []).length).toBe(1);
});
test('plain text and Markdown from a text editor; Ctrl+Shift+V pastes literally', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await setClipboard(page, { text: '# Heading\n\n- item' });
  await pasteInto(page, ed);
  await expect.poll(() => ed.html()).toMatch(/<h1[^>]*>Heading<\/h1>/);
  await ed.content.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+Shift+V');
  await expect.poll(() => ed.text()).toContain('# Heading');
  expect(await ed.html()).not.toMatch(/<h1/);
});
test('clipboard image (PNG) pasted from the system clipboard', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await page.evaluate(async () => {
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })]);
  });
  await pasteInto(page, ed);
  await page.waitForTimeout(800);
  // The node view renders helper <img> elements, so count images in the saved content instead of the live DOM.
  expect(((await ed.html()).match(/<img /g) ?? []).length).toBe(1);
  expect(await ed.html()).toMatch(/<img [^>]*src="data:image\/png;base64,/);
});
