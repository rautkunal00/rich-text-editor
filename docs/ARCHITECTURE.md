# Architecture & System Design

This document details the architectural blueprint and internal design of the **Wolken Rich Text Editor** (`wolken-rich-text-editor`), a production-grade WYSIWYG rich text editor built on **Tiptap v3** and wrapped in a **Custom Web Component** that renders each editor into its own open **Shadow DOM**.

> [!NOTE]
> Until Phase 2 of the [iframe removal](./IFRAME_REMOVAL_PLAN.md#17-phase-2-result-shadow-dom-mount-iframe-removed) the editor ran inside a same-origin `srcdoc` iframe. That iframe, its frame CSP, the auto-height observer and the `postMessage` fullscreen channel are gone. Section 6 lists what changed.

---

## 1. High-Level Architecture

The editor uses a layered architecture: style isolation per editor (Shadow DOM), one shared script realm (the host page), and a Web Component plus programmatic API.

```mermaid
flowchart TD
    subgraph HostApp["Host Application (React / Angular / Vue / Plain JS), host CSP"]
        HTMLTag["<wolken-rich-text-editor> Custom Element"]
        LegacyInit["initRichTextEditor() Helper"]
    end

    subgraph WebComponentLayer["Web Component Layer (src/index.ts)"]
        WC["WolkenRichTextEditor Class"]
        AttrSync["Attribute Observer & Property Sync"]
        APIBuffer["Promise-buffered API Proxy"]
    end

    subgraph Shadow["Open ShadowRoot (one per editor)"]
        Sheets["adoptedStyleSheets: editor CSS + Ace CSS (shared, parsed once) + cssFiles links"]
        subgraph Root[".wolken-root (all: initial, contain: layout): the editor viewport"]
            subgraph EditorCore[".editor-container: Tiptap v3 Core (src/editor/)"]
                TiptapInst["Tiptap Editor Instance"]
                PMSchema["ProseMirror Schema & Document Model"]
                ExtRegistry["Extension Registry (20+ Custom Extensions)"]
                NodeViews["Custom NodeViews (ResizableImage)"]
                ToolbarDOM["Toolbar & Dynamic Menu System"]
                FooterDOM["Footer (Word Count, Resize Drag Handle)"]
                Overlays["Dialogs, dropdowns, bubbles, preview, Ace popup"]
            end
        end
    end
    Ctx["EditorContext per editor (src/editor/context.ts)"]
    Shared["Shared, stateless: sanitizer, URL/CSS policies, bundled Lucide / iro / Ace (src/editor/vendor.ts)"]

    HostApp -->|Declarative / Attributes| HTMLTag
    HostApp -->|Programmatic Mount| LegacyInit
    HTMLTag --> WC
    LegacyInit --> WC
    WC --> AttrSync
    WC --> APIBuffer
    WC -->|attachShadow + coreInit| Shadow
    EditorCore --> Ctx
    EditorCore --> Shared
    EditorCore -->|ready / error CustomEvents, callbacks| HostApp
```

---

## 2. Core Architectural Pillars

### 2.1 Web Component Encapsulation (`WolkenRichTextEditor`)
The editor registers a custom element:
```typescript
customElements.define('wolken-rich-text-editor', WolkenRichTextEditor);
```
- **Custom Element Registry**: Implements standard Custom Elements v1 lifecycle hooks (`connectedCallback`, `attributeChangedCallback`, `disconnectedCallback`).
- **Observed Attributes**:
  - `disabled`: Toggles editor between read-only and editable mode.
  - `show-toolbar`: Toggles toolbar visibility.
  - `height`: Height of the editing area (default: `250px`).
  - `width`: Width of the editor viewport inside the element (default: `100%`).
  - `css-files`: Stylesheets loaded into this editor's shadow root.
  - `resize`: Toggles vertical manual drag-to-resize handle in footer.
  - `display-word-count`: Toggles live word and character counters in the footer.
  - `character-limit`: Maximum character limit with paste trimming and editing preservation.
  - `format`: Content format mode (`html` or `markdown`).
  - `quick-actions`: Toggles floating Quick Actions toolbar on text selection.
  - `show-menu`: Legacy configuration.
- **Asynchronous API Buffering**:
  All methods (`setContent`, `getContent`, `enable`, `disable`, `onUpdate`, etc.) are accessible on the DOM node immediately upon instantiation. If invoked before the Tiptap core finishes loading, the calls await internal `_initPromise` resolution transparently without throwing `undefined` errors.

---

### 2.2 Shadow DOM Encapsulation
Host applications often have opinionated global CSS (Tailwind, Bootstrap, Material Design, resets, `html { font-size: 62.5% }`) that would distort editor elements, headings, lists and tables. Each editor is isolated as follows (see `coreInit` in `src/index.ts`):

```html
<wolken-rich-text-editor>                 <!-- the element; page-level border/focus-ring stylesheet -->
  #shadow-root (open)
    <div class="wolken-root" tabindex="-1"> <!-- all: initial; direction: ltr; contain: layout -->
      <div class="editor-container">        <!-- toolbar, .tiptap-editor, footer, dialogs and popups -->
```

1. **Open shadow root**: page CSS cannot select anything inside it, and editor CSS cannot reach the page. IDs (`#bold-btn`, `#word-count`, …) are scoped per shadow root, so every editor has its own. Internals are reachable for debugging and tests through `element.shadowRoot`; there are no `::part()` styling hooks (decision: fully closed).
2. **`.wolken-root` replaces the frame document**: `all: initial` (plus `direction`/`unicode-bidi`, which `all` does not cover) starts every property from its initial value, as a separate frame document did. `rem` units were replaced with `px`.
3. **Editor viewport**: `.wolken-root` has `contain: layout`, which makes it the containing block of the editor's `position: fixed` UI. Dialogs, dropdowns and overlays are therefore placed and clipped inside the editor box exactly as inside the frame viewport. The frame's `vw`/`vh` units are emulated with `--wolken-vw`/`--wolken-vh` (1% of the box, kept current by a `ResizeObserver`); code uses `ctx.viewport()` and `ctx.toLocal(rect)` instead of `innerWidth` and frame coordinates.
4. **Keyboard focus**: `.wolken-root` has `tabindex="-1"`, so a click on non-focusable editor UI (and on buttons in Safari, which does not focus buttons on click) focuses the editor, as it used to focus the frame. Escape and other shortcuts then reach this editor.
5. **Stylesheets**: the compiled editor CSS (`style.css?raw`) and Ace's CSS are constructable stylesheets, parsed once and adopted by every shadow root (`<style>` elements are the fallback). `cssFiles` become `<link>` elements in the shadow root. Fonts declared with `@font-face` inside a shadow root are not applied by Chromium, so after a same-origin `cssFiles` sheet loads, its `@font-face` rules are copied into one page-level constructable stylesheet (`hoistFontFaces` in `dynamicFunctions.ts`); cross-origin font stylesheets belong on the page ([Integration Guide §8](./INTEGRATION_GUIDE.md#8-custom-css-injection-css-files)).
9. **Video embeds**: YouTube/Vimeo embeds render as click-to-play cards (`createVideoCard` in `extensions/video.ts`, also in the preview); the sandboxed player iframe is created when the user plays the video. Stored HTML keeps the player markup.
6. **Bundled libraries (no runtime script loading)**: Lucide (only the icons used), the iro colour picker and Ace (HTML mode, Monokai theme, language tools, snippets) are npm dependencies bundled into the build and imported from `src/editor/vendor.ts`; nothing is installed on any window. Lucide renders with the shadow root as `root`. Ace runs in strict-CSP mode (its dynamic loader refuses all loads, its syntax-check worker is off) and its completer popup is parented inside the editor.
7. **Sizing**: the element is a normal block and grows with its content; there is no height observer.
8. **Page-level styles**: the only thing added to the page is `#wolken-editor-host-styles` (border, hover colour, a focus ring while focus is inside the editor).

Shadow DOM isolates CSS, not script: editor and page share one document and one script realm, so the host page's CSP is the script policy (see 5.3).

---

### 2.3 Events, Fullscreen and Floating UI

#### 1. Custom DOM Events (Web Component -> Host)
The custom element dispatches standard bubbling `CustomEvent`s with `composed: true`:
- `'ready'`: Dispatched when editor initialization succeeds, passing `{ api: EditorAPI }` in `event.detail`.
- `'error'`: Dispatched when initialization fails, passing `{ error }`.
- `'fullscreen'`: Dispatched on every fullscreen enter/exit, passing `{ fullscreen: boolean }`. Fullscreen is an in-page overlay (host pinned with `position: fixed`); the Native Fullscreen API is not used.

Editor-wide listeners (outside click, Escape, `#anchor` links) are registered on the editor's shadow root with `ctx.listen()`, so they see only this editor's events and are removed on `destroy()`. Drags (image resize, table width, footer resize, iro, Ace) listen on the page `document`, so a drag continues when the pointer leaves the editor. Floating UI that must follow the editor's size listens for `resize` on `.wolken-root` (fired when the editor box changes size, as the frame window's `resize` was).

