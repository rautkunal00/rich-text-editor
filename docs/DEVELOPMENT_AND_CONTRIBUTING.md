# Development & Contributing Guide

This guide details the local setup, build pipeline, code layout, and contribution workflows for developers working on the **Wolken Rich Text Editor**.

---

## 1. Prerequisites & Tooling

- **Node.js**: Version `20.19.0` or higher (configured in `.nvmrc`).
- **Package Manager**: `npm` (version 9+).
- **Core Build Tools**:
  - **Vite 6**: Fast bundling for ES Modules and UMD.
  - **TypeScript 5.9**: Static type checking and declaration emit.
  - **Dart Sass 1.100**: SCSS to CSS compilation.

```bash
# Ensure correct Node version
nvm use 20.19.0

# Install dependencies
npm install
```

---

## 2. Available Scripts

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `npm run build:sass && vite` | Compiles SCSS and starts the Vite development server with Hot Module Replacement (HMR). |
| `npm start` | `vite` | Starts Vite dev server directly. |
| `npm run build:sass`| `sass src/assets/styles/style.scss src/assets/styles/style.css --no-source-map` | Compiles SCSS stylesheets into CSS for raw injection. |
| `npm run build` | `npm run build:sass && tsc && vite build` | Full production build: compiles SCSS, emits `.d.ts` types via `tsc`, and creates minified ESM/UMD bundles. |
| `npm run build:react` / `build:vue` | `npm --prefix packages/<fw> install && … run build` | Builds the React or Vue wrapper with `tsc` into `packages/<fw>/dist/`. |
| `npm run build:angular` | `npm --prefix packages/angular run build` | Installs the Angular 14 toolchain into `packages/angular/build-tools/` and builds the Angular wrapper with ng-packagr (Ivy partial mode) into `packages/angular/dist/`. |
| `npm run build:wrappers` | all three above | Builds every wrapper. Run `npm run build` first: wrappers compile against the core `dist/` types. |
| `npm test` | `vitest run` | Unit and integration tests in jsdom (`tests/sanitizer.security.test.ts`, `tests/editor.test.ts`, `tests/paste/*.test.ts`): sanitizer, URL and CSS policies, schema-level checks, copy/cut/paste through the full clipboard pipeline (shared helpers in `tests/paste/helpers.ts`, payloads in `tests/paste/fixtures.ts`), execution canary, functional regressions. Results: [COPY_PASTE_TEST_REPORT.md](./COPY_PASTE_TEST_REPORT.md). |
| `npm run test:watch` | `vitest` | Tests in watch mode. |
| `npm run test:e2e` | `playwright test` | Browser parity suites in `tests/e2e/` (functional, multi-editor, CSS isolation, visual, contract, leak, copy/paste in `paste.spec.ts` (real keystrokes, Chromium-family, serial: shared system clipboard), `paste-synthetic.spec.ts` (all engines) and `paste-extra.spec.ts` (SVG, cell selection, drop)) on Chrome, Edge, Firefox and WebKit. Needs `npm run build` and, once, `npx playwright install firefox webkit`. See [IFRAME_REMOVAL_PLAN.md §15](./IFRAME_REMOVAL_PLAN.md#15-phase-0-result-baseline-recorded-iframe-build-b0bf160). |
| `npm run test:e2e:baseline` | `playwright test --update-snapshots` | Re-records reference screenshots and golden outputs. Only in a reviewed change that intentionally changes output. |
| `npm run test:e2e:perf` | `node tests/e2e/perf.mjs` | Performance check: initialization time and typing latency with three editors, one worker (results as `perf` annotations; skipped in `npm run test:e2e`). |
| `npm run test:browser` | `node tests/browser/run-browser-tests.mjs` | Real-browser security and regression checks against `dist/` under a strict host CSP, using the installed Chrome and Edge through `playwright-core` (no browser download). Run `npm run build` first. Choose browsers with `BROWSERS=chrome,msedge`. |

---

## 3. Directory Layout

```
poc-editor-temp/
├── dist/                          # Production build output
│   ├── index.d.ts                 # TypeScript type declarations
│   ├── wolken-rich-text-editor.es.min.js
│   └── wolken-rich-text-editor.umd.min.cjs
├── docs/                          # In-depth architectural & API documentation
├── examples/                      # Framework demos using the dist build (react-demo, vue-demo, angular14-demo)
├── packages/                      # Framework wrappers: react/, vue/, angular/ (each has its own package.json)
├── src/
│   ├── assets/
│   │   └── styles/
│   │       ├── style.scss         # Source SCSS design system & editor styling
│   │       └── style.css          # Compiled CSS (imported via style.css?raw)
│   ├── editor/
│   │   ├── extensions/            # 20+ custom Tiptap extensions & marks
│   │   │   ├── alignment/         # Heading/Paragraph/Blockquote alignment
│   │   │   ├── imageResizeExtension.ts
│   │   │   ├── sanitizer.ts       # sanitizeHTML(): DOMPurify allow-list + URL/CSS/embed hooks
│   │   │   ├── sanitizePaste.ts   # Sanitizes pasted/dropped HTML
│   │   │   └── popup.ts           # Dynamic modal & popup system
│   │   ├── menu/                  # Action handlers for each toolbar item (32 modules)
│   │   ├── plugin/                # Custom NodeViews (ResizableImageView)
│   │   ├── shared/                # Unified modal design system and toolbar sync
│   │   ├── security/              # urlPolicy.ts (URL rules), imageFiles.ts (local image files)
│   │   ├── vendor.ts              # Bundled Lucide / iro / Ace setup (no runtime script loading)
│   │   ├── context.ts             # Per-instance EditorContext (createContext, getContext, contextOf, ctx.listen)
│   │   ├── dynamicFunctions.ts    # Stylesheet loader for cssFiles
│   │   ├── extensions.ts          # getExtensions() registration bundle
│   │   ├── footer.ts              # Word counter and resize handle
│   │   ├── header.ts              # Editor constructor
│   │   ├── initMenu.ts            # Menu listener orchestrator
│   │   └── toolbar.ts             # Toolbar DOM generator
│   ├── globalInterface.ts         # TypeScript interfaces (EditorAPI, EditorOptions)
│   ├── index.ts                   # Custom element class & coreInit()
│   └── vite-env.d.ts              # Vite raw asset type declarations
├── tests/                         # Vitest suites (tests/paste = copy-paste suites) + tests/e2e + tests/browser
├── index.html                     # Local development test harness
├── vitest.config.ts               # Test runner configuration (jsdom)
├── package.json                   # Dependencies and package configuration
├── tsconfig.json                  # TypeScript compiler settings
└── vite.config.ts                 # Vite library build configuration
```

---

## 4. How-To Guides

### 4.1 How to Add a New Custom Extension
1. Create a new file in `src/editor/extensions/myExtension.ts`:
   ```typescript
   import { Extension } from '@tiptap/core';

   export const MyExtension = Extension.create({
     name: 'myExtension',
     addCommands() {
       return {
         toggleMyFeature: () => ({ commands }) => {
           // Extension logic
           return true;
         }
       };
     }
   });
   ```
2. Register the extension in [src/editor/extensions.ts](../src/editor/extensions.ts):
   ```typescript
   import { MyExtension } from './extensions/myExtension';

   export const getExtensions = (editorConfig: EditorOptions) => [
     // ...existing extensions
     MyExtension,
   ];
   ```

### 4.2 How to Add a New Toolbar Button
1. Add a new item to `toolbarConfig` in [src/editor/toolbar.ts](../src/editor/toolbar.ts):
   ```typescript
   { type: 'button', id: 'my-feature', label: 'My Feature', icon: 'sparkles' },
   ```
2. Create an action handler in `src/editor/menu/myFeature.ts`:
   ```typescript
   import { Editor } from '@tiptap/core';
   import { getContext } from '../context';

   export const setupMyFeature = (editor: Editor) => {
     const { root } = getContext(editor);
     const button = root.getElementById('my-feature-btn');
     button?.addEventListener('click', () => {
       editor.commands.toggleMyFeature();
     });
   };
   ```
   Follow the [per-instance rules](#45-multiple-editors-per-instance-state-rules) below.
3. Initialize it inside [src/editor/initMenu.ts](../src/editor/initMenu.ts):
   ```typescript
   import { setupMyFeature } from './menu/myFeature';

   export const initMenu = (editor: Editor, editorElement: HTMLDivElement) => {
     // ...
     setupMyFeature(editor);
   };
   ```

### 4.3 Styling with SASS
Editor styling is defined in [src/assets/styles/style.scss](../src/assets/styles/style.scss).
Core SCSS variables:
```scss
$text-color: #888;
$background-color: #f9f9f9;
$active-color: #000;
$hover-color: #444;
```
Whenever modifying `.scss`, run `npm run build:sass` so `style.css` is updated for `src/index.ts`.
### 4.4 Security Rules for Contributions
Read [Security Architecture](./SECURITY_ARCHITECTURE.md) before touching content handling. In short:
- A node or mark that renders a URL or a style must validate it in `parseHTML` **and** `renderHTML` (and in any node view) with `src/editor/security/urlPolicy.ts` and `sanitizeStyle()`.
- Never put content into an `innerHTML` template. Use `textContent`, DOM APIs, or assign `sanitizeHTML()` output to a dedicated container.
- Never modify HTML after `sanitizeHTML()` returns it; do DOM changes in its hooks.
- Never load scripts at runtime. Add third-party code as a pinned npm dependency and set it up in `src/editor/vendor.ts`.
- Every security fix needs a test in `tests/`, and `npm test`, `npm run build` and `npm run test:browser` must pass. Record the change in [SECURITY_CHANGELOG.md](./SECURITY_CHANGELOG.md).

### 4.5 Multiple Editors: Per-Instance State Rules
Several editors can run on one page, so every module must act only on its own editor ([Architecture §5.1](./ARCHITECTURE.md#51-per-instance-editor-context-srceditorcontextts-resolved)):

1. **No module-level mutable state.** Keep per-editor state in `getContext(editor).state` (add the field to `InstanceState` in `src/editor/context.ts`). Module-level constants and pure functions are fine.
2. **Reach the editor's DOM through the context**: `getContext(editor)` from an editor, `contextOf(node)` from a DOM node. Use `ctx.root.getElementById`, `ctx.doc.createElement`, `ctx.win`, `ctx.overlayLayer` for popups. Never use the host page's `document`/`window` for editor UI.
3. **Listeners outside the editor's own DOM** (frame `document`/`window`, host `document`, observers) go through `ctx.listen(target, type, handler, options)` or are cleaned up in `ctx.onDestroy(fn)`. Listeners on elements the editor creates and removes may use `addEventListener` directly.
4. **Libraries with global registries** need a per-editor instance (example: `new Marked()` for `@tiptap/markdown` in `getExtensions`), otherwise removed editors stay in memory.
5. Run `tests/e2e/multi.spec.ts` and `tests/e2e/leak.spec.ts` (section 2) for any change in a menu module, popup, or lifecycle code.

---

## 5. Framework Wrappers & Demos

The wrappers in `packages/` only bridge the custom element to React, Vue and Angular; never add editor behavior there. Each is a separate npm package with `wolken-rich-text-editor` as a peer dependency and a `file:../..` dev dependency for building.

1. Build the core: `npm run build`.
2. Build the wrappers: `npm run build:wrappers`.
3. Run a demo: `cd examples/<demo> && npm install && npm run dev` (`npm start` for `angular14-demo`). See [`examples/README.md`](../examples/README.md).

When the public element API changes (attributes, methods, events), update all three wrappers, their READMEs and the demos.

---
## 6. Build & Release Workflow

1. Run the build and the tests:
   ```bash
   npm run build
   npm test
   npm run test:browser
   ```
   Also run `npm audit` and resolve production advisories before releasing. Runtime dependencies are pinned (`ace-builds`, `lucide`, `@jaames/iro`, `dompurify`, `marked`, `@tiptap/*`); upgrade them deliberately and rerun all three commands.
2. Check that the output artifacts are generated cleanly in `dist/`:
   - `dist/wolken-rich-text-editor.es.min.js`
   - `dist/wolken-rich-text-editor.umd.min.cjs`
   - `dist/index.d.ts`
3. Verify the published file list in `package.json` (`files` includes `dist`, `docs`, and `CHANGELOG.md` so documentation and release notes ship with the bundle).
4. Update version in `package.json` (`npm version patch|minor|major`).
5. Document all additions, modifications, and fixes under the new release header in [`CHANGELOG.md`](../CHANGELOG.md).
6. Publish package:
   ```bash
   npm publish
   ```
