# API Reference Documentation

This document provides the definitive specification of all interfaces, methods, properties, attributes, and event handlers for the **Wolken Rich Text Editor**.

---

## 1. Web Component Interface: `<wolken-rich-text-editor>`

The editor registers the custom element `<wolken-rich-text-editor>` (`WolkenRichTextEditor`).

### 1.1 Observed HTML Attributes & JS Properties

Attributes can be declared directly in HTML markup or manipulated via standard DOM APIs (`element.setAttribute()`). All attributes map directly to camelCase JavaScript properties on the element instance.

| HTML Attribute | JS Property | Type | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `disabled` | `disabled` | `boolean` | `false` | When true, renders the editor read-only: the document is locked, every toolbar control is disabled (no clicks or keyboard focus), and floating editing UI (table toolbar, quick actions, link bubble, resize handles) is hidden. |
| `show-toolbar` | `showToolbar` | `boolean` | `true` | When false, hides the top editing toolbar completely. |
| `height` | `height` | `string` | `'250px'` | CSS height for the editor viewport (e.g. `'400px'`, `'60vh'`). |
| `width` | `width` | `string` | `'100%'` | CSS width of the editor area inside the element (the former iframe width). |
| `css-files` | `cssFiles` | `string` | `undefined` | Comma-separated list of CSS URLs to load into the editor's shadow root (they style only this editor; `@font-face` rules of same-origin sheets are copied to the page, cross-origin web-font stylesheets must be loaded on the page, see the Integration Guide §8). Only `http(s)` and relative URLs are loaded; other schemes (`javascript:`, `data:`, `file:`, ...) are ignored with a console warning. |
| `resize` | `resize` | `boolean` | `false` | When true, renders an interactive vertical drag handle in the footer to resize height. |
| `display-word-count` | `displayWordCount` | `boolean` | `true` | When true (default), displays live word and character counts in the footer bar (`Words: X · Characters: Y`). Set to false to hide. |
| `character-limit` | `characterLimit` | `number \| null` | `null` | Maximum allowed character count. Trims pasted content and blocks input beyond limit. |
| `format` | `format` | `'html' \| 'markdown'` | `'html'` | Sets content format mode for initialization and serialization. |
| `quick-actions` | `quickActions` | `boolean` | `true` | When true, renders floating Quick Actions bar for selected text (bold, italic, underline, strike, code, link, highlight, AI, clear). |
| N/A | `onImageUpload` | `(file: File) => Promise<string>` | `undefined` | Async hook invoked when user uploads a file. Resolves to image URL. |
| N/A | `onAiAsk` | `(payload: AiAskPayload) => Promise<string>` | `undefined` | Async hook invoked by the Ask AI dialog. Shows AI button on toolbar. |
| `show-menu` | `showMenu` | `boolean` | `undefined` | Legacy configuration parameter. |

#### Example: Setting via Attributes & Properties
```html
<wolken-rich-text-editor
  id="my-editor"
  height="450px"
  show-toolbar="true"
  display-word-count="true"
  resize="true"
  footer-message="Protected document"
></wolken-rich-text-editor>
```
```javascript
const editorEl = document.getElementById('my-editor');

// Programmatic configuration object
editorEl.editorConfig = {
  height: '500px',
  disabled: false,
  format: 'html',
  quickActions: true
};

// Direct property setters for handlers
editorEl.onImageUpload = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/upload', { method: 'POST', body: formData });
  const data = await res.json();
  return data.url;
};

editorEl.onAiAsk = async ({ selectedText, instruction }) => {
  const res = await fetch('/api/ai-generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: instruction, context: selectedText })
  });
  const data = await res.json();
  return data.result;
};
```

### 1.2 Editor Internals (`element.shadowRoot`)
The editor renders into the element's open shadow root. There is no editor iframe any more, so code that used `element.querySelector('iframe').contentDocument` must use `element.shadowRoot` (for example in tests: `el.shadowRoot.querySelector('.ProseMirror')`). The internal DOM is not a public API and can change between versions; page CSS cannot style it (no `::part()` hooks). Use the methods and events below for integration.

---

## 2. Editor Methods (`EditorAPI`)

Methods are exposed directly on the `<wolken-rich-text-editor>` element instance, as well as on the object returned by `initRichTextEditor()`.

> [!NOTE]
> All methods on the custom element return Promises if invoked before the internal initialization lifecycle has completed. Once initialized, methods resolve immediately.

### 2.1 Content Operations

#### `setContent(content: string, options?: { format?: 'html' | 'markdown' }): Promise<void> | void`
Replaces the editor document with new content (HTML or Markdown).
- **Parameters**:
  - `content` (*string*) - Raw HTML or Markdown string.
  - `options.format` (*'html' \| 'markdown'*, optional) - Defaults to editor's configured format or `'html'`.
- **Security**: HTML content goes through `sanitizeHTML()` (DOMPurify allow-list, URL and CSS policies, YouTube/Vimeo-only iframes; see [Security & Sanitization](./SECURITY_AND_SANITIZATION.md)). Markdown is parsed into ProseMirror nodes whose attributes are validated by the schema.
- **Size limit**: HTML longer than 50,000,000 characters is refused as a whole: the document is left unchanged, an error is logged and the internal API returns `false`.

#### `getContent(): Promise<string> | string`
Retrieves the current document content as sanitized HTML.
- **Returns**: Sanitized HTML string (same allow-list as `setContent()`; not size-limited). Sanitize again on your server before storing it.

