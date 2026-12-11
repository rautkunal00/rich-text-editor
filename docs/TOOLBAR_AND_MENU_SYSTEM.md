# Toolbar & Menu System Documentation

The **Wolken Rich Text Editor** features an extensive, customizable toolbar and modular menu system. The toolbar is constructed dynamically inside the editor's shadow root and synchronizes its state with the active ProseMirror document selection.

---

## 1. Toolbar Architecture

The toolbar is constructed by `createToolbar(editor)` in [src/editor/toolbar.ts](../src/editor/toolbar.ts) and attached prior to the editor content area.

```mermaid
flowchart TD
    Config["toolbarConfig: ToolbarItem[]"] --> Builder["createToolbar()"]
    Builder -->|type: 'button'| RenderButton["Create <button id='{id}-btn'> + SVG icon (icons.ts)"]
    Builder -->|type: 'select'| RenderSelect["Create <select id='{id}'> + Options"]
    Builder -->|type: 'palette'| RenderPalette["Create Color Palette Button + Iro Picker (bundled)"]
    
    InitMenu["initMenu() in src/editor/initMenu.ts"] --> BindHandlers["Binds 30+ Action Handlers"]
    BindHandlers --> RenderButton
    BindHandlers --> RenderSelect
    BindHandlers --> RenderPalette

    EditorEvents["editor.on('selectionUpdate')"] --> Sync["syncToolbarState()"]
    Sync -->|Toggle .active class| ActiveButtons["Bold, Italic, Underline, Alignment, etc."]
```

### ToolbarItem Data Contract
```typescript
export type ToolbarItem =
    | { type: 'divider' }
    | {
        type: 'button' | 'select' | 'palette';
        id: string;
        label: string;
        icon?: string;
        options?: string[];
    };
```

### 1.1 Self-Contained SVG Icon Registry (`src/editor/icons.ts`)
The toolbar employs a zero-dependency, self-contained SVG icon registry (`TOOLBAR_ICONS` in `src/editor/icons.ts`) that guarantees:
- **Zero External Network Latency**: Icons render immediately upon mounting without waiting for external CDN fetches or script executions.
- **Offline & Air-gapped Reliability**: Functions 100% offline and in strict Content Security Policy (CSP) enterprise networks without missing icons or empty `<i>` tags.
- **Accurate Icon Semantics**:
  - `media-upload-btn`: Displays a video camera SVG for YouTube, Vimeo, and HTML5 video/audio embeds (replacing the generic file-image icon).
  - `insert-emoji-char-btn`: Displays a smiley face SVG for emojis and special symbols (replacing the footnote asterisk).
  - `page-break-btn`: Displays a dashed page separator SVG (replacing table split).
  - `toggle-code-btn`: Displays `</>` inline code SVG (replacing code block curly braces).
  - `text-color-btn`: Displays typographic 'A' with a bottom color indicator line.
  - `clear-formatting-btn`: Displays 'Tx' with clear stroke.
  - `ai-ask-btn`: Displays sparkles with an elevated 'Ask AI' pill badge.
- **Modern UI Sizing & Alignment**: All buttons and selects are unified at 28px height, 4px border radius, borderless (selects show a transparent background with a chevron and a `#e2e8f0` background on hover, plus a blue ring on keyboard focus), with `#f8fafc` toolbar background, `#e2e8f0` dividers, and active `#dbeafe` blue highlights.

---

### 1.1a Styled Dropdown Option Lists (`src/editor/shared/selectDropdown.ts`)

The OS draws a native `<select>`'s open option list, and CSS can't restyle it. `enhanceSelect()` (called for every toolbar `<select>` in `toolbar.ts`) keeps the `<select>` as the visible trigger and source of truth, but blocks its native popup and opens `.toolbar-dropdown-menu` instead:

