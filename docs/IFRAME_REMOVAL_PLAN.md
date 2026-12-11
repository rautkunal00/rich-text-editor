# Iframe Removal Plan: Shadow DOM Architecture

| Item | Value |
| :--- | :--- |
| Status | **All phases done; released as 3.0.0** (baseline §15; per-instance `EditorContext` §16; Shadow DOM mount, iframe removed, Phases 3–7 §17). Open follow-up (not blocking): §17.4 typing-latency note. All decisions taken (§13); target release **3.0.0**. The current release still uses the `srcdoc` iframe ([ARCHITECTURE.md](./ARCHITECTURE.md)). |
| Base | `feature/security-update-kunal` @ `b0bf160` |
| Goal | Remove the editor host iframe. Every existing feature behaves exactly as today, and several editors on one page are fully independent. |
| Size | Architecture-level change touching 47 source files. Planned in 7 phases with an exit gate each (section 9). |
| Related | [ARCHITECTURE.md §6](./ARCHITECTURE.md#6-migration-from-the-iframe-done-in-300) · [SECURITY_DECISIONS.md D1](./SECURITY_DECISIONS.md#d1-editor-host-iframe-kept-and-hardened-shadow-dom-migration-deferred) · [SECURITY_ARCHITECTURE.md](./SECURITY_ARCHITECTURE.md) |

---

## 1. Why

1. **The iframe is a drawback.** It conflicts with the target architecture ("iframe: not permitted"). Being same-origin, it gives no security isolation. It also needs auto-height syncing, `postMessage` for fullscreen, cross-realm workarounds (iro event forwarding, Ace CSS placement) and a separate document for every editor.
2. **Several editors on one page conflict today.** `src/editor/globalVariables.ts` holds one `iframeWindow` / `iframeDocument` for the whole page. Every module reads it, so the last editor created "wins" and toolbar actions of earlier editors act on the wrong document. Eight more modules keep their own module-level state (section 4.2).
3. **Known bug caused by the realm split.** Ace's live-autocomplete popup is appended to the **host page's** `<body>` (unstyled, in normal flow), because Ace runs in the host realm and the editor's DOM lives in the frame. This was confirmed in Chrome 158 on `b0bf160`. It was introduced when Ace was bundled during the security audit and was not covered by the browser tests. Phase 0 adds a test for it; the Shadow DOM design fixes it (section 5.9).

## 2. Acceptance criteria

The migration is done only when **all** of these hold:

| # | Criterion | Verified by |
| :--- | :--- | :--- |
| A1 | The editor renders no `<iframe>`. A YouTube/Vimeo player iframe exists only after the user clicks play on a video thumbnail (decision O1, §14). | Browser test: no `iframe` anywhere in the shadow root before play; exactly one sandboxed player after play |
| A2 | Every feature in [FEATURES.md](./FEATURES.md) and every toolbar item in [TOOLBAR_AND_MENU_SYSTEM.md](./TOOLBAR_AND_MENU_SYSTEM.md) behaves as on the baseline build | Parity suite (section 8.2), run on both builds |
| A3 | Visual parity: screenshots of each state match the baseline within a set pixel tolerance | Visual suite (section 8.3) |
| A4 | Public API unchanged: same attributes, properties, methods, events, `initRichTextEditor`, typings, ESM/UMD file names; framework wrappers work without changes | API contract tests; wrapper demos |
| A5 | 2+ editors on one page (same and different configurations) never affect each other: toolbar, dialogs, popups, format painter, search, colour picker, source editor, fullscreen, read-only, word count, character limit, callbacks | Multi-instance suite (section 8.4) |
| A6 | Host page CSS (resets, Tailwind/Bootstrap, `html { font-size: 62.5% }`, global `* { box-sizing }`, `button {}` rules) does not change the editor, and editor CSS does not change the host | CSS isolation suite (section 8.5) |
| A7 | All existing security tests pass. The security level is not reduced (section 7) | `npm test`, `npm run test:browser` |
| A8 | Chrome, Edge, Firefox and Safari (WebKit) pass | Browser matrix (section 8.6) |
| A9 | Create/destroy 50 editors in a loop: no listener, observer or DOM leaks | Leak test (section 8.7) |

## 3. Current iframe dependency inventory

Measured on `b0bf160`.

| Dependency | Where | Count |
| :--- | :--- | :--- |
| `iframeDocument` / `iframeWindow` / frame references | 47 files (largest: `index.ts` 54, `colorPicker.ts` 32, `tables.ts` 21, `addLink.ts` 20, `modal.ts` 19, `selectDropdown.ts` 16, `lists.ts` 15, `images.ts` 15, `popup.ts` 15, `toolbar.ts` 14) | 393 references |
| Lookups by fixed element ID (`getElementById('bold-btn')`, `'word-count'`, `'editor-preview-overlay'`, …) | menus, toolbar, footer, preview | 59 calls |
| Listeners on the frame `document` / `window` (outside click, Escape, drag, resize, scroll, message) | 18 modules | 26 listeners |
| Module-level mutable state | `globalVariables.ts`, `colorPicker.ts`, `addLink.ts`, `lists.ts`, `setupFormatPainter.ts`, `setupSearchReplace.ts`, `tables.ts`, `selectDropdown.ts` | 15 variables |
| Viewport units resolved against the frame viewport | `style.scss` (12), `popup.ts`, `showPreview.ts`, `index.ts` | 23 |
| `rem` units resolved against the frame root font size | `style.scss` | 6 |
| `position: fixed` overlays positioned in the frame viewport | `popup.ts`, `showPreview.ts`, `tables.ts`, `colorPicker.ts`, `style.scss` (`.editor-container.fullscreen-mode`, dialogs) | 13 |
| Viewport size reads (`iframeWindow.innerWidth/innerHeight`) | `colorPicker.ts`, `lists.ts`, `tables.ts`, `selectDropdown.ts` | 8 |
| Native selection / focus reads | `quickActionsText.ts` (`win.getSelection()`), `readOnly.ts`, `quickActionsText.ts`, `tables.ts` (`activeElement`) | 4 |
| Frame-only infrastructure in `src/index.ts` | `srcdoc` + frame CSP meta, `onload`, ResizeObserver auto-height, fullscreen on the iframe element + CSS fallback + `postMessage`, `__wolkenToggleFullscreen`, attribute handlers that call `querySelector('iframe')` | — |
| Cross-realm workarounds | `vendor.ts` (iro mount + drag forwarding, Ace CSS into the frame), `colorPicker.ts` (`iframeWindow.iro`), `editSource.ts` (`iframeWindow.ace`, `iframeWindow.aceEditor`) | — |
| Tests that reach into the frame | `tests/browser/run-browser-tests.mjs`, `tests/browser/page.js` | 18 references |
| Docs and wrappers mentioning the iframe | `ARCHITECTURE.md`, `FEATURES.md`, `SECURITY_*.md`, wrapper READMEs and `cssFiles` JSDoc (`packages/react`, `vue`, `angular`), `examples/angular14-demo/src/styles.css` | — |

## 4. Target architecture

```mermaid
flowchart TB
    subgraph Page["Host page (one document, host CSP)"]
        subgraph E1["&lt;wolken-rich-text-editor&gt; #1 (host element)"]
            SR1["open ShadowRoot<br/>adoptedStyleSheets: editor CSS + Ace CSS"]
            subgraph R1[".wolken-root (containing block: contain: layout)"]
                T1["toolbar"]
                PM1[".tiptap-editor / .ProseMirror"]
                F1["footer"]
                L1["overlay layer (dialogs, dropdowns, bubbles, preview)"]
            end
        end
        subgraph E2["&lt;wolken-rich-text-editor&gt; #2"]
            SR2["own ShadowRoot, own EditorContext"]
        end
        Shared["Shared, stateless: DOMPurify instance, sanitizer, URL/CSS policy,<br/>bundled Lucide / iro / Ace modules, constructable stylesheets"]
    end
```

### 4.1 Per-instance `EditorContext` (replaces `globalVariables.ts`)

```ts
// src/editor/context.ts (new)
export interface EditorContext {
  host: HTMLElement;            // the custom element
  root: ShadowRoot;             // getElementById / querySelector / event scope
  container: HTMLElement;       // .wolken-root: replaces iframeDocument.body
  overlayLayer: HTMLElement;    // where dialogs, dropdowns, bubbles, preview are appended
  doc: Document;                // host document: createElement
  win: Window;                  // host window
  editor: Editor;
  config: EditorOptions;
  state: InstanceState;         // everything that used to be module-level (4.2)
  viewport(): DOMRect;          // the editor's "viewport" (the container rect), replaces innerWidth/innerHeight
  toLocal(rect: DOMRect): DOMRect; // page coordinates -> container coordinates for fixed/absolute positioning
  listen<K extends string>(target: EventTarget, type: K, fn: EventListener, opts?: AddEventListenerOptions): void; // auto-removed on destroy
  activeElement(): Element | null; // root.activeElement
  destroy(): void;
}
const contexts = new WeakMap<Editor, EditorContext>();
export const getContext = (editor: Editor): EditorContext => contexts.get(editor)!;
```

- Every `setup*(editor)` function obtains the context with `getContext(editor)`, so their signatures stay the same. Modules that have no editor (`selectDropdown.ts`, `modal.ts`) receive the context as an argument.
- `ctx.listen()` registers every document/window/root listener and observer for automatic removal in `destroy()`. This is required for A9; today's listeners on the frame document are only freed because the iframe is thrown away.

### 4.2 Module-level state moved into `ctx.state`

| Today (module-level) | File | New home |
| :--- | :--- | :--- |
| `iframeWindow`, `iframeDocument` | `globalVariables.ts` | `ctx.win`, `ctx.doc`, `ctx.root`, `ctx.container` (file deleted) |
| `activeColorPicker` | `colorPicker.ts` | `ctx.state.activeColorPicker` |
| `iroLoaded` | `colorPicker.ts` | Removed (iro is imported directly) |
| `linkBubbleEl`, `activeTargetLink` | `addLink.ts` | `ctx.state.linkBubble`, `ctx.state.activeLink` |
| `activeDropdown` | `lists.ts` | `ctx.state.activeListDropdown` |
| `copiedMarks`, `isPainterActive` | `setupFormatPainter.ts` | `ctx.state.formatPainter` |
| `lastSearchTerm`, `lastReplaceTerm`, `lastMatchCase`, `lastWholeWord` | `setupSearchReplace.ts` | `ctx.state.search` (see open decision O3) |
| `activeTableGrid` | `tables.ts` | `ctx.state.activeTableGrid` |
| `closeActive` | `selectDropdown.ts` | `ctx.state.closeActiveSelect` |
| `(editor as any).editorConfig` | `header.ts`, `images.ts` | `ctx.config` |
| `iframeWindow.aceEditor` | `editSource.ts` | Local variable of the dialog (one Ace instance per open dialog) |
| `purifier`, `dropEmptyBlocks` | `sanitizer.ts` | **Stay shared**: stateless between calls, synchronous |

### 4.3 DOM structure inside the shadow root

```html
<wolken-rich-text-editor>            <!-- :host { all: initial; display: block; position: relative; contain: layout; } -->
  #shadow-root (open)
    <div class="wolken-root editor-container">   <!-- replaces the frame <body class="editor-container"> -->
      <div class="toolbar">…</div>
      <div class="tiptap-editor rich-text-editor"><div class="ProseMirror" contenteditable>…</div></div>
      <div class="editor-footer">…</div>
      <div class="wolken-overlay-layer"></div>    <!-- dialogs, dropdowns, link bubble, preview, Ace popup -->
    </div>
</wolken-rich-text-editor>
```

- `.wolken-root` keeps the class `editor-container`, so existing selectors in `style.scss` (`.editor-container.fullscreen-mode`, `.editor-container.editor-readonly`) keep working.
- IDs (`bold-btn`, `word-count`, `source-code-btn`, …) stay **unchanged**. IDs are scoped per shadow root, so two editors can both contain `#bold-btn`. `ctx.root.getElementById()` replaces `iframeDocument.getElementById()`.

## 5. Design decisions

### 5.1 Shadow DOM (open) instead of light DOM with prefixed CSS
| Option | Pros | Cons |
| :--- | :--- | :--- |
| **Open Shadow DOM (chosen)** | Real CSS encapsulation in both directions; per-instance ID and query scope (fixes the 59 fixed-ID lookups for free); event scope for outside-click / Escape handlers; Ace and ProseMirror support it | Inherited properties still cross the boundary (handled in 5.2); some browser selection quirks (5.6) |
| Light DOM + prefixed CSS | Simplest selection behavior | Host CSS (`button`, `p`, `table`, resets) leaks into the editor, which breaks A6; IDs must be made unique; every selector rewritten |
| Closed Shadow DOM | Slightly harder for page scripts to reach | Not a security boundary; blocks Playwright, Ace and integrator debugging. Rejected |

### 5.2 CSS isolation equal to the iframe
- `:host { all: initial; display: block; … }` resets every property inherited from the page (font, colour, line height, direction, letter spacing, …), which the iframe blocked implicitly.
- `rem` (6 uses) is replaced with `px` at today's 16 px root size, because `rem` would now follow the host page's `html { font-size }`.
- The editor CSS (`style.css?raw`) and the Ace CSS are applied with **constructable stylesheets** (`shadowRoot.adoptedStyleSheets`), parsed once and shared by all instances. A `<style>` element in the shadow root is the fallback where `adoptedStyleSheets` is unavailable.
- The page-level stylesheet `#wolken-editor-host-styles` (border and focus ring on the element) stays as it is. The loading spinner style moves into the shadow root.
- `cssFiles` stylesheets become `<link>` elements in the shadow root, so they style only that editor. `@font-face` rules inside shadow trees are not applied in Chromium (to be confirmed per engine in Phase 5), so after a stylesheet loads, its `@font-face` rules are copied into one document-level constructable sheet. That needs `crossorigin="anonymous"` on the link and CORS on the stylesheet (Google Fonts sends it). Without CORS, fonts declared there will not load; the integrator then has to load the font stylesheet on the page. See open decision O4.

### 5.3 "Viewport" parity: popups stay inside the editor box
In the iframe, every `position: fixed` dialog, dropdown and overlay was positioned and clipped relative to the editor's frame, and `vw`/`vh` meant the editor's size. Without the iframe, `fixed` would refer to the page viewport and `100vw` to the page width. To stay **identical**:
- `:host` gets `contain: layout`, which makes the host the containing block for `fixed` descendants. Together with today's `overflow: hidden` on the host, dialogs and dropdowns are positioned and clipped inside the editor box exactly as before, and they move with the editor when the page scrolls (as the iframe did).
- All 23 `vw`/`vh` uses become `%` of that containing block (`100vw` → `100%`, `calc(100vh - 40px)` → `calc(100% - 40px)`, `94vw` → `94%`, `top: 5vh` → `top: 5%`).
- `iframeWindow.innerWidth/innerHeight` (8 reads) become `ctx.viewport().width/height`. Rectangles from `getBoundingClientRect()` (now page coordinates) are converted with `ctx.toLocal()` before being used as `fixed` coordinates.
- See open decision O2: allowing dialogs to overflow the editor box would be a later UX change, not part of parity.

### 5.4 Fullscreen
- Native: `host.requestFullscreen()`. `document.fullscreenElement === host` and `:host(:fullscreen)` replace the iframe checks.
- CSS fallback: the same fixed full-viewport style, applied to the host (the host's own containing block is the page viewport, because its ancestors are not contained).
- `postMessage('FULLSCREEN_STATE')`, the frame `message` listener and `__wolkenToggleFullscreen` are removed. The toolbar calls `ctx.toggleFullscreen()` directly, inside the click, which keeps the user activation.
- Escape exit, icon toggle, the `.fullscreen-mode` classes and the "pause auto-height" rule keep their behavior. Auto-height itself is removed (5.5).

### 5.5 Sizing
- The ResizeObserver that copied the frame body's `scrollHeight` onto the iframe is removed. The host grows with its content like any block element.
- `width` / `height` attributes and `editorConfig.width/height` apply to the host (width) and `.tiptap-editor` (height), as today. The attribute handlers stop calling `querySelector('iframe')`.
- The `resize` footer drag handle resizes `.tiptap-editor` as today. Its `mousemove`/`mouseup` listeners move to the host `document`, so a drag continues when the pointer leaves the editor (today it stops at the frame edge; this is a deliberate improvement, listed in 10).

### 5.6 Events, selection and focus
- Listeners that must only see events from this editor (outside click, Escape, `#anchor` link clicks, keydown/keyup of the format painter) move from the frame document to `ctx.root`. Events from inside the shadow tree reach it with their real `target`; events from the page or other editors do not, which matches today's behavior.
- Drag listeners (image resize, table width handle, footer resize, iro, Ace) move to the host `document` (see 5.5).
- `resize` listeners on the frame window become a ResizeObserver on `ctx.container` plus `window` `resize`. Today the frame window fired `resize` when the editor box changed size.
- `scroll` listeners on the frame document (`selectDropdown.ts`) become listeners on `ctx.root` (capture) plus `window` (capture).
- `quickActionsText.ts` stops reading `window.getSelection()` (which returns the shadow host in Chromium and needs `getComposedRanges` in Safari). It positions the bar from `editor.view.coordsAtPos(from/to)`. ProseMirror itself already handles shadow roots (`view.root`, `getComposedRanges`; `prosemirror-view` 1.44.0).
- `iframeDocument.activeElement` (3 places) becomes `ctx.root.activeElement`.

### 5.7 Element creation and lookups
- `iframeDocument.createElement` → `document.createElement`. One realm now, so the `instanceof` problems disappear.
- `iframeDocument.getElementById/querySelector(All)` → `ctx.root.*`.
- `iframeDocument.body.appendChild(dialog)` → `ctx.overlayLayer.appendChild(dialog)`.
- `iframeDocument.body.classList` (`fullscreen-mode`, `editor-readonly`) → `ctx.container.classList`. `iframeDocument.body.style.overflow`/`cursor` → `ctx.container.style`.

### 5.8 Popups and dialogs
- `popup.ts` (`showPopup`/`closePopup`), `showPreview.ts`, `modal.ts`, `selectDropdown.ts`, `lists.ts`, `tables.ts` grid, `colorPicker.ts`, `addLink.ts` bubble and `quickActionsText.ts` bar look up and append through `ctx`. `closePopup` closes only this editor's popup (today `querySelector('.tiptap-popup')` in a shared document would close another editor's popup once the documents are merged).

### 5.9 Bundled libraries
- **Lucide**: `createIcons({ root: ctx.root })`.
- **iro**: imported and used directly. The host-realm mount and drag forwarding in `vendor.ts` (`createIroMount`) are deleted.
- **Ace**: strict-CSP mode, loader lock and `useWorker: false` stay. The Ace stylesheet becomes a shared constructable sheet adopted by each shadow root. The autocompleter popup is given a parent inside the overlay layer (`editor.completer = new Autocomplete(); editor.completer.parentNode = ctx.overlayLayer`), which fixes the bug in 1.3. `iframeWindow.ace` / `iframeWindow.aceEditor` globals are removed.
- `window.lucide/iro/ace` are no longer set on any window (nothing global is exposed).

### 5.10 Initialization and lifecycle
- `coreInit` attaches the shadow root (once per element; reconnection reuses it), adopts the stylesheets, builds the container, creates the context, then the editor, toolbar, menus and footer, and resolves on the next task, as today (`ready` still fires after Tiptap's `create`).
- `disconnectedCallback` → `ctx.destroy()`: removes listeners and observers, closes popups, destroys Ace instances and the Tiptap editor, and clears the shadow root content. Reconnecting creates a fresh context.
- The loader/spinner and fade-in move from the iframe to `.wolken-root` (same 0.3 s opacity transition).

## 6. File-by-file change list

| File | Change |
| :--- | :--- |
| `src/index.ts` | Remove the iframe, `srcdoc`, frame CSP meta, `onload`, auto-height ResizeObserver, iframe fullscreen + `postMessage`. Add shadow root, stylesheet adoption, container/overlay layer, context creation, host-based fullscreen and CSS fallback, `destroy` wiring. Attribute handlers stop querying `iframe`. Public API unchanged. |
| `src/editor/globalVariables.ts` | **Deleted**, replaced by `src/editor/context.ts` (new). |
| `src/editor/context.ts` | **New**: `EditorContext`, `getContext`, `viewport`, `toLocal`, `listen`, `destroy`. |
| `src/editor/vendor.ts` | Remove `installVendorLibraries` window globals and `createIroMount`. Export shared constructable sheets (Ace CSS) and a Lucide helper taking a root. |
| `src/editor/dynamicFunctions.ts` | `loadCSS(href, root)` appends to the shadow root; add `@font-face` hoisting (5.2). |
| `src/editor/header.ts` | Store the context; remove `(editor as any).editorConfig`. |
| `src/editor/toolbar.ts`, `footer.ts`, `initMenu.ts`, `readOnly.ts` | `iframeDocument` → `ctx`; read-only class on `ctx.container`; footer drag listeners via `ctx.listen(document, …)`. |
| `src/editor/shared/modal.ts`, `selectDropdown.ts`, `editorToolBar.ts` | Take `ctx`; append to the overlay layer; `innerWidth/innerHeight` → `ctx.viewport()`; module state → `ctx.state`. |
| `src/editor/extensions/popup.ts` | Overlay and popup in the overlay layer; `vw/vh` → `%`; Escape/outside-click on `ctx.root`; per-instance close. |
| `src/editor/extensions/colorPicker.ts` | `ctx` lookups; `activeColorPicker` → `ctx.state`; direct `iro` import; viewport via `ctx.viewport()`; Lucide via root. |
| `src/editor/extensions/tableAttributes.ts` | Resize cursor on `ctx.container`; drag listeners on `document` via `ctx.listen`. |
| `src/editor/extensions/visualBlocks.ts`, `visualCharacters.ts` | Toggle classes on `ctx` elements. |
| `src/editor/plugin/resizableImageView.ts` | Drag listeners on `document` via `ctx.listen`; remove `iframeWindow`. |
| `src/editor/menu/*.ts` (32 modules) | `iframeDocument.getElementById` → `ctx.root.getElementById`; `createElement` → `document`; appends → overlay layer; module state → `ctx.state`. The largest are `tables.ts`, `addLink.ts`, `lists.ts`, `images.ts`, `quickActionsText.ts`, `setupSearchReplace.ts`, `showPreview.ts`, `fullScreen.ts`, `editSource.ts`. |
| `src/editor/menu/quickActionsText.ts` | Position from `view.coordsAtPos`; `activeElement` via `ctx`. |
| `src/editor/menu/fullScreen.ts` | Direct `ctx.toggleFullscreen()`; remove the `message` listener. |
| `src/editor/menu/editSource.ts` | Ace from the module import; completer parent in the overlay layer; no `iframeWindow.aceEditor`. |
| `src/editor/menu/table-of-content.ts`, `addLink.ts` | `#anchor` click interception on `ctx.root`; `scrollIntoView` target via `ctx.root.getElementById`. |
| `src/editor/menu/showPreview.ts` | Overlay layer; `vw/vh` → `%`; `container.style.overflow`. |
| `src/assets/styles/style.scss` | `:host` rules; `body.fullscreen-mode` → `:host(.fullscreen-mode)`/`.wolken-root.fullscreen-mode`; `vw/vh` → `%`; `rem` → `px`; spinner styles. |
| `src/globalInterface.ts` | No API change; JSDoc mentions of "iframe" updated. |
| `tests/browser/*` | Reach editors through `host.shadowRoot` instead of `iframe.contentDocument`; add the suites in section 8. |
| `tests/editor.test.ts` | Add a shadow-root mounted harness; multi-instance unit tests. |
| `packages/react`, `vue`, `angular` | Source unchanged; JSDoc/README wording ("inside the editor iframe" → "inside the editor"). |
| `examples/angular14-demo/src/styles.css` | Comment update. |

## 7. Security impact and mitigations

| Topic | Today | After | Mitigation |
| :--- | :--- | :--- | :--- |
| Frame CSP (`script-src 'none'`) | Second layer blocking injected script in the editor document | **Lost**: there is no separate document to attach a CSP to | The host page's CSP becomes the only CSP. Integrators must use `script-src` without `'unsafe-inline'` (blocks inline handlers and `javascript:` URLs). Documented as a hard requirement in INTEGRATION_GUIDE and SECURITY_ARCHITECTURE. Sanitizer, paste sanitization and schema checks are unchanged and remain the primary controls. |
| Same-origin script access | The frame was same-origin anyway | Unchanged (no regression) | — |
| `style-src` | `<style>` elements in the frame | Constructable stylesheets for the editor's own CSS (expected not to need `'unsafe-inline'`; **to be verified in Phase 2** under a strict host CSP); content still uses `style` attributes | `'unsafe-inline'` (or `style-src-attr 'unsafe-inline'`) is still needed for content `style` attributes. |
| Content in host document | Isolated document | Same document as the host page | DOM clobbering: content IDs live in the shadow root, so `document.getElementById`/named access on `window` cannot be clobbered. DOMPurify's `SANITIZE_DOM` stays on. |
| Video embeds | Sandboxed provider iframes | Unchanged | Open decision O1. |
| Trusted Types | Not enforceable | Same | Unchanged recommendation. |

The security test suite (`npm test`, the browser canary) must pass unchanged. The "frame CSP" browser checks are replaced by checks under a strict **host** CSP (handler, `javascript:` link, `srcdoc` injection blocked).

## 8. Test strategy

### 8.1 Baseline first (Phase 0)
Before changing code, the parity, visual and multi-instance suites are written and run against the **current iframe build**. Their results become the reference. Known baseline failures (multi-instance conflicts, the Ace autocomplete bug) are recorded as expected failures that must turn green after the migration.

### 8.2 Functional parity suite (browser)
For every toolbar item, dropdown, dialog and floating UI: open, act, verify the document and UI state, close (click, Escape, outside click). Covered at minimum:
formatting marks, headings, font family/size, line height, capitalization, colours (palette, advanced picker, drag, reset), lists and list styles, checklist, alignment, indent, direction, blockquote, code block, horizontal rule, page break, link dialog + bubble (copy/edit/open/unlink, Ctrl+click), anchors, image dialog (URL, file, drop, paste, resize handles, double-click edit), media dialog (YouTube, Vimeo, video file, audio), table grid, table toolbar (all actions), table/cell properties, table width handle, TOC, emoji/symbols, date/time, find & replace, visual blocks/characters, source editor (Ace open, type, autocomplete, save, fallback textarea), preview, fullscreen (native and fallback, Escape), read-only toggle, word count, character limit, quick actions bar, Ask AI with a stub `onAiAsk`, format painter, undo/redo, keyboard shortcuts, `setContent`/`getContent`/`getMarkdown`/`getContentAsText`, every `on*` callback, `ready`/`error` events, `initRichTextEditor`, attribute changes at runtime (`disabled`, `height`, `width`).

### 8.3 Visual parity
Screenshots at fixed sizes (editor 800×300 and 400×250) of: idle, each dropdown open, each dialog, table toolbar, link bubble, quick actions bar, preview, fullscreen. Compared with the baseline using a small per-pixel tolerance (anti-aliasing). Any intended difference must be listed in section 10.

### 8.4 Multi-instance suite
Pages with 2 and 3 editors (identical configuration; different configuration: toolbar/no toolbar, disabled, Markdown, character limit). For each action in 8.2 performed on editor A, assert that editor B's document, toolbar state, open popups, format painter, search state, colour state and callbacks are unchanged. Plus: both editors open dialogs at once; Escape closes only the focused editor's dialog; fullscreen of A leaves B intact; destroying A leaves B working; an editor added dynamically after others initialized.

### 8.5 CSS isolation suite
A host page with aggressive global CSS (`* { all: revert; box-sizing: content-box }`, `html { font-size: 10px }`, Bootstrap/Tailwind-like `button`, `table`, `p`, `img` rules, `body { line-height: 3; color: red; direction: rtl }`). The editor's computed styles must equal the baseline. Also, a probe element on the host page keeps its styles after editors load.

### 8.6 Browser matrix
Chrome and Edge (installed). Firefox and WebKit through Playwright's browser builds (`npx playwright install firefox webkit`; this needs approval because it downloads browsers) or a device cloud for real Safari. Shadow DOM selection, IME/composition input, drag-and-drop and clipboard need to be checked per engine.

### 8.7 Leak test
Create, use and remove 50 editors. Check listener counts (via a `ctx.listen` counter), detached nodes (Chrome DevTools Protocol heap snapshot) and that no `.tiptap-popup` or overlay survives.

As implemented (`tests/e2e/leak.spec.ts`): 5 warm-up and 40 measured cycles; gate ≤ 20 listeners, ≤ 2 documents, ≤ 3000 nodes of growth. The test starts its own Chrome/Edge and reads the counters over one minimal DevTools connection, because Playwright keeps DevTools handles to every frame it has seen and releases those of removed frames at unpredictable times (0–15 documents of noise per run through a Playwright page, with nothing leaking).

### 8.8 Existing suites
`npm test` (178) and `npm run test:browser` (ported to shadow roots) must pass unchanged in intent.

## 9. Phases

| Phase | Work | Exit gate |
| :--- | :--- | :--- |
| 0. Baseline | Write the parity, visual, multi-instance, CSS-isolation and leak suites against the iframe build. Record results and expected failures. Add the Ace autocomplete test. | Suites run green on the baseline except the recorded expected failures |
| 1. Context refactor (still in the iframe) | Introduce `EditorContext`; route all 393 references through `ctx`; move module state into `ctx.state`; `ctx.listen`/`destroy`. The iframe stays, so this step can be verified alone. | Parity + visual suites unchanged; multi-instance suite green **inside iframes** |
| 2. Shadow root mount | Replace the iframe with the shadow root and container; stylesheet adoption; `:host` reset; `rem` → `px`; spinner/fade-in. | Editor renders; CSS isolation suite green |
| 3. Viewport and overlays | `contain: layout`; `vw/vh` → `%`; `ctx.viewport()`/`toLocal()`; overlay layer for all popups. | Visual suite green for all dialogs, dropdowns and bubbles |
| 4. Events, selection, fullscreen, sizing | Listener moves (5.6); quick actions via `coordsAtPos`; host fullscreen; remove auto-height and `postMessage`. | Parity suite green in Chrome/Edge |
| 5. Libraries, cssFiles, video | Ace in the shadow root (CSS, completer parent); iro direct; Lucide root; `cssFiles` + `@font-face` hoisting; click-to-play video card (§14). | Source editor, autocomplete, colour picker, `cssFiles` and video card tests green |
| 6. Hardening and cross-browser | Security suites under a strict host CSP; Firefox/WebKit (Playwright builds, O7); leak test; performance check (initialization time, typing latency with 3 editors). | All acceptance criteria A1–A9 |
| 7. Docs and release | Update every document in section 11; changelog; version bump to 3.0.0 (also in the wrapper packages' peer ranges). | Doc link check; review |

Each phase lands as its own reviewed change with the full test run. If a phase cannot pass its gate, it is reverted without affecting the previous phases. Phase 1 alone already fixes multi-instance conflicts inside the current iframe build.

## 10. Behavior differences (intended; approval status in §13)

| # | Difference | Reason |
| :--- | :--- | :--- |
| B1 | Drags (image resize, table width, footer resize, colour picker) continue when the pointer leaves the editor | Today they stop at the frame edge (bug-like behavior) |
| B2 | Integrators can no longer reach editor internals through `element.querySelector('iframe').contentDocument`; use `element.shadowRoot` | Internal DOM moved |
| B3 | Page-level CSS can no longer target editor internals (no `::part()` hooks, O6) | Encapsulation |
| B4 | No frame CSP; the host CSP must forbid inline script | Section 7 |
| B5 | Ace autocomplete popup appears inside the editor (fixes the current bug) | 1.3 |
| B6 | A focus ring (blue border and glow) shows around the element while focus is inside the editor | The page stylesheet always declared it (`:focus-within`), but it never matched for focus inside an iframe. **Approved (turned on) in Phase 2** |
| B7 | Firefox: clicking a link shows the quick-actions bar together with the link bubble, as Chrome, Edge and Safari already did | The old Firefox behavior came from selection timing inside the frame |
| B8 | Firefox: link underline colour inside a selection is the unvisited colour | The old frame reported never-visited links as `:visited` in Firefox |

Everything else must be identical (A2/A3).

## 11. Documentation to update during the migration

`ARCHITECTURE.md` (replace sections 2.2, 2.3, 3, 5 with the shadow DOM design; section 6 then becomes the current architecture), `FEATURES.md` (1.1 encapsulation, fullscreen), `EXTENSIONS_AND_FEATURES.md`, `TOOLBAR_AND_MENU_SYSTEM.md` (fullscreen engine, overlay layer), `API_REFERENCE.md` (`css-files` wording, `shadowRoot` access, behavior differences), `INTEGRATION_GUIDE.md` (CSP requirement B4, editor closed to page CSS (O6), web fonts must be loaded on the page (O4), Next.js SSR unchanged), `SECURITY_ARCHITECTURE.md` (trust boundaries, CSP), `SECURITY_DECISIONS.md` (D1 resolved, D4 updated), `SECURITY_AND_SANITIZATION.md` §5, `CODE_AUDIT_AND_RECOMMENDATIONS.md` (singleton issue resolved), `DEVELOPMENT_AND_CONTRIBUTING.md` (context pattern rule: no module-level state, no `document` queries), wrapper READMEs, `README.md`, `INDEX.md`, `CHANGELOG.md`.

## 12. Risks

| Risk | Likelihood | Mitigation |
| :--- | :--- | :--- |
| Selection/caret bugs in Safari or Firefox inside shadow roots | Medium | ProseMirror's shadow root support; WebKit/Firefox runs in Phase 6; quick actions no longer read the native selection |
| Visual drift from inherited properties, `rem`, UA styles | Medium | `:host { all: initial }`, `rem` → `px`, visual suite |
| `@font-face` from `cssFiles` not applied | Medium | Hoisting with CORS; documented fallback (O4) |
| Missed `iframeDocument` reference or module state | Low after Phase 1 | `globalVariables.ts` deleted, so the build fails on any leftover; lint rule banning module-level `let` in `src/editor/menu` |
| Popups positioned wrongly after the switch to page coordinates | Medium | Single `toLocal()` helper; visual suite for every popup |
| Third-party code that inserts into `document.body` (Ace tooltips/popups) | Medium | Explicit parents in the overlay layer; tests that type in Ace |
| Loss of the frame CSP | Certain | Section 7; host CSP requirement |
| Integrators depending on the iframe internals | Low–Medium | B2/B3 in the changelog; major version (O5) |

## 13. Decisions

| # | Question | Decision |
| :--- | :--- | :--- |
| O1 | YouTube/Vimeo embeds: keep the sandboxed iframes, use a click-to-play thumbnail, or a link card? | **Click-to-play thumbnail.** The player iframe is created only when the user clicks. Design in §14. |
| O2 | Dialogs and dropdowns confined to the editor box, or allowed to overflow the page? | **Exact parity**: confined to the editor box (§5.3). |
| O3 | Find & replace search terms shared across editors, or per editor? | **Per editor** (`ctx.state.search`). |
| O4 | `@font-face` from `cssFiles` without CORS | **Document "load web-font stylesheets on the page".** Hoisting is still done when CORS allows it. No new option. |
| O5 | 3.0.0 or 2.x minor? | **3.0.0** (internal DOM, CSP requirement and video rendering change). |
| O6 | `::part()` hooks or fully closed? | **Fully closed.** No `::part()` names. Page CSS styles only the host element box (`#wolken-editor-host-styles`). |
| O7 | Firefox/Safari testing | **Download Playwright's Firefox and WebKit builds.** No device cloud offers free use for a private commercial project (BrowserStack, Sauce Labs and LambdaTest offer time-limited trials or open-source plans only). Note that Playwright's WebKit is close to Safari but not Safari itself. Real Safari on macOS/iOS stays **NOT VERIFIED** unless a Mac or a paid cloud becomes available. |

### Behavior differences: approval status

| # | Status |
| :--- | :--- |
| B1 Drags continue outside the editor | **Approved** |
| B2 Internals via `element.shadowRoot` instead of the iframe | **Approved** |
| B3 Page CSS cannot style editor internals | Follows from O6 (fully closed) |
| B4 Host CSP must forbid inline script (frame CSP gone) | **Approved** |
| B5 Ace autocomplete popup inside the editor | Bug fix |
| B6 Video embeds render as a click-to-play thumbnail; the player loads on click | Follows from O1 |

## 14. Click-to-play video embeds (decision O1)

| Aspect | Design |
| :--- | :--- |
| Editor view (`Video` / `IframeNode` node views) | A card with the thumbnail, a play button and the provider name, keeping today's size, aspect ratio (16:9), resize handles and selection outline. No iframe exists until the user clicks play. |
| Play | Click, or Enter/Space on the focused play button, replaces the card with today's sandboxed player iframe (`youtube-nocookie.com/embed/<id>?autoplay=1` / `player.vimeo.com/video/<id>?autoplay=1`). The node and its attributes do not change, so this does not touch undo history and does not emit `onUpdate`. Works in read-only mode. |
| Preview dialog | Same card and play behavior. |
| Thumbnail source | YouTube: `https://i.ytimg.com/vi/<id>/hqdefault.jpg` (only the image is requested from Google until play is clicked). Vimeo publishes no static thumbnail URL without an API call, so Vimeo shows a neutral placeholder with the Vimeo label. See open point P1. |
| Stored HTML (`getContent()`) | **Unchanged**: the same sanitized `<span data-video-embed><iframe …></span>` markup as today, so stored documents and other renderers stay compatible, and existing content loads without migration. See open point P2. |
| Direct video files (`.mp4`, …) | Unchanged: `<video controls preload="metadata">`, no iframe involved. |
| Security | The sanitizer, `parseVideoUrl` allow-list and constant `sandbox` are unchanged. The thumbnail URL is built from the validated video ID only. The host CSP needs `img-src https://i.ytimg.com` (already covered by `https:` in the recommended policy) and `frame-src https://www.youtube-nocookie.com https://player.vimeo.com`. |
| Privacy gain | Opening a document no longer loads the full player (about 13 requests to Google/YouTube hosts per embed in the current browser tests); only the thumbnail image loads until the user clicks play. |
| Tests | No `iframe` in the shadow root before play (A1); one sandboxed player after play; keyboard activation; resize and selection on the card; multi-instance (playing in editor A does not affect B); `getContent()` output byte-identical to the baseline. |

### Decided points for §14

| # | Question | Proposal |
| :--- | :--- | :--- |
| P1 | YouTube thumbnails come from `i.ytimg.com` (one image request to Google per embed when viewed). Accept that, or show the same neutral placeholder as Vimeo so nothing is requested before play? | **Decided: use the YouTube thumbnail** |
| P2 | Keep the stored HTML as the player iframe (compatible), or store the thumbnail card markup instead (other renderers would then show a card, not a player)? | **Decided: keep the stored HTML unchanged** |

## 15. Phase 0 result: baseline recorded (iframe build, `b0bf160`)

Status: **done**. No editor code was changed in Phase 0.

### 15.1 Harness

| Item | Value |
| :--- | :--- |
| Runner | `@playwright/test` 1.65.1 (`playwright.config.ts`), `npm run test:e2e`; record references with `npm run test:e2e:baseline` |
| Browsers | Chrome 158.0.8127.88, Edge 158.0.4370.45 (installed); Firefox 159.0 and WebKit 27.2 (Playwright builds, decision O7). Real Safari: NOT VERIFIED |
| Server | `tests/e2e/server.mjs` serves `dist/` and `tests/e2e/pages/` with the strict host CSP (no `unsafe-eval`, no inline script) |
| Pages | `single.html` (one editor), `multi.html` (a, b identical; c with character limit), `hostile.html` (aggressive global CSS + probe elements) |
| Build-agnostic access | `tests/e2e/helpers.ts`: every spec reaches the editor through `editor(page, id)`. In the iframe build that is the frame document; in the Shadow DOM build it is `host.shadowRoot` (Playwright locators pierce open shadow roots). **Specs must not change during the migration**, only `helpers.ts` if needed. |
| References | `tests/e2e/__snapshots__/<browser>/…`: 80 screenshots and 20 golden text files (100 files, 2.6 MB), committed |
| Run note | Long runs: `npm run test:e2e` (results in `test-results/e2e-results.json`; Playwright clears `test-results/` on every run). On a loaded machine, run one browser at a time (`npm run test:e2e -- --project=webkit`) |

### 15.2 Suites and baseline results (per browser)

| Suite | Tests | Chrome | Edge | Firefox | WebKit |
| :--- | ---: | :--- | :--- | :--- | :--- |
| `parity.spec.ts`: every toolbar item, dropdown, dialog, floating UI, keyboard, footer, API, callbacks | 72 | 71 pass, 1 known | 71 pass, 1 known | 71 pass, 1 known | 71 pass, 1 known |
| `multi.spec.ts`: 3 editors, every action isolated | 23 | 7 pass, 16 known | 7 pass, 16 known | 8 pass, 15 known | 8 pass, 15 known |
| `css-isolation.spec.ts`: hostile host CSS, probes | 2 | pass | pass | pass | pass |
| `visual.spec.ts`: 20 UI states (references) | 20 | pass | pass | pass | pass |
| `contract.spec.ts`: golden `getContent`/`getMarkdown`/`getContentAsText`, API surface, typings | 3 | pass | pass | pass | pass |
| `leak.spec.ts`: 40 create/use/remove cycles | 1 | known | known | n/a (CDP) | n/a (CDP) |
| `smoke.spec.ts` | 1 | pass | pass | pass | pass |

"Known" = recorded baseline failure that the migration must turn into a pass. The full matrix was run twice: identical results in Chrome, Edge and Firefox; in the second run WebKit had 8 page-load timeouts while the machine was also busy with other browser launches, and a WebKit-only rerun passed twice (66 + 3 known). On a loaded machine, run the matrix per browser (`-Project webkit`). Stability: the visual suite was run 3 times and the table-grid state 4 times without differences after two fixes (Ace cursor/marker layers masked; a fixed hovered grid cell).

### 15.3 Known baseline failures (must pass after the migration)

| Area | Failure | Fixed by |
| :--- | :--- | :--- |
| Ace live autocomplete | Popup appended to the host page `<body>`, unstyled (the only remaining known failure in `parity.spec.ts`) | **Fixed in Phase 1 (§16)**; Phase 5 keeps the completer parent in the overlay layer |
| Multi-instance (16 tests in Chromium, 15 in Firefox/WebKit) | Dialogs, dropdowns, table grid, find & replace, emoji, preview, fullscreen, read-only locking, word count and quick actions of one editor act on the editor that initialized **last**; the format painter is shared between editors. Which editor is "last" differs per browser (order-dependent). **All pass after Phase 1 (§16)**; the allowance list was removed | Phase 1 (§4.1, §4.2) |
| Leak | Every create/remove cycle keeps the whole editor document alive: over 40 cycles +40 documents, +80 listeners, +30,080 DOM nodes (Chrome) | **Fixed in Phase 1 (§16)**: 0 growth |

### 15.4 Pre-existing bugs found while writing the baseline (not caused by the iframe)

| # | Bug | Evidence | Proposal |
| :--- | :--- | :--- | :--- |
| E1 | **Fixed.** **Blockquote button does nothing** (and the quick-actions "Quote" style throws `toggleBlockquote is not a function`). `AlignedBlockquote` replaces StarterKit's blockquote but defines no commands. | `parity.spec.ts` "blockquote button wraps and unwraps" (expected failure) | Extend Tiptap's `Blockquote` with the alignment attributes instead of `Node.create` |
| E2 | **Fixed.** **After inserting a page break, `getContent()`/`getHTML()` throw** "Content hole not allowed in a leaf node spec": `PageBreak` is an atom node but `renderHTML` returns a content hole (`0`). Saving a document with a page break fails. | `parity.spec.ts` "page break inserts and exports" (expected failure) | Remove the content hole from `renderHTML` |
| E3 | **Fixed** (approved). Colour and font family are written **twice** as nested spans (`<span style="color:…"><span style="color:…">red</span></span>`); font size adds an empty inner `<span>`. Cause: duplicate extensions (`TextColor` + `TextStyleKit` colour, custom `FontFamily`/`FontSize` + `TextStyleKit`), also behind the console warning "Duplicate extension names". | `contract.spec.ts` golden `content.html` | Remove the duplicates. **Changes stored HTML** (cleaner output; old content still loads), so it needs approval |
| E4 | **Fixed** (approved). `getMarkdown()` writes headings as raw HTML, because the table-of-contents ids make them fail the Markdown round trip. | golden `content.md` | Exclude TOC ids from the round-trip check. Changes Markdown output; needs approval |
| E5 | **Fixed** (approved). Format painter used a blocking `window.alert()` when nothing is selected. | code review | Non-blocking hint below the button (`shared/toolbarHint.ts`) |

All six were fixed in one step before Phase 1 (user decision): StarterKit's duplicate `heading`, `paragraph` and `link` are disabled; `AlignedHeading`/`AlignedParagraph`/`AlignedBlockquote` extend Tiptap's nodes with the previous effective behavior; the custom `fontFamily`/`fontSize`/`textColor` marks were removed (TextStyleKit is the single source; `setTextColor` kept as an alias); the custom text-direction extension is `paragraphDirection`; Tiptap now reports no duplicate extension names. Re-recorded references: only `contract.spec.ts` `content.html` (duplicate spans collapse into one, verified line by line) and `content.md` (headings/blockquotes as Markdown, single spans), in all four browsers. Text output, API surface, type declarations and all 80 screenshots are unchanged. Unit tests for every fix: `tests/editor.test.ts` "fixes for bugs found in the Phase 0 baseline". Note: Tiptap's Blockquote shortcut Mod-Shift-B is taken by Bold's `Mod-B` binding, so the blockquote is reached through the button, the quick-actions style menu and the `> ` input rule.

### 15.5 Next step

Phase 1 (per-instance `EditorContext` inside the current iframe build). Exit gate: parity, visual, contract and CSS suites unchanged; all 16 multi-instance tests pass; leak growth reduced. E1–E6 are fixed; Phase 1 can start. **Done: §16.**

## 16. Phase 1 result: per-instance `EditorContext` (iframe kept)

Status: **done**. The iframe is unchanged; only how modules find their editor changed. No public API, attribute, event, stored HTML/Markdown or type declaration changed.

### 16.1 What changed

| Item | Change |
| :--- | :--- |
| `src/editor/context.ts` (new) | `EditorContext` per element: `host`, `win`, `doc`, `root`, `container`, `overlayLayer`, `styleRoot`, `config`, `editor`, `state`; `listen()` (returns a remover), `onDestroy()`, `destroy()`. `createContext`, `bindEditor`, `getContext(editor)`, `contextOf(node)`. See [Architecture §5.1](./ARCHITECTURE.md#51-per-instance-editor-context-srceditorcontextts-resolved) |
| `src/editor/globalVariables.ts` | Deleted. 0 references to `iframeDocument`/`iframeWindow` remain. The `Window` declarations for the bundled libraries moved to `src/editor/vendor.ts` |
| Module-level state (§4.2) | Moved into `ctx.state`: colour picker, link bubble and active link, list-style dropdown, format painter, find & replace terms (per editor, decision O3), table grid, open select dropdown, Ace editor |
| Listeners outside the editor DOM | Registered with `ctx.listen()` and removed by `ctx.destroy()`; the height `ResizeObserver` and the fullscreen hook are cleaned up through `onDestroy` |
| Lifecycle | `createEditor(el, config, ctx)` binds the context in the `wolkenContextBinding` extension's `onBeforeCreate`. The element's `destroy()` destroys the Tiptap editor, then the context |
| Markdown parser | `Markdown.configure({ marked: new Marked() })`: one parser per editor. `@tiptap/markdown` otherwise calls `marked.use()` on the page-wide instance for every editor, which was the main leak (§16.3). `marked` 17.0.6 is now a pinned direct dependency (same version as before) |
| Ace autocomplete | `Autocomplete.for(aceEditor).parentNode = ctx.overlayLayer` in `editSource.ts`: the popup opens inside the editor, styled |
| Editor frame | Dropped the redundant `allowfullscreen` attribute (`allow="fullscreen"` grants it); Chrome logged a warning per editor for the pair |
| Tests | Multi-instance allowance list (`baseline-known.ts`) removed: `multi.spec.ts` is strict. `leak.spec.ts` gates (§8.7). Unit tests use `createContext` (`tests/editor.test.ts`, context tests added) |

Still in the host realm on purpose (moved in later phases): `document.createElement` in `video.ts`, `table-of-content.ts`, `resizableImageView.ts`, `vendor.ts`; `quickActionsText.ts` reads `win.getSelection()` (Phase 4, `coordsAtPos`).

### 16.2 Results (Chrome 158, Edge 158, Firefox 159, WebKit 27.2)

| Suite | Chrome | Edge | Firefox | WebKit |
| :--- | :--- | :--- | :--- | :--- |
| `parity.spec.ts` (72) | 72 pass | 72 pass | 72 pass | 72 pass |
| `multi.spec.ts` (23) | 23 pass | 23 pass | 23 pass | 23 pass |
| `css-isolation.spec.ts` (2), `visual.spec.ts` (20), `contract.spec.ts` (3), `smoke.spec.ts` (1) | pass, references unchanged | pass, references unchanged | pass, references unchanged | pass, references unchanged |
| `leak.spec.ts` (1) | pass, 0 growth | pass, 0 growth | n/a (CDP) | n/a (CDP) |
| Total | 122 pass | 122 pass | 121 pass, 1 skipped | 121 pass, 1 skipped |

Also: `npm test` 188/188, `npm run test:browser` 152/152 (Chrome, Edge), `npm audit` 0 vulnerabilities, `npm run build` clean. No known failures remain in any suite.

### 16.3 Leak analysis

Before Phase 1, every removed editor stayed in memory. Two causes, found with heap-snapshot retainer paths:

1. **Main cause:** `@tiptap/markdown` registers its tokenizers with `marked.use()` on the page-wide `marked` instance, once per editor. The tokenizers reference the editor's extension list, which references the editor, its DOM and its frame document. Without a fix: +40 documents, +40 listeners, +23,640 nodes over 40 cycles. Fix: one `Marked` instance per editor.
2. Listeners on documents outside the editor (host `document` `fullscreenchange`, frame-level handlers) were never removed. Fix: `ctx.listen()` / `ctx.destroy()`.

Remaining by design: `prosemirror-history` caches the plugin list of the last state it handled in module scope (one entry). It can hold one removed editor until any other editor handles a transaction; it does not grow.

Measured after the fix (40 cycles, own browser without Playwright attached, 3 runs per browser): 0 documents, 0 nodes, 0 listeners of growth in Chrome and Edge. The same measurement with the `marked` fix reverted shows +40 documents, so it detects this leak.

### 16.4 Next step

Phase 2 (shadow root mount, §9): replace the iframe with the shadow root and container; stylesheet adoption; `:host` reset; `rem` → `px`. Exit gate: editor renders; CSS isolation suite green; all Phase 1 results unchanged.

**Done: §17.**

## 17. Phase 2 result: Shadow DOM mount (iframe removed)

Status: **done** (2026-12-01). The editor no longer creates an iframe. The work of Phase 3 (viewport and overlays) and most of Phase 4 (events, selection, fullscreen, sizing) had to land together with the mount, because the parity suite cannot pass without them. Public API, attributes, events, stored HTML/Markdown and type declarations are unchanged.

### 17.1 What changed

| Item | Change |
| :--- | :--- |
| Mount (`src/index.ts`) | `attachShadow({ mode: 'open' })` (reused on reconnect); `.wolken-root` (former frame `<html>`/viewport) > `.editor-container` (former frame `<body>`). Removed: iframe, `srcdoc`, `EDITOR_FRAME_CSP`, `onload`, auto-height `ResizeObserver`, `postMessage`, `__wolkenToggleFullscreen`, the spinner `<style>` in the page `<head>` |
| Styles | Editor CSS and Ace CSS as shared constructable stylesheets (`adoptedStyleSheets`; `<style>` fallback). `cssFiles` as `<link>` in the shadow root (`loadCSS(href, shadowRoot)`) |
| CSS isolation (§5.2) | `.wolken-root { all: initial; direction: ltr; unicode-bidi: normal }` (`all` does not cover `direction`); `rem` → `px` |
| Viewport (§5.3) | `.wolken-root { contain: layout; position: relative }` is the containing block of fixed/absolute UI. `vw`/`vh` in `style.scss` → `calc(N * var(--wolken-vw/vh))` (set from a `ResizeObserver`); plain `%` would have resolved against shrink-to-fit popups (e.g. modal cards 32 px narrower). Inline overlay sizes on fixed elements → `%`. `ctx.viewport()` / `ctx.toLocal()` replace `innerWidth`/`innerHeight` and frame coordinates (colour palette, list-style dropdown, table grid, styled select, toolbar hint) |
| Fullscreen (§5.4) | `element.requestFullscreen()` / CSS fallback on the element; `ctx.toggleFullscreen()` called directly; state via `ctx.state.fullscreenUi`; `.wolken-root.wolken-fullscreen` fills the element (overrides the `width` option); `wolken-rich-text-editor:fullscreen` has no border |
| Focus (§5.6) | `.wolken-root` `tabindex="-1"`: a click on non-focusable UI (and on buttons in Safari) focuses the editor like the frame did, so Escape reaches it |
| Selection (§5.6) | Quick actions: rectangle from the DOM range of `view.domAtPos(from/to)`; collapsed check with `Selection.getComposedRanges({ shadowRoots })` (Chrome, Edge, Firefox, Safari; Safari's `ShadowRoot.getSelection()` is retargeted) |
| Libraries (§5.9) | `vendor.ts` exports `ace`, `iro`, `renderIcons(root)`, `ACE_CSS`; `installVendorLibraries` and `createIroMount` deleted; nothing is installed on any window |
| Loader | Stops taking pointer events when the editor is revealed (it swallowed clicks during the 0.3 s fade: 2 of 160 quick-actions runs failed) |
| `.editor-container` | `resize: none` (as the frame `<body>`, its `resize: vertical` never applied; as a `div` it showed a grip) |
| Table width drag | Cursor set on `.editor-container`, not the page `<body>` |
| Size options | `width` → `.wolken-root`, `height` → `.tiptap-editor` (also on attribute/property changes) |
| Tests | `helpers.ts` `dialog()` fixed for shadow mode (its `has:` locator carried the host prefix); specs unchanged. `tests/browser/*` ported to `shadowRoot`; frame-CSP checks replaced by host-CSP checks (§7) |

### 17.2 Results (Chrome 158, Edge 158, Firefox 159, WebKit 27.2)

| Suite | Chrome | Edge | Firefox | WebKit |
| :--- | :--- | :--- | :--- | :--- |
| `parity.spec.ts` (72) | 72 pass | 72 pass | 72 pass | 72 pass |
| `multi.spec.ts` (23) | 23 pass | 23 pass | 23 pass | 23 pass |
| `css-isolation.spec.ts` (2) | pass | pass | pass | pass |
| `visual.spec.ts` (20) | pass | pass | pass | pass |
| `contract.spec.ts` (3), `smoke.spec.ts` (1) | pass, golden output unchanged | pass | pass | pass |
| `leak.spec.ts` (1) | pass | pass | n/a (CDP) | n/a (CDP) |
| Total | 122 pass | 122 pass | 121 pass, 1 skipped | 121 pass, 1 skipped |

Also: quick-actions tests 160/160 (same as the iframe build, `cd48930`), `npm test` 188/188, `npm run test:browser` 152/152 (Chrome, Edge; host CSP blocks injected handler, `javascript:` and `srcdoc` script in the shadow root), `npm run build` clean.

### 17.3 Screenshot references

Before re-recording, every screenshot matched the iframe-build references within the tolerance, except the host border (B6). The references were re-recorded once B6 was approved. Compared pixel by pixel with the iframe-build references: 68 of 80 differ in the outer border (focus ring); inside the border no pixel differs by more than 16 colour levels, except B7 (Firefox link bubble) and anti-aliasing of at most 20 pixels in 10 Firefox/WebKit images.

### 17.4 Remaining

- ~~Phase 4: floating UI listens to the page window's `resize` only~~ **Done (Phase 4 completed):** `.wolken-root` fires a non-bubbling `resize` event whenever the editor box changes size (the same `ResizeObserver` that keeps `--wolken-vw/vh` current; not for the initial size), exactly when the frame window fired `resize`. The quick-actions bar, the floating table toolbar and styled selects listen to it (`ctx.listen(ctx.viewportElement, 'resize', …)`). New parity test: an open toolbar dropdown closes when the editor box changes size (4 browsers).
- ~~Phase 5~~ **Done (Phase 5 completed):**
  - Click-to-play cards (§14) for `Video` and the legacy `iframe` node (300 × 150 card, its former size) in the editor, and in the preview (`toClickToPlay`). YouTube thumbnail `i.ytimg.com/vi/<id>/hqdefault.jpg` from the validated ID; Vimeo placeholder. Play (click, Enter/Space; the node view's `stopEvent` keeps those keys from ProseMirror) swaps in the sandboxed player with `autoplay=1`; no transaction, no `onUpdate`. The icon is a CSS triangle, so the editor DOM still contains no SVG. Stored HTML byte-identical (contract golden files unchanged).
  - `@font-face` hoisting (§5.2, O4) from readable (same-origin) `cssFiles` sheets into one page-level constructable sheet per document; cross-origin font stylesheets: load them on the page (no `crossorigin` is added, which would break sheets without CORS).
  - Tests: parity (YouTube card/thumbnail/play/sandbox/no edit, keyboard, Vimeo, preview, font hoisting), multi (play in A leaves B), unit (card, play, no update), browser suite (no player before play, player after play; 160 checks).
- ~~Phase 6~~ **Done (Phase 6 completed):**
  - `tests/e2e/security.spec.ts` (4 browsers): markup that a sanitizer bypass could produce (inline handler, `javascript:` frame and link, `srcdoc` script) written straight into the editor DOM does not run under the strict host CSP, and the browser reports `script-src` violations; payloads through `setContent` and clicks do not run and leave no handler/`javascript:`/`srcdoc`/SVG in the output or the editor DOM. Before this, the host-CSP layer was only verified in Chrome/Edge (`npm run test:browser`).
  - Leak test and the multi-instance suite run on the Shadow DOM build in every matrix run (0 growth; 24/24).
  - Performance (`npm run test:e2e:perf`, one worker; median of 3 runs, this machine), iframe build `cd48930` vs Shadow DOM build:

    | Measure | Chrome | Edge | Firefox | WebKit |
    | :--- | :--- | :--- | :--- | :--- |
    | Initialization, create → ready (median of 10) | 46 → 45 ms | 109 → 31 ms | 113 → 34 ms | 48 → 77 ms |
    | Typing, 3 editors: per character (wall) | 5.2 → 5.0 ms | 6.0 → 5.1 ms | 7.1 → 7.2 ms | 6.1 → 6.2 ms |
    | Typing, 3 editors: key → next frame, median / p95 | 12 / 41 → 17 / 58 ms | 14 / 36 → 26 / 69 ms | 7 / 15 → 7 / 15 ms | 24 / 41 → 24 / 32 ms |
    | Typing, 1 editor (Chrome, 4 runs): median / p95 | 10–16 / 29–49 → 12–17 / 36–62 ms | | | |

    Initialization is faster except in WebKit (+29 ms, still under 0.1 s). Typing throughput is unchanged; the key-to-frame latency is unchanged in Firefox and WebKit and somewhat higher in Chromium with three editors (with one editor the ranges overlap). All editors now share one document, so each one sees every `selectionchange`; medians stay around one frame (16.7 ms at 60 Hz). Gates: init median < 1.5 s, p95 < 100 ms. Follow-up (not blocking): profile `selectionchange` handling with many editors on one page.
- ~~Phase 7~~ **Done (Phase 7 completed):** docs updated per section 11; version 3.0.0 in `package.json`/`package-lock.json` and the wrapper packages (peer `wolken-rich-text-editor >=3.0.0`); CHANGELOG `[3.0.0]` with upgrade steps; doc link check clean. Publishing to npm and tagging are left to the maintainers.
