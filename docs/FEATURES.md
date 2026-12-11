# Complete Features Catalog

This document provides an exhaustive catalog of all built-in features, tools, extensions, and capabilities of the **Wolken Rich Text Editor** (`wolken-rich-text-editor`).

---

## 📋 Comprehensive Feature Matrix

| Category | Feature | Options / Sub-features | Toolbar Trigger | Underlying Tech / Extension |
| :--- | :--- | :--- | :--- | :--- |
| **Encapsulation** | Shadow DOM Isolation | Complete host CSS isolation per editor; independent editors on one page | Automatic | Open shadow root, `.wolken-root` (`all: initial`, `contain: layout`) |
| **Encapsulation** | Web Component | Custom element `<wolken-rich-text-editor>` | Automatic | Custom Elements v1 API |
| **Encapsulation** | Height Auto-fit | The element grows with its content | Automatic | Normal block layout |
| **Encapsulation** | Drag-to-Resize | Vertical manual height resize handle | Footer icon | Pointer/Mouse drag handler |
| **Encapsulation** | Fullscreen Mode | Distraction-free full-viewport toggle | `expand` button | In-page overlay + `fullscreen` event |
| **History** | Undo / Redo | Step-by-step history traversal | `undo-2`, `redo-2` | `@tiptap/starter-kit` History |
| **Formatting** | Bold | Inline bold styling (`<strong>`) | `bold` button | `StarterKit` Bold (`Ctrl+B`) |
| **Formatting** | Italic | Inline italic styling (`<em>`) | `italic` button | `StarterKit` Italic (`Ctrl+I`) |
| **Formatting** | Underline | Inline underline styling (`<u>`) | `underline` button | `@tiptap/extension-underline` |
| **Formatting** | Strikethrough | Strikethrough styling (`<s>`) | `strikethrough` | `StarterKit` Strike |
| **Formatting** | Subscript / Superscript | Subscript (`<sub>`) & Superscript (`<sup>`) | `subscript`, `superscript` | `@tiptap/extension-subscript/superscript` |
| **Formatting** | Inline Code | Monospace code snippet (`<code>`) | `toggle-code` (`</>`) | `StarterKit` Code |
| **Formatting** | Clear Formatting | Strips all formatting from selection | `clear-formatting` (`Tx`) | `clearFormatting.ts` |
| **Formatting** | Quick Actions Bar | Floating text selection bar (style, bold, italic, underline, strike, code, link, highlight, AI, clear) | Text Selection | `.wolken-quick-actions-bar` |
| **Formatting** | Smart Reset on Enter | Resets formatting on Enter in paragraphs | Keyboard `Enter` | `ClearMarksOnEnter` keymap |
| **Typography** | Headings | Paragraph, Heading 1 to 6 | `Headings` dropdown | `AlignedHeading` node (synced) |
| **Typography** | Font Size | 12px default; 14px, 16px, 18px, 20px, 24px, 28px, 32px | `Font Size` dropdown | TextStyleKit `fontSize` (`textStyle` mark) |
| **Typography** | Font Family | Arial, sans-serif default; 20 curated system/web fonts | `Font Family` dropdown | TextStyleKit `fontFamily` (`textStyle` mark) |
| **Typography** | Line Height | 1, 1.1, 1.2, 1.3, 1.4, 1.5, 2 (TinyMCE block attribute) | `Line Height` dropdown | `LineHeight` extension (synced) |
| **Typography** | Capitalization | Uppercase, Lowercase, Capitalize | `Capitalization` dropdown | `capitalizationMenu.ts` (synced) |
| **Color** | Text Color | Swatch palette + custom `@jaames/iro` hex picker | `text-color` ('A' bar) | TextStyleKit `color` (`textStyle` mark) + `colorPicker.ts` |
| **Color** | Highlight Color | Background text highlighting palette | `highlight-color` (pen) | `@tiptap/extension-highlight` |
| **Lists** | Bullet Lists | Default (nested), Disc, Circle, Square | `Bullet List` split button + tile picker | `ExtendedBulletList` (synced) |
| **Lists** | Ordered Lists | Decimal, Lower/Upper Alpha, Lower Greek, Lower/Upper Roman | `Numbered List` split button + tile picker | `ExtendedOrderedList` (synced) |
| **Lists** | Task Lists (Checklist) | Interactive checkboxes with nested items | `checklist` (checkbox) | `TaskList` & `TaskItem` |
| **Layout** | Text Alignment | Left, Center, Right, Justify | 4 alignment buttons | `TextAlign` & `AlignedParagraph` |
| **Layout** | Indent & Outdent | 40px steps up to 8 levels (blocks & lists) | `indent`, `outdent` | `Indent` extension (`sinkListItem`/`liftListItem`) |
| **Layout** | Text Direction | Left-to-Right (LTR) & Right-to-Left (RTL) | `left-to-right`, `right-to-left` | `TextDirection` extension |
| **Layout** | Horizontal Rule | Visual separator divider line (`<hr>`) | `horizontal` | `StarterKit` HorizontalRule |
| **Layout** | Page Break | Printable page divider (`@media print`) | `page-break` (dashed) | `PageBreak` node |
| **Blocks** | Code Block (Syntax) | Lowlight syntax highlighting (JS, TS, Python, CSS, etc.) | `code-xml` button | `CodeBlockLowlight` (`lowlight`) |
| **Blocks** | Blockquote | Styled block quotation (`<blockquote>`), toolbar button, quick-actions "Quote", `> ` input rule | `quote` button | `AlignedBlockquote` (extends Tiptap Blockquote) |
| **Markdown** | Markdown Support | Shortcuts, Markdown paste, lossless block fallback, format="markdown" | Keyboard / API | `@tiptap/markdown`, `MarkdownPaste`, `createMarkdownDocument()` |
| **Tables** | Interactive Grid | Hover drag-to-size grid (up to 8x10) | `table` button | Grid dropdown below button + `TableWithAttrs` |
| **Tables** | Floating Contextual Toolbar | Floating bar anchored to table with row/col/cell/prop actions | Contextual Selection | `.wolken-floating-table-toolbar` |
| **Tables** | Add / Delete Rows | Add row before/after, delete selected row | Floating Table Bar | Table Kit commands |
| **Tables** | Add / Delete Columns | Add col before/after, delete selected column | Floating Table Bar | Table Kit commands |
| **Tables** | Merge / Split Cells | Merge selected cells, split merged cell | Floating Table Bar | Table Kit commands |
| **Tables** | Header Row / Column | Toggle header row, toggle header column | Floating Table Bar | Table Kit commands |
| **Tables** | Table Properties | Width, alignment, bg color, border color/width, spacing | Floating Table Bar | `TableWithAttrs` & style parser |
| **Tables** | Cell / Row Properties | Cell/row bg color, vertical/horiz align, width, height | Floating Table Bar | `TableCellWithAttrs`, `TableRowWithAttrs` |
| **Tables** | Delete Table | Deletes entire active table | Floating Table Bar | Table Kit commands |
| **Media** | Resizable Image | 4 corner resize handles, aspect ratio responsive scaling, visual selection outline | Dbl-click / Handles | `ResizableImage` NodeView |
| **Media** | Image Tool & Edit Dialog | Insert / Edit modal with Width, Height, staged file upload, and in-place update | `image-upload` button | `openImageModal` + `ResizableImage` |
| **Media** | Video Embedding | YouTube (start time, nocookie), Vimeo, HTML5 (.mp4, .webm, .mov); click-to-play cards, the player loads on play | `media-upload` (video) | `Video` extension with corner handles, `createVideoCard` |
| **Media** | Audio Embedding | HTML5 Audio (.mp3, .ogg, .wav) with player | `media-upload` (video/audio) | `InsertMedia` -> `AudioNode` |
| **Media** | Media Typing Safeguard | Typing with media selected keeps media and inserts text after | Automatic | `KeepMediaOnType` extension |
| **AI** | Ask AI | Prompt presets, custom instruction, preview, replace/insert | `ai-ask` (sparkles) | `setupAiAsk.ts` + `onAiAsk` hook |
| **Editing** | Character Limit | Enforced limit with paste trimming & edit preservation | Automatic | `CharacterLimit` extension |
| **Navigation** | Hyperlinks | Insert/edit link, contextual popup on click, Ctrl+click to redirect | Click / `add-link` button | `setupAddLink.ts` + `@tiptap/extension-link` |
| **Navigation** | Anchors | Insert `<span id="...">` with ID validation | `add-anchor` button | `AnchorMark` mark |
| **Navigation** | Table of Contents | Auto-indexes H1-H6 with jump links | `toc` button | `TableOfContents` + smooth scroll |
| **Tools** | Format Painter | Copy formatting & apply to next selection | `format-painter` button | `setupFormatPainter.ts` |
| **Tools** | Search & Replace | Find Next, Replace, Replace All, Counter | `open-search-dialog` | `setupSearchReplace.ts` |
| **Tools** | HTML Source Editor | Full Ace Editor with syntax highlighting | `source-code` button | Embedded Ace Editor (Monokai) |
| **Tools** | Preview Mode | Read-only modal previewing sanitized HTML | `preview` button | `showPreview.ts` |
| **Tools** | Special Characters | Tabbed Emoji, Symbols, and Math picker | `insert-emoji-char` (smile) | `addEmojisAndCharacters.ts` |
| **Tools** | Insert Date & Time | Current formatted timestamp insertion | `insert-datetime` button | `insert-datetime` handler |
| **Visual Aids** | Visual Blocks | Outlines borders on all block elements | `layout-panel-top` | `VisualBlocks` extension |
| **Visual Aids** | Visual Characters | Displays hidden paragraph/space marks | `pilcrow` button | `VisualCharacters` extension |
| **Footer** | Live Word & Character Count | Real-time word and character counter (`Words: X · Characters: Y` with character limit support) | Footer element | `@tiptap/extension-character-count` & `setupWordCount.ts` |
| **Security** | HTML Sanitization | DOMPurify allow-list (tags, attributes), URL policy, CSS policy, YouTube/Vimeo-only iframes | Automatic | `sanitizeHTML()` |
| **Security** | Empty-Tag Clean-up (formerly anti-WAF) | Drops empty `<p>`/`<div>` and `<img>` without `src` inside the sanitizer (no regex post-processing) | Automatic | `sanitizeHTML()` hooks |
| **Security** | Paste / Drop Sanitization | Clipboard and dropped HTML sanitized before parsing; blank lines kept; nesting capped at 256 levels | Automatic | `SanitizePaste` |
| **Security** | Schema-Level Validation | Image/audio/video/iframe URLs and table styles validated on parse, render and commands | Automatic | `urlPolicy.ts`, `sanitizeStyle()` |
| **Security** | No Runtime Script Loading | Bundled Lucide/iro/Ace; works under a strict host CSP without inline script | Automatic | `vendor.ts` |

