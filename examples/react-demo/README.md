# React demo

Vite + React 19 app (in `StrictMode`) using `wolken-rich-text-editor-react`. The editor is controlled (`value` / `onChange`); the page shows the live value, an HTML/Markdown switch (`format`), setting content from state and through the ref, `disabled`, and the `onReady` / `onFocus` / `onBlur` callbacks.

## Run it

From the repo root: `npm install && npm run build && npm run build:react`. Then:

```bash
cd examples/react-demo
npm install
npm run dev      # http://localhost:5173/
```

## Setup notes

- `vite.config.ts` sets `resolve.dedupe: ['react', 'react-dom']`, because the linked wrapper folder has its own development copy of React.
- `server.fs.allow: ['../..']` lets the dev server read the linked core and wrapper builds outside this folder.
- `package.json` pins `rollup` to 4.41.1 through `overrides`, the version the core project uses. Newer releases can be blocked by package-age policies such as Safe-chain.