#### 2. In-Page Fullscreen Overlay
- **Overlay, not browser fullscreen**: the toolbar button calls `ctx.toggleFullscreen()`, which pins the `<wolken-rich-text-editor>` element to the page viewport (`position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; z-index: 2147483647`, no border). The Native Fullscreen API is not used, so the browser stays in its normal window and users can switch tabs. Inline styles are restored on exit. A parent element with `transform`, `filter` or `contain` creates a containing block for `fixed` and limits the overlay to that ancestor.
- **`fullscreen` event**: every enter/exit dispatches a bubbling, composed `CustomEvent('fullscreen', { detail: { fullscreen } })` on the host element.
- **State sync**: every change calls `ctx.state.fullscreenUi(isFullscreen)`, which toggles `.fullscreen-mode` on `.editor-container` and the button icon, and `.wolken-fullscreen` on `.wolken-root` (fills the element, overriding the `width` option). `.tiptap-editor` flexes to fill the height between toolbar and footer. There is no message channel.
- **Escape** exits fullscreen.
```mermaid
sequenceDiagram
    participant User
    participant Menu as menu/fullScreen.ts
    participant Ctx as ctx.toggleFullscreen (index.ts)
    participant Host as <wolken-rich-text-editor>
    User->>Menu: Clicks Fullscreen button (or Esc)
    Menu->>Ctx: toggleFullscreen(forceState)
    Ctx->>Host: fixed 100vw/100vh overlay styles
    Ctx->>Menu: ctx.state.fullscreenUi(true/false)
    Ctx->>Host: dispatch 'fullscreen' event
    Menu->>Menu: Toggles .fullscreen-mode & switches icon
```
#### 3. Floating Contextual Toolbars Architecture
To maintain a clutter-free, minimalist writing experience, secondary operations are decoupled from the static top toolbar into smart floating overlays:
- **Floating Contextual Table Toolbar (`.wolken-table-floating-toolbar`)**: Automatically detects the cursor's location within any ProseMirror table node and floats adjacent to the active table. It offers 1-click controls for inserting/deleting rows, inserting/deleting columns, cell merging/splitting, opening Table Properties, and deleting the table.
- **Floating Quick Actions Bar for Text Selection (`.wolken-quick-actions-bar`)**: Automatically appears when a user highlights a span of text in the document. Provides instant access to Style selector (Normal, Heading 1-3, Quote), Bold, Italic, Underline, Strikethrough, Inline Code, Link Modal, Highlight, Ask AI, and Clear Formatting. Its position comes from the DOM range of ProseMirror's selection (`view.domAtPos`); the browser selection inside the shadow root is read with `getComposedRanges` (Chrome, Edge, Firefox, Safari), not `window.getSelection()`.
- **Floating Link Bubble (`.wolken-link-bubble-popup`)**: Protects against accidental navigation when clicking hyperlinks in the editor. Single click displays a floating bubble with URL preview, Edit link modal button, Copy link to clipboard, Open URL in new tab, and Unlink button. Directly following a link from the editor requires `Ctrl + Click` or `Cmd + Click`.