---

## 1. Core Architecture & Isolation Features

### 1.1 Shadow DOM Encapsulation
- Each `<wolken-rich-text-editor>` renders into its own open shadow root (`element.shadowRoot`). The editor UI sits in a `.wolken-root` wrapper with `all: initial`, so nothing inherited from the page (font, colour, direction, …) reaches it.
- Several editors on one page are independent: IDs, dialogs, dropdowns, find & replace terms and the format painter are per editor.
- Prevents CSS leakage: styles from the host application (e.g. Tailwind, Bootstrap resets) never distort editor typography or toolbar buttons.
- Styles from the editor (`style.css`) never leak into the host application.
- **No Runtime Script Loading**: Lucide icons, the iro colour picker and Ace are bundled, so the editor works offline and under a strict CSP. Shadow DOM isolates CSS, not script: the host page's CSP is the script policy and must not allow inline script (see [Security Architecture](./SECURITY_ARCHITECTURE.md)).

### 1.2 Web Component Native API
- Custom element `<wolken-rich-text-editor>` can be placed directly in HTML markup or integrated seamlessly with React, Next.js, Angular, and Vue.
- Automatically observes HTML attributes (`disabled`, `height`, `show-toolbar`, `display-word-count`, `resize`, `css-files`, etc.).

### 1.3 Asynchronous API Buffering
- Any method called on the custom element (`setContent`, `getContent`, `enable`, `onUpdate`, etc.) before the editor has finished initializing returns a `Promise` that resolves once initialization completes, preventing race conditions.

