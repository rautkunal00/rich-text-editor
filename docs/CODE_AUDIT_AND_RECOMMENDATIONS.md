# Codebase Audit & Technical Recommendations

This document captures deep technical findings, architectural bottlenecks, code smells, and recommended refactorings identified during the codebase analysis.

---

## 1. Summary of Audit Findings

| Priority | Category | Issue | Impact |
| :--- | :--- | :--- | :--- |
| ~~**High**~~ **Resolved** | Architecture | Module-level global singleton `iframeWindow` and `iframeDocument` | Resolved by the per-instance `EditorContext` (see 2.1). Multiple editors on one page no longer interfere. |
| ~~**High**~~ **Resolved** | Stability / Schema | Duplicate mark registration: `Highlight` and `HighlightMark` both use `name: 'highlight'` | Resolved (see 2.2): the search highlight mark was removed; find & replace uses decorations. |
| ~~**Medium**~~ **Resolved** | Security / Reliability | Runtime CDN dependency (`unpkg.com`, `cdnjs`, `jsdelivr`) without SRI hashes | Resolved in the security audit: Lucide, iro and Ace are bundled (see [Security Audit Report SEC-03](./SECURITY_AUDIT_REPORT.md)). |
| **Medium** | Performance / Packaging | Monolithic bundle with empty `external: []` in Vite config | Large bundle size (774 kB ESM) and duplicate Tiptap instances in host bundles. |
| ~~**Medium**~~ **Resolved** | Memory Management | Unbounded global listeners (`window.addEventListener('message')`) | Resolved (see 2.4): listeners are removed on `destroy()`, and removed editors are no longer kept in memory. |
| ~~**Low**~~ **Partly resolved** | Quality Assurance | No automated test coverage (`"test": "exit 1"`) | `npm test` (Vitest + jsdom) and `npm run test:browser` (Chrome/Edge) now cover sanitization, schema checks and core formatting. UI dialogs are still mostly untested. |

---

## 2. In-Depth Analysis of Findings

### 2.1 Multi-Instance Limitation (Global Singleton Context) (resolved)

