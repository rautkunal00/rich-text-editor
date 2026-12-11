# Framework Integration Guide

This guide covers the official **React**, **Vue 3** and **Angular 14+** wrappers, plus raw custom-element integration for **Vanilla JavaScript**, **React**, **Next.js**, **Angular** and **Vue 3**.

---

## 1. Official Framework Wrappers (Recommended)

Thin wrappers in [`packages/`](../packages) map the custom element to each framework's idioms. They contain no editor logic, import the core package lazily on mount (safe under SSR), and need no `CUSTOM_ELEMENTS_SCHEMA` or `isCustomElement` setup.

| Package | Framework | Component | Binding | Demo |
| :--- | :--- | :--- | :--- | :--- |
| [`wolken-rich-text-editor-react`](../packages/react) | React 18+ (Next.js safe) | `<WolkenEditor>` | `value` / `onChange`, ref handle | [`examples/react-demo`](../examples/react-demo) |
| [`wolken-rich-text-editor-vue`](../packages/vue) | Vue 3.3+ (Nuxt safe) | `<WolkenEditor>` | `v-model`, exposed API | [`examples/vue-demo`](../examples/vue-demo) |
| [`wolken-rich-text-editor-angular`](../packages/angular) | Angular 14+ | `<wolken-rich-text-editor-ng>` (standalone) | `ControlValueAccessor` (`formControlName`, `ngModel`) | [`examples/angular14-demo`](../examples/angular14-demo) |

Shared behavior:

- **`format`** (`'html'` or `'markdown'`) sets the format of the bound value. Switching it re-reads the document and emits the value in the new format.
- **Live options:** `disabled`, `onImageUpload` and `onAiAsk` can change at any time. Other options (`height`, `width`, `showToolbar`, `resize`, `displayWordCount`, `cssFiles`, `characterLimit`, `quickActions`, `showMenu`) are read when the editor is created.
- **Events:** ready, change, focus and blur.
- **Imperative API:** `getValue`, `getHTML`, `getMarkdown`, `getText`, `setContent`.
- **One editor per page:** the core keeps some state in module-level globals.

```tsx
// React
<WolkenEditor value={html} onChange={setHtml} height="300px" displayWordCount />
```
```vue
<!-- Vue -->
<WolkenEditor v-model="html" height="300px" display-word-count />
```
```html
<!-- Angular -->
<wolken-rich-text-editor-ng formControlName="body" height="300px" [displayWordCount]="true"></wolken-rich-text-editor-ng>
```

The sections below show how to use the raw custom element directly, without a wrapper.

---
## 2. Installation

Install via npm:
```bash
npm install wolken-rich-text-editor
```
> Upgrading from 1.x (`wolken-unified-rich-text-editor`): replace the package name, rename the tag to `<wolken-rich-text-editor>`, and in Angular use `<wolken-rich-text-editor-ng>`. See the [2.0.0 upgrade steps](../CHANGELOG.md#200---2026-11-18).

> Upgrading from 2.x to 3.0.0: the editor renders in a Shadow DOM instead of an iframe. Serve a CSP without inline script (§9), use `el.shadowRoot` instead of the iframe for internals, and load cross-origin web-font stylesheets on the page (§8). See [Upgrading from 2.x](../CHANGELOG.md#upgrading-from-2x).

---

## 3. Vanilla JavaScript / HTML

In plain HTML/JS applications, simply import the package to register the custom element:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Editor Demo</title>
</head>
<body>
  <!-- Declare Custom Element -->
  <wolken-rich-text-editor
    id="editor"
    height="400px"
    show-toolbar="true"
    display-word-count="true"
    resize="true"
  ></wolken-rich-text-editor>

  <script type="module">
    import 'wolken-rich-text-editor';

    const editor = document.getElementById('editor');

    editor.addEventListener('ready', () => {
      editor.setContent('<p>Hello from Vanilla JS!</p>');
    });

    editor.onUpdate(() => {
      editor.getContent().then(html => console.log('Content:', html));
    });
  </script>
</body>
</html>
```

---

## 4. React / TSX

The package includes TypeScript ambient declarations (`JSX.IntrinsicElements`) so React/TSX recognizes the `<wolken-rich-text-editor>` element without type errors.

### React Functional Component Example
```tsx
import React, { useEffect, useRef, useState } from 'react';
import 'wolken-rich-text-editor';

interface EditorProps {
  initialContent?: string;
  onChange?: (html: string) => void;
  height?: string;
  disabled?: boolean;
}

export const RichEditor: React.FC<EditorProps> = ({
  initialContent = '',
  onChange,
  height = '400px',
  disabled = false
}) => {
  const editorRef = useRef<HTMLElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const editor = editorRef.current as any;
    if (!editor) return;

    // Handle ready event
    const handleReady = () => {
      setIsReady(true);
      if (initialContent) {
        editor.setContent(initialContent);
      }
    };

    editor.addEventListener('ready', handleReady);

    // Register update listener
    editor.onUpdate?.(() => {
      editor.getContent().then((html: string) => {
        onChange?.(html);
      });
    });

    return () => {
      editor.removeEventListener('ready', handleReady);
    };
  }, []);

  return (
    <div className="editor-wrapper">
      <wolken-rich-text-editor
        ref={editorRef}
        height={height}
        show-toolbar="true"
        display-word-count="true"
        resize="true"
        disabled={disabled}
      />
    </div>
  );
};
```

---

## 5. Next.js (SSR Handling)

Web components require browser window globals (`window`, `document`, `customElements`) that do not exist during Next.js Node.js Server-Side Rendering (SSR).

### 5.1 Next.js App Router (`app/` directory)
In the App Router, mark the component with `"use client"` and mount the editor after client hydration:

```tsx
// components/NextRichEditor.tsx
"use client";

