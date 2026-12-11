import { test, expect } from '@playwright/test';
import { editor, openPage } from './helpers';
/**
 * Paste through a real ClipboardEvent + DataTransfer dispatched on the editable element, so it runs in every browser
 * engine (Chromium, Firefox, WebKit) without OS clipboard access. The complementary paste.spec.ts uses real keystrokes
 * and the system clipboard (Chromium only).
 */
async function pasteEvent(ed: Awaited<ReturnType<typeof editor>>, formats: Record<string, string>, files: { name: string; type: string; b64: string }[] = []) {
  await ed.inRoot((root, arg) => {
    const target = root.querySelector('.ProseMirror') as HTMLElement;
    const win = target.ownerDocument.defaultView as Window & typeof globalThis;
    const dt = new win.DataTransfer();
    for (const [type, value] of Object.entries(arg.formats)) dt.setData(type, value);
    for (const f of arg.files) dt.items.add(new win.File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
    target.focus();
    const event = new win.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    // Firefox hands untrusted events an empty clipboardData; make the event carry ours in every engine.
    Object.defineProperty(event, 'clipboardData', { value: dt });
    target.dispatchEvent(event);
  }, { formats, files });
}
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
test('rich HTML paste keeps supported formatting and drops unsupported markup', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.selectAll();
  await pasteEvent(ed, { 'text/html': '<div class="x" data-t="1"><h2>Title</h2><p><b>bold</b> <i>it</i> <a href="https://example.com/?a=1&amp;b=2">link</a> <font color="red">legacy</font></p><ul><li>one</li></ul></div>', 'text/plain': 'Title' });
  await expect.poll(() => ed.html()).toMatch(/<h2[^>]*>Title<\/h2>/);
  const out = await ed.html();
  expect(out).toMatch(/<strong>bold<\/strong>/);
  expect(out).toMatch(/<em>it<\/em>/);
  expect(out).toMatch(/<a [^>]*href="https:\/\/example\.com\/\?a=1&amp;b=2"/);
  expect(out).not.toMatch(/data-t=|class="x"|<font/);
  // A wrapper <div> must not leave an empty paragraph in front of the heading.
  expect(out.startsWith('<h2')).toBe(true);
});
test('malicious HTML paste neither executes nor reaches the content', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.selectAll();
  await pasteEvent(ed, {
    'text/html': '<p>safe</p><img src=x onerror="top.__pwned=1"><svg onload="top.__pwned=2"></svg><a href="javascript:top.__pwned=3">j</a>'
      + '<iframe src="javascript:top.__pwned=4"></iframe><iframe srcdoc="<script>top.__pwned=5</script>"></iframe><p onclick="top.__pwned=6" style="position:fixed;background:url(https://evil.example/x)">o</p>',
  });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  const out = await ed.html();
  expect(out).toContain('safe');
  expect(out).not.toMatch(/onerror|onclick|onload|javascript:|srcdoc|<svg|<script|<iframe|url\(|position:\s*fixed/i);
});
test('plain text Markdown is converted; unsafe Markdown links are dropped', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.selectAll();
  await pasteEvent(ed, { 'text/plain': '# Heading\n\n- item\n\n[ok](https://example.com) [bad](javascript:alert(1))' });
  await expect.poll(() => ed.html()).toMatch(/<h1[^>]*>Heading<\/h1>/);
  const out = await ed.html();
  expect(out).toMatch(/<li><p>item<\/p><\/li>/);
  expect(out).toMatch(/href="https:\/\/example\.com"/);
  expect(out).not.toMatch(/javascript:/i);
  expect(await ed.text()).toContain('bad');
});
test('clipboard image file is inserted', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.selectAll();
  await pasteEvent(ed, {}, [{ name: 'a.png', type: 'image/png', b64: PNG }]);
  await expect.poll(async () => ((await ed.html()).match(/<img /g) ?? []).length).toBe(1);
  expect(await ed.html()).toMatch(/src="data:image\/png;base64,/);
});
test('copy in one editor, paste into another keeps formatting and leaves the source unchanged', async ({ page }) => {
  await openPage(page, 'multi.html');
  const a = await editor(page, 'a');
  const b = await editor(page, 'b');
  await a.setContent('<h3>Head</h3><p>one <strong>two</strong></p>');
  const html = await a.tiptap((e: any) => {
    e.commands.selectAll();
    const { dom } = e.view.serializeForClipboard(e.state.selection.content());
    return dom.innerHTML as string;
  });
  await page.waitForTimeout(700);
  await pasteEvent(b, { 'text/html': html });
  await b.selectAll();
  await expect.poll(() => b.html()).toMatch(/<strong>two<\/strong>/);
  expect(await b.html()).toMatch(/<h3[^>]*>Head<\/h3>/);
  expect(await a.html()).toMatch(/<strong>two<\/strong>/);
});