### 1.4 Dynamic Height Auto-fit & Manual Resizing
- **Auto-fit**: The element is a normal block that grows with its content (toolbar, editor area of `height`, footer), so there are no double scrollbars.
- **Manual Resize**: When the `resize="true"` attribute is active, an interactive drag handle appears in the footer, allowing users to vertically drag and scale the editor with a minimum height safeguard. The drag also ends when the mouse is released outside the editor.

### 1.5 In-Page Fullscreen Overlay
- Pressing the **Fullscreen** button toggles a distraction-free fullscreen mode for this editor.
- **In-page overlay**: The `<wolken-rich-text-editor>` element is pinned over the page (`position: fixed`, `100vw` / `100vh`, `z-index: 2147483647`). The browser does not enter native fullscreen, so users can still switch browser tabs and windows.
- **`fullscreen` event**: A bubbling, composed `CustomEvent` with `detail: { fullscreen: boolean }` is dispatched on the element on every enter/exit, for custom handling.
- **Responsive Flex Canvas**: In fullscreen mode, `.tiptap-editor` dynamically flexes to fill 100% of the viewport height between the toolbar and footer, 
- **Escape Key & Live Icon Synchronization**: Easily exit via the `Esc` key or the fullscreen button, dynamically toggling icons between expand and collapse.