> [!NOTE]
> **Resolved** in Phase 1 of the [iframe removal](./IFRAME_REMOVAL_PLAN.md#16-phase-1-result-per-instance-editorcontext-iframe-kept). `globalVariables.ts` was deleted; every module reaches its own editor through `getContext(editor)` / `contextOf(node)` from `src/editor/context.ts`, and the former module-level state lives in `ctx.state` ([Architecture §5.1](./ARCHITECTURE.md#51-per-instance-editor-context-srceditorcontextts-resolved)). All 23 tests of `tests/e2e/multi.spec.ts` pass in Chrome, Edge, Firefox and WebKit. The original finding is kept below for reference.

#### Location (before the fix)
`src/editor/globalVariables.ts` (deleted):
```typescript
export let iframeWindow: Window;
export let iframeDocument: Document;

export const setIframeContext = (win: Window, doc: Document) => {
    iframeWindow = win;
    iframeDocument = doc;
};
```

#### Problem
Every time an editor instance initializes in `src/index.ts`, it calls `setIframeContext(editorWindow, editorDocument)`. If a webpage contains more than one `<wolken-rich-text-editor>` component:
1. The global `iframeWindow` and `iframeDocument` variables point to the **last mounted editor**.
2. When a user clicks toolbar buttons (such as font family, tables, search & replace, or source code) on the **first editor**, the actions execute against the **second editor's DOM**.

#### Recommended Solution
Eliminate `globalVariables.ts`. Attach the editor's iframe context to the Tiptap editor instance:
```typescript
// Define custom extension or storage
declare module '@tiptap/core' {
  interface Editor {
    iframeContext: {
      window: Window;
      document: Document;
    };
  }
}
```
Or pass an `EditorContext` object directly to `createToolbar(editor, context)` and `initMenu(editor, context)`.

---

### 2.2 Schema Conflict: Duplicate `highlight` Mark (resolved)

> [!NOTE]
> **Resolved.** `HighlightMark` and `searchHighlight.ts` no longer exist; find & replace marks matches with ProseMirror decorations (`src/editor/extensions/findReplace.ts`), and Tiptap reports no duplicate extension names. The original finding is kept below for reference.

#### Location
[src/editor/extensions.ts](../src/editor/extensions.ts#L46-L47):
```typescript
Highlight.configure({ multicolor: true }), // From @tiptap/extension-highlight (name: 'highlight')
HighlightMark,                             // From ./extensions/searchHighlight (name: 'highlight')
```
And in `src/editor/extensions/searchHighlight.ts` (since deleted):
```typescript
const HighlightMark = Mark.create({
  name: 'highlight', // Identical name!
  // ...
});
```

#### Problem
In ProseMirror and Tiptap, mark names in the schema must be unique. When both are added, the latter mark (`HighlightMark`) overrides the standard Tiptap `Highlight` mark. This creates subtle bugs:
- Applying a background highlight color can be overridden by search highlighting.
- Calling `editor.commands.unsetHighlight()` may fail to clear search highlights or vice versa.

#### Recommended Solution
Rename the search highlight mark in `searchHighlight.ts`:
```typescript
const SearchHighlightMark = Mark.create({
  name: 'searchHighlight',
  addAttributes() {
    return {
      class: { default: 'search-highlight' },
    };
  },
  // ...
});
```
And update [setupSearchReplace.ts](../src/editor/menu/setupSearchReplace.ts) to toggle `'searchHighlight'` instead of `'highlight'`.

---

### 2.3 Runtime CDN Dependencies & Security Hardening (resolved)

#### Location
[src/index.ts](../src/index.ts#L113-L117) and [src/editor/extensions/colorPicker.ts](../src/editor/extensions/colorPicker.ts#L15):
```typescript
const scripts = [
    'https://unpkg.com/lucide@latest',
    'https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.3/ace.js',
    'https://cdnjs.cloudflare.com/ajax/libs/ace/1.32.3/ext-language_tools.min.js'
];
// In colorPicker.ts
await loadScript('https://cdn.jsdelivr.net/npm/@jaames/iro@5', iframeDocument);
```

#### Problems
1. **Unpinned Versioning (`lucide@latest`)**: Any breaking change or compromised release on unpkg will instantly impact production consumers without a package update.
2. **Missing Subresource Integrity (SRI)**: CDN scripts are injected without `integrity` attributes.
3. **Offline / Air-Gapped Failure**: In secure intranet environments without public internet access, toolbar icons will fail to render, the source code editor will crash, and color pickers will fail to open.
4. **Redundant CDN Fetch**: `@jaames/iro` is already listed in `package.json` dependencies, but the codebase bypasses the local bundle and fetches it from `cdn.jsdelivr.net`.

#### Recommended Solution
- Bundle Lucide icon SVGs directly into `src/editor/toolbar.ts` or embed a lightweight SVG icon map.
- Bundle `@jaames/iro` from local `node_modules` instead of fetching from CDN.
- Allow optional local asset paths or configuration for Ace editor assets for air-gapped environments.

---

### 2.4 Event Listener Cleanup & Memory Leaks (resolved)

> [!NOTE]
> **Resolved** in Phase 1. Listeners outside the editor's own DOM are registered with `ctx.listen()` and removed by `ctx.destroy()`, which the element's `destroy()` runs (also on removal from the page). The main leak had a different cause: `@tiptap/markdown` registered every editor's tokenizers on the page-wide `marked` instance, so every removed editor stayed in memory (+40 documents and +23,640 DOM nodes over 40 create/remove cycles). Each editor now has its own `Marked` instance. `tests/e2e/leak.spec.ts` measures 0 growth in documents, nodes and listeners over 40 cycles in Chrome and Edge. The original finding is kept below for reference.

#### Location (before the fix)
[src/index.ts](../src/index.ts#L80-L91):
```typescript
document.addEventListener('fullscreenchange', onHostFullscreenChange);
// (the former window 'message' TOGGLE_FULLSCREEN listener was replaced by a direct call)
```

#### Problem
In Single Page Applications (SPAs) where components mount and unmount dynamically, the `fullscreenchange` listener attached to `document` is never removed. If a user navigates between pages that mount the editor 10 times, 10 dead listeners remain on `document`, capturing references to old iframe content windows in their closures.

#### Recommended Solution
Store the listener reference on the component instance and remove it in `disconnectedCallback`:
```typescript
class WolkenRichTextEditor extends HTMLElement {
  private _messageHandler = (event: MessageEvent) => { ... };

  connectedCallback() {
    window.addEventListener('message', this._messageHandler);
  }

  disconnectedCallback() {
    window.removeEventListener('message', this._messageHandler);
    this.destroy();
  }
}
```

---

### 2.5 Packaging & Peer Dependencies Optimization

#### Location
[package.json](../package.json#L54-L82) and [vite.config.ts](../vite.config.ts#L25-L30):
```json
"peerDependencies": {
  "@tiptap/core": "^3.24.0",
  "@tiptap/starter-kit": "^3.24.0",
  "@tiptap/extensions": "^3.24.0"
}
```
Yet in `vite.config.ts`:
```typescript
rollupOptions: {
  external: [],
  output: { globals: {} }
}
```

#### Problem
`peerDependencies` are meant for libraries that expect the host application to provide the packages. However, because `vite.config.ts` sets `external: []`, Vite bundles `@tiptap/core` and `@tiptap/starter-kit` completely inside the built bundle anyway. This causes:
1. Massive bundle size (~774 kB minified).
2. Duplicate instances of ProseMirror classes (`Node`, `Mark`, `Selection`) if the host also imports Tiptap, resulting in `instanceof` check failures in ProseMirror plugins.

#### Recommended Solution
Choose one packaging strategy:
- **Strategy A (Self-Contained Standalone Web Component - Recommended for Drop-in use)**: Keep `external: []` and remove `@tiptap/*` from `peerDependencies`. Any application (React, Angular, PHP, HTML) can drop in the script tag with zero dependencies.
- **Strategy B (Framework Library)**: Externalize `@tiptap/*` in `rollupOptions.external` to keep bundle size minimal (~50 kB).

---

### 2.6 Testing Suite Implementation

#### Problem
The `test` script in `package.json` currently fails:
```json
"test": "echo \"Error: no test specified\" && exit 1"
```

#### Recommended Testing Plan:
1. **Unit Tests (Vitest)**:
   - Test `sanitizeHTML()` against known XSS attack vectors (`<script>`, `onerror`, `javascript:` URLs).
   - Test the empty-tag clean-up (formerly `removeWAFTraps()`, now inside `sanitizeHTML()`) with malicious and benign empty tags. *(Done: `tests/sanitizer.security.test.ts`.)*
   - Test `getAnchorIds()`, `isValidAnchorId()`, and color formatting utilities.
2. **Integration Tests (Playwright / Vitest Browser Mode)**:
   - Test custom element instantiation and `ready` event dispatching.
   - Test `setContent()` and `getContent()` round-trip consistency.
   - Test toolbar click interactions (Bold, Heading selection, Undo/Redo).
