# rich-text-editor-vue

Vue 3 wrapper around the `<rich-text-editor>` custom element. All toolbar, dialog and editor behavior lives in the core package (`rich-text-editor`); this component only maps it to props, `v-model`, events and an exposed API.

```bash
npm install @rautkunal00/rich-text-editor @rautkunal00/rich-text-editor-vue
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { RichTextEditor, type RichTextEditorExposed } from '@rautkunal00/rich-text-editor-vue';

const editor = ref<RichTextEditorExposed | null>(null);
const html = ref('<p>Hello</p>');
</script>

<template>
  <RichTextEditor ref="editor" v-model="html" height="300px" display-word-count />
</template>
```

No `isCustomElement` compiler option is needed: the wrapper creates the custom element itself. The core package is imported on mount, so the component is safe with SSR (Nuxt). To register it globally: `app.use(RichTextEditorPlugin)`.

## Props

| Prop | Type | Reactive | Description |
| :--- | :--- | :--- | :--- |
| `modelValue` (`v-model`) | `string` | yes | Content in `format`. |
| `format` | `'html' \| 'markdown'` | yes | Format of `v-model`. Switching re-reads the document and updates `v-model`. Default `'html'`. |
| `disabled` | `boolean` | yes | Read-only mode. |
| `on-image-upload` | `(file) => Promise<string>` | yes | Uploads a picked image and resolves to its URL. |
| `on-ai-ask` | `({ selectedText, instruction }) => Promise<string>` | yes | Handler for "Ask AI". |
| `height`, `width` | `string` | no | E.g. `'300px'`, `'100%'`. |
| `show-toolbar` | `boolean` | no | Default `true`. |
| `show-menu`, `resize`, `display-word-count`, `quick-actions` | `boolean` | no | Same as the core element's options. |
| `css-files` | `string` | no | Comma-separated stylesheet URLs loaded into the editor's shadow root. |
| `character-limit` | `number \| null` | no | Maximum characters. |

Props marked "no" are read when the editor is created. To change them, re-create the component (for example with a new `key`).

## Events

`update:modelValue` and `change` (content in `format`), `ready` (exposed API), `focus`, `blur`.

## Exposed API (`RichTextEditorExposed`)

`getValue()`, `getHTML()`, `getMarkdown()`, `getText()`, `setContent(content, { format })`, `enable()`, `disable()` (promises that resolve once the editor is ready) and `getElement()`.

## Limitations

The core editor keeps some state in module-level globals, so use one editor per page.

## Build

```bash
npm install
npm run build   # tsc -> dist/
```

Demo: [`examples/vue-demo`](../../examples/vue-demo).