---

## 2. Text Formatting & Typography Features

### 2.1 Basic & Inline Formatting
- **Bold (`strong`)**: Toggles bold font weight (`Ctrl+B`).
- **Italic (`em`)**: Toggles italic font slant (`Ctrl+I`).
- **Underline (`u`)**: Toggles text underline (`Ctrl+U`).
- **Strikethrough (`s`)**: Toggles horizontal line across text.
- **Subscript (`sub`)**: Renders text below the baseline (ideal for formulas like $\text{H}_2\text{O}$).
- **Superscript (`sup`)**: Renders text above the baseline (ideal for exponents like $E = mc^2$).
- **Inline Code (`code`)**: Formats text with a monospace font and background badge.
- **Clear Formatting**: Instantly removes all marks, font styles, and colors from selected text.

### 2.2 Smart Formatting Reset on Enter (`ClearMarksOnEnter`)
- When pressing `Enter` inside a regular paragraph, the editor splits the block and clears formatting marks so the new line begins with standard formatting.
- Intelligently bypasses list items (`<li>`), task items, and headings to allow continuous list writing.

### 2.3 Headings Suite
- Dropdown support for **Paragraph**, **H1**, **H2**, **H3**, **H4**, **H5**, and **H6**.
- Keyboard shortcuts (Ctrl/Cmd+Alt+1…6) and Markdown-style input rules (`# `, `## `, …) come from Tiptap's Heading extension.
- (A "large `<p>` becomes a heading" import heuristic was documented here earlier but was never in effect; it has been removed from the code. Imported `<p>` elements stay paragraphs.)

### 2.4 Typography Controls
- **Font Sizes**: Select from `12px`, `14px`, `16px`, `18px`, `20px`, `24px`, and `28px`.
- **Font Families**: 20 pre-configured fonts:
  - Sans-Serif: *Arial, Helvetica, Trebuchet MS, Verdana, Roboto, Open Sans, Lato, Montserrat, Oswald, Poppins, Noto Sans, Source Sans Pro*
  - Serif: *Times New Roman, Georgia, Merriweather, Playfair Display*
  - Monospace: *Courier New, Lucida Console, Fira Code*
  - Cursive: *Comic Sans MS*
- **Capitalization Transform**: Quickly convert selected text to `Uppercase`, `Lowercase`, or `Capitalize`.

### 2.5 Floating Quick Actions Bar for Text Selection
- Automatically appears directly above or below highlighted text selections.
- Provides immediate one-click access to Style / Heading levels (`Normal`, `H1`, `H2`, `H3`, `Quote`), Bold, Italic, Underline, Strikethrough, Inline Code, Link dialog, Highlight toggle, Ask AI shortcut, and Clear Formatting.
- Dynamically maintains selection and active state synchronization, with viewport boundary clamping and smooth auto-docking. Can be toggled via `quickActions` / `quick-actions`.

---

## 3. Color Management

### 3.1 Text Color Picker
- Clicking the **Text Color** button displays a floating palette with quick swatches (primary colors, dark shades, light tones).
- Features an embedded **`@jaames/iro`** color picker with an interactive Color Box and Value Slider for selecting any custom HEX or RGB color.

### 3.2 Highlight Background Color
- Floating highlight palette offering pastel yellow, green, blue, pink, and orange tones.
- Applies clean, high-visibility background highlighting without distorting text styles.

---

## 4. Lists & Document Hierarchy

### 4.1 Extended Bullet Lists
The **Bullet List** split button toggles a bullet list; its arrow opens a 4-tile visual picker:
- **Default** (no inline style; nested levels follow `•` → `○` → `■`)
- **Disc** (`•`)
- **Circle** (`○`)
- **Square** (`■`)

