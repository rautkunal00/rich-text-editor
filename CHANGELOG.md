# Changelog

All notable changes to the **Wolken Rich Text Editor** (`wolken-rich-text-editor`) will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [3.0.0] - 2026-12-01 - Security hardening and iframe removal

### Upgrading from 2.x
The public API (attributes, properties, methods, events, callbacks, typings) is unchanged. Stored content loads as before, but the generated output differs slightly: `getContent()` writes one colour/font span per styled run, and `getMarkdown()` writes headings and blockquotes as Markdown (see [Changed (output)](#changed-output)). Check:
1. **Content Security Policy**: `script-src` must not allow `'unsafe-inline'` or `'unsafe-eval'`; the editor no longer has its own frame CSP. CDN hosts and `'unsafe-eval'` are no longer needed for the editor ([Integration Guide §9](./docs/INTEGRATION_GUIDE.md#9-content-security-policy-and-security-requirements)).
2. **Code or tests that reached into the editor iframe** (`el.querySelector('iframe').contentDocument`) must use `el.shadowRoot`.
3. **Cross-origin web fonts** used through `css-files` (e.g. Google Fonts): add the font stylesheet to the page's `<head>`.
4. **Page CSS that targeted editor internals** no longer applies (it could not cross the iframe either).
5. Wrapper packages (`packages/react`, `vue`, `angular`) are 3.0.0 with peer `wolken-rich-text-editor >=3.0.0`; their APIs are unchanged.


Full details: [Security Audit Report](./docs/SECURITY_AUDIT_REPORT.md), [Security Changelog](./docs/SECURITY_CHANGELOG.md), [Test Report](./docs/SECURITY_TEST_REPORT.md).

### Fixed (copy and paste)
- Pasting an image from the clipboard works again (the handler inserted a node type that does not exist).
- `<ol start="5">` keeps its start number; an ordered list pasted below another one continues its numbering.
- A `<div>` wrapping block content no longer leaves an empty paragraph before it.
- A list pasted at the end of a paragraph is inserted as a list instead of merging its first item into the paragraph.
- Copying a document that starts with a table and pasting it into an empty editor no longer leaves a stray empty paragraph.
- Ctrl/Cmd+Shift+V pastes literally (Tiptap paste rules such as `**bold**` no longer convert it).
- Very deeply nested pasted HTML (about 3000 levels) no longer aborts the paste.
- Unsafe link URLs in pasted Markdown are removed from the document model.
- Plain text containing both Markdown and HTML-looking text (e.g. `<b>not bold</b>`) is pasted with the HTML shown as text; before, the Markdown parser turned it into real bold, links and images.
### Security
- **Critical, fixed**: pasted, dropped or imported `<iframe src="javascript:…">` (and arbitrary-origin iframes) executed script with the host page's origin. `IframeNode` now accepts only YouTube-nocookie/Vimeo players, with a constant `sandbox`. The video node got the same sandbox. Its popups are not allowed to escape the sandbox (llow-popups-to-escape-sandbox is not set), so a popup cannot use window.opener to navigate the page.
- Sanitizer rewritten as explicit allow-lists, with DOM hooks for the URL policy, CSS policy, iframe allow-list and `rel="noopener noreferrer"`. The `removeWAFTraps` regex post-processing was replaced by equivalent DOM clean-up (no string rewriting after sanitization).
- Pasted and dropped HTML is sanitized (`SanitizePaste`). Initial `content` is sanitized. The preview uses sanitized HTML.
- Image, audio and video URLs and table styles are validated at schema level (parse, render, node views, commands).
- The editor frame has a CSP with `script-src 'none'`. `postMessage` targets the host origin, and the frame accepts fullscreen messages only from its parent.
- Lucide, iro and Ace are bundled instead of loaded from unpkg/cdnjs/jsDelivr (the old URLs had no SRI, and `@latest`/`@5` floated). `loadScript` was removed, and Ace's dynamic loader and worker are disabled.
- `@tiptap/*` 3.24.0 → 3.35.1 (GHSA-cp6q-959q-f8rh, GHSA-j95f-988m-3j2f), `dompurify` 3.4.7 → 3.5.0, `vite` 6.4.2 → 6.4.6, `sass` → 1.108.2. `npm audit` reports 0 vulnerabilities.
- Size limits: untrusted HTML ≤ 50,000,000 characters (`setContent()` refuses larger input and keeps the document), inline images ≤ 10 MB.
- `cssFiles` accepts only http(s) and relative URLs.

### Changed (behavior)
- Generic iframes, `<embed>`, `<button>`, form controls (except task-list checkboxes), `srcset`/`sizes` and CSS outside the formatting allow-list (`url()`, `position` outside embeds) are removed from content.
- `data:image/svg+xml` images are removed. Local SVG uploads are converted to PNG.
- Ace's HTML syntax-check annotations are no longer shown (worker disabled). Highlighting and autocompletion are unchanged.
- The editor appears without waiting for CDN scripts. Bundle size: ESM 1.41 MB → 2.42 MB (gzip 374 → 604 KB), because Ace/iro are now bundled.
- Peer dependencies: `@tiptap/core`, `@tiptap/extensions`, `@tiptap/starter-kit` `^3.35.1`.
- Host pages no longer need `'unsafe-eval'` or CDN hosts in their CSP.

### Fixed (code review of the security update)
- Pasting several images inserts all of them, at the paste position even if the cursor moved while they were converted.
- A replaced or closed popup removes its own overlay, including with a custom `overlayClass`.
- The footer resize drag ends when the mouse is released outside the editor.
- Ctrl/Cmd+click on a `#id` link also scrolls to an element of the host page.

### Fixed (bugs found while recording the iframe-removal baseline, IFRAME_REMOVAL_PLAN §15.4)
- **Blockquote button did nothing** and the quick-actions "Quote" style threw `toggleBlockquote is not a function`: `AlignedBlockquote` was a bare node without commands. It now extends Tiptap's Blockquote (commands and the `> ` input rule).
- **`getContent()` threw after a page break was inserted** ("Content hole not allowed in a leaf node spec"). Saved page breaks also load back correctly (parse rule priority above the paragraph's `<div>` rule).
- **Colour and font family were written twice** as nested spans, and font size added an empty inner `<span>` (duplicate `TextColor`/`FontFamily`/`FontSize` marks next to TextStyleKit). Now one `<span style="…">` per styled run; HTML saved by earlier versions loads into the single span. `setTextColor`/`unsetTextColor` remain as aliases of `setColor`/`unsetColor`.
- **A single click on a link opened a new tab** (besides the link bubble): StarterKit's own Link (`openOnClick: true`) was registered next to the configured one. Only Ctrl/Cmd+click opens links now, as documented. Link autolink/paste handlers no longer run twice.
- Duplicate extension names (`link`, `paragraph`, `heading`, `textDirection`, `fontFamily`, `fontSize`) are gone. Heading and paragraph extend Tiptap's nodes with the previous effective behavior; the custom text-direction extension is named `paragraphDirection`.
- **`getMarkdown()` wrote headings as raw HTML** because of generated table-of-contents ids. Headings are now Markdown (`## Title`) unless a `#…` link in the document targets them; blockquotes are written as `> …`.
- The format painter showed a blocking `alert()` without a selection; it now shows a non-blocking hint under the button.
- Removed a documented but never active import heuristic ("`<p>` with a large font size becomes a heading").

### Fixed (Phase 1 of the iframe removal: per-instance editor context)
- **Several editors on one page no longer interfere.** Dialogs, dropdowns, the table grid, find & replace, emoji, preview, fullscreen, read-only toolbar locking, word count, quick actions and the format painter of one editor used to act on the editor that initialized last. Every module now uses its own editor's `EditorContext` (`src/editor/context.ts`); `src/editor/globalVariables.ts` was removed. Find & replace remembers its search terms per editor.
- **Removed editors no longer stay in memory.** `@tiptap/markdown` registered each editor's tokenizers on the page-wide `marked` instance (+40 documents over 40 create/remove cycles). Each editor now has its own `Marked` instance, and listeners outside the editor DOM are removed on `destroy()`. Measured growth over 40 cycles: 0 documents, 0 nodes, 0 listeners (Chrome, Edge).
- **Ace's live-autocomplete popup** in the HTML source dialog opens inside the editor, styled, instead of at the end of the host page.
- The editor frame no longer sets the redundant `allowfullscreen` attribute next to `allow="fullscreen"`, which made Chrome log a warning for every editor.
- `marked` 17.0.6 is now a direct, pinned dependency (previously only through `@tiptap/markdown`, same version).

### Changed (output)
- `getContent()`: nested duplicate colour/font spans collapse into one span. `getMarkdown()`: headings and blockquotes use Markdown syntax (see Fixed). Reference outputs in `tests/e2e/__snapshots__/*/contract.spec.ts/` were re-recorded for exactly these differences.

### Changed (breaking): the editor iframe is removed (IFRAME_REMOVAL_PLAN §17)
- **Each editor renders into its own open shadow root** instead of a same-origin `srcdoc` iframe. Toolbar, content, dialogs and popups look and behave as before (the 80 reference screenshots match apart from the items below), in Chrome, Edge, Firefox and Safari (WebKit).
- **Host CSP requirement**: the editor frame's own CSP (`script-src 'none'`) no longer exists. The host page's `script-src` must not allow `'unsafe-inline'` or `'unsafe-eval'` (it is now the only layer behind the sanitizer).
- Internals are reached through `element.shadowRoot`, not `element.querySelector('iframe').contentDocument`. Page CSS cannot style editor internals.
- `css-files` stylesheets are scoped to the editor's shadow root. `@font-face` rules of same-origin sheets are copied to the page automatically; cross-origin web-font stylesheets (e.g. Google Fonts) must be loaded on the page.
- **Video embeds are click-to-play** in the editor and the preview: a card with the YouTube thumbnail (or a Vimeo placeholder) and a play button; the sandboxed player loads on play. Opening a document no longer loads the players (about 13 requests to Google/YouTube hosts per embed before). `getContent()` output is unchanged.
- A focus ring now shows around the element while it has focus (declared by the host stylesheet before, but it never matched inside an iframe).
- Drags (image resize, table width, footer resize, colour picker) continue when the pointer leaves the editor.
- Firefox: clicking a link shows the quick-actions bar with the link bubble, as in the other browsers.
- Fullscreen: the element itself goes fullscreen; no `postMessage` channel any more.

### Fixed (iframe removal, Phase 2)
- Clicks during the 0.3 s fade-in were swallowed by the loading overlay.
- The table width drag set the cursor on the host page's `<body>`.
- Changing the `height` attribute after initialization resized the iframe instead of the editing area.

### Notes
- Migration plan, decisions and test results: [docs/IFRAME_REMOVAL_PLAN.md](./docs/IFRAME_REMOVAL_PLAN.md) (§15–§17).
- Performance vs 2.x: initialization faster in Chrome, Edge and Firefox (WebKit +29 ms); typing throughput unchanged (plan §17.4).

### Added
- `npm test` (Vitest + jsdom, 188 tests), `npm run test:e2e` (Playwright parity suites on Chrome, Edge, Firefox, WebKit) and `npm run test:browser` (Chrome/Edge via `playwright-core`, strict host CSP).
- Security documentation: `docs/SECURITY_AUDIT_REPORT.md`, `SECURITY_CHANGELOG.md`, `SECURITY_TEST_REPORT.md`, `SECURITY_ARCHITECTURE.md`, `SECURITY_DECISIONS.md`.

---

## [2.0.0] - 2026-11-18
### Changed (breaking)
- **Renamed the package and everything it exposes** from `wolken-unified-rich-text-editor` to `wolken-rich-text-editor`. `wolken-unified-rich-text-editor` stays on npm at 1.3.0 and gets no further releases.

| What | 1.x | 2.0.0 |
| :--- | :--- | :--- |
| npm package | `wolken-unified-rich-text-editor` | `wolken-rich-text-editor` |
| Custom element tag | `<wolken-unified-rich-text-editor>` | `<wolken-rich-text-editor>` |
| Element class / UMD global | `WolkenUnifiedRichTextEditor` | `WolkenRichTextEditor` |
| ES / UMD bundles | `dist/wolken-unified-rich-text-editor.es.min.js` / `.umd.min.cjs` | `dist/wolken-rich-text-editor.es.min.js` / `.umd.min.cjs` |
| React wrapper | `wolken-unified-rich-text-editor-react` | `wolken-rich-text-editor-react` |
| Vue wrapper | `wolken-unified-rich-text-editor-vue` | `wolken-rich-text-editor-vue` |
| Angular wrapper | `wolken-unified-rich-text-editor-angular` | `wolken-rich-text-editor-angular` |
| Angular component selector | `<wolken-rich-text-editor>` | `<wolken-rich-text-editor-ng>` |

- The Angular selector changed because `<wolken-rich-text-editor>` is now the core custom element's tag. Keeping it would make the browser upgrade the Angular host element into a second editor.

### Upgrading from 1.x
1. `npm uninstall wolken-unified-rich-text-editor` and `npm install wolken-rich-text-editor` (plus the matching `wolken-rich-text-editor-react` / `-vue` / `-angular` wrapper, if used).
2. Replace imports of `wolken-unified-rich-text-editor` (and its wrappers) with the new names.
3. Rename the tag `<wolken-unified-rich-text-editor>` to `<wolken-rich-text-editor>` in HTML, templates, CSS selectors and `document.querySelector` calls.
4. Angular: rename `<wolken-rich-text-editor>` to `<wolken-rich-text-editor-ng>` in templates. `WolkenEditorComponent` and its inputs and outputs are unchanged.
5. Script-tag (UMD) users: load `wolken-rich-text-editor.umd.min.cjs` and use the global `WolkenRichTextEditor`.

No editor behavior, attribute, option, method or event changed.

### Fixed
- **`ReferenceError: define is not defined` on load**: the three CDN scripts loaded in parallel, so Ace's `ext-language_tools.min.js` could run before `ace.js` had created Ace's `define` loader, leaving the Source Code editor without autocompletion. Ace extensions now load after `ace.js`.

---
## [1.3.0] - 2026-11-17

### Added (wrappers)
- **Framework wrappers** in `packages/`: `wolken-rich-text-editor-react` (`<WolkenEditor>`, controlled `value`/`onChange`, ref handle), `wolken-rich-text-editor-vue` (`<WolkenEditor>`, `v-model`, exposed API) and `wolken-rich-text-editor-angular` (standalone `<wolken-rich-text-editor-ng>` with `ControlValueAccessor`, built with Angular 14 partial Ivy so it runs on Angular 14+). All import the core lazily on mount.
- **Demos** in `examples/`: `react-demo` (Vite + React 19), `vue-demo` (Vite + Vue 3) and `angular14-demo` (Angular CLI 14.2, NgModule, typed forms).
- Root scripts `build:react`, `build:vue`, `build:angular` and `build:wrappers`.
- The core entry point now re-exports its public types (`EditorOptions`, `EditorAPI`, `ContentFormat`, `ImageUploadHandler`, `AiAskHandler`, `AiAskPayload`, `TiptapEditorOptions`).

### Changed
- **Preview dialog** uses the shared dialog header: a "Preview" title and the same 24px close (✕) button as the other popups (`.wolken-modal-header` / `.wolken-modal-close`), replacing the large floating Lucide icon.
- **Tables**: no cell spacing (collapsed borders, fixed layout); new tables default to `width: 100%`; a corner handle resizes the table width like images (stored as %); the insert grid shows `rows × columns` below the grid; the floating table toolbar sits below the table and opens on any cell click; Cell Spacing removed from Table Properties.
- **Styled dropdown option lists**: toolbar `<select>`s (heading, font family, font size, line height, capitalization) open a custom list (`.toolbar-dropdown-menu`) instead of the OS-drawn popup, with a highlighted current value and check mark, soft hover rows, rounded corners, shadow and full keyboard support. The `<select>` stays the source of truth (`src/editor/shared/selectDropdown.ts`).
- **Borderless toolbar dropdowns**: toolbar `<select>`s drop their border and white fill; they sit flush with buttons, show a `#e2e8f0` background on hover and a blue ring only on keyboard focus.
- **List style pickers**: the Bullet List and Ordered List `<select>`s are replaced by split buttons (`bullet-list-btn` / `ordered-list-btn`) whose arrow opens a visual tile grid. Bullet: Default, Disc, Circle, Square. Numbered: 1. a. α. i. A. I. Dash and Checkmark bullets are no longer in the picker. `ExtendedBulletList` now defaults `listStyleType` to `null` (no inline style) so nested bullets follow disc → circle → square.
- **Enterprise visual polish**: single neutral slate border (#cbd5e1) on the editor host with 6px radius, clipped inner corners (no double borders), soft elevation, hover state and a blue focus ring; more generous toolbar spacing (6px 8px), content padding (14px 18px) and footer height.
- **Dev page (index.html)** shows the live HTML output below a smaller (700px x 320px) editor, refreshed from onUpdate.
- **Toolbar** shows two rows by default; when items need more, a three-dots button appears at the right end of row 2 and expands/collapses the extra rows.
- **Insert Table grid** now opens as a lightweight dropdown anchored below the Insert Table button instead of a full-screen modal popup.

### Fixed
- **Disabled mode allowed editing through the UI**: toolbar buttons, dropdowns, the table toolbar, quick actions, link bubble, image drag-and-drop, and image/table resizing still worked while `disabled` was set, because they run commands directly. Read-only mode now disables every toolbar control and hides or guards that UI (`src/editor/readOnly.ts`).
- **Table properties had no effect in the editor**: `TableWithAttrs.addOptions()` spread the parent options last, so Tiptap's `TableView` replaced the custom view that applies the table style. Table border now also applies to cells; table alignment is parsed back from HTML.
- **Cell properties**: horizontal alignment was written to an undefined `align` attribute and dropped (now `textAlign`); pixel widths now set the column width (`colwidth`) for the whole column; properties apply to header and body cells and to every cell of a multi-cell selection.
- **Column widths lost on `setContent()`**: DOMPurify stripped the `colwidth` attribute.
- **Link bubble opened links in a popup window**: Open, URL preview and Ctrl+Click now open a normal new tab (window.open with 
oopener,noreferrer features made browsers create a popup window).
- **Fullscreen button did nothing**: the toolbar sent `TOGGLE_FULLSCREEN` with `postMessage` from code running in the host realm, so `event.source` was the host window and the host's iframe-source check dropped every request. The button now calls the host toggle directly (`__wolkenToggleFullscreen`), which also preserves user activation for `requestFullscreen`.
- **CSS fullscreen fallback collapsed**: the host auto-height ResizeObserver could reset the iframe from 100vh to content height before the inner page switched to fullscreen layout. It now pauses while CSS fullscreen is active.
- **Early event registration**: calling onUpdate, onSelectionUpdate, onFocus, etc. (or getContent/setContent) before the editor finished initializing silently did nothing. Element methods now wait for initialization.

### Added
- **Feature Merge from `rich-text-editor/packages/editor`**:
  - **Streamlined Dropdown Options & Concrete Default Values**:
    - Removed redundant placeholder dummy options (`Headings`, `Font Family`, `Font Size`, `Capitalization`, `Line Height`) from the top of toolbar select dropdowns.
    - Set immediate default selections on startup: `Paragraph` for headings, `Arial, sans-serif` for font family, `12px` for font size, `Lowercase` for capitalization, and `↕ Default` for line height.
  - **Enhanced Dropdown Option UI & Previews**:
    - **Font Family Options**: Each option in `font-family-select` renders directly in its respective typeface (`font-family: Arial`, `Times New Roman`, `Georgia`, `Fira Code`, `Comic Sans MS`, etc.) providing instant visual preview.
    - **Heading Options**: Applied typographic scale and font-weight hierarchy directly onto `<option>` elements (`Heading 1` in 16px/bold, `Heading 2` in 15px/bold down to `Heading 6`).
    - **Font Size Options**: Sized each option according to its pixel value for intuitive visual comparison.
    - **Line Height Options**: Replaced raw numbers with human-readable descriptions (`1.0 (Single)`, `1.5 (150%)`, `2.0 (Double)`).
    - **Capitalization Options**: Styled options with matching CSS text transforms (`UPPERCASE`, `lowercase`, `Capitalize Each Word`).
    - **List Style Options**: Enriched options with bullet symbol previews (`• Disc`, `○ Circle`, `■ Square`, `– Dash`, `✓ Checkmark`) and numbering prefixes (`1. 2. 3. Decimal`, `a. b. c. Lower Alpha`, `A. B. C. Upper Alpha`, `i. ii. iii. Lower Roman`, `α. β. γ. Greek`).
    - **Select Shell Styling**: Integrated sleek slate SVG chevron arrows, smooth `#cbd5e1` borders with `#2563eb` focus rings, tuned min/max widths per dropdown, and padded option elements.
  - **Reactive Selection Synchronization for All Dropdowns**:
    - **Paragraph & Headings (`heading-select`)**: Synchronized dropdown to reflect `Paragraph` and `Heading 1` through `Heading 6` whenever the cursor or selection moves across headings and paragraphs.
    - **Font Family (`font-family-select`)**: Synchronized selection to active font family, with fallback to parent DOM element styling and dynamic custom font mounting.
    - **Font Size (`font-size-select`)**: Synchronized selection to active font size (including new `32px` preset), fallback DOM style detection, and dynamic mounting for custom sizes.
    - **Capitalization (`capitalize-select`)**: Synchronized selection to reflect whether selected text or line is all `Uppercase`, all `Lowercase`, or `Capitalize` (Title Case), and preserves text selection after case transforms.
    - **Line Height (`line-height-select`)**: Synchronized selection to reflect active block line-height or custom value.
    - **Ordered & Bullet Lists (`ordered-list-select`, `bullet-list-select`)**: Synchronized selection to reflect the current active list-style-type (`Decimal`, `Lower/Upper Alpha`, `Roman`, `Greek`, `Disc`, `Circle`, `Square`, `Dash`, `Checkmark`).
  - **Line Height Extension & Toolbar Select**: Ported `LineHeight` from `rich-text-editor/packages/editor` with block-level attributes across paragraphs, headings, and blockquotes (`style="line-height: ..."`), input normalization (`normalizeLineHeight`), standard choices (`1`, `1.1`, `1.2`, `1.3`, `1.4`, `1.5`, `2`), and reactive dropdown synchronization (`line-height-select`).
  - **Image Tool & Modal Overhaul**:
    - Clicking the main Image button or double-clicking an image when selected opens a prefilled **Edit Image** modal with URL, Alt text, Width (px), and Height (px).
    - Added staged file replacement upload that populates URL and file name Alt text without prematurely committing, allowing dimension review before saving.
    - Added in-place image updating via `updateAttributes` preserving ProseMirror `NodeSelection`.
    - Added responsive CSS `aspect-ratio` handling in `applySize()` so explicit pixel dimensions gracefully scale under `max-width: 100%`.
    - Added visual node selection outlines (`outline: 2px solid #2563eb`) with toolbar Image button pressed state synchronization.
    - Added typing input rule for Markdown image syntax `![alt](src)`.
  - **Lossless Markdown Suite**: Integrated `@tiptap/markdown`, `MarkdownPaste` (converts pasted markdown to rich elements), `MarkdownLinkInputRule` (`[text](url)` typing conversion), and `createMarkdownDocument()` with HTML fallback for unexpressible features.
  - **Inline Resizable Video Node**: Dedicated `Video` extension supporting YouTube (with time offset parsing and privacy-enhanced `youtube-nocookie.com`), Vimeo, and direct HTML5 video files (.mp4, .webm, .mov) with corner drag resize and 25/50/75/100% width presets.
  - **Strict Character Limit**: Added `CharacterLimit` extension with transaction filtering, paste trimming to exact remaining characters, and edit preservation for existing content.
  - **Multi-Level Indentation**: Added `Indent` extension supporting 40px steps up to 8 levels on headings, paragraphs, blockquotes, and smart nesting/shifting on list items (`outdent` / `indent` buttons).
  - **In-Editor Syntax Highlighting**: Added `CodeBlockLowlight` powered by `lowlight` supporting syntax highlighting for JavaScript, TypeScript, Python, CSS, HTML, and more.
  - **Enhanced Table Suite**: Added interactive 8x10 drag-to-size hover grid, Table Properties, Row Properties, Cell Properties, Merge & Split Cells, and Header Row / Column toggle buttons.
  - **Floating Contextual Table Toolbar**: Auto-anchors adjacent to the active table with row/column insertions and deletions, cell merges/splits, table properties, and table removal, keeping top toolbar uncluttered.
  - **Floating Quick Actions Bar for Text Selection**: Instant bubble formatting toolbar anchored above selected text providing fast access to Style selector, Bold, Italic, Underline, Strikethrough, Code, Link, Highlight, Ask AI, and Clear Formatting.
  - **Protected Link Navigation & Contextual Link Bubble**: Single-click on hyperlinks displays a floating preview bubble with Edit, Copy URL, Open in New Tab, and Unlink buttons. Standard clicks intercept redirection to prevent accidental page loss; following links requires `Ctrl + Click` (or `Cmd + Click`).
  - **Logical Functional Toolbar Layout**: Reorganized 46 toolbar controls into 7 functional clusters separated by subtle visual dividers (History & Edit, Typography & Hierarchy, Text Styling, Alignment & Indent, Lists & Blocks, Inserts & Objects, Tools & Modes).
  - **Dual-Mode Fullscreen Engine**: Added `allowfullscreen` support on sandboxed iframe with native `requestFullscreen()` execution and an automatic fixed CSS fallback (`100vw`/`100vh`), bidirectional state synchronization, `Escape` key exit, dynamic icon toggling, and flex-height canvas expansion.
  - **Non-Destructive Find & Replace**: Upgraded search & replace to use ProseMirror decorations (`FindReplace` extension) with real-time match counter, Match Case, Whole Word, Next/Prev navigation, and Replace / Replace All without altering document marks.
  - **Media Typing Safeguard**: Added `KeepMediaOnType` extension to prevent accidental media deletion when typing while an image or video is selected.
  - **Ask AI Integration**: Added `onAiAsk` handler hook support and an interactive dialog with prompt presets, custom instruction, and preview with Replace Selection or Insert After.
  - **Unified Modal & Dialog System**:
    - Created a centralized modal helper (`src/editor/shared/modal.ts`) and unified SCSS design system (`.wolken-modal-card`, `.wolken-modal-header`, `.wolken-modal-title`, `.wolken-modal-close`, `.wolken-modal-body`, `.wolken-modal-field`, `.wolken-modal-label`, `.wolken-modal-input`, `.wolken-modal-actions`, `.wolken-btn-primary`, `.wolken-btn-secondary`, `.wolken-btn-danger`).
    - Standardized all 10 dialogs across the application: Link Dialog, Ask AI Dialog, Anchor Bookmark Dialog, Find & Replace Dialog, Table Properties, Cell Properties, Table Grid Selector, Emojis & Symbols, HTML Source Editor, and Image Attributes.
    - Upgraded `PopupExtension` with fixed viewport centering (`position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);`), frosted overlay blur, Escape key support, outside click detection, and automatic centering for unpositioned popups.
  - **Default Typography Standardization**:
    - Established `Arial, sans-serif` as the default font family and `12px` as the default font size across `.tiptap-editor`, `.tiptap.ProseMirror`, and normal paragraphs.
    - Configured `font-family-select` and `font-size-select` in `toolbar.ts` to pre-select Arial and 12px upon editor mounting.
    - Updated `setupFontFamily.ts` and `setupFontSize.ts` with reactive ProseMirror `selectionUpdate` and `transaction` listeners, synchronizing dropdown values when moving through styled and unstyled text.
  - **Live Word & Character Count in Footer**:
    - The footer now records both live word count and character count simultaneously (`Words: X · Characters: Y`, supporting `Words: X · Characters: Y / Limit` when a character limit is set).
    - Reactively updates on ProseMirror `update`, `selectionUpdate`, and `transaction` events.
    - Removed all extraneous messages and informational text (`footerMessage`) from the footer to keep the status bar clean, minimal, and focused solely on live statistics.
  - **Self-Contained SVG Icon Registry (`src/editor/icons.ts`)**: Built-in, zero-dependency SVG icon system providing instant, offline-capable rendering for all 46 toolbar actions without relying on external CDN network availability.
  - **Toolbar UI & Icon Semantics Refresh**:
    - Replaced generic/improper icons with clear, semantic SVGs: `media-upload` (video camera icon for video & audio), `insert-emoji-char` (smiley face for emojis & special characters), `page-break` (dashed line page break), `toggle-code` (`</>` inline code), and `text-color` (typographic 'A' with color indicator bar).
    - Modernized toolbar styling matching `rich-text-editor`: clean slate header (`#f8fafc`), unified 28px button/select height, active blue badges (`#dbeafe` background with `#2563eb` text and SVG stroke), clean dividers (`#e2e8f0`), and dedicated styling for the `Ask AI` pill button.
    - Added active state synchronization for `toggle-code`, `checklist`, and `add-link` buttons.
  - **Image Upload Hook**: Added `onImageUpload` async file handler support in clean modal dialog alongside Base64 drag-and-drop.

### Fixed & Cleaned
- **Unused Packages Removal**:
  - Removed `@floating-ui/dom` (unused; toolbar and dialog positioning rely cleanly on CSS fixed/absolute coordinates).
  - Removed `@jaames/iro` from npm dependencies (loaded asynchronously via dynamic CDN script inside the sandbox iframe).
  - Removed redundant `@tiptap/extension-table-row`, `@tiptap/extension-table-cell`, and `@tiptap/extension-table-header` (already bundled in `@tiptap/extension-table`).
- **Dead & Redundant Code Pruning**:
  - Deleted `src/editor/plugin/aceEditor.ts` (unimported dead helper; Ace is initialized directly within the modal lifecycle).
  - Deleted `src/editor/menu/textColorSetup.ts` (dummy legacy snippet binding to non-existent button IDs; real color picker is in `textColor.ts`).
  - Deleted `src/editor/extensions/customEvents.ts` (unimported development event logger).
  - Deleted `src/editor/extensions/searchHighlight.ts` (obsolete duplicate mark that conflicted with `@tiptap/extension-highlight`).
  - Deleted `api.md` (stale root duplicate file superseded by `docs/API_REFERENCE.md`).
  - Purged 250+ lines of obsolete dead CSS rules (`.search-dialog`, `#custom-link-dialog`, `#custom-anchor-dialog`, `.mat-hint`) from `style.scss`.
- **Ask AI Button Visibility**: Fixed an issue where the `Ask AI` button was hidden from the toolbar and Quick Actions bar unless an `onAiAsk` callback was passed during initial construction; it is now always displayed by default with built-in presets and simulation fallback.
- **Missing / Blank Toolbar Icons**: Fixed issue where toolbar buttons rendered with empty `<i>` tags due to Lucide CDN latency or unhydrated post-mount icons by bundling crisp SVG icons directly into the editor DOM.
- **Top Toolbar Clutter**: Removed 12 redundant table action buttons from top menu, delegating table row/column operations exclusively to the contextual floating table toolbar.
- **Fullscreen Iframe Sizing**: Fixed `ResizeObserver` height-sync loop during fullscreen mode so the iframe properly occupies 100vh.
- **Duplicate Event Handlers**: Removed duplicate `setupAddLink` invocation in `src/editor/initMenu.ts`.
- **Search & Replace Highlight Pollution**: Eliminated destructive `unsetMark('highlight')` call in search & replace by replacing it with plugin state decorations.

---

## [1.2.2] - 2026-10-27

### Added
- **Changelog Document**: Created [`CHANGELOG.md`](./CHANGELOG.md) to record version history, features, bug fixes, and maintenance notes.
- **Master Documentation Hub Link**: Added direct reference to [`docs/INDEX.md`](./docs/INDEX.md) in the documentation directory and README.

### Changed
- **Package Distribution Whitelist**: Added `"docs"` and `"CHANGELOG.md"` to the `files` array in `package.json`, ensuring the full engineering documentation suite ships inside the published npm package tarball and is accessible via `node_modules` or npm's Code explorer.
- **Documentation Links for npm Registry**: Updated all relative documentation links in [`README.md`](./README.md) to canonical absolute Bitbucket repository URLs on the `main` branch, ensuring they are fully clickable and resolve properly when rendered on `npmjs.com`.
- **Repository & Homepage URLs**: Corrected the Git repository URL in `package.json` to `git+https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp.git` (removing an invalid subpath) and updated the `homepage` URL to point to the `main` branch `#readme`.
- **Release Documentation**: Updated [`docs/DEVELOPMENT_AND_CONTRIBUTING.md`](./docs/DEVELOPMENT_AND_CONTRIBUTING.md) to document the package distribution contents and changelog maintenance workflow.

---

## [1.2.1] - 2026-10-23

### Fixed
- **Resilient Dynamic Script Loading**: Added error handling and fallback recovery when loading external CDN runtime scripts (Ace Editor, Lucide Icons):
  - Added a **2.5s safety watchdog timer** (`safetyTimer`) in `src/index.ts` to ensure that slow or unresponsive external CDNs do not block `finishLoading()`.
  - Added `.catch()` resilience to individual script load promises so failed script fetches log a warning and increment the loaded counter rather than permanently hanging the editor iframe.

### Documentation
- Updated [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) and [`docs/FEATURES.md`](./docs/FEATURES.md) to reflect the 2.5s safety watchdog timer and resilient CDN loading guarantees.

---

## [1.2.0] - 2026-10-22

### Added
- **Comprehensive Documentation Suite**: Created an in-depth engineering documentation suite:
  - [`docs/INDEX.md`](./docs/INDEX.md): Master documentation hub and index.
  - [`docs/FEATURES.md`](./docs/FEATURES.md): 50+ feature matrix and exhaustive functionality catalog.
  - [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md): Web Component lifecycle, sandboxed iframe isolation, and ProseMirror engine state.
  - [`docs/EXTENSIONS_AND_FEATURES.md`](./docs/EXTENSIONS_AND_FEATURES.md): Specifications for 20+ custom extensions (Resizable Images, Aligned Headings/Paragraphs, Page Breaks, Table of Contents).
  - [`docs/TOOLBAR_AND_MENU_SYSTEM.md`](./docs/TOOLBAR_AND_MENU_SYSTEM.md): 32 toolbar actions, custom color palettes, and dynamic popup dialogs.
  - [`docs/API_REFERENCE.md`](./docs/API_REFERENCE.md): Definitive reference for attributes, properties, methods, events, and lifecycle callbacks.
  - [`docs/INTEGRATION_GUIDE.md`](./docs/INTEGRATION_GUIDE.md): Production examples for React, Next.js (App & Pages Router), Angular, Vue 3, and Vanilla JS.
  - [`docs/SECURITY_AND_SANITIZATION.md`](./docs/SECURITY_AND_SANITIZATION.md): Threat model, DOMPurify configuration, anti-WAF trap filtering, and iframe sandboxing.
  - [`docs/DEVELOPMENT_AND_CONTRIBUTING.md`](./docs/DEVELOPMENT_AND_CONTRIBUTING.md): Setup, SASS compilation, extension creation guide, and release workflow.
  - [`docs/CODE_AUDIT_AND_RECOMMENDATIONS.md`](./docs/CODE_AUDIT_AND_RECOMMENDATIONS.md): Architectural considerations covering multi-instance singletons, CDN dependencies, and schema collisions.
- **Repository Guidelines & Verification Protocols**: Added [`AGENTS.md`](./AGENTS.md) detailing documentation synchronization and verification protocols.

---

## [1.1.2] - 2026-06-25

### Added
- **Capitalization Menu**: Added uppercase, lowercase, and title case transformations.
- **Dropdown Tooltips**: Added informative tooltips to toolbar dropdown triggers.

### Refactored
- **Active State Synchronization**: Moved button active-state logic to shared utility handlers.

---

## [1.1.1] - 2026-06-03

### Changed
- **Dependencies Cleanup**: Removed unused `tiptap-unique-id` dependency.
- **Table of Contents**: Updated `@tiptap/extension-table-of-contents` integration.

---

## [1.1.0] - 2025-06-13

### Changed
- **Repository Migration**: Migrated rich text editor codebase into Wolken enterprise repository under unified package architecture.

---

## [1.0.0] - 2026-06-02

### Added
- **Initial Public Release**: First production release of `wolken-rich-text-editor`.
- **Tiptap v3 Engine**: Headless document state engine powered by Tiptap v3 and ProseMirror.
- **Web Component Integration**: Native custom element `<wolken-rich-text-editor>` with isolated iframe DOM rendering.
- **Formatting Tools**: Typography controls (Font Family, Font Size 12-28px, Headings H1-H6, Colors, Alignments).
- **Rich Elements**: Resizable images, audio player embedding, advanced tables, task lists, and page breaks.
- **Source Code Editing**: Embedded Ace Editor integration for direct HTML editing.

## Copy/paste fidelity

- Paste from Word, Excel, PowerPoint, Outlook, WordPad and web pages: real lists, cell colors, highlight, borders, task lists, page breaks, RTF-only clipboards, Markdown images, code pasted as text. See docs/COPY_PASTE_TEST_REPORT.md section 9.
