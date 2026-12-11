import { test, expect } from '@playwright/test';
import { editor, openPage } from './helpers';
/**
 * Defense in depth without the editor iframe (docs/IFRAME_REMOVAL_PLAN.md §7, acceptance criterion A8), in every
 * browser. The test server sends a strict host CSP (script-src 'self', no 'unsafe-inline'). Markup that a
 * sanitizer bypass could produce is written straight into the editor's DOM; none of it may execute, and the
 * browser must report the blocked script.
 */
test('host CSP blocks script written straight into the editor DOM (handlers, javascript:, srcdoc)', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.inRoot((root) => {
    const container = root.querySelector('.editor-container')!;
    const doc = container.ownerDocument;
    const box = doc.createElement('div');
    box.id = 'bypass-box';
    box.innerHTML = '<img src="data:," onerror="top.__pwned=\'handler\'">'
      + '<iframe src="javascript:top.__pwned=\'jsframe\'"></iframe>'
      + '<iframe srcdoc="<script>top.__pwned=\'srcdoc\'</script>"></iframe>'
      + '<a id="jsl" href="javascript:top.__pwned=\'link\'">l</a>';
    container.appendChild(box);
    (box.querySelector('#jsl') as HTMLAnchorElement).click();
  });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  const violations = await page.evaluate(() => (window as any).__harness.cspViolations as { directive: string }[]);
  expect(violations.some((v) => /script-src/.test(v.directive)), JSON.stringify(violations)).toBe(true);
});

test('content cannot inject script through the public API, paste or the source dialog', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  const payload = '<img src=x onerror="top.__pwned=1"><svg><script>top.__pwned=2</script></svg>'
    + '<iframe src="javascript:top.__pwned=3"></iframe><iframe srcdoc="<script>top.__pwned=4</script>"></iframe>'
    + '<a href="javascript:top.__pwned=5">x</a><p onclick="top.__pwned=6">p</p>';
  await ed.setContent(payload);
  await ed.content.locator('p').first().click();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
  expect(await ed.html()).not.toMatch(/onerror|onclick|javascript:|srcdoc|<svg|<script/i);
  expect(await ed.inRoot((root) => root.querySelector('.ProseMirror')!.innerHTML)).not.toMatch(/onerror|onclick|javascript:|srcdoc|<svg|<script/i);
});