Dash and Checkmark are no longer offered in the picker; existing content using them still renders.

### 4.2 Extended Ordered Lists
The **Numbered List** split button toggles an ordered list; its arrow opens a 3×2 visual picker of 6 numbering formats:
- **Decimal** (`1, 2, 3...`)
- **Lower Alpha** (`a, b, c...`)
- **Upper Alpha** (`A, B, C...`)
- **Lower Roman** (`i, ii, iii...`)
- **Upper Roman** (`I, II, III...`)
- **Lower Greek** (`α, β, γ...`, `lower-greek`)

### 4.3 Task Lists (Checklists)
- Interactive checklists rendered with functional checkboxes (`<ul data-type="taskList">`).
- Supports nested sub-tasks, multi-level checklists, and keyboard navigation.

---

## 5. Layout, Alignment & Direction

- **Text Alignment**: Supports **Left**, **Center**, **Right**, and **Justify** across paragraphs, headings, and blockquotes.
- **Directional Support**: Bi-directional editing with **Left-to-Right (LTR)** and **Right-to-Left (RTL)** commands.
- **Horizontal Rule (`<hr>`)**: Adds clean divider rules between sections.
- **Printable Page Breaks**:
  - Inserts `<div data-page-break="" class="page-break"></div>`.
  - Configured with print CSS (`page-break-before: always`) to force physical page separations when printing or exporting to PDF.

---

## 6. Table Operations

Comprehensive table editing powered by `@tiptap/extension-table` and `TableWithAttrs`:
- **Interactive Grid Inserter**: Hover drag-to-size grid (up to 8x10) to visually choose table dimensions; the size readout ("3 × 4 (rows × columns)") is shown below the grid. Opens as a plain dropdown directly below the Insert Table button (no modal overlay) and closes on selection, outside click, or Escape.
- **Two-Row Toolbar with Overflow Button**: The main toolbar shows two rows by default. When items need more, a three-dots button appears at the right end of row 2 and expands/collapses the remaining rows.
- **Floating Contextual Toolbar**: Appears directly below the active table whenever the cursor is in a table or any cell is clicked (pinned to the bottom of the visible area when the table is taller than the view), with quick actions for Row Above/Below/Delete, Column Left/Right/Delete, Merge/Split Cells, Toggle Header Row/Col, Table Properties, Cell Properties, and Delete Table.
- **Add / Delete Rows**: Inserts a new row before or after, or deletes the active row.
- **Add / Delete Columns**: Inserts a new column before or after, or deletes the active column.
- **Merge & Split Cells**: Merges multi-cell selections or splits previously merged cells.
- **Table & Cell Properties**: Table width, alignment, background color and border width/color (the border is applied to every cell). Cell background, horizontal and vertical alignment, border, and column width (pixel widths set the whole column; percentages are inline). Cell properties apply to every selected cell.

- **Table Layout & Resizing**: New tables are `100%` wide with collapsed borders (no cell spacing) and a fixed layout. Drag the corner handle (shown on hover or when the table is active) to resize the table width; a live % badge shows the size, stored as a percentage of the editor width. Columns stay resizable by dragging their borders.
- **Delete Table**: Completely removes the active table structure.

---

## 7. Media & Embed Management

### 7.1 Image Tool & Resizable Images (`ResizableImageView`)
- **Main Image Button Dual Behavior**: Clicking the Image toolbar button when an image is selected opens a prefilled **Edit Image** dialog; without an active image selection, it opens the **Insert Image** modal.
- **Visual Selection Outline**: Clicking an image highlights it with an active blue outline (`outline: 2px solid #2563eb`), synchronizing the toolbar Image button's pressed state.
- **Prefilled Dimensions & Attributes Modal**: Includes fields for Image URL, Alternative Text (Alt), Width (px), and Height (px) with automatic aspect ratio scaling.
- **Replacement & Staged File Upload**: Uploading a file stages the URL and auto-populates Alt text with the file name; clicking **Update** edits the image in-place without duplicating nodes, while **Cancel** leaves the document unchanged.
- **Responsive Aspect Ratio**: Applies CSS `aspect-ratio` dynamically alongside width, keeping explicit dimensions responsive when `max-width: 100%` clamps large images.
- **Corner Handles**: Images feature 4 visible corner drag handles (`top-left`, `top-right`, `bottom-left`, `bottom-right`) with post-drag selection preservation.
- **Double-Click Edit Modal**: Double-clicking any image directly opens the prefilled Edit Image dialog.
- **Drag-and-Drop & Paste**: Dragging files or pasting images from clipboard (several images in one paste are all inserted, at the paste position) automatically processes and inserts them via `onImageUpload` or inline data URLs. Without `onImageUpload`, PNG, JPEG, GIF, WebP, AVIF and BMP files up to 10 MB are inlined, and SVG files are converted to PNG (inline SVG can carry script). Larger files need `onImageUpload`.
- **URL Validation**: Image sources must be http(s), relative, or base64 raster `data:` URIs. The Insert Image dialog reports unsupported URLs instead of inserting them.
- **Markdown Typing Rule**: Typing `![alt](src)` automatically parses into an inline resizable image node.