---

## 3. Initialization Lifecycle Flow

```mermaid
sequenceDiagram
    autonumber
    participant Host as Host Application
    participant WC as WolkenRichTextEditor
    participant Core as coreInit() (src/index.ts)
    participant SR as Shadow Root
    participant TT as Tiptap / ProseMirror

    Host->>WC: DOM insertion (<wolken-rich-text-editor>)
    WC->>WC: connectedCallback() -> readAttributes()
    WC->>Core: initialize() -> coreInit(element, config)
    Core->>SR: attachShadow({ mode: 'open' }) (reused on reconnect), clear it
    Core->>SR: adoptedStyleSheets = [editor CSS, Ace CSS]
    Core->>SR: .wolken-root + loader + .editor-container (opacity 0)
    Core->>Core: createContext({ root: shadowRoot, container, viewportElement, ... })
    Core->>TT: createEditor(editorElement, config, ctx) (initial HTML sanitized)
    TT->>TT: Initialize Extensions (getExtensions(config)); bindEditor(ctx, editor)
    Core->>SR: cssFiles <link>s, createToolbar & initMenu, renderIcons(shadowRoot)
    Core->>SR: createFooter, word count, read-only state
    Core-->>WC: next task: fade in (0.3 s), resolve Promise<EditorAPI>
    WC-->>Host: Dispatch 'ready' CustomEvent
```