import React, { useEffect, useRef, useState } from 'react';

export default function NextRichEditor() {
  const editorRef = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Dynamically import client-only package
    import('wolken-rich-text-editor').then(() => {
      setMounted(true);
    });
  }, []);

  if (!mounted) {
    return <div style={{ height: '400px', background: '#f5f5f5' }}>Loading editor...</div>;
  }

  return (
    <wolken-rich-text-editor
      ref={editorRef}
      height="450px"
      show-toolbar="true"
      display-word-count="true"
      resize="true"
    />
  );
}
```

### 5.2 Next.js Pages Router (`pages/` directory)
Use `next/dynamic` with `ssr: false`:

```tsx
// pages/index.tsx
import dynamic from 'next/dynamic';

const RichEditor = dynamic(
  () => import('../components/NextRichEditor'),
  { ssr: false }
);

export default function Page() {
  return (
    <main>
      <h1>Document Editor</h1>
      <RichEditor />
    </main>
  );
}
```

---

## 6. Angular

Angular requires telling the template compiler to allow custom elements via `CUSTOM_ELEMENTS_SCHEMA`.

### 6.1 Standalone Component (Angular 14+)
```typescript
import { Component, AfterViewInit, ViewChild, ElementRef, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import 'wolken-rich-text-editor';

@Component({
  selector: 'app-editor',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <wolken-rich-text-editor
      #editorRef
      [attr.height]="height"
      [attr.show-toolbar]="showToolbar"
      [attr.display-word-count]="true"
      [attr.resize]="true">
    </wolken-rich-text-editor>
  `
})
export class EditorComponent implements AfterViewInit {
  @ViewChild('editorRef') editorRef!: ElementRef;

  height = '450px';
  showToolbar = 'true';

  ngAfterViewInit() {
    const editor = this.editorRef.nativeElement;

    editor.addEventListener('ready', () => {
      editor.setContent('<p>Initial content in Angular!</p>');
    });

    editor.onUpdate(() => {
      editor.getContent().then((html: string) => {
        console.log('Angular content:', html);
      });
    });
  }
}
```

### 6.2 NgModule (Legacy Angular)
In your module file:
```typescript
import { NgModule, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { EditorComponent } from './editor.component';

@NgModule({
  declarations: [EditorComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class EditorModule {}
```

---

## 7. Vue 3

### 7.1 Configure Vite to Recognize the Custom Element
In your host `vite.config.ts`:
```typescript
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          // Treat tags starting with wolken- as custom elements
          isCustomElement: (tag) => tag.startsWith('wolken-')
        }
      }
    })
  ]
});
```

### 7.2 Vue 3 Component (`<script setup>`)
```vue
<template>
  <div class="editor-container">
    <wolken-rich-text-editor
      ref="editorRef"
      height="450px"
      show-toolbar="true"
      display-word-count="true"
      resize="true"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import 'wolken-rich-text-editor';

const editorRef = ref<any>(null);

onMounted(() => {
  const editor = editorRef.value;
  if (!editor) return;

  editor.addEventListener('ready', () => {
    editor.setContent('<p>Hello from Vue 3!</p>');
  });

  editor.onUpdate(() => {
    editor.getContent().then((html: string) => {
      console.log('Vue 3 content:', html);
    });
  });
});
</script>
```

---

## 8. Custom CSS Injection (`css-files`)

To supply custom typography, branded colors, or specialized document styling into the editor, provide a comma-separated list of CSS URLs via the `css-files` attribute:

```html
<wolken-rich-text-editor
  height="500px"
  css-files="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap,/assets/custom-editor-typography.css"
></wolken-rich-text-editor>
```
The editor loads these stylesheets as `<link>` elements in its shadow root, so they style only that editor. Only `http(s)` and relative URLs are loaded; other schemes are ignored with a console warning. They are subject to the host page's CSP (`style-src`, `font-src`).

> [!IMPORTANT]
> **Web fonts: load cross-origin font stylesheets on the page.** Chromium does not apply `@font-face` rules declared inside a shadow root. For **same-origin** `css-files` stylesheets the editor copies their `@font-face` rules into one page-level stylesheet automatically (font declarations only; nothing else reaches the page). A **cross-origin** stylesheet such as Google Fonts cannot be read without CORS, so add it to the page's `<head>` (once for all editors) and use `css-files` for the rules that use the font (`font-family`, typography).

---

## 9. Content Security Policy and Security Requirements

The editor loads no scripts at runtime (Lucide, iro and Ace are bundled), uses no `eval` and no Web Workers. A host page can therefore use a strict policy. This one is verified in Chrome and Edge by `npm run test:browser`:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' https:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'
```

- **`script-src` must not contain `'unsafe-inline'`** (nor `'unsafe-eval'`). The editor lives in the page's own document (Shadow DOM), so the page's CSP is the only CSP that applies to it. Without inline script, an inline handler or `javascript:` URL that ever got past sanitization cannot run. This is a hard requirement since the iframe was removed (it used to have its own `script-src 'none'`).
- `style-src 'unsafe-inline'` is required (formatting uses `style` attributes, and the editor adds a few `<style>` elements; its main stylesheets are constructable stylesheets). Script policy needs no exception.
- Add your `onImageUpload` / `onAiAsk` endpoints to `connect-src`, and your image hosts to `img-src` if you narrow it.
- Do not add `'unsafe-eval'` or CDN hosts for the editor; they are no longer needed.
- Bundlers (React, Next.js, Angular, Vue) need no special configuration. The ESM build is a single module; lazy-load it (`import()`) if bundle size matters.
- **Always sanitize stored HTML on the server.** Client-side sanitization protects the editing session only. See [Security Architecture §8](./SECURITY_ARCHITECTURE.md#8-backend-responsibilities).
