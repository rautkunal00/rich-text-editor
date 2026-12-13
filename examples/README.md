# Framework demos

Each demo installs the core package from this repo's `dist/` build and the matching wrapper from `packages/`, through local `file:` dependencies.

| Demo | Wrapper | Stack | Dev URL |
| :--- | :--- | :--- | :--- |
| [`react-demo`](./react-demo) | `@rautkunal00/rich-text-editor-react` | Vite 6, React 19, StrictMode | http://localhost:5173 |
| [`vue-demo`](./vue-demo) | `@rautkunal00/rich-text-editor-vue` | Vite 6, Vue 3.5, `<script setup>` | http://localhost:5174 |
| [`angular14-demo`](./angular14-demo) | `@rautkunal00/rich-text-editor-angular` | Angular CLI 14.2, NgModule, typed reactive forms | http://localhost:4200 |

Every demo shows the same things:

- The content bound to app state (controlled `value`, `v-model` or a form control), with a live output panel.
- Switching that value between HTML and Markdown.
- Setting content from app state and through the wrapper's API.
- Disabling and enabling the editor.
- The `ready`, focus and blur events.
- Demo `onImageUpload` (data URL) and `onAiAsk` (canned text) handlers.

## Run a demo

Build the core package and the wrappers first, from the repo root:

```bash
npm install
npm run build            # core -> dist/
npm run build:wrappers   # packages/react, packages/vue, packages/angular -> dist/
```

Then:

```bash
cd examples/react-demo     # or vue-demo / angular14-demo
npm install
npm run dev                # angular14-demo: npm start
```

After rebuilding the core or a wrapper, restart the dev server. For `angular14-demo`, also delete its `.angular/cache` folder first, because the Angular CLI keeps serving cached copies of linked packages.
