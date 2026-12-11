import { expect, type FrameLocator, type JSHandle, type Locator, type Page } from '@playwright/test';

/**
 * Build-agnostic access to an editor instance, so every spec runs unchanged on:
 *  - the current build: editor UI inside a same-origin srcdoc <iframe> (mode 'iframe')
 *  - the planned build: editor UI inside an open shadow root (mode 'shadow')
 * Playwright locators pierce open shadow roots, and frameLocator enters the iframe.
 */
export type Mode = 'iframe' | 'shadow';

export interface EditorHandle {
  id: string;
  mode: Mode;
  /** Locator scope for the editor UI (toolbar, content, dialogs, popups). */
  ui: FrameLocator | Locator;
  /** The editor host element on the page. */
  host: Locator;
  content: Locator;
  /** Root node of the editor UI: iframe Document or ShadowRoot. */
  root(): Promise<JSHandle<Document | ShadowRoot>>;
  html(): Promise<string>;
  text(): Promise<string>;
  setContent(html: string): Promise<void>;
  tiptap<T, A = unknown>(fn: (editor: any, arg: A) => T | Promise<T>, arg?: A): Promise<T>;
  inRoot<T, A = unknown>(fn: (root: Document | ShadowRoot, arg: A) => T | Promise<T>, arg?: A): Promise<T>;
  events(): Promise<string[]>;
  clearEvents(): Promise<void>;
  /** Clicks a toolbar control, expanding the "more" overflow first if needed (as a user would). */
  tool(id: string): Promise<void>;
  selectAll(): Promise<void>;
  focusEnd(): Promise<void>;
  /** Picks an item from an enhanced toolbar <select> (styled dropdown). */
  pick(selectId: string, optionText: string | RegExp): Promise<void>;
  dialog(title: string | RegExp): Locator;
  /** Page (top-level viewport) coordinates of a ProseMirror document position. */
  coordsAt(pos: number): Promise<{ x: number; y: number }>;
  /** Selects document range [from, to) by dragging the mouse, like a user. */
  dragSelect(from: number, to: number): Promise<void>;
  /** Document position range of the first occurrence of `text`. */
  find(text: string): Promise<{ from: number; to: number }>;
}

export async function openPage(page: Page, file = 'single.html'): Promise<void> {
  await page.goto(`/tests/e2e/pages/${file}`);
  await page.waitForFunction(() => (window as any).__ready === true, null, { timeout: 30_000 });
}

export async function detectMode(page: Page, id: string): Promise<Mode> {
  return page.evaluate((id) => (document.getElementById(id)?.shadowRoot ? 'shadow' : 'iframe'), id) as Promise<Mode>;
}

export async function editor(page: Page, id = 'ed'): Promise<EditorHandle> {
  const mode = await detectMode(page, id);
  const host = page.locator(`#${id}`);
  const ui = mode === 'iframe' ? page.frameLocator(`#${id} iframe`).first() : host;
  const content = ui.locator('.ProseMirror').first();
  const root = () =>
    page.evaluateHandle((id) => {
      const el = document.getElementById(id)!;
      return (el.shadowRoot ?? (el.querySelector('iframe') as HTMLIFrameElement).contentDocument)!;
    }, id) as Promise<JSHandle<Document | ShadowRoot>>;
  const tiptapHandle = () => page.evaluateHandle((id) => (window as any).__harness.editors[id].tiptap, id);

  const handle: EditorHandle = {
    id,
    mode,
    ui,
    host,
    content,
    root,
    html: () => page.evaluate((id) => (document.getElementById(id) as any).getContent(), id),
    text: () => page.evaluate((id) => (document.getElementById(id) as any).getContentAsText(), id),
    setContent: (html) => page.evaluate(([id, html]) => (document.getElementById(id) as any).setContent(html), [id, html] as const),
    tiptap: async (fn, arg) => (await tiptapHandle()).evaluate(fn as any, arg),
    inRoot: async (fn, arg) => (await root()).evaluate(fn as any, arg),
    events: () => page.evaluate((id) => [...(window as any).__harness.editors[id].events], id),
    clearEvents: () => page.evaluate((id) => { (window as any).__harness.editors[id].events.length = 0; }, id),
    tool: async (toolId) => {
      const target = ui.locator(`#${toolId}`);
      const hidden = await target.evaluate((el) => !!el.closest('.toolbar-overflow-item') && !el.closest('.toolbar')?.classList.contains('expanded'));
      if (hidden) await ui.locator('#toolbar-more-btn').click();
      await target.click();
    },
    selectAll: async () => {
      await content.click();
      await page.keyboard.press('ControlOrMeta+A');
    },
    focusEnd: async () => {
      // Caret at the end of the last text (not in Tiptap's trailing empty paragraph), with real focus.
      await content.click();
      await handle.tiptap((e: any) => {
        let end = 1;
        e.state.doc.descendants((n: any, pos: number) => { if (n.isText) end = pos + n.nodeSize; });
        e.chain().focus().setTextSelection(end).run();
      });
    },
    pick: async (selectId, optionText) => {
      await handle.tool(selectId);
      await ui.locator('.toolbar-dropdown-menu .toolbar-dropdown-item', { hasText: optionText }).first().click();
    },
    // `has` is resolved relative to the matched card, so the inner locator must not carry the `#id` host prefix
    // that `ui` has in shadow mode (it would look for the host inside the card).
    dialog: (title) => ui.locator('.tiptap-popup .wolken-modal-card', {
      has: (mode === 'iframe' ? ui : page).locator('.wolken-modal-title', { hasText: title }),
    }),
    coordsAt: async (pos) => {
      const c = await handle.tiptap((e: any, p: number) => {
        const r = e.view.coordsAtPos(p);
        return { x: r.left, y: (r.top + r.bottom) / 2 };
      }, pos);
      if (mode === 'iframe') {
        const box = (await host.locator('iframe').first().boundingBox())!;
        return { x: c.x + box.x, y: c.y + box.y };
      }
      return c;
    },
    dragSelect: async (from, to) => {
      const a = await handle.coordsAt(from);
      const b = await handle.coordsAt(to);
      await page.mouse.move(a.x + 1, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x - 1, b.y, { steps: 5 });
      await page.mouse.up();
    },
    find: (text) =>
      handle.tiptap((e: any, t: string) => {
        let found = { from: -1, to: -1 };
        e.state.doc.descendants((node: any, pos: number) => {
          if (found.from >= 0 || !node.isText) return;
          const i = node.text.indexOf(t);
          if (i >= 0) found = { from: pos + i, to: pos + i + t.length };
        });
        return found;
      }, text),
  };
  return handle;
}


export async function expectHtml(ed: EditorHandle, pattern: RegExp): Promise<void> {
  await expect.poll(() => ed.html(), { timeout: 5000 }).toMatch(pattern);
}