#### `getMarkdown(): Promise<string> | string`
Retrieves the current document content serialized as Markdown. Blocks that Markdown cannot represent exactly (alignment, colours, tables with styles, …) are written as HTML. Generated table-of-contents heading ids are ignored, so headings are written as `#`…`######`, except a heading that is the target of a `#…` link in the same document (kept as HTML so the link survives).
- **Returns**: Markdown string.

#### `getContentAsText(): Promise<string> | string`
Retrieves the plain text representation of the editor document.
- **Returns**: Plain text string with `&nbsp;` replaced with standard spaces and `<br>` replaced with linebreaks (`\n`).

---

### 2.2 Lifecycle & Mode Operations

#### `enable(): Promise<void> | void`
Switches the editor from read-only mode to interactive editable mode.

#### `disable(): Promise<void> | void`
Switches the editor into read-only mode: the document is locked, all toolbar buttons and selects are disabled, open dialogs close, and floating editing UI is hidden. `enable()` restores them.

#### `destroy(): Promise<void> | void`
Destroys the internal Tiptap editor instance, removes listeners, tears down observers, and cleans up DOM nodes. Automatically called when the custom element is disconnected from the DOM (`disconnectedCallback`).

---

## 3. Event Hooks & Subscriptions

Event listeners receive the internal Tiptap `Editor` instance as an argument, granting direct access to ProseMirror state and commands if needed.

| Method | Callback Signature | Trigger Condition |
| :--- | :--- | :--- |
| `onUpdate(fn)` | `(editor: Editor) => void` | Fires whenever document content or structure changes. Safe to call right after the element is created; registration waits for initialization instead of being dropped. |
| `onSelectionUpdate(fn)` | `(editor: Editor) => void` | Fires when the user moves the cursor or changes selection range. |
| `onFocus(fn)` | `(editor: Editor) => void` | Fires when the editor receives focus. |
| `onBlur(fn)` | `(editor: Editor) => void` | Fires when the editor loses focus. |
| `onDestroy(fn)` | `(editor: Editor) => void` | Fires when the editor instance is destroyed. |
| `afterInit(fn)` | `(editor: Editor) => void` | Fires immediately after the editor finishes loading extensions. |
| `onPaste(fn)` | `(editor: Editor) => void` | Fires when content is pasted into the editor. |
| `onDrop(fn)` | `(editor: Editor) => void` | Fires when content or files are dropped into the editor. |

#### Example: Listening to Events
```javascript
const editor = document.getElementById('my-editor');

editor.onUpdate((tiptap) => {
  editor.getContent().then(html => {
    console.log('Document updated:', html);
  });
});

editor.onFocus(() => {
  console.log('Editor focused');
});
```

---

## 4. Custom DOM Events

The `<wolken-rich-text-editor>` element emits standard DOM events that bubble across the DOM tree:

### `ready`
Dispatched when the editor is fully mounted in its shadow root and ready.
- **Detail**: `{ api: EditorAPI }`

```javascript
editor.addEventListener('ready', (event) => {
  console.log('Editor API is ready:', event.detail.api);
});
```

### `fullscreen`
Dispatched whenever the editor enters or leaves fullscreen (toolbar button, Esc, or the API). Fullscreen is an in-page overlay, so the browser tab stays usable.
- **Detail**: `{ fullscreen: boolean }`
```javascript
editor.addEventListener('fullscreen', (event) => {
  console.log(event.detail.fullscreen ? 'entered' : 'left');
});
```

### `error`
Dispatched if initialization encounters an unrecoverable error.
- **Detail**: `{ error: any }`

---

## 5. Programmatic Helper: `initRichTextEditor`

For environments without declarative custom elements, the library exports `initRichTextEditor`:

```typescript
import { initRichTextEditor } from 'wolken-rich-text-editor';

initRichTextEditor({
  selector: '#editor-mount-point',
  editorConfig: {
    height: '400px',
    width: '100%',
    showToolbar: true,
    displayWordCount: true,
    resize: true,
    footerMessage: 'Editor initialized via helper'
  }
}).then((api) => {
  api.setContent('<p>Hello from initRichTextEditor</p>');
});
```

### TypeScript Type Definitions
The package entry point re-exports these types: `import type { EditorOptions, EditorAPI, ContentFormat, ImageUploadHandler, AiAskHandler, AiAskPayload, TiptapEditorOptions } from 'wolken-rich-text-editor';`
```typescript
export interface TiptapEditorOptions {
  selector?: string;
  editorConfig?: EditorOptions;
}

export interface AiAskPayload {
  selectedText: string;
  instruction: string;
}

export type ImageUploadHandler = (file: File) => Promise<string>;
export type AiAskHandler = (payload: AiAskPayload) => Promise<string>;
export type ContentFormat = 'html' | 'markdown';

export interface EditorOptions {
  disabled?: boolean;
  showMenu?: boolean;
  showToolbar?: boolean;
  height?: string;
  width?: string;
  cssFiles?: string;
  resize?: boolean;
  displayWordCount?: boolean;
  /** @deprecated Extraneous footer text is no longer rendered; footer displays clean word & character counts. */
  footerMessage?: string;
  characterLimit?: number | null;
  onImageUpload?: ImageUploadHandler;
  onAiAsk?: AiAskHandler;
  format?: ContentFormat;
  quickActions?: boolean;
}
```