### 7.2 Video & Audio Embeds
The **Add Media** button accepts any URL and automatically routes it to the appropriate player:
- **Click-to-play**: in the editor and the preview, YouTube and Vimeo embeds show a card (YouTube: the video's thumbnail from `i.ytimg.com`; Vimeo: a neutral placeholder) with a play button and the provider name. The sandboxed player loads only when the user clicks play (or presses Enter/Space on the button), with autoplay. Playing is not an edit: `getContent()` still returns the player `<iframe>` markup, unchanged.
- **YouTube**: Rewrites watch URLs (`youtube.com/watch?v=...` or `youtu.be/...`) into responsive sandboxed players.
- **Vimeo**: Rewrites video URLs (`vimeo.com/...`) into embedded video players.
- **HTML5 Video**: Direct video links (`.mp4`, `.webm`, `.mov`) embed via iframe player.
- **HTML5 Audio**: Audio links (`.mp3`, `.ogg`, `.wav`) embed via `<audio controls>` (http(s) or relative URLs only).
- **Embed Security**: Only YouTube (normalized to `youtube-nocookie.com`) and Vimeo players are embedded, with a fixed `sandbox` (no top-level navigation, forms or modals). Other `<iframe>`/`<embed>` content in pasted or imported HTML is removed.

---

## 8. Navigation & Links

### 8.1 Hyperlink System & Floating Link Popup
- **Click Protection**: Clicking a link in the editor does NOT trigger page redirection or break the editing session.
- **Ctrl+Click Redirection**: Holding `Ctrl` (or `Cmd` on Mac) while clicking a link safely follows the link, opening it in a new browser tab (never a separate popup window).
- **Floating Link Bubble Popup**: Clicking any link in the editor displays a floating bubble `.wolken-link-bubble-popup` anchored directly to the link, offering:
  - Clickable URL preview.
  - **Edit**: Opens the pre-populated Edit Link modal.
  - **Copy**: Copies the target URL to clipboard with confirmation indicator.
  - **Open**: Opens the link in a new browser tab (not a popup window). Clicking the URL preview does the same.
  - **Unlink**: Removes the link mark in one click.
- **Double-Click**: Double-clicking any link directly opens the full Edit Link dialog.
- **Insert/Edit Link Modal**: Pre-populates existing URL, display text, anchor, and `_blank` target checkbox when opened on an active link, allowing lossless in-place updates.

### 8.2 Document Anchors (`<span id="...">`)
- Insert internal jump anchors with strict ID validation (`/^[A-Za-z][A-Za-z0-9-_:.]*$/`).
- Anchors are searchable and linkable via the `#anchor-id` syntax.

### 8.3 Auto-Generated Table of Contents
- Clicking the **TOC** button parses all headings (`H1` to `H6`) in the current document.
- Generates a styled `<blockquote>` containing linked list items.
- Built-in click listener enables smooth scrolling directly to the target heading when clicked.

---

## 9. Developer & Productivity Tools

### 9.1 Format Painter
- Select formatted text and click **Format Painter** to copy all active marks (bold, font, size, color).
- Select any destination text to apply the copied formatting automatically.
- Clicking it without a selection shows a short, non-blocking hint under the button ("Select text to copy formatting from.") instead of a blocking browser alert.

### 9.2 Find & Replace
- Floating search dialog with **Find Next**, **Replace**, and **Replace All**.
- Displays real-time match count.
- Highlights all occurrences in the document canvas.

### 9.3 Embedded Ace HTML Source Code Editor
- Click the **Source Code** button to open the full raw HTML in an embedded **Ace Editor**.
- Features syntax highlighting, Monokai theme, 2-space indentation, and live autocompletion. Ace is bundled. Its HTML syntax-check worker (gutter warnings) is disabled because it loaded code at runtime.
- Sanitizes HTML via `sanitizeHTML()` before committing changes back to the editor document. HTML over 50,000,000 characters is refused with an error and the document is kept.

### 9.4 Read-Only Document Preview
- Click **Preview** to view the document in a clean, read-only overlay simulating end-user display. The preview is static HTML/CSS built from sanitized output.
- Fully rendered with all typography, embeds, and tables active.

### 9.5 Special Characters & Emoji Picker
- Tabbed picker dialog with three categories:
  - **Emoji**: Popular reaction emojis (😀, 😂, 😍, 😎, 👍, 🎉, ❤️, 🔥)
  - **Symbols**: Copyright, registered, trademark, bullet points, infinity (©, ®, ™, ✓, ∞, §, ¶, •)
  - **Math**: Mathematical symbols (+, -, ×, ÷, =, ≠, <, ≥)

### 9.6 Insert Date & Time
- Instantly inserts the current localized date and time stamp at cursor position.

### 9.7 Visual Aids
- **Visual Blocks**: Toggles dotted outlines around all block elements (paragraphs, headings, blockquotes, divs) to help users understand document structure.
- **Visual Characters**: Toggles visibility markers for invisible linebreaks and paragraph ends.

---

## 10. Security & Sanitization Features

### 10.1 DOMPurify Allow-List
- Every HTML input (`setContent`, initial content, paste/drop, source dialog) and output (`getContent`, preview) is sanitized through **DOMPurify** with explicit tag and attribute allow-lists.
- Forbids `<script>`, `<svg>`, `<math>`, `<object>`, `<embed>`, `<form>`, `<button>`, `<style>`, `<link>`, `<meta>`, `<base>` and `<template>`. `<iframe>` survives only for YouTube/Vimeo players, and `<input>` only as a task-list checkbox.
- Removes every inline event handler (allow-list, not a deny-list).
- URL policy: links allow http(s), mailto, tel, ftp, relative and `#anchor`; media allows http(s) and relative; images also allow base64 raster `data:` URIs. `javascript:`, `vbscript:`, SVG/HTML `data:` URIs and unknown schemes are removed, including obfuscated forms.
- CSS policy: only formatting properties; no `url()`, `@import`, `expression`, `behavior`, or positioning outside video embeds.
- Links with `target` get `rel="noopener noreferrer"`.
- Untrusted HTML longer than 50,000,000 characters is refused.

### 10.2 Empty-Tag Clean-up (formerly `removeWAFTraps`)
- Automatically cleans empty `<p>` and `<div>` tags (not on paste, so pasted blank lines are kept).
- Removes orphaned `<img>` tags missing a `src` attribute.
- Cleans TinyMCE bogus `<br data-mce-bogus="1">` remnants.
- Runs inside the sanitizer's DOM pass; the sanitized string is never rewritten afterwards.

### 10.3 Further Layers
- Schema-level validation of URLs and styles for paste, Markdown, commands and stored JSON.
- No runtime script loading; the host page's CSP (without inline script) is the script policy. See [Security & Sanitization](./SECURITY_AND_SANITIZATION.md) and [Security Architecture](./SECURITY_ARCHITECTURE.md).

---

## 11. Customization & Extensibility

- **Custom Stylesheet Injection (`css-files`)**: Inject custom brand CSS files (http(s) or relative URLs) into the editor's shadow root (they style only that editor).
- **Extensible Architecture**: Easy step-by-step workflow for adding custom Tiptap extensions or new toolbar buttons (see [Development & Contributing Guide](./DEVELOPMENT_AND_CONTRIBUTING.md)).
- **Event Subscriptions**: Subscribe to lifecycle hooks (`ready`, `onUpdate`, `onFocus`, `onBlur`, `onPaste`, `onDrop`) for seamless integration with reactive state managers.

### Paste from Office, WordPad and the web

Pasted HTML is normalized before sanitizing (`pasteCleanup.ts`): Word/PowerPoint list paragraphs become real lists, class based styles (Excel) are inlined, cell fills, highlights, borders, task lists, page breaks and legacy attributes are converted. `text/rtf` without HTML (WordPad) is converted by `rtf.ts`. Clipboard HTML wins over the accompanying picture.
