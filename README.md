# Rich Text Editor

A modular rich text editor web component built using **Tiptap v3** (each editor in its own Shadow DOM), offering advanced editing features with enhanced UI, secure isolation, and extensive plugin support.

---

## 📚 Comprehensive Documentation Suite

For detailed engineering guides, architectural blueprints, and deep audits, see our documentation library:

- 📑 **[Master Documentation Hub](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/INDEX.md)**: Master documentation index and guide hub.
- 📋 **[Complete Features Catalog](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/FEATURES.md)**: Exhaustive catalog and feature matrix of all 50+ built-in features, media types, lists, and tools.
- 🏛️ **[Architecture & System Design](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/ARCHITECTURE.md)**: Web Component lifecycle, per-editor Shadow DOM isolation, and ProseMirror engine state.
- 🧩 **[Extensions & Features Reference](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/EXTENSIONS_AND_FEATURES.md)**: Specifications for 20+ custom extensions (Resizable Images, Aligned Headings, Page Breaks, Table of Contents).
- 🛠️ **[Toolbar & Menu System](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/TOOLBAR_AND_MENU_SYSTEM.md)**: Catalog of 32 toolbar actions, custom color palettes, and dynamic popup dialogs.
- 📖 **[API Reference](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/API_REFERENCE.md)**: Complete guide to attributes, properties, methods, events, and lifecycle callbacks.
- 🚀 **[Framework Integration Guide](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/INTEGRATION_GUIDE.md)**: Production examples for React, Next.js (App & Pages Router), Angular, Vue 3, and Vanilla JS.
- 🔒 **[Security & HTML Sanitization](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_AND_SANITIZATION.md)**: DOMPurify allow-lists, URL and CSS policies, embed rules and the host CSP requirements and recommendations.
- 🧭 **[Iframe Removal Plan](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/IFRAME_REMOVAL_PLAN.md)**: Move from the iframe to per-instance Shadow DOM, done in 3.0.0: per-instance editor context, multi-editor isolation, no leak on removal, Shadow DOM mount, click-to-play videos.
- 🛡️ **Security audit documents**: [Audit Report](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_AUDIT_REPORT.md), [Security Architecture](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_ARCHITECTURE.md), [Security Changelog](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_CHANGELOG.md), [Test Report](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_TEST_REPORT.md), [Security Decisions](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/SECURITY_DECISIONS.md).
- 💻 **[Development & Contributing Guide](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/DEVELOPMENT_AND_CONTRIBUTING.md)**: Local setup, SASS build pipeline, adding extensions, and publishing.
- 🔍 **[Codebase Audit & Recommendations](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/CODE_AUDIT_AND_RECOMMENDATIONS.md)**: Technical audit covering schema collisions and packaging (multi-instance singletons and CDN dependencies now resolved).
- 📝 **[Changelog](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/CHANGELOG.md)**: Release notes, version history, and maintenance log.

---

## 🚀 Features

### ✒️ Core Editing
- **Tiptap v3 Engine**: Built on the latest powerful headless editor framework.
- **Shadow DOM CSS Isolation**: Each editor lives in its own open shadow root. Editor styles and host styles do not affect each other, and several editors on one page are independent. Shadow DOM isolates CSS, not script: the host page's CSP must forbid inline script (see [Integration Guide §9](https://bitbucket.org/wolkenenterprise-frontend/poc-editor-temp/src/main/docs/INTEGRATION_GUIDE.md)).
- **History Management**: Robust Undo / Redo functionality.
- **Security**: HTML sanitization via **DOMPurify** allow-lists with URL and CSS policies, sanitized paste/drop, schema-level URL/style validation, YouTube/Vimeo-only embeds, and no runtime script loading (works under a strict CSP without `unsafe-eval` or CDN hosts). See the [Security Audit Report](./docs/SECURITY_AUDIT_REPORT.md).

### 🎨 Text & Formatting
- **Typography**:
  - Customizable **Font Family** and **Font Size** (12px - 28px).
  - **Line Height**: TinyMCE-style block line-height dropdown (1, 1.1, 1.2, 1.3, 1.4, 1.5, 2, and reset).
  - **Capitalization**: Uppercase, Lowercase, Capitalize.
  - **Heading Levels**: H1 through H6 + Paragraph.
- **Styling**:
  - **Quick Actions Bar**: Floating bubble toolbar on text selection for instant Bold, Italic, Underline, Strike, Code, Link, Highlight, and AI styling.
  - Bold, Italic, Underline, Strikethrough.
  - Subscript & Superscript.
  - **Text Color** & **Highlight Color** with custom palette support.
  - **Clear Formatting** utility.

### 📋 Lists & Layout
- **Advanced Lists**:
  - **Bullet Lists**: Visual tile picker with Default (nested), Disc, Circle, Square.
  - **Ordered Lists**: Visual tile picker with Decimal, Alpha (Lower/Upper), Greek, Roman (Lower/Upper).
  - **Task Lists**: Interactive checkboxes (Checklist).
- **Alignment**: Left, Center, Right, Justify.
- **Indentation**: 40px multi-level indentation for blocks and list nesting.
- **Text Direction**: RTL / LTR support.
- **Structure**:
  - **Page Breaks** for print-layout simulation.
  - **Horizontal Lines**.

### 🎬 Media & Objects
- **Images**: Drag-and-drop upload, `onImageUpload` async hook, Width/Height dimension editing, staged file replacement, in-place updates, responsive aspect ratio under `max-width: 100%`, and 4-corner resizing with visual selection outline.
- **Video Embedding**: YouTube (with time offset and privacy nocookie domain), Vimeo, HTML5 videos (.mp4, .webm, .mov) with corner drag handles and 25/50/75/100% width presets. YouTube/Vimeo show a click-to-play card; the player loads only when played.
- **Audio Embedding**: Native HTML5 Audio player node (.mp3, .ogg, .wav).
- **Media Typing Safeguard**: Typing while media is selected keeps the media and inserts text after it.
- **Tables**: Comprehensive table suite: 8x10 drag-to-size grid, auto-docking **floating contextual toolbar**, Table/Row/Cell properties, merge & split cells, toggle header row/column.
- **Links & Anchors**: Hyperlinks with floating preview/edit bubble, click redirect prevention, `Ctrl+Click` redirection, and document anchor ID support.

### ⚡ Markdown, AI & Advanced Tools
- **Markdown Suite**: Lossless Markdown import/export (`format="markdown"`, `getMarkdown()`), Markdown paste conversion, and live typing shortcuts.
- **Ask AI**: Customizable AI dialog with presets ("Improve writing", "Fix spelling", "Make shorter", etc.) powered by your own `onAiAsk` handler.
- **Code Block with Syntax Highlighting**: In-editor syntax highlighting powered by `lowlight` for JS, TS, Python, CSS, HTML, and more.
- **Character Limit**: Enforces maximum character limits with paste trimming and editing preservation.
- **Non-Destructive Find & Replace**: Decoration-based search highlighting with Match Case, Whole Word, Next/Prev, and Replace/Replace All.
- **Special Characters**: Emoji and Symbol insertion.
- **Date & Time**: Quick insertion of current date/time.

### 🛠 Powerful Tools
- **Format Painter**: Copy formatting from one text section to another.
- **Search & Replace**: Advanced find/replace within the editor.
- **Source Code Editor**: Direct HTML editing via embedded **Ace Editor** with syntax highlighting.
- **Visual Aids**:
  - **Visual Blocks**: View block-level element boundaries.
  - **Visual Characters**: View invisible characters (tabs, spaces, breaks).
- **Preview Mode**: Toggle between edit and read-only preview.
- **Fullscreen**: In-page fullscreen overlay (browser tabs stay usable, Esc to exit) that emits a `fullscreen` event.

---

## 🔧 Installation