- Rebuilt from the live `<option>`s on every open, so options that menu modules add at runtime (custom font size, family or line height) are listed. Per-option previews (font family, size, weight, text transform) are kept.
- The current value is highlighted (`.selected`, blue with a check mark); the hovered or keyboard-active row uses `.active`.
- Picking sets `select.value` and dispatches `change`, so the setup modules (`heading.ts`, `setupFontFamily.ts`, `setupFontSize.ts`, `setupLineHeight.ts`, `capitalizationMenu.ts`) are unchanged.
- Keyboard: ↓/↑/Enter/Space/F4 open; ↓/↑/Home/End move; Enter/Space pick; Escape/Tab close. Outside click, scroll and resize also close it. Mouse-down is prevented, so the editor's text selection is kept.
- The list opens below the select (or above when there is more room) and scrolls within the editor's height.

### 1.2 Two-Row Toolbar with Overflow ("More") Button
The collapsed toolbar shows **two rows** (`COLLAPSED_ROWS = 2` in `src/editor/toolbar.ts`). A `ResizeObserver` on the toolbar groups the items into visual rows. When they wrap onto more than two rows:

- The toolbar gets `.has-overflow`. Its height is capped at the bottom of row 2 through the `--toolbar-collapsed-height` custom property, and items on rows 3+ get `.toolbar-overflow-item` (`visibility: hidden`, so they can't be clicked or tabbed to).
- The three-dots button (`#toolbar-more-btn`, `.toolbar-more-btn`) appears at the **right end of row 2**, vertically centred on that row. `padding-right: 40px` keeps every row clear of it.
- Clicking it toggles `.expanded`, which reveals all rows; clicking again collapses back to two rows. The button exposes `aria-expanded`.

When everything fits in two rows, the button is hidden and the toolbar keeps its natural height.

### 1.3 Read-Only (Disabled) Mode

`disabled` (attribute or `editorConfig`) and `disable()` / `enable()` call `applyReadOnlyState()` (`src/editor/readOnly.ts`) in addition to Tiptap's `setEditable()`:

- Every toolbar button and select, including the three-dots button, gets the `disabled` property: no clicks, no keyboard focus. Controls that were already disabled for another reason stay disabled after `enable()`.
- The `.editor-container` gets `.editor-readonly`, which dims the toolbar (`opacity: 0.45`, `cursor: not-allowed`) and hides all floating editing UI: the table toolbar, quick actions bar, link bubble, open dropdowns and pickers, and the image, table and column resize handles.
- An open modal dialog is closed, and focus leaves the toolbar.
- Raw DOM handlers that change content also check `editor.isEditable`: image drag-and-drop, image double-click edit and resize, and link click and double-click. Ctrl+Click still follows a link.

---

## 2. Complete Toolbar Controls Catalog (Arranged by Functional Cluster)

The toolbar organizes 46 editing controls into 7 functional clusters separated by sleek vertical dividers:

### 2.1 Group 1: History, Edit & AI
| ID | Type | Icon / Visual | Action / Command |
| :--- | :--- | :--- | :--- |
| `undo-btn` | Button | `undo` (counter-clockwise arrow SVG) | `editor.chain().focus().undo().run()` |
| `redo-btn` | Button | `redo` (clockwise arrow SVG) | `editor.chain().focus().redo().run()` |
| `format-painter-btn` | Button | `format-painter` (paint roller SVG) | Copies formatting marks and applies them to next selection. Without a selection it shows a non-blocking hint below the button (`.wolken-toolbar-hint`, `role="status"`, 2.5 s; `shared/toolbarHint.ts`) instead of a browser alert |
| `clear-formatting-btn` | Button | `clear-formatting` (Tx with slash SVG) | Clears all marks and inline formatting |
| `ai-ask-btn` | Button | `ai-ask` (sparkles + Ask AI pill SVG) | Opens Ask AI dialog with preset prompts, custom instructions, and diff preview (supports custom `onAiAsk` hook or built-in fallback) |

### 2.2 Group 2: Typography & Hierarchy
| ID | Type | Options / Icon | Description |
| :--- | :--- | :--- | :--- |
| `heading-select` | Select | `Paragraph`, `Heading 1` - `Heading 6` (defaults to `Paragraph`) | Sets node type to paragraph or heading level; dummy 'Headings' label removed |
| `font-family-select` | Select | 20 curated fonts (defaults to `Arial, sans-serif`) | Applies TextStyleKit `fontFamily` (`textStyle` mark); dummy 'Font Family' label removed |
| `font-size-select` | Select | `12px`, `14px`, `16px`, `18px`, `20px`, `24px`, `28px`, `32px` (defaults to `12px`) | Applies TextStyleKit `fontSize` (`textStyle` mark); dummy 'Font Size' label removed |
| `line-height-select` | Select | Options: `↕ Default`, `1.0 (Single)` - `2.0 (Double)` | Sets block-level line-height on selected paragraphs and headings |
| `capitalize-select` | Select | `Lowercase`, `Uppercase`, `Capitalize` (defaults to `Lowercase`) | Applies text casing transform; dummy 'Capitalization' label removed |

### 2.3 Group 3: Text Styling & Color (Marks & Palettes)
| ID | Type | Icon / Options | Description |
| :--- | :--- | :--- | :--- |
| `bold-btn` | Button | `bold` (bold 'B' SVG) | Toggles bold (`<strong>`) |
| `italic-btn` | Button | `italic` (slanted 'I' SVG) | Toggles italic (`<em>`) |
| `underline-btn` | Button | `underline` (underlined 'U' SVG) | Toggles underline (`<u>`) |
| `strikethrough-btn` | Button | `strikethrough` (strike 'S' SVG) | Toggles strikethrough (`<s>`) |
| `subscript-btn` | Button | `subscript` ('x₂' SVG) | Toggles subscript (`<sub>`) |
| `superscript-btn` | Button | `superscript` ('x²' SVG) | Toggles superscript (`<sup>`) |
| `toggle-code-btn` | Button | `toggle-code` ('</>' inline code SVG) | Toggles inline code (`<code>`) |
| `text-color-btn` | Palette | `text-color` ('A' with color bar SVG) | Opens floating color palette with swatches + custom `@jaames/iro` hex color picker |
| `highlight-color-btn` | Palette | `highlight-color` (highlighter marker SVG) | Opens color palette with highlight tones to apply background highlight mark |

#### Floating Quick Actions Bar (Text Selection Bubble Menu)
Whenever text is highlighted in the editor, a sleek, floating Quick Actions bar (`.wolken-quick-actions-bar`) automatically appears directly above (or below when near the top boundary) the selected text range:
- **Style Dropdown**: Instant switching between Normal text, Heading 1 (`H1`), Heading 2 (`H2`), Heading 3 (`H3`), and Blockquote.
- **Formatting Actions**: Bold (`Ctrl+B`), Italic (`Ctrl+I`), Underline (`Ctrl+U`), Strikethrough, and Inline Code.
- **Link & Highlight**: One-click Link insertion/editing modal or unlinking, and Highlight text color toggle.
- **Ask AI Action**: Contextual AI generation/rewriting shortcut (active when `onAiAsk` callback is passed).
- **Clear Formatting**: Instant formatting wipe (`clearNodes().unsetAllMarks()`).
- **Interactive State**: Dynamically synchronizes active marks, prevents selection collapse via `mousedown` prevention, and auto-hides when selection is collapsed or deselected. Can be enabled/disabled via `quickActions` option / `quick-actions` attribute.

### 2.4 Group 4: Alignment, Direction & Indentation
| ID | Type | Icon | Action |
| :--- | :--- | :--- | :--- |
| `align-left-btn` | Button | `align-left` | Aligns text to left (`textAlign: 'left'`) |
| `align-center-btn` | Button | `align-center` | Centers text (`textAlign: 'center'`) |
| `align-right-btn` | Button | `align-right` | Aligns text to right (`textAlign: 'right'`) |
| `align-justify-btn` | Button | `align-justify` | Justifies text block (`textAlign: 'justify'`) |
| `outdent-btn` | Button | `outdent` | Decreases block/list indentation (`outdent()`) |
| `indent-btn` | Button | `indent` | Increases block/list indentation in 40px steps (`indent()`) |
| `left-to-right-btn` | Button | `left-to-right` | Sets document block direction to LTR |
| `right-to-left-btn` | Button | `right-to-left` | Sets document block direction to RTL |

### 2.5 Group 5: Lists & Structural Blocks
| ID | Type | Options / Icon | Description |
| :--- | :--- | :--- | :--- |
| `bullet-list-btn` / `bullet-list-arrow-btn` | Split button (`listpicker`) | `bullet-list` + `chevron-down` | Main part toggles a bullet list (shows `.active` inside one). Arrow opens `.wolken-list-style-dropdown.bullet`, a 4-tile picker (Default, Disc, Circle, Square) below the button; the current style tile is highlighted. Closes on pick, outside click or Escape |
| `ordered-list-btn` / `ordered-list-arrow-btn` | Split button (`listpicker`) | `ordered-list` + `chevron-down` | Main part toggles a numbered list. Arrow opens `.wolken-list-style-dropdown.ordered`, a 3×2 tile picker (1. a. α. / i. A. I.); the current style tile is highlighted |
| `checklist-btn` | Button | `checklist` (checkbox SVG) | Inserts or toggles interactive task list with checkboxes |
| `blockquote-btn` | Button | `blockquote` (quote SVG) | Toggles blockquote (`<blockquote>`) |
| `code-block-btn` | Button | `code-block` ('{ }' block SVG) | Toggles syntax-highlighted code block (`pre code`) |
| `horizontal-btn` | Button | `horizontal` (rule SVG) | Inserts `<hr>` horizontal divider rule |
| `page-break-btn` | Button | `page-break` (dashed line page break SVG) | Inserts printable `<div data-page-break>` rule |

### 2.6 Group 6: Inserts (Links, Media, Tables & Special Objects)
| ID | Type | Icon | Action |
| :--- | :--- | :--- | :--- |
| `add-link-btn` | Button | `add-link` (chain link SVG) | Opens link dialog with anchor ID autocomplete and new-tab toggle (or edits active link) |
| `add-anchor-btn` | Button | `add-anchor` (anchor SVG) | Inserts validated target anchor ID (`<span id="...">`) |
| `image-upload-btn` | Button | `image-upload` (image picture SVG) | Opens Insert Image dialog (or prefilled Edit Image dialog with Width, Height, and replacement upload when an image is selected); pressed state indicates active image |
| `media-upload-btn` | Button | `media-upload` (video camera SVG) | Opens media dialog for YouTube, Vimeo, HTML5 Video, or HTML5 Audio embeds |
| `insert-table-btn` | Button | `insert-table` (table grid SVG) | Toggles an interactive drag-to-size grid dropdown (up to 8x10) anchored directly below the button (no overlay, title or action buttons); closes on selection, outside click, or Escape |
| `toc-btn` | Button | `toc` (tree list SVG) | Generates hierarchical Table of Contents with jump links |
| `insert-emoji-char-btn` | Button | `insert-emoji-char` (smiley face SVG) | Opens tabbed dialog for Emojis, Symbols, and Math characters |
| `insert-datetime-btn` | Button | `insert-datetime` (calendar SVG) | Inserts formatted current date and time string |

#### Floating Contextual Table Toolbar
To keep the main toolbar uncluttered and clean, only the **Insert Table** button is displayed in the top toolbar. All contextual table operations are exclusively housed in the floating contextual toolbar that automatically appears anchored directly below the active table when the cursor enters or clicks any table cell (`.wolken-floating-table-toolbar`):
- **Row Controls**: Add Row Above, Add Row Below, Delete Row.
- **Column Controls**: Add Column Left, Add Column Right, Delete Column.
- **Cell Controls**: Merge Cells (dynamically enabled when multiple cells are selected), Split Cell, Toggle Header Row, Toggle Header Column.
- **Properties & Utilities**: Table Properties dialog, Cell Properties dialog, and Delete Table (danger action).
- **Auto-docking & Boundary Handling**: Automatically docks inside viewport boundaries when scrolling and hides instantly upon deselecting or deleting the table.

#### Floating Link Bubble Popup
When any link inside the editor is clicked:
- Standard clicks do NOT redirect or reload the editor.
- A floating contextual bubble `.wolken-link-bubble-popup` appears adjacent to the link with URL preview, Edit button, Copy button, Open button, and Unlink button.
- **Ctrl+Click** (or `Cmd+Click` on Mac): Directly follows the link in a new browser tab.
- **Double-Click**: Directly opens the full Edit Link modal.

### 2.7 Group 7: Tools, Views & Fullscreen
| ID | Type | Icon | Action |
| :--- | :--- | :--- | :--- |
| `open-search-dialog-btn` | Button | `search` | Opens Find & Replace dialog with match counting and batch replacement |
| `visual-block-btn` | Button | `layout-panel-top` | Toggles dotted boundary outlines around block elements |
| `visual-chars-btn` | Button | `pilcrow` | Toggles visibility of invisible spaces and line breaks |
| `source-code-btn` | Button | `code` | Opens embedded Ace HTML source code editor modal |
| `preview-btn` | Button | `scan-eye` | Opens modal previewing sanitized output HTML |
| `fullscreen-btn` | Button | `expand` / `shrink` | Toggles the in-page fullscreen overlay and dispatches a `fullscreen` event |

#### In-Page Fullscreen Overlay
Fullscreen is an overlay inside the browser tab; the browser does not enter native fullscreen, so users can still switch tabs.
1. **Overlay**: The `<wolken-rich-text-editor>` element is pinned to the viewport (`fixed`, `100vw`, `100vh`, `z-index: 2147483647`, no border).
2. **`fullscreen` event**: A bubbling, composed `CustomEvent` with `detail: { fullscreen: boolean }` is dispatched on the element on every enter/exit.
3. **State Sync**: The button calls `ctx.toggleFullscreen()` directly; every state change toggles `.fullscreen-mode` on the container and flexes `.tiptap-editor` to the full height. There is no message channel.
4. **Escape Key & Icon Toggle**: Pressing `Escape` or clicking the fullscreen button restores the editor to its original dimensions, and updates the icon between expand and shrink.

---

## 3. Dynamic Dialogs & Unified Modal System

All modal dialogs and floating popups adhere to a centralized, beautiful design system built via `createModal` (`src/editor/shared/modal.ts`) and managed by the `PopupExtension` (`src/editor/extensions/popup.ts`).

### 3.1 Design System Specifications
- **Modal Elevation & Container** (`.wolken-modal-card`): Clean white card (`#ffffff`), `10px` border radius, subtle dual-layer box shadow (`0 10px 25px -5px rgba(15, 23, 42, 0.12)`), bounded by `#e2e8f0` border, with a 150ms ease-out scale/fade entrance animation.
- **Header & Title** (`.wolken-modal-header`, `.wolken-modal-title`, `.wolken-modal-close`): Standardized 14px semi-bold title (`#0f172a`), integrated SVG close button with smooth `#f1f5f9` hover feedback.
- **Form Fields & Inputs** (`.wolken-modal-field`, `.wolken-modal-label`, `.wolken-modal-input`, `.wolken-modal-select`, `.wolken-modal-textarea`): Uniform `#cbd5e1` borders with blue `#2563eb` focus rings, clear labels, helper hints (`.wolken-modal-hint`), and error alerts (`.wolken-modal-error`).
- **Footer Actions** (`.wolken-modal-actions`, `.wolken-btn-primary`, `.wolken-btn-secondary`, `.wolken-btn-danger`): Dedicated `#f8fafc` action bar with standardized Cancel (`wolken-btn-secondary`), Confirm/Apply/Insert (`wolken-btn-primary`), and Delete/Discard (`wolken-btn-danger`) buttons.
- **Backdrop & Centering**: Fixed viewport centering (`position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);`) combined with a frosted backdrop overlay (`background: rgba(15, 23, 42, 0.45); backdrop-filter: blur(1.5px);`). Automatically defaults to viewport centering whenever explicit coordinates are not provided.

### 3.2 Converted Unified Modals Catalog
Every popup in the editor is integrated into this unified architecture:
1. **Insert / Edit Link Modal** (`src/editor/menu/addLink.ts`): Unified text display, URL input, anchor datalist selector, 'open in new tab' toggle, with Enter-key submit.
2. **Ask AI Modal** (`src/editor/menu/aiAsk.ts`): Text selection preview, 5 interactive quick-prompt pills, instruction textarea, and live diff suggestion preview with Replace / Insert actions.
3. **Anchor Bookmark Modal** (`src/editor/menu/addAnchorId.ts`): Anchor ID input with regex validation, hint guide, and error messaging.
4. **Find & Replace Modal** (`src/editor/menu/setupSearchReplace.ts`): Unified search and replacement inputs, match case and whole word toggles, real-time match counter, previous/next navigation, and single or batch replacement.
5. **Table Grid Selector & Properties Modals** (`src/editor/menu/tables.ts`):
   - Table Grid Picker: 10×8 interactive cell grid with dimensions preview badge, rendered as a lightweight dropdown (`.wolken-table-grid-dropdown`) below the Insert Table button rather than a modal.
   - Table Properties: width (default `100%`), alignment, background color, border color and border width (applied to every cell). Cell spacing was removed: borders always collapse.
   - Cell Properties: Horizontal alignment, vertical alignment, cell width, background color, border width, and border color.
6. **Insert Emoji & Symbol Modal** (`src/editor/menu/addEmojisAndCharacters.ts`): Segmented pill tabs (`Emoji`, `Symbols`, `Math`) with 48 interactive items and one-click insertion.
7. **HTML Source Editor Modal** (`src/editor/menu/editSource.ts`): 640px modal with the bundled Ace editor (no syntax-check worker) and a clean fallback textarea, with `sanitizeHTML()` upon save. HTML over 50,000,000 characters shows "The HTML is too large to apply." and leaves the document unchanged.
8. **Insert / Edit Image Modal** (`src/editor/menu/images.ts`): Unified file upload (staged with auto-alt text), URL input, alt text, width (px), height (px) with responsive `aspect-ratio` handling, and in-place Update action when editing an existing image. Without `onImageUpload`, files are inlined only for raster types up to 10 MB, and SVG files are converted to PNG. Errors (upload rejection, unsupported or oversized file) are shown as plain text in the status line. An unsupported image URL (not http(s), relative or base64 raster) shows an error instead of being inserted.
9. **Insert Media Modal** (`src/editor/menu/mediaPicker.ts`): URL input with auto-detection for YouTube, Vimeo, MP4/WebM video, and MP3/WAV audio. Non-http(s) audio URLs show "Unsupported audio URL. Please use an http(s) link."
10. **Image Dimensions & Attributes Modal** (`src/editor/plugin/resizableImageView.ts`): Width, height, alt text, and aspect ratio locking toggle via double-click.

```typescript
editor.commands.showPopup({
    html: modal.card,
    center: true,              // Centers modal in editor viewport
    closeOnOutsideClick: true, // Dismisses when user clicks outside
    onMount: (popupEl) => {    // Lifecycle callback
        // focus inputs or initialize external tools
    }
});
```

### Key UX Safeguards Built-in:
1. **Escape Key Handler**: Automatically dismisses overlays on `Escape` key press.
2. **Outside Click Detection**: Cleans up modal DOM and overlays when clicking outside.
3. **Singleton Cleanup**: Calling `showPopup` removes any existing `.tiptap-popup` to prevent orphaned stacked dialogs.
4. **Enter Key Submission**: Primary input fields automatically trigger confirmation on `Enter`.

---

## 4. State Synchronization (`syncToolbarState`)

As users navigate or alter text selections, `src/editor/shared/editorToolBar.ts` updates visual feedback:
```typescript
syncToolbarState(editor, {
    bold: boldBtn,
    italic: italicBtn,
    underline: underlineBtn,
    strike: strikeBtn,
    subscript: subscriptBtn,
    superscript: superscriptBtn,
    leftAlign: alignLeftBtn,
    centerAlign: alignCenterBtn,
    rightAlign: alignRightBtn,
    justifyAlign: alignJustifyBtn
});
```
When a condition is met (e.g. `editor.isActive('bold')`), the `.active` CSS class is attached, applying highlight styles defined in [style.scss](../src/assets/styles/style.scss).
