/**
 * Third-party UI libraries, bundled at build time.
 *
 * SECURITY: these used to be loaded at runtime from public CDNs (`unpkg.com/lucide@latest`, cdnjs Ace 1.32.3,
 * `cdn.jsdelivr.net/npm/@jaames/iro@5`) without Subresource Integrity, and `@latest` / `@5` floated. Any change or
 * compromise on those CDNs ran arbitrary code with the editor's (host page's) privileges. They are now npm
 * dependencies pinned in package-lock.json, so no editor code is fetched at runtime and no `<script>` element is
 * ever created by the editor.
 * Do not reintroduce runtime script loading without a security review (pinned version + SRI at minimum).
 */
import { createIcons, Baseline, Highlighter } from 'lucide';
import iro from '@jaames/iro';
import ace from 'ace-builds';
import 'ace-builds/src-noconflict/mode-html';
import 'ace-builds/src-noconflict/theme-monokai';
import 'ace-builds/src-noconflict/ext-language_tools';
import 'ace-builds/src-noconflict/snippets/html';
import 'ace-builds/src-noconflict/snippets/javascript';
import 'ace-builds/src-noconflict/snippets/css';
// Ace's static stylesheets. `?inline` makes Vite inline their url() images as data URIs, so nothing is fetched.
import aceCss from 'ace-builds/css/ace.css?inline';
import aceMonokaiCss from 'ace-builds/css/theme/monokai.css?inline';

/*
 * By default Ace inserts its CSS into `document`, i.e. the HOST page, which leaves the source editor (inside the
 * editor's shadow root) unstyled and leaks `.ace_*` rules into the host. Strict-CSP mode stops Ace from inserting
 * any <style>; coreInit (src/index.ts) adopts ACE_CSS in each editor's shadow root only.
 */
(ace as any).config.set('useStrictCSP', true);

/*
 * Ace's syntax-check worker is created from a blob: URL that importScripts() the worker file from Ace's basePath
 * (a runtime fetch, and blocked by a strict `worker-src`). Turn it off for every session by default. A per-editor
 * `useWorker: false` option is applied after the mode is set, by which time the worker already exists.
 */
(ace as any).config.setDefaultValue('session', 'useWorker', false);

/*
 * Ace loads missing modes/themes/snippets/workers by injecting <script> tags (relative to `basePath`). Every module
 * the editor uses is registered above, so any other load request is refused instead of fetching remote code.
 */
(ace as any).config.setLoader((moduleName: string, callback: (err: Error | null, module?: unknown) => void) => {
    callback(new Error(`WolkenRichTextEditor: dynamic Ace module loading is disabled (${moduleName}).`));
});

/** Icons the editor renders through `data-lucide` (text/highlight color buttons). */
const LUCIDE_ICONS = { Baseline, Highlighter };

/**
 * Replaces `<i data-lucide="�">` placeholders below `root` (the editor's shadow root) with icons. Nothing is
 * installed on any window; every module imports the libraries from here.
 */
export const renderIcons = (root: Element | Document | DocumentFragment): void => {
    createIcons({ icons: LUCIDE_ICONS, root });
};

export { ace, iro };

/** Ace's static stylesheets (strict-CSP mode: Ace inserts none itself). */
export const ACE_CSS = `${aceCss}\n${aceMonokaiCss}`;