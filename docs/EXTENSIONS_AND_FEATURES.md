# Extensions & Features Reference

The **Wolken Rich Text Editor** incorporates a hybrid suite of standard Tiptap v3 packages and over 20 custom ProseMirror extensions, marks, nodes, and NodeViews.

---

## 1. Extension Registry Overview

All extensions are registered through `getExtensions(editorConfig)` in [src/editor/extensions.ts](../src/editor/extensions.ts):

| Extension | Category | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `StarterKit` | Core | Bundle | Base document model (Paragraph, Bold, Italic, Strike, Code, History, Document, Text) |
| `AlignedHeading` | Typography | Node | Heading (H1-H6) with text alignment and automatic font-size conversion |
| `AlignedParagraph` | Typography | Node | Paragraph with text alignment support; a `<div>` is parsed as a paragraph only when it has no block children (wrapper divs are transparent) |
| `AlignedBlockquote` | Typography | Node | Tiptap Blockquote extended with text alignment (commands `toggleBlockquote`/`setBlockquote`/`unsetBlockquote`, `> ` input rule) |
| `AnchorMark` | Navigation | Mark | Custom ID anchor mark `<span id="...">` for internal jump links |
| `AudioNode` | Media | Node | Native `<audio controls>` player node (http(s)/relative `src` only) |
| `CharacterCount` | Metrics | Extension | Character count tracking |
| `CharacterLimit` | Validation | Extension | Strict character limit enforcement with paste trimming and editing preservation |
| `ClearMarksOnEnter` | UX Behavior | Extension | Strips formatting marks upon pressing `Enter` |
| `CodeBlockWithSyntax` | Blocks | Node | In-editor syntax highlighted code blocks powered by `lowlight` |
| `ExtendedBulletList` | Lists | Node | Bullet list supporting multiple bullet styles via `list-style-type` |
| `ExtendedOrderedList` | Lists | Node | Ordered list supporting numeric, alphabetical, Roman, and Greek numbering, and a `start` number (rendered only when not 1) |
| `FindReplace` | Search | Extension | Non-destructive ProseMirror decoration-based search & replace |
| `Highlight` | Styling | Mark | Tiptap multi-color text highlighter |
| `HighlightMark` | Search | Mark | Search-result highlight mark |
| `IframeNode` | Media | Node | Legacy embed node: YouTube-nocookie/Vimeo players only, fixed `sandbox` (other iframes are dropped) |
| `Indent` | Layout | Extension | Multi-level (40px) indentation for blocks and list item nesting |
| `InsertMedia` | Media | Extension | Media URL parser (video/audio) and dispatcher |
| `KeepMediaOnType` | UX Safeguard | Extension | Prevents accidental media deletion when typing while selected |
| `LineHeight` | Typography | Extension | Block-level line-height attribute (1 to 2) on paragraphs, headings, blockquotes |
| `Markdown` | Markdown | Extension | Markdown parsing, serialization, and shortcuts. Configured with its own `Marked` instance per editor (`marked: new Marked()`, GFM), so editors do not share parser registrations |
| `MarkdownPaste` | Markdown | Extension | Automatically formats pasted Markdown text; Ctrl/Cmd+Shift+V pastes literal plain text (no Markdown, no paste rules); unsafe link hrefs are stripped; raw HTML tags and entities in pasted plain text stay literal text (`escapeRawHtml`) |
| `PasteIntoEmptyBlock` | Paste | Extension | Replaces an empty paragraph with a pasted closed block slice (tables, lists) instead of leaving a stray empty paragraph |
| `PasteLists` | Paste | Extension | A foreign list pasted at the end of a paragraph is inserted as a whole list; an ordered list pasted below another ordered list continues its numbering |
| `MarkdownLinkInputRule` | Markdown | Extension | Converts `[text](url)` typing directly into a link |
| `PageBreak` | Layout | Node | Printable page break divider `<div data-page-break>` |
| `PopupExtension` | UI System | Extension | Custom popup dialog management system |
| `ResizableImage` | Media | Node + NodeView | Interactive image node with corner drag handles and aspect ratio lock |
| `Subscript` / `Superscript` | Typography | Mark | Subscript (`<sub>`) and superscript (`<sup>`) styling |
| `TableWithAttrs` | Structure | Node | Enhanced table node: default width `100%`, alignment, background, border (applied to all cells), collapsed borders (no cell spacing), and a corner handle that resizes the table width as a % of the editor width |
| `TableRowWithAttrs` | Structure | Node | Enhanced table row node with bg color and custom height |
| `TableCellWithAttrs` | Structure | Node | Enhanced table cell node with bg, borders, alignment, and width |
| `TableHeaderWithAttrs` | Structure | Node | Enhanced table header node with bg, borders, alignment, and width |
| `TableOfContents` | Navigation | Extension | Dynamic hierarchical heading indexer |
| `TaskItem` / `TaskList` | Lists | Node | Interactive checklists with checkboxes |
| `TextAlign` | Layout | Extension | Alignment attributes (`left`, `center`, `right`, `justify`) |
| `TextColor` | Styling | Extension | `setTextColor`/`unsetTextColor` aliases of TextStyleKit's `setColor`/`unsetColor` (no separate mark) |
| `TextDirection` | Layout | Extension | RTL (Right-to-Left) and LTR (Left-to-Right) text direction |
| `TextStyleKit` | Styling | Bundle | Single source of inline colour, background colour, font family (`setFontFamily`) and font size (`setFontSize`): one `<span style>` per styled run (`textStyle` mark) |
| `Video` | Media | Node + NodeView | Resizable inline video supporting YouTube, Vimeo, and HTML5 files. YouTube/Vimeo show a click-to-play card (`createVideoCard`); the sandboxed player is created on play. Stored HTML is the player markup |
| `VisualBlocks` | Visual Tool | Extension | Toggles visual boundaries around block elements |
| `VisualCharacters` | Visual Tool | Extension | Toggles display of invisible formatting marks |
| `Link` | Navigation | Mark | Hyperlink node with click handler suppression in edit mode |
| `SanitizePaste` | Security | Extension | Sanitizes pasted and dropped HTML (`transformPastedHTML`) before the schema parses it |

---

## 2. In-Depth Feature Implementation

### 2.1 Alignment Suite
Defined in `src/editor/extensions/alignment/`:
- **`AlignedHeading`**, **`AlignedParagraph`**, **`AlignedBlockquote`**: extend Tiptap's `Heading`, `Paragraph` and `Blockquote` (StarterKit's copies are disabled), so commands, keyboard shortcuts and input rules come from one definition per node. They add the `textAlign` attribute (`left`, `center`, `right`, `justify`) serialized as inline CSS. `AlignedParagraph` also parses `<div>` as a paragraph; `AlignedHeading` keeps writing a `level` attribute in `getHTML()` (removed by `getContent()`).
- Until 2026-11-30 each of these nodes was registered twice under the same name. The blockquote copy had no commands, so the Blockquote button did nothing, and a documented "large `<p>` becomes a heading" import heuristic was never in effect (it has been removed).

### 2.2 Resizable Images & Drag-and-Drop
Defined in [src/editor/extensions/imageResizeExtension.ts](../src/editor/extensions/imageResizeExtension.ts) and [src/editor/plugin/resizableImageView.ts](../src/editor/plugin/resizableImageView.ts):
- **NodeView Architecture**: When an image is rendered in the editor, ProseMirror replaces the raw `<img>` with an instance of `ResizableImageView`.
- **Corner Handles**: Renders 4 resize handles (`top-left`, `top-right`, `bottom-left`, `bottom-right`).
- **Aspect Ratio Locking**: Computes width/height ratio on mount and preserves aspect ratio during mouse drag interactions unless unlocked.
- **Double-Click Edit Dialog**: Double-clicking an image opens a modal to edit URL, Alt text, Title, Width, and Height.
- **Base64 Drag-and-Drop & Paste**:
  - `allowBase64Images` listens on `handlePaste` for image clipboard items. All image items of one paste are inserted, at the selection the paste happened at.
  - `setupImageUpload` registers a `drop` listener on the editor container and inserts dropped image files as inline Base64 data URLs.
  - Both use `imageFileToDataUrl()` ([src/editor/security/imageFiles.ts](../src/editor/security/imageFiles.ts)): PNG, JPEG, GIF, WebP, AVIF and BMP up to 10 MB are inlined, SVG is rasterized to PNG, and other types are refused.
- **Source Validation (security)**: `safeImageSrc()` ([src/editor/security/urlPolicy.ts](../src/editor/security/urlPolicy.ts)) is applied in `parseHTML` (images with unsafe sources are dropped), `renderHTML`, the node view, `setImage`/`updateImage` and the `![alt](src)` input rule. Allowed: http(s), relative, base64 raster `data:` URIs (when `allowBase64` is on). Width and height render only as positive integers.

### 2.3 Media & Embedded Players
Defined in [src/editor/extensions/media.ts](../src/editor/extensions/media.ts) and [src/editor/menu/mediaPicker.ts](../src/editor/menu/mediaPicker.ts):
- **YouTube Detection** (`parseVideoUrl` in [video.ts](../src/editor/extensions/video.ts)): `youtube.com/watch?v=`, `youtu.be/`, `/embed/`, `/shorts/` and `/live/` IDs are rewritten to `https://www.youtube-nocookie.com/embed/{id}` (with an optional start time).
- **Vimeo Detection**: `vimeo.com/{id}` is rewritten to `https://player.vimeo.com/video/{id}`.
- **HTML5 Video**: URLs ending in `.mp4`, `.webm`, `.ogg`, `.ogv`, `.mov`, `.m4v` insert a `video` node (`<video controls>`).
- **HTML5 Audio**: URLs ending in `.mp3`, `.ogg`, `.wav` insert an `audio` node with `controls`. Only http(s) or relative URLs are accepted, in the dialog and in the node (`parseHTML`/`renderHTML`).
- **Embed Security**: `Video` and the legacy `IframeNode` accept only URLs normalized by `parseVideoUrl`, checked on parse **and** render. Their `sandbox` (`IFRAME_SANDBOX` = `allow-scripts allow-same-origin allow-presentation allow-popups`), `allow` and `referrerpolicy` are constants and are never read from content. `srcdoc`, `javascript:` and other origins are dropped. `IframeNode` is kept for stored JSON and the `insertMedia({ type: 'video' })` command.

### 2.4 Extended Lists
Defined in [extendedBulletList.ts](../src/editor/extensions/extendedBulletList.ts) and [extendedOrderedList.ts](../src/editor/extensions/extendedOrderedList.ts):
- **Bullet Lists**: Supports custom `listStyleType` (default `null`: no inline style is emitted, so nested lists use the browser's disc → circle → square sequence):
  - `disc` (•)
  - `circle` (○)
  - `square` (■)
  - `dash` (—)
  - `checkmark` (✓)
- **Ordered Lists**: Supports custom `listStyleType`:
  - `decimal` (1, 2, 3...)
  - `lower-alpha` (a, b, c...)
  - `upper-alpha` (A, B, C...)
  - `lower-roman` (i, ii, iii...)
  - `upper-roman` (I, II, III...)
  - `lower-greek` (α, β, γ...)

### 2.5 Smart Formatting Reset on Enter (`ClearMarksOnEnter`)
Defined in [clearFormattingOnEnter.ts](../src/editor/extensions/clearFormattingOnEnter.ts):
- Intercepts the `Enter` key via ProseMirror's `keymap`.
- Checks the cursor depth. If inside a `listItem`, `taskItem`, or `heading`, formatting persists.
- If in a normal paragraph, it clears active marks (`bold`, `italic`, `underline`, `strike`, `code`, `subscript`, `superscript`, `link`, `highlight`, `color`, `textStyle`, `backgroundColor`, `alignment`) so newly created paragraphs start with clean formatting.

### 2.6 Page Breaks
Defined in [pageBreak.ts](../src/editor/extensions/pageBreak.ts):
- Renders an atom block node `<div data-page-break="" class="page-break"></div>`.
- In CSS print mode (`@media print`), `.page-break` forces a physical page division (`page-break-before: always`).
- On insertion, it automatically creates an empty paragraph after the break and moves the cursor to it.

### 2.7 Interactive Table of Contents
Defined in [src/editor/menu/table-of-content.ts](../src/editor/menu/table-of-content.ts):
- Collects all headings in the document using `@tiptap/extension-table-of-contents`.
- Generates a styled `<blockquote>` element containing anchor jump links (`#heading-id`).
- Implements an event listener on the editor's shadow root that intercepts clicks on `#` links and invokes `scrollIntoView({ behavior: 'smooth', block: 'start' })`.

### 2.8 Ace Source Code Editor
Defined in [src/editor/menu/editSource.ts](../src/editor/menu/editSource.ts), with Ace bundled and configured in [src/editor/vendor.ts](../src/editor/vendor.ts):
- Allows developers and content editors to edit raw HTML directly.
- Launches a modal containing the **Ace Editor** configured with HTML syntax highlighting, the Monokai theme, 2-space indentation, and live autocompletion.
- Ace runs in strict-CSP mode: its static CSS is adopted by each editor's shadow root only, its dynamic module loader refuses all loads, and the syntax-check worker is off (no gutter lint warnings).
- Upon saving, the edited HTML is passed through `sanitizeHTML()` to prevent code injection before replacing editor content. HTML over 50,000,000 characters is refused with an error.

### 2.8.1 Paste Sanitization (`SanitizePaste`)
Defined in [src/editor/extensions/sanitizePaste.ts](../src/editor/extensions/sanitizePaste.ts):
- A ProseMirror plugin whose `transformPastedHTML` runs `sanitizeHTML(html, { dropEmptyBlocks: false })` for both paste and drop, before the schema parses the fragment. Pasted blank lines are kept.
- After sanitizing, `limitDepth()` collapses anything nested deeper than `MAX_PASTE_DEPTH` (256 levels) into its plain text: ProseMirror's recursive DOM parser overflowed the stack at about 3000 levels and aborted the paste.
- Registered first in `getExtensions()`. Being a plugin, it is not removed when code calls `editor.setOptions({ editorProps })`.

### 2.8.2 Table Style Validation
In [src/editor/extensions/tableAttributes.ts](../src/editor/extensions/tableAttributes.ts), every table, row and cell style string (parsed `style` attribute, rendered style, node-view `style.cssText`) passes through `sanitizeStyle()`. Width, colours, borders, alignment, height and vertical alignment are kept. `url()`, overlays and extra declarations are removed.

### 2.9 Format Painter
Defined in [src/editor/menu/setupFormatPainter.ts](../src/editor/menu/setupFormatPainter.ts):
- When active, traverses all descendant nodes in the selected text slice, aggregates their formatting marks into a `copiedMarks` list, and marks the painter button as active.
- Listens for the user's subsequent selection (via `mouseup` or arrow keys).
- Applies all copied marks across the new selection using `editor.chain().setMark(type, attrs)` and resets state.

### 2.10 Floating Contextual Table Toolbar
Defined in [src/editor/menu/tables.ts](../src/editor/menu/tables.ts):
- Reactively monitors selection updates via `editor.on('selectionUpdate')` and scroll events on `.tiptap-editor`.
- When the cursor enters a table (`editor.isActive('table')`), dynamically displays a floating toolbar `.wolken-floating-table-toolbar` positioned directly above the active `.tableWrapper`.
- Automatically clamps horizontal coordinates within editor viewport boundaries and docks within viewport when scrolled.
- Features quick one-click actions: Add Row Above/Below, Delete Row, Add Col Left/Right, Delete Col, Merge Cells (state-aware), Split Cell, Toggle Header Row/Col, Table Properties, Cell Properties, and Delete Table.
- Automatically dismisses when selection leaves the table or the table is deleted.

### 2.11 Floating Quick Actions Bar for Text Selection
Defined in [src/editor/menu/quickActionsText.ts](../src/editor/menu/quickActionsText.ts):
- Listens to `selectionUpdate`, `transaction`, `focus`, and `scroll` events within the editor container.
- Renders `.wolken-quick-actions-bar` anchored to the exact bounding box of native text selections (`window.getSelection().getRangeAt(0).getBoundingClientRect()`).
- Flips below selection if the text is near the top edge of the editor container, and clamps within container horizontal bounds.
- Provides immediate access to:
  - Text Style select dropdown (`Normal`, `H1`, `H2`, `H3`, `Quote`)
  - Inline marks: Bold (`Ctrl+B`), Italic (`Ctrl+I`), Underline (`Ctrl+U`), Strikethrough, Inline Code
  - Utilities: Link dialog, Highlight toggle, Ask AI shortcut, Clear formatting
- Uses `mousedown` `preventDefault()` to prevent losing selection focus on click.
- Configurable via `quickActions` option (`quick-actions` attribute).

### 2.12 Floating Link Popup & Protected Navigation
Defined in [src/editor/menu/addLink.ts](../src/editor/menu/addLink.ts):
- Intercepts clicks on all anchor elements inside the editor DOM.
- **Redirection Safeguard**: Standard clicks call `preventDefault()` to ensure links never navigate the page away from the editor.
- **Ctrl+Click Redirection**: Holding `Ctrl` (or `Cmd` on macOS) while clicking a link safely follows the link in a new browser tab (temporary `<a target="_blank" rel="noopener noreferrer">` click, never a popup window) or smooth-scrolls to local anchor IDs.
- **Link Bubble Popup**: A floating pill `.wolken-link-bubble-popup` appears upon clicking or focusing any link, providing a destination preview, Edit button (launches pre-filled modal), Copy button, Open button, and Unlink button.
- **Pre-populated In-Place Editing**: Opening the Link dialog on an existing link populates its current URL, anchor, text, and target checkbox, enabling lossless in-place link editing. Double-clicking any link also triggers this dialog.

### 2.13 Block-Level Line Height Extension
Defined in [src/editor/extensions/lineHeight.ts](../src/editor/extensions/lineHeight.ts):
- Implements TinyMCE-style line-height control stored as a block attribute across `paragraph`, `heading`, and `blockquote` nodes, rendered as inline `style="line-height: ..."`.
- Supported choices: `1`, `1.1`, `1.2`, `1.3`, `1.4`, `1.5`, `2` (with `↕` to unset).
- Employs strict input normalization (`normalizeLineHeight`) accepting safe unitless values (up to 10), `px` (up to 500), `em`/`rem` (up to 10), and `%` (up to 1000) while dropping unsafe constructs.
- Integrates reactive dropdown synchronization (`src/editor/menu/setupLineHeight.ts`) that shows the active block's line-height or dynamically mounts custom values from pasted/loaded HTML.

### 2.14 Enhanced Image Tool & Resizable NodeView
Defined in [src/editor/extensions/imageResizeExtension.ts](../src/editor/extensions/imageResizeExtension.ts) and [src/editor/plugin/resizableImageView.ts](../src/editor/plugin/resizableImageView.ts):
- **Unified Insert / Edit Modal**: Clicking the toolbar Image button or double-clicking an image opens a modal prefilled with current URL, Alt text, Width, and Height.
- **In-Place Update**: When an image is selected, the modal submits with an **Update Image** action that updates attributes directly via `updateAttributes('resizableImage', attrs)` without duplicating the node.
- **Staged File Upload**: File picker uploads stage the URL and auto-populate Alt text with the file name; clicking Update or Insert commits the changes.
- **Responsive Aspect Ratio**: Sets CSS `aspect-ratio: width / height` on `<img>` elements alongside width, keeping explicit dimensions responsive when `max-width: 100%` clamps images wider than the editor.
- **Selection Preservation**: Re-selects the image node via ProseMirror `NodeSelection` after drag resizing and updates, displaying an active blue outline (`outline: 2px solid #2563eb`).
- **Markdown Input Rule**: Converts typed `![alt](src)` directly into a `resizableImage` node.

## PasteCleanup, PasteRtf

- `pasteCleanup.ts` (`cleanPastedHTML`) runs inside `SanitizePaste` before `sanitizeHTML`.
- `PasteRtf` (`pasteRtf.ts`, converter `rtf.ts`) pastes `text/rtf` when no `text/html` exists; Ctrl/Cmd+Shift+V pastes plain text.
- `ResizableImage` parses and renders Markdown `![alt](src)`.