`destroy()` (also run by `disconnectedCallback`) destroys the Tiptap editor, then the context: every listener and observer registered through `ctx.listen`/`ctx.onDestroy` is removed and fullscreen is left. Reconnecting the element creates a fresh editor and context in the same shadow root.

---

## 4. ProseMirror and Tiptap Engine Architecture

The editor engine is built on **Tiptap v3**, which is an abstraction layer above **ProseMirror**:
- **ProseMirror State (`EditorState`)**: Holds the current document tree, text selection, and undo/redo history.
- **ProseMirror View (`EditorView`)**: Handles DOM rendering, event handling, mutations, and user selections. It supports shadow roots natively (`view.root`, `getComposedRanges`; `prosemirror-view` 1.44).
- **NodeViews (`ResizableImageView`)**: Custom interactive DOM controllers bound to document nodes for client-side image resizing and aspect-ratio maintenance.
- **Custom Schema Extensions**: Extends standard headings, paragraphs, and blockquotes with alignment attributes, custom list styles, embedded video players, audio, and page breaks.

---

## 5. Architectural Findings & Key Considerations

### 5.1 Per-Instance Editor Context (`src/editor/context.ts`, resolved)
Until Phase 1 of the [iframe removal](./IFRAME_REMOVAL_PLAN.md#16-phase-1-result-per-instance-editorcontext-iframe-kept), `src/editor/globalVariables.ts` held one `iframeWindow`/`iframeDocument` for the whole page, and 8 modules kept their own module-level state. With several editors on a page, toolbar actions, dialogs and the format painter of one editor acted on the editor that initialized last. Both are gone:

```typescript
// src/editor/context.ts
interface EditorContext {
  host: HTMLElement;          // the <wolken-rich-text-editor> element
  win: Window; doc: Document; // the host page's window and document
  root: Document | ShadowRoot;// the editor's shadow root: getElementById lookups and editor-wide listeners
  viewportElement: HTMLElement; // .wolken-root, the editor viewport; viewport(), toLocal(rect) use it
  container: HTMLElement;     // editor container
  overlayLayer: HTMLElement;  // parent for popups, bubbles, Ace's completer
  styleRoot: HTMLElement | ShadowRoot; // where editor stylesheets go
  config: EditorOptions;
  editor: Editor | null;
  state: InstanceState;       // colour picker, link bubble, list dropdown, format painter, search terms, table grid, select, Ace
  listen(target, type, fn, options?): () => void; // registered listener, removed on destroy()
  toggleFullscreen(force?): void; // set by coreInit
  onDestroy(fn): void;
  destroy(): void;
}
```

`src/index.ts` creates one context per element (`createContext`) after building the shadow root and binds it to the Tiptap editor (`bindEditor`, through the `wolkenContextBinding` extension's `onBeforeCreate`). Modules get it with `getContext(editor)` or, from a DOM node, `contextOf(node)`. The element's `destroy()` (also run on removal) destroys the Tiptap editor, then the context, which removes every listener registered through `ctx.listen` and runs the `onDestroy` callbacks (resize observer, fullscreen hook). Rules for new code: [Development & Contributing §4](./DEVELOPMENT_AND_CONTRIBUTING.md).

Each editor also gets its own Markdown parser (`new Marked()` in `getExtensions`). `@tiptap/markdown` otherwise registers every editor's tokenizers on the page-wide `marked` instance, which kept every removed editor in memory.

### 5.2 Runtime CDN Dependencies (resolved)
The editor used to load Lucide, Ace and iro from `unpkg.com`, `cdnjs.cloudflare.com` and `cdn.jsdelivr.net` at runtime without Subresource Integrity. They are bundled now (see 2.2 and [Security Audit Report SEC-03](./SECURITY_AUDIT_REPORT.md)).

### 5.3 Shadow DOM Is Not a Security Boundary
Shadow DOM isolates CSS and DOM queries; the editor, its content and the host page share one document, one origin and one script realm (so did the former same-origin iframe). Content safety relies on sanitization (`sanitizeHTML`, paste sanitization) and schema-level URL/style checks. The former second layer, the frame CSP `script-src 'none'`, no longer exists: **the host page's CSP is the only CSP and must forbid inline script** (no `'unsafe-inline'` / `'unsafe-eval'` in `script-src`). `npm run test:browser` verifies that under such a policy, inline handlers, `javascript:` URLs and `srcdoc` script written straight into the shadow root do not run. See [Security Architecture §6](./SECURITY_ARCHITECTURE.md#6-content-security-policy) and [Security Decisions D1](./SECURITY_DECISIONS.md#d1-editor-host-iframe-kept-and-hardened-shadow-dom-migration-deferred).

### 5.4 Ace Autocomplete Popup (resolved)
Ace runs in the host realm while the editor DOM lives in the frame, so Ace's live-autocomplete popup used to be appended to the host page's `<body>` (unstyled, in normal flow; seen in Chrome 158 on `b0bf160`). `editSource.ts` now sets the completer's parent to the editor's overlay layer (`Autocomplete.for(aceEditor).parentNode = ctx.overlayLayer`), so the popup opens inside the editor, styled. Covered by `tests/e2e/parity.spec.ts` (source editor autocomplete) in all four browsers.

---

## 6. Migration from the Iframe (done in 3.0.0)

The full plan, acceptance criteria and test results are in [IFRAME_REMOVAL_PLAN.md](./IFRAME_REMOVAL_PLAN.md) (results: §15–§17).

| Concern | Before (iframe, up to `cd48930`) | Now (Shadow DOM) |
| :--- | :--- | :--- |
| Mount | Same-origin `srcdoc` iframe per editor | Open shadow root per editor; no editor iframe |
| CSS isolation | Separate document | Shadow encapsulation + `.wolken-root { all: initial; direction: ltr }`; `rem` → `px` |
| Per-instance state | `EditorContext` per instance (Phase 1) | Same; `root` is the shadow root |
| Element lookup | `ctx.root.getElementById` on the frame document | `ctx.root.getElementById` on the shadow root (IDs scoped per editor) |
| Dialogs / dropdowns | `position: fixed` in the frame viewport | `position: fixed` in `.wolken-root` (`contain: layout`); `--wolken-vw/vh`, `ctx.viewport()`, `ctx.toLocal()` (same placement and clipping) |
| Sizing | ResizeObserver copied content height onto the iframe | Normal block flow |
| Fullscreen | `iframe.requestFullscreen()` + CSS fallback + `postMessage` state | In-page `position: fixed` overlay on the element + `fullscreen` event; direct calls |
| Bundled libraries | Installed on the frame window; iro event forwarding; Ace CSS into the frame | Imported directly; Ace CSS adopted by each shadow root; Ace completer inside the editor |
| Keyboard focus | Any click in the frame made it the keyboard target | `.wolken-root` `tabindex="-1"` (same effect) |
| Security layer | Frame CSP `script-src 'none'` + host CSP | Host CSP only (must forbid inline script); sanitizer/schema checks unchanged |
| Page CSS hooks | Not possible (separate document) | None: fully closed, no `::part()` |
| Public API | — | Unchanged |

Intended visible differences (all recorded in the plan, §10 and §17): a focus ring around the element while it has focus (the page stylesheet always declared it, but it never matched inside an iframe); in Firefox the quick-actions bar now also appears with the link bubble, as it did in the other browsers; drags continue when the pointer leaves the editor.

All phases are done and released as 3.0.0, including click-to-play video cards, `@font-face` hoisting, the host-CSP defense test in four browsers and the performance check (plan §17.4).
