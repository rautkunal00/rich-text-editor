# Vue demo

Vite + Vue 3 app (`<script setup>`) using `@rautkunal00/rich-text-editor-vue`. The editor is bound with `v-model`; the page shows the live value, an HTML/Markdown switch (`format`), setting content through `v-model` and the exposed `setContent()`, `disabled`, and the `ready` / `focus` / `blur` events.

## Run it

From the repo root: `npm install && npm run build && npm run build:vue`. Then:

```bash
cd examples/vue-demo
npm install
npm run dev      # http://localhost:5174/
```

## Setup notes

- `vite.config.ts` sets `resolve.dedupe: ['vue']`, because the linked wrapper folder has its own development copy of Vue.
- `server.fs.allow: ['../..']` lets the dev server read the linked core and wrapper builds outside this folder.
- `package.json` pins `rollup` to 4.41.1 through `overrides`, the version the core project uses. Newer releases can be blocked by package-age policies such as Safe-chain.
