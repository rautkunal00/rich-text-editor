# Angular 14 demo

`@rautkunal00/rich-text-editor-angular` in an Angular **14.2** app (CLI 14.2, TypeScript 4.8, NgModule bootstrap, typed reactive forms). The editor is bound through `formControlName`; the page shows the live form value, an HTML/Markdown switch (`format`), `setValue()` and `disable()` from the form, `setContent()` through `@ViewChild`, and the `ready` / `editorFocus` / `editorBlur` outputs.

## Run it

From the repo root, build the core and the Angular wrapper:

```bash
npm install
npm run build
npm run build:angular
```

Then:

```bash
cd examples/angular14-demo
npm install
npm start        # ng serve -> http://localhost:4200/
```

`npm run build` writes a production build to `dist/angular14-demo/`.

## Setup notes

- **`preserveSymlinks: true`** (in `angular.json` and `tsconfig.json`). The wrapper is linked from `packages/angular/dist`. Without this, its `@angular/*` imports would be resolved from the link target's location, outside this app.
- **`"skipLibCheck": true`**. The core package's typings reference Tiptap v3 types, which need TypeScript 5.1+; Angular 14 supports at most 4.8.
- **`@types/node` 16**. Newer versions use syntax TypeScript 4.8 can't parse.
- **After rebuilding the wrapper or core**, stop `ng serve`, delete `.angular/cache`, and start it again.
- **Node**: Angular 14 officially supports Node 14 and 16. Newer versions work; the CLI prints a warning.

The build prints `node_modules/@tiptap/pm/…/index.ts is part of the TypeScript compilation but it's unused` warnings. They're harmless: TypeScript 4.8 picks up the `.ts` files `@tiptap/pm` ships next to its typings.
