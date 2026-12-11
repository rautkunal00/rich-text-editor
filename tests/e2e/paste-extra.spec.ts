import { test, expect } from '@playwright/test';
import { editor, openPage } from './helpers';
/**
 * T3 SVG clipboard file (rasterized in a real browser), T4 copy of a mouse-selected table cell range,
 * T5 drag and drop of HTML. All use events dispatched in the page, so they run in every browser engine.
 */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="top.__pwned=1"><script>top.__pwned=2</script><rect width="40" height="20" fill="red"/></svg>';
test('T3 an SVG clipboard file becomes a PNG data URI; SVG markup and script never enter the content', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.selectAll();
  await ed.inRoot((root, svg) => {
    const target = root.querySelector('.ProseMirror') as HTMLElement;
    const win = target.ownerDocument.defaultView as Window & typeof globalThis;
    const dt = new win.DataTransfer();
    dt.items.add(new win.File([svg], 'a.svg', { type: 'image/svg+xml' }));
    const event = new win.ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: dt });
    target.focus();
    target.dispatchEvent(event);
  }, SVG);
  await expect.poll(async () => ((await ed.html()).match(/<img /g) ?? []).length, { timeout: 10_000 }).toBe(1);
  const out = await ed.html();
  expect(out).toMatch(/src="data:image\/png;base64,/);
  expect(out).not.toMatch(/svg|<script|onload/i);
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
});
const TABLE = '<table><tbody><tr><td><p>r1c1</p></td><td><p>r1c2</p></td><td><p>r1c3</p></td></tr><tr><td><p>r2c1</p></td><td><p>r2c2</p></td><td><p>r2c3</p></td></tr></tbody></table><p>after</p>';
async function clipboardOfSelection(ed: Awaited<ReturnType<typeof editor>>) {
  return ed.tiptap((e: any) => {
    const { dom } = e.view.serializeForClipboard(e.state.selection.content());
    return { kind: e.state.selection.toJSON().type as string, html: dom.innerHTML as string };
  });
}
function expectRange(copied: { kind: string; html: string }) {
  expect(copied.kind).toBe('cell');
  for (const keep of ['r1c2', 'r1c3', 'r2c2', 'r2c3']) expect(copied.html).toContain(keep);
  for (const drop of ['r1c1', 'r2c1', 'after']) expect(copied.html).not.toContain(drop);
  expect((copied.html.match(/<tr>/g) ?? []).length).toBe(2);
}
test('T4 dragging the mouse across table cells selects them and copies only that range', async ({ page, browserName }) => {
  test.fixme(browserName === 'firefox', 'Playwright mouse drag does not produce a cell selection in Firefox; covered by the Shift+click test below.');
  await openPage(page);
  const ed = await editor(page);
  await ed.setContent(TABLE);
  const a = await ed.find('r1c2');
  const b = await ed.find('r2c3');
  // Real mouse drag from inside r1c2 to the middle of r2c3, in small steps so prosemirror-tables sees every cell it crosses.
  const start = await ed.coordsAt(a.from + 2);
  const end = await ed.coordsAt(b.from + 2);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 25 });
  await page.mouse.up();
  expectRange(await clipboardOfSelection(ed));
});
test('T4b click one cell, Shift+click another: the rectangle between them is selected and copied', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.setContent(TABLE);
  const a = await ed.coordsAt((await ed.find('r1c2')).from + 2);
  const b = await ed.coordsAt((await ed.find('r2c3')).from + 2);
  await page.mouse.click(a.x, a.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(b.x, b.y);
  await page.keyboard.up('Shift');
  expectRange(await clipboardOfSelection(ed));
});test('T5 dropping HTML inserts sanitized content at the drop position', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.setContent('<p>first</p><p>second</p>');
  const where = await ed.find('second');
  const at = await ed.coordsAt(where.from + 2);
  await ed.inRoot((root, arg) => {
    const target = root.querySelector('.ProseMirror') as HTMLElement;
    const win = target.ownerDocument.defaultView as Window & typeof globalThis;
    const dt = new win.DataTransfer();
    dt.setData('text/html', arg.html);
    dt.setData('text/plain', 'DROPPED');
    const frameOffset = (win.frameElement as HTMLElement | null)?.getBoundingClientRect();
    const x = arg.x - (frameOffset?.left ?? 0);
    const y = arg.y - (frameOffset?.top ?? 0);
    const event = new win.DragEvent('drop', { dataTransfer: dt, clientX: x, clientY: y, bubbles: true, cancelable: true });
    if (!event.dataTransfer) Object.defineProperty(event, 'dataTransfer', { value: dt });
    target.dispatchEvent(event);
  }, { html: '<p><strong>DROPPED</strong> <img src=x onerror="top.__pwned=1"><a href="javascript:top.__pwned=2">j</a></p>', ...at });
  await expect.poll(() => ed.html()).toContain('DROPPED');
  await page.waitForTimeout(300);
  const out = await ed.html();
  expect(out).not.toMatch(/onerror|javascript:/i);
  expect(out).toContain('first');
  expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
});
