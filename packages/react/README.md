# wolken-rich-text-editor-react

React wrapper around the `<wolken-rich-text-editor>` custom element. All toolbar, dialog and editor behavior lives in the core package (`wolken-rich-text-editor`); this component only maps it to props, events and a ref.

```bash
npm install wolken-rich-text-editor wolken-rich-text-editor-react
```

```tsx
import { useRef, useState } from 'react';
import { WolkenEditor, type WolkenEditorHandle } from 'wolken-rich-text-editor-react';

export function Page() {
  const ref = useRef<WolkenEditorHandle>(null);
  const [html, setHtml] = useState('<p>Hello</p>');
  return <WolkenEditor ref={ref} value={html} onChange={setHtml} height="300px" displayWordCount />;
}
```

The core package is imported when the component mounts, so the component is safe to render on the server (Next.js). The file starts with `'use client'`.

## Props

| Prop | Type | Live | Description |
| :--- | :--- | :--- | :--- |
| `value` | `string` | yes | Controlled content in `format`. A new value replaces the editor content. |
| `defaultValue` | `string` | no | Initial content for uncontrolled use. |
| `format` | `'html' \| 'markdown'` | yes | Format of `value` and `onChange`. Switching re-reads the document and calls `onChange` with it. Default `'html'`. |
| `disabled` | `boolean` | yes | Read-only mode. |
| `onImageUpload` | `(file) => Promise<string>` | yes | Uploads a picked image and resolves to its URL. |
| `onAiAsk` | `({ selectedText, instruction }) => Promise<string>` | yes | Handler for "Ask AI". |
| `height`, `width` | `string` | no | E.g. `'300px'`, `'100%'`. |
| `showToolbar` | `boolean` | no | Default `true`. |
| `showMenu`, `resize`, `displayWordCount`, `quickActions` | `boolean` | no | Same as the core element's options. |
| `cssFiles` | `string` | no | Comma-separated stylesheet URLs loaded into the editor's shadow root. |
| `characterLimit` | `number \| null` | no | Maximum characters. |
| `onChange` | `(value: string) => void` | | Content in `format` after every change. |
| `onReady` | `(handle) => void` | | The editor finished loading. |
| `onFocus`, `onBlur` | `() => void` | | Editor focus changes. |
| `className`, `style` | | | Applied to the host `<div>`. |

Props marked "no" are read when the editor is created. To change them, remount the component (for example with a new `key`).

## Ref (`WolkenEditorHandle`)

`getValue()`, `getHTML()`, `getMarkdown()`, `getText()`, `setContent(content, { format })`, `enable()`, `disable()` (all return promises that resolve once the editor is ready) and `element` (the underlying custom element).

## Limitations

The core editor keeps some state in module-level globals, so use one editor per page.

## Build

```bash
npm install
npm run build   # tsc -> dist/
```

Demo: [`examples/react-demo`](../../examples/react-demo).