```bash
npm install rich-text-editor
```
> **Upgrading from `wolken-unified-rich-text-editor` (1.x)?** Version 2.0.0 renamed the package to `wolken-rich-text-editor` and the tag to `<wolken-rich-text-editor>`, and the Angular selector is now `<wolken-rich-text-editor-ng>`. The editor API is unchanged. See the [2.0.0 upgrade steps](CHANGELOG.md#200---2026-11-18).

> **Upgrading from 2.x to 3.0.0?** The editor now renders in a Shadow DOM instead of an iframe; the API and stored HTML are unchanged. Your page's CSP must not allow inline script, code that used `el.querySelector('iframe')` must use `el.shadowRoot`, and cross-origin web-font stylesheets go on the page. See [Upgrading from 2.x](CHANGELOG.md#upgrading-from-2x).

> **Upgrading from 3.x to new package name?** Version 3.1.0 renamed the package to `rich-text-editor` and the tag to `<rich-text-editor>`. The editor API is unchanged.

---

## 🧑‍💻 Usage

You can use the editor either as a modern Web Component (recommended) or via the legacy programmatic initialization helper.

### 1. Web Component (Recommended)
You can directly declare the `<rich-text-editor>` custom element in your HTML:

```html
<rich-text-editor
  id="my-editor"
  height="400px"
  show-toolbar="true"
  display-word-count="true"
  footer-message="My Custom Editor"
></rich-text-editor>
```

```javascript
// Simply import the package to register the custom element
import 'rich-text-editor';

const editor = document.getElementById('my-editor');

// Exposes all EditorAPI methods directly on the element (methods return promises before init is complete)
editor.setContent('<p>Hello World</p>');

editor.onUpdate(() => {
  editor.getContent().then(html => console.log('Content:', html));
});
```

### 2. Programmatic Helper (Legacy)
The editor can also be initialized dynamically via the `initRichTextEditor` function:

```typescript
import { initRichTextEditor } from 'rich-text-editor';

initRichTextEditor({
  selector: '#editor-container',
  editorConfig: {
    height: '400px',
    width: '100%',
    showToolbar: true,
    displayWordCount: true,
    footerMessage: 'My Custom Editor',
    resize: true,
    cssFiles: 'https://example.com/my-styles.css'
  }
}).then(editor => {
  console.log('Editor initialized!');
  
  editor.setContent('<p>Hello World</p>');
  editor.onUpdate(() => {
    console.log('Content changed:', editor.getContent());
  });
});
```

---

## 🧩 Framework Integration

Official wrappers (see [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md#1-official-framework-wrappers-recommended)):

| Package | Use |
| :--- | :--- |
| [`rich-text-editor-react`](packages/react) | `<WolkenEditor value={html} onChange={setHtml} />` (React 18+, Next.js safe) |
| [`rich-text-editor-vue`](packages/vue) | `<WolkenEditor v-model="html" />` (Vue 3.3+) |
| [`rich-text-editor-angular`](packages/angular) | `<rich-text-editor-ng formControlName="body">` (Angular 14+) |

Runnable demos for each are in [`examples/`](examples/README.md). The snippets below use the raw custom element instead.

### React / TSX
For TSX projects, the package exports global JSX typings automatically.
```tsx
import React, { useEffect, useRef } from 'react';
import 'rich-text-editor';

export function EditorComponent() {
  const editorRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor) {
      // Access APIs directly on the element ref
      (editor as any).onUpdate?.(() => {
        (editor as any).getContent().then(console.log);
      });
    }
  }, []);

  return (
    <rich-text-editor
      ref={editorRef}
      height="400px"
      show-toolbar="true"
    />
  );
}
```

### Next.js (SSR / App Router & Pages Router)
Because Web Components use browser-only APIs (`window`, `customElements`), importing them directly during server-side rendering (SSR) will throw errors. You must dynamically import the package or mount it only after client-side hydration.

#### App Router / Client Component
Add `"use client"` at the top and load the registration dynamically inside `useEffect`:
```tsx
"use client";

import React, { useEffect, useRef, useState } from 'react';

export default function NextEditor() {
  const editorRef = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Dynamically import client-side component registry
    import('rich-text-editor').then(() => {
      setMounted(true);
    });
  }, []);

  useEffect(() => {
    if (mounted && editorRef.current) {
      const editor = editorRef.current;
      (editor as any).onUpdate?.(() => {
        (editor as any).getContent().then(console.log);
      });
    }
  }, [mounted]);

  if (!mounted) return <div>Loading editor...</div>;

  return (
    <rich-text-editor
      ref={editorRef}
      height="450px"
      show-toolbar="true"
    />
  );
}
```

#### Pages Router (Dynamic Import wrapper)
Or wrap the editor component dynamically with SSR disabled:
```tsx
import dynamic from 'next/dynamic';

const EditorWithNoSSR = dynamic(
  () => import('../components/EditorComponent'),
  { ssr: false }
);

export default function Page() {
  return <EditorWithNoSSR />;
}
```

### Angular
1. Add `CUSTOM_ELEMENTS_SCHEMA` to your module's `@NgModule` definition to allow non-Angular custom elements:
```typescript
import { NgModule, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';

@NgModule({
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class AppModule { }
```
2. Import the package in your component or `main.ts`:
```typescript
import 'rich-text-editor';
```
3. Add the tag in your template:
```html
<rich-text-editor height="400px" [attr.show-toolbar]="true"></rich-text-editor>
```

### Vue
1. Configure Vite compiler options in your `vite.config.js` to recognize the custom element tag:
```javascript
export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('rich-')
        }
      }
    })
  ]
})
```
2. Import the package and use:
```vue
<template>
  <rich-text-editor height="400px" show-toolbar="true"></rich-text-editor>
</template>

<script>
import 'rich-text-editor';
</script>
```

---

## ⚙️ Configuration

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `selector` | String | *Required* | CSS selector for the container element. |
| `editorConfig.height` | String | `'250px'` | Height of the editor area. |
| `editorConfig.width` | String | `'100%'` | Width of the editor area inside the element. |
| `editorConfig.showToolbar` | Boolean | `true` | Show or hide the toolbar. |
| `editorConfig.resize` | Boolean | `false` | Enable vertical resizing handle. |
| `editorConfig.displayWordCount` | Boolean | `false` | Show word count in footer. |
| `editorConfig.footerMessage` | String | `''` | Custom text for the footer. |
| `editorConfig.cssFiles` | String | `undefined` | Comma-separated URLs for external CSS (http(s) or relative only). |

---

## 📦 Dependencies

*   [Tiptap v3](https://tiptap.dev) (≥ 3.35.1) - The headless editor framework.
*   [Ace Editor](https://ace.c9.io) (`ace-builds`, bundled) - For source code editing.
*   [DOMPurify](https://github.com/cure53/DOMPurify) - For HTML sanitization.
*   [marked](https://marked.js.org) (bundled) - Markdown parser behind `@tiptap/markdown`; one instance per editor.
*   [Lucide Icons](https://lucide.dev) (bundled) - For UI icons.
*   [iro.js](https://iro.js.org) (`@jaames/iro`, bundled) - For the advanced colour picker.

All third-party code is bundled from pinned npm versions; nothing is loaded from a CDN at runtime.
*   [Floating UI](https://floating-ui.com/) - For positioning popups.

---

## 📄 License

This project is licensed under the **MIT License**.
