# Security Test Report
> [!NOTE]
> **Update 2026-12-01 (Shadow DOM mount).** `tests/browser/run-browser-tests.mjs` now reaches the editor through `element.shadowRoot`. The two frame-CSP checks were replaced by checks under the strict **host** CSP (inline handler, `javascript:` link and `srcdoc` script written straight into the shadow root are blocked and reported), plus a check that the editor has no iframe. Result: 160 passed, 0 failed (Chrome 158, Edge 158, each with and without `Worker`; includes the click-to-play video checks). The same host-CSP defense is checked in Chrome, Edge, Firefox and WebKit by `tests/e2e/security.spec.ts` (8/8). Results below are from the audit (iframe build).


Date: 2026-11-30 · Branch `feature/security-update-kunal` (base `7450cf3`)

## 1. Test environment

| Component | Version |
| :--- | :--- |
| OS | Windows (win32-x64) |
| Node.js / npm | 26.13.0 / 11.20.0 |
| Unit/integration runner | Vitest 5.1.2, jsdom 31.0.1 (scripts enabled: Vitest's jsdom environment runs scripts, so injected script *would* execute and is detectable) |
| Browser driver | playwright-core 1.65.1 using the installed browsers (no download) |
| Google Chrome | 158.0.8127.88 (headless) |
| Microsoft Edge | 158.0.4370.45 (headless) |
| Firefox | Not installed: **NOT VERIFIED** |
| Safari | Not available on Windows: **NOT VERIFIED** |
| Editor engine | `@tiptap/core` 3.35.1, ProseMirror (`prosemirror-model` 1.25.13, `prosemirror-view` 1.44.0), DOMPurify 3.5.0 |

Commands:

```bash
npm run build          # SCSS + tsc declarations + Vite ESM/UMD bundles
npm test               # tests/sanitizer.security.test.ts, tests/editor.test.ts
npm run test:browser   # tests/browser/run-browser-tests.mjs (needs a fresh build; BROWSERS=chrome,msedge)
```

The browser suite serves `dist/` with this **host** CSP (no `unsafe-eval`, no inline scripts):

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:;
media-src 'self' https:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'self';
worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'
```

## 2. Baseline (before changes)

| Item | Result |
| :--- | :--- |
| `npm run build` | PASS |
| Existing automated tests | None (`npm test` was `echo "Error: no test specified" && exit 1`) |
| First sanitizer suite (29 tests) against the original `sanitizeHTML` | 23 PASS / 6 FAIL: `data:text/html`/`data:image/svg+xml` images kept; arbitrary iframe and `srcdoc` kept; object/embed/button/form controls kept; CSS `url()`/`expression`/`behavior`/`-moz-binding` kept; `position:fixed` kept; no size limit |
| Editor suite against the original code | 33 FAIL on first run (19 security failures on the schema path once two test-harness issues were fixed: missing `ClipboardEvent` in jsdom, colour normalisation and separator `<img>` in assertions) |
| Execution canary against the original code (stashed changes) | **FAIL: script executed** (`__pwned = 1`) for unsanitized `setContent` and for paste |

## 3. Security test cases

| # | Required case | Where tested | Result |
| :--- | :--- | :--- | :--- |
| 1 | Script tag injection | U-SAN "removes `<script>`"; U-ED `script tag` (sanitized, raw setContent, paste); B setContent/paste attacks | PASS |
| 2 | Inline event handlers | U-SAN "removes inline event handlers, including ones not in a deny list", SVG handlers; U-ED `inline handler`; B frame-CSP bypass simulation | PASS |
| 3 | `javascript:` URLs | U-SAN URL protocols (obfuscated with tab, newline, NUL, zero-width, entity, case); U-ED links/images/audio/iframes; Markdown `[x](javascript:…)`; B | PASS |
| 4 | `vbscript:` URLs | U-SAN, URL policy, U-ED, B cssFiles | PASS |
| 5 | Malicious image URLs | U-SAN `data:text/html`, `data:image/svg+xml`, `javascript:`; U-ED schema path + `setImage`; URL policy (`blob:`, `ftp:`, bad base64) | PASS |
| 6 | iframe injection | U-SAN "removes arbitrary iframes"; U-ED arbitrary/javascript iframes, `insertContent({type:'iframe'})`; B | PASS |
| 7 | `srcdoc` injection | U-SAN; U-ED `srcdoc iframe`; B (also blocked by the frame CSP when injected directly) | PASS |
| 8 | SVG-based XSS | U-SAN "removes SVG and MathML", SVG handlers; U-ED `svg xss`; B | PASS |
| 9 | MathML injection | U-SAN; U-ED `mathml`; mXSS payloads with `<math>` | PASS |
| 10 | Malicious CSS imports | U-SAN `<style>@import` removed; U-ED `css import`; `sanitizeStyle` rejects `@` | PASS |
| 11 | CSS URL injection | U-SAN `url()`, `image-set`, `expression`, `behavior`, `-moz-binding`, escaped `\;`, comments; U-ED table `url()`; B paste table overlay | PASS |
| 12 | Malformed HTML | U-SAN mXSS/malformed list (re-parse, idempotency); U-ED `malformed` | PASS |
| 13 | Nested HTML injection | U-ED `nested injection` | PASS |
| 14 | Mutation XSS | U-SAN 7 payloads (math/svg/noscript/form/style namespace confusion): no handlers after re-parse, idempotent output | PASS |
| 15 | HTML paste attacks | U-ED 20 payloads via `view.pasteHTML`; plugin registration test; B real `ClipboardEvent` paste | PASS |
| 16 | HTML import attacks | U-ED 20 payloads through `setContent(sanitizeHTML())`, raw `setContent`, Markdown; B public `setContent()` | PASS |
| 17 | Stored XSS through saved content | U-ED round trip `getHTML → sanitize → setContent → getHTML` (stable, safe) | PASS |
| 18 | Unsafe HTML generated by extensions | U-ED programmatic `setImage`/`insertContent` for image, audio, iframe; table style paths; video `sandbox` | PASS |
| 19 | Large payload handling | U-SAN 2 MB deeply nested input < 10 s; over `MAX_HTML_LENGTH` rejected as a whole; `maxLength: Infinity`; 10 MB image limit | PASS |
| 20 | Invalid or malformed URLs | URL policy (31 cases: control chars, unknown schemes, `chrome:`, `file:`, non-string input) | PASS |
| — | Execution canary (real execution, not string matching) | U-ED 3 paths; B frame-CSP bypass simulation (handler, `javascript:` iframe, `srcdoc` script, `javascript:` link click) | PASS |
| — | Frame CSP present and enforced | B "editor frame carries script-src 'none' CSP", "frame CSP reports script-src violations" | PASS |
| — | No runtime CDN code | B "no runtime requests to public CDNs", bundle scan (no `eval`/`new Function`) | PASS |
| — | `postMessage` origin/source | B foreign-window message ignored | PASS |
| — | `cssFiles` validation | B `javascript:`, `vbscript:`, `file:` refused; relative accepted | PASS |

## 4. Functional regression test cases

| Feature | Where tested | Result |
| :--- | :--- | :--- |
| Bold, italic, underline, highlight, strike, sub/superscript | U-ED (7); B toolbar bold, Ctrl+I | PASS |
| Headings H1–H6 | U-ED (6); B | PASS |
| Ordered and unordered lists | U-ED; B | PASS |
| Text alignment (4 values) | U-ED (4); B | PASS |
| Text colour, font size, font family, line height | U-ED | PASS |
| Table creation, add/delete rows and columns, delete table | U-ED; B | PASS |
| Table width, colours, borders, alignment from imported HTML | U-ED | PASS |
| Image insertion (https, base64 raster) | U-ED; B | PASS |
| Link insertion (https with target/rel, `#anchor`, `mailto:`) | U-ED; B | PASS |
| YouTube/Vimeo embeds, direct video file, audio | U-ED; B | PASS |
| Task list checkboxes | U-ED | PASS |
| Undo / redo | U-ED; B Ctrl+Z / Ctrl+Y | PASS |
| HTML input and output | all suites | PASS |
| Copy/paste (formatted HTML, blank lines) | U-ED; B real paste event | PASS |
| Markdown import | U-ED | PASS |
| Keyboard shortcuts | B Ctrl+I, Ctrl+Z, Ctrl+Y | PASS |
| Selection handling | B select-all + toolbar actions; Tiptap selection events used by the page script | PARTIALLY VERIFIED (no dedicated selection-edge-case tests) |
| HTML source dialog (Ace) open/edit/save | B | PASS |
| Colour picker (palette, advanced picker, drag), Lucide icon | B | PASS |
| Preview dialog | B | PASS |
| Fullscreen toggle | B | PASS |
| Existing callbacks (`ready`, `onUpdate`, `onSelectionUpdate`) | B page script relies on them | PASS |
| Editor works without `Worker` | B every check repeated with `window.Worker` removed | PASS |
| Framework wrappers (`packages/react`, `vue`, `angular`) | Not rebuilt (`npm run build:wrappers` installs toolchains from the network) | NOT VERIFIED (wrapper sources unchanged; they use only the public element API) |
| Image upload dialog errors, SVG rasterization, drag-and-drop file upload | Code review | NOT VERIFIED (no automated UI test) |
| Multiple editors on one page | n/a | NOT VERIFIED in the audit (pre-existing singleton limitation). Verified afterwards: `tests/e2e/multi.spec.ts` 23/23 in Chrome, Edge, Firefox, WebKit ([IFRAME_REMOVAL_PLAN §16](./IFRAME_REMOVAL_PLAN.md#16-phase-1-result-per-instance-editorcontext-iframe-kept)) |

## 5. Execution results

| Suite | Total | Passed | Failed |
| :--- | ---: | ---: | ---: |
| `tests/sanitizer.security.test.ts` | 79 | 79 | 0 |
| `tests/editor.test.ts` | 99 | 99 | 0 |
| Browser: Chrome 158 (38 checks × normal and no-Worker variant) | 76 | 76 | 0 |
| Browser: Edge 158 (38 checks × normal and no-Worker variant) | 76 | 76 | 0 |
| `npm run build` | — | PASS | — |
| `npm audit` | — | 0 vulnerabilities | — |

## 6. Failed tests

None in the final run.

Failures found and fixed during the work (all caused by the changes and resolved, none suppressed):
- DOMPurify deep-cloned the tree when `body` was missing from the explicit allow-list (stack overflow on deep nesting). Fixed by allowing the parse root.
- In the browser, Ace inserted its CSS into the host page (unstyled source editor, CSS leak). Fixed with strict-CSP mode and frame-only static CSS.
- In the browser, iro rejected the cross-realm container. Fixed with a host-realm mount and drag forwarding.
- In the browser, Ace created a blob: worker before `useWorker: false` applied (host CSP `worker-src` violation). Fixed with a session default.

## 7. Pre-existing issues (not caused by this work)

- Console warning `Duplicate extension names found: ['link', 'paragraph', 'heading', 'textDirection', 'fontFamily', 'fontSize']` (Tiptap). Pre-existing schema overlap, see [CODE_AUDIT_AND_RECOMMENDATIONS.md](./CODE_AUDIT_AND_RECOMMENDATIONS.md).
- `TextSelection endpoint not pointing into a node with inline content` warning when content starts with an atom node.
- `highlight.js` installed twice (11.12.0 and 11.11.2).
- Console messages from the embedded YouTube frame (Permissions Policy `compute-pressure`, WebGPU `powerPreference`) and its requests to Google/YouTube hosts. These are third-party behavior, recorded as information in the browser log.

## 8. Unverified cases and limitations

- Firefox and Safari: NOT VERIFIED.
- Backend sanitization/storage/authorization: NOT VERIFIED (no backend in the repository).
- Host pages whose CSP forbids inline styles (`style-src` without `'unsafe-inline'`): NOT VERIFIED. They are expected to break editor styling, because the editor injects `<style>` elements and content uses `style` attributes.
- Trusted Types enforcement: NOT VERIFIED / not supported (see the audit report).
- Real clipboard from other applications (Word, Google Docs) was not tested; synthetic HTML clipboard payloads were used.
- jsdom does not render or load resources, so CSS effects and image loading are only verified in the browser suite.
