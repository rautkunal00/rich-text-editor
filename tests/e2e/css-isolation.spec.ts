import { test, expect, type Page } from '@playwright/test';
import { editor, openPage, type EditorHandle } from './helpers';

/**
 * CSS isolation suite (docs/IFRAME_REMOVAL_PLAN.md §8.5, acceptance criterion A6).
 * The editor's computed styles on a page with aggressive global CSS (pages/hostile.html) must equal those on a
 * plain page (pages/single.html), and editor CSS must not reach host elements that share its class names.
 */

const PROPS = [
  'font-family', 'font-size', 'font-weight', 'line-height', 'color', 'background-color', 'direction',
  'letter-spacing', 'word-spacing', 'text-transform', 'text-decoration-line', 'box-sizing',
  'padding-top', 'padding-left', 'margin-top', 'margin-left', 'border-top-width', 'border-top-style',
  'border-top-color', 'border-radius', 'width', 'height',
];

const TARGETS: Record<string, string> = {
  container: '.editor-container',
  toolbar: '.toolbar',
  button: '#bold-btn',
  select: '#heading-select',
  content: '.ProseMirror',
  paragraph: '.ProseMirror p',
  heading: '.ProseMirror h2',
  list: '.ProseMirror ul',
  cell: '.ProseMirror td',
  link: '.ProseMirror a',
  image: '.ProseMirror img',
  footer: '#word-count',
  dialog: '.tiptap-popup .wolken-modal-card',
  dialogInput: '.tiptap-popup input',
  dialogButton: '.tiptap-popup .wolken-btn-primary',
};

const DOC = '<h2>Heading</h2><p>Text <a href="https://example.com">link</a> <span style="color: rgb(0, 0, 255)">blue</span></p>'
  + '<ul><li><p>item</p></li></ul><table><tbody><tr><td><p>cell</p></td></tr></tbody></table>'
  + '<p><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==" width="20" height="20"></p>';

async function measure(page: Page, file: string) {
  await openPage(page, file);
  const ed: EditorHandle = await editor(page);
  await ed.setContent(DOC);
  await ed.tool('add-link-btn');
  await expect(ed.ui.locator('.tiptap-popup')).toBeVisible();
  return ed.inRoot((root, { targets, props }) => {
    const out: Record<string, Record<string, string> | null> = {};
    for (const [name, sel] of Object.entries(targets as Record<string, string>)) {
      const el = root.querySelector(sel);
      if (!el) { out[name] = null; continue; }
      const cs = getComputedStyle(el);
      out[name] = Object.fromEntries((props as string[]).map((p) => [p, cs.getPropertyValue(p)]));
    }
    return out;
  }, { targets: TARGETS, props: PROPS });
}

test('editor computed styles are identical on a plain page and on a page with hostile global CSS', async ({ browser }) => {
  const plainPage = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const hostilePage = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const [plain, hostile] = await Promise.all([measure(plainPage, 'single.html'), measure(hostilePage, 'hostile.html')]);
  for (const name of Object.keys(TARGETS)) {
    expect(plain[name], `${name} exists on the plain page`).not.toBeNull();
    expect.soft(hostile[name], `computed style of ${name} (${TARGETS[name]})`).toEqual(plain[name]);
  }
  await plainPage.close();
  await hostilePage.close();
});

test('editor CSS does not reach host elements that share editor class names', async ({ page }) => {
  await openPage(page, 'hostile.html');
  const styles = await page.evaluate(() => {
    const pick = (el: Element) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color, padding: cs.paddingTop, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius };
    };
    return { probe: pick(document.getElementById('probe')!), btn: pick(document.getElementById('probe-btn')!) };
  });
  // Values come only from hostile.html's own rules.
  expect(styles.probe).toEqual({ bg: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)', padding: '40px', border: '0px', radius: '0px' });
  expect(styles.btn).toEqual({ bg: 'rgb(255, 255, 0)', color: expect.any(String), padding: '20px', border: '5px', radius: '0px' });
});
