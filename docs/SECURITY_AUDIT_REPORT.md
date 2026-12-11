# Security Audit Report
> [!NOTE]
> **Update 2026-12-01.** This report describes the editor at audit time, when it ran in a same-origin `srcdoc` iframe with a frame CSP. The iframe has since been removed (Shadow DOM per editor, [IFRAME_REMOVAL_PLAN §17](./IFRAME_REMOVAL_PLAN.md#17-phase-2-result-shadow-dom-mount-iframe-removed)); the frame CSP layer is replaced by the requirement that the host page's CSP forbid inline script ([SECURITY_CHANGELOG](./SECURITY_CHANGELOG.md) SC-19). Findings and fixes below are unchanged.


| Item | Value |
| :--- | :--- |
| Project | `wolken-rich-text-editor` 2.0.0 |
| Branch / base commit | `feature/security-update-kunal` / `7450cf3` |
| Audit date | 2026-11-30 |
| Scope | Everything in this repository: `src/`, `packages/` (React, Vue, Angular wrappers), `examples/`, build config, dependencies |
| Out of scope | Backend services (none in this repository), hosting infrastructure, integrator applications |

Related documents: [Security changelog](./SECURITY_CHANGELOG.md) · [Test report](./SECURITY_TEST_REPORT.md) · [Security architecture](./SECURITY_ARCHITECTURE.md) · [Security decisions](./SECURITY_DECISIONS.md) · [Sanitization reference](./SECURITY_AND_SANITIZATION.md)

> This audit reduces risk; it does not make the editor "100% secure". Residual risks are listed in section 6.

---

## 1. Method

1. Inventory of the project structure, features, public API (`src/index.ts`, `src/globalInterface.ts`) and integration points (web component, `initRichTextEditor`, framework wrappers).
2. Baseline: `npm run build` passed. The project had **no tests** (`npm test` was a placeholder that exited with an error). A Vitest + jsdom harness was added, and the first security tests were run against the unmodified code to record baseline failures.
3. A search of all sources for dangerous sinks and execution patterns (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, `document.write`, script creation, `iframe`/`srcdoc`, `postMessage`, `Worker`, URL assignments, style assignments), with each occurrence classified by its actual data source.
4. Review of every Tiptap node/mark that renders attributes (schema path), the DOMPurify configuration, the preview, the HTML source dialog, paste/drop handling, image upload and the bundling of third-party code.
5. `npm audit`, `npm outdated`, `npm find-dupes`, `npm audit signatures`.
6. Incremental fixes, each followed by unit tests, the build and real-browser tests (Chrome 158, Edge 158).

## 2. Existing architecture (as found)

- `<wolken-rich-text-editor>` custom element (`src/index.ts`) creates a **same-origin `srcdoc` iframe** and builds the toolbar, the Tiptap editor and the dialogs inside it. All editor code runs in the **host** JavaScript realm and drives the frame's DOM through `iframeWindow` / `iframeDocument` (`src/editor/globalVariables.ts`).
- Tiptap 3 / ProseMirror, with about 40 custom extensions (`src/editor/extensions.ts`).
- HTML sanitization: `sanitizeHTML()` (DOMPurify) on `setContent()`, `getContent()` and the HTML source dialog, followed by a regex post-filter (`removeWAFTraps`).
- At runtime the editor loaded Lucide (`unpkg.com/lucide@latest`), Ace 1.32.3 (cdnjs) and iro (`cdn.jsdelivr.net/npm/@jaames/iro@5`) as `<script>` elements into the frame. None had Subresource Integrity, and two versions floated.
- No Shadow DOM, no Web Workers (other than Ace's optional syntax worker), no backend code.

## 3. Findings summary

| ID | Severity | Title | Status |
| :--- | :--- | :--- | :--- |
| SEC-01 | **Critical** | Script execution through pasted/dropped/imported `<iframe>` (`javascript:` URL, arbitrary origin, permissive sandbox) | Fixed, PASS |
| SEC-02 | High | Over-permissive DOMPurify configuration (iframe, embed, button, forms, `sandbox`, `srcset`, `data:` URIs, unknown schemes, deny-list of handlers) | Fixed, PASS |
| SEC-03 | High | Unpinned third-party scripts from public CDNs without SRI, executed with host privileges | Fixed, PASS |
| SEC-04 | High | Known vulnerable `@tiptap/core` 3.24.0 (GHSA-cp6q-959q-f8rh, GHSA-j95f-988m-3j2f) | Fixed, PASS |
| SEC-05 | Medium | Image/audio `src` not validated on the schema path (`javascript:`, `data:text/html`, `data:image/svg+xml`) | Fixed, PASS |
| SEC-06 | Medium | Unrestricted CSS in `style` attributes and table styles (`url()` tracking, `position:fixed` overlays, `expression`, `behavior`) | Fixed, PASS |
| SEC-07 | Medium | Paste and drop path not sanitized (relied on the schema only) | Fixed, PASS |
| SEC-08 | Medium | Preview inserted unsanitized `editor.getHTML()` into `innerHTML` | Fixed, PASS |
| SEC-09 | Medium | Regex rewriting of sanitized output (`removeWAFTraps`), a mutation-XSS class risk | Fixed, PASS |
| SEC-10 | Medium | Initial `content` option bypassed sanitization | Fixed, PASS |
| SEC-11 | Low | Unbounded input size and inline image size (memory/DoS) | Fixed, PASS |
| SEC-12 | Low | `innerHTML` with interpolated values (colour picker colour, image upload error message) | Fixed, PARTIALLY VERIFIED (colour picker covered by browser tests; upload error message by code review only) |
| SEC-13 | Low | `postMessage(..., '*')` and an unauthenticated `message` listener (fullscreen UI state) | Fixed, PASS |
| SEC-14 | Low | `cssFiles` URLs not validated | Fixed, PASS |
| SEC-15 | Low | `target="_blank"` links from content kept without `rel="noopener"` | Fixed, PASS |
| SEC-16 | Low | Development-only dependency advisories (vite, vitest/mocker, immutable, nanoid, picomatch, postcss) | Fixed, PASS |
| SEC-17 | Architectural | Editor depends on a same-origin iframe, which conflicts with the "no iframe" requirement | **Not changed, requires approval** (mitigated, see SEC-01 and section 5) |
| SEC-18 | Info | Backend sanitization, storage, authentication | **NOT VERIFIED** (no backend code in the repository) |

## 4. Findings in detail

### SEC-01 Critical: script execution through iframes in content
- **Affected**: `src/editor/extensions/iframeNode.ts`, `src/editor/extensions/media.ts`, the paste/drop path, Markdown import.
- **Description**: `IframeNode` parsed every `<iframe>` and rendered its `src` unchanged with a default `sandbox="allow-scripts allow-same-origin allow-popups allow-forms"`. The paste/drop path does not call `sanitizeHTML()`. The editor frame is a same-origin `srcdoc` document, so a `javascript:` iframe ran with the host page's origin.
- **Exploitation**: a victim copies content from an attacker page (or opens a document containing it). The payload `<iframe src="javascript:parent.parent.fetch('/api/…',{credentials:'include'})">` runs in the host application's origin: session riding, data theft, account takeover.
- **Evidence**: the test `security: execution canary` (`tests/editor.test.ts`) executed the payload against the original code (`__pwned = 1`, for the unsanitized setContent path and for paste) and passes after the fix.
- **Remediation**: `IframeNode` accepts only YouTube-nocookie / Vimeo player URLs normalized by `parseVideoUrl`, on parse **and** render. `sandbox`, `allow` and `referrerpolicy` are constants. The `Video` node received the same fixed `sandbox`. A paste sanitizer plugin was added (SEC-07), and the editor frame received a `script-src 'none'` CSP as a second layer (see [SECURITY_ARCHITECTURE.md](./SECURITY_ARCHITECTURE.md#6-content-security-policy)).

### SEC-02 High: over-permissive sanitizer configuration
- **Affected**: `src/editor/extensions/sanitizer.ts`.
- **Description**: the allow-list included `iframe`, `embed`, `button`, and form attributes (`name`, `value`, `pattern`, …), plus `sandbox`/`allow`. Event handlers were removed through a deny-list. `ALLOWED_URI_REGEXP` accepted any value starting with a non-letter, and DOMPurify's default data-URI tags let `data:text/html` / `data:image/svg+xml` through on `img`. `USE_PROFILES` was combined with explicit lists.
- **Evidence (baseline)**: 6 of 29 sanitizer tests failed before the fix: arbitrary iframe/srcdoc kept, object/embed/button/form controls kept, `data:text/html`/SVG data images kept, CSS `url()`/`expression` kept, `position:fixed` kept, no size limit.
- **Remediation**: an explicit allow-list without profiles, an explicit `FORBID_TAGS` list, `ALLOW_UNKNOWN_PROTOCOLS: false`, and DOM hooks for URL policy, CSS policy, the iframe allow-list, checkbox-only inputs and `rel` on `target` links. Serialization happens once, inside DOMPurify, on a dedicated instance.

### SEC-03 High: runtime CDN scripts
- **Affected**: `src/index.ts`, `src/editor/extensions/colorPicker.ts`, `src/editor/dynamicFunctions.ts`.
- **Exploitation**: a compromise or a malicious release on unpkg (`lucide@latest`) or jsDelivr (`@jaames/iro@5`) runs arbitrary JavaScript in every integrating application. The host also had to allow these CDNs (and, per the old docs, `'unsafe-eval'`) in its CSP.
- **Remediation**: Lucide (only the two icons used), iro and Ace are bundled from pinned npm versions (`src/editor/vendor.ts`). `loadScript` was removed. Ace's dynamic module loader is replaced with one that refuses all loads, and its worker is disabled. The browser tests confirm that no request goes to a public CDN.

### SEC-04 High: vulnerable Tiptap
- `npm audit` reported High advisories for `@tiptap/core` ≤ 3.30.4 (`mergeAttributes()` turning an own `__proto__` key into DOM attributes; quadratic ReDoS in Markdown attribute parsing). All `@tiptap/*` packages moved from 3.24.0 to 3.35.1 (same major version). All regression tests pass.

### SEC-05 Medium: unvalidated media URLs on the schema path
- **Affected**: `imageResizeExtension.ts`, `resizableImageView.ts`, `audio.ts`, `menu/images.ts`, `menu/mediaPicker.ts`, `extensions/images.ts`.
- **Description**: pasted HTML, Markdown (`![x](javascript:…)`), `updateAttributes` and JSON content stored any `src`. Modern browsers do not run `javascript:` from `<img>`, but the stored value reaches other consumers of the HTML (emails, legacy renderers, other apps). SVG data URIs can carry script when opened directly.
- **Remediation**: a shared URL policy (`src/editor/security/urlPolicy.ts`) applied on parse, render, node view and commands. Local SVG files are rasterized to PNG (`src/editor/security/imageFiles.ts`), so SVG upload keeps working.

### SEC-06 Medium: CSS injection
- **Description**: any `style` survived. Payloads: `background:url(https://tracker/…)` (tracking or data exfiltration on view), `position:fixed` full-viewport overlays (UI redress or phishing inside the host page's editor area), legacy `expression()`/`behavior`. Table nodes stored the raw `style` attribute and wrote it with `style.cssText`.
- **Remediation**: `sanitizeStyle()` keeps an allow-list of properties used by editor formatting and rejects values that contain `url(`, `image-set`, `expression`, `javascript`, `behavior`, `binding`, `@`, `\`, `<`, `>`, braces or comments. `position`/`top`/`left`/`right`/`bottom` are only allowed inside allow-listed video embeds (`position: relative|absolute` only). The table, row and cell style paths use the same function.

### SEC-07 Medium: paste/drop not sanitized
- **Remediation**: the `SanitizePaste` extension (`src/editor/extensions/sanitizePaste.ts`) registers `transformPastedHTML`, which ProseMirror runs for both paste and drop. It is a plugin, so `editor.setOptions({ editorProps })` in `extensions/images.ts` cannot remove it. Pasted blank lines are kept (`dropEmptyBlocks: false`).

### SEC-08 Medium: preview sink
- `showPreview.ts` interpolated `editor.getHTML()` into an `innerHTML` template. The preview now uses `sanitizeHTML()` output and inserts it into its own container. The preview stays static HTML/CSS.

### SEC-09 Medium: post-sanitization regex rewriting
- `removeWAFTraps` ran regular expressions over DOMPurify's serialized output. Any string transformation after sanitization can turn inert markup into a different tree when it is parsed again. The same behavior (drop `<img>` without `src`, empty `<p>`/`<div>`, TinyMCE bogus `<br>` paragraphs) is now implemented as DOM hooks inside the sanitizer, before its single serialization. A test asserts that the sanitizer is idempotent.

### SEC-10 Medium: initial content
- `header.ts` passed `editorConfig.content` to Tiptap unsanitized. HTML initial content now goes through `sanitizeHTML()`. Markdown is handled by the schema-level checks.

### SEC-11 to SEC-16 Low
- **SEC-11**: untrusted HTML input is limited to 50,000,000 characters (`MAX_HTML_LENGTH`). Oversized input is refused as a whole: `setContent()` returns `false` and keeps the document, and the source dialog shows an error. Inline images from file, paste or drop are limited to 10 MB (`MAX_INLINE_IMAGE_BYTES`).
- **SEC-12**: the colour glyph, the coloured Lucide icon and the upload error message are built with DOM APIs and `textContent`.
- **SEC-13**: `postMessage` targets `window.location.origin` (`'*'` only for opaque origins). The frame listener accepts messages only from its parent window.
- **SEC-14**: `cssFiles` entries must be http(s) or relative URLs.
- **SEC-15**: links with `target` get `rel="noopener noreferrer"` in sanitized output.
- **SEC-16**: vite 6.4.2 → 6.4.6 (same minor line), sass 1.100.0 → 1.108.2, the Vitest 3 advisory resolved by Vitest 5.1.2, transitive dev packages fixed by `npm audit fix` (lockfile only). `npm audit` now reports 0 vulnerabilities (production and development).

### SEC-17 Architectural: iframe dependency (approval required)
The required architecture prohibits iframes. The editor **is** a same-origin `srcdoc` iframe, and almost every module addresses it through `iframeDocument`/`iframeWindow`. Replacing it with Shadow DOM is a rewrite of the mounting, the event wiring, fullscreen, auto-resize and every menu module, so it is not a "smallest effective fix". Per the agreed decision it was **kept and hardened** (frame CSP `script-src 'none'`, fixed sandbox on embeds, no scripts loaded into the frame). The iframe gives no security isolation, because it is same-origin. Its value is CSS isolation. See [SECURITY_DECISIONS.md](./SECURITY_DECISIONS.md#d1-editor-host-iframe-kept-and-hardened-shadow-dom-migration-deferred). Allow-listed YouTube/Vimeo embeds also remain `<iframe>` elements (sandboxed, cross-origin).

### SEC-18 Backend: NOT VERIFIED
There is no server code in this repository, so server-side sanitization, authorization, storage, output encoding and logging could not be inspected. Requirements for integrators are in [SECURITY_ARCHITECTURE.md §8](./SECURITY_ARCHITECTURE.md#8-backend-responsibilities).

## 5. Dependency audit

| Check | Before | After |
| :--- | :--- | :--- |
| `npm audit` (production) | High: `@tiptap/core` and 7 dependent `@tiptap/*` packages | 0 vulnerabilities |
| `npm audit` (all) | High (Tiptap), plus development-only advisories found after adding the test tooling | 0 vulnerabilities |
| Runtime CDN code | 3 scripts, 2 unpinned, no SRI | None |
| `npm audit signatures` | n/a | 148 packages with verified registry signatures, 78 with verified attestations |
| Duplicates (`npm find-dupes`) | `highlight.js` 11.12.0 and 11.11.2 (via `lowlight`) | Unchanged, low impact (dedupe possible) |
| Outdated majors not taken | `typescript` 7, `vite` 8, `@types/node` 26 | Left on current majors (build tooling; no advisory) |

New runtime dependencies: `lucide` 1.83.0, `ace-builds` 1.45.2, `@jaames/iro` 5.5.2, which were previously loaded from CDNs. New development dependencies: `vitest` 5.1.2, `jsdom` 31.0.1, `playwright-core` 1.65.1 (drives the installed Chrome/Edge; downloads no browser).

## 6. Residual risks and limitations

| Risk | Rating | Notes |
| :--- | :--- | :--- |
| Same-origin editor iframe (SEC-17) | Medium | No realm isolation. Mitigated by sanitization, schema checks and the frame CSP. A Shadow DOM migration is a separate project. |
| Video embeds are third-party iframes | Low | Allow-listed, normalized to `youtube-nocookie.com` / `player.vimeo.com`, sandboxed without top-navigation or forms. The providers load their own resources and trackers (privacy). Viewing a document makes requests to them. |
| Remote images and media | Low | Any http(s) image, audio or video in content is fetched when shown (IP and time of viewing leak to the image host; tracking pixels). Restrict `img-src`/`media-src` in the host CSP or proxy images server-side if this matters. |
| Programmatic style values | Low | Trusted application code can call commands such as `setTextColor(value)` with arbitrary strings. Values are written through style attributes, cannot inject markup, and `getContent()` output is CSS-filtered. Document-level CSS injection through such calls is not filtered in the live editor. |
| `style-src 'unsafe-inline'` required | Low | Content formatting uses inline `style` attributes, and the editor injects `<style>` elements. Script policy stays strict. |
| Trusted Types | Low | Not enforceable: the UI writes static SVG and markup templates through `innerHTML`. Every remaining `innerHTML` use was reviewed (static strings or sanitized HTML), see [SECURITY_ARCHITECTURE.md §5](./SECURITY_ARCHITECTURE.md#5-javascript-execution-policy). |
| Dormant code in bundled Ace | Low | Ace still contains `net.loadScript` and worker factories. They are unreachable: the loader is replaced, `useWorker` defaults to `false`, and the strict host CSP in the browser tests reports no violation. |
| Unsafe link href in the internal document after Markdown paste (CP-SEC-01) | Low | Found by the copy-paste tests (`tests/paste/security.test.ts` K13). `[x](javascript:...)` or `data:text/html` pasted as `text/plain` is stored in `getJSON()`; the DOM and `getHTML()` render `<a href="">`, so nothing executes. **Fixed**: `stripUnsafeLinks` in `extensions/markdown.ts` drops such links before they enter the document. See [COPY_PASTE_TEST_REPORT.md](./COPY_PASTE_TEST_REPORT.md). |
| Frontend sanitization is bypassable by an attacker who calls the backend directly | High if the backend does not sanitize | Backend sanitization is mandatory (SEC-18, NOT VERIFIED). |
| Firefox and Safari | n/a | NOT VERIFIED (not installed on the audit machine). |
| Multi-instance globals | Functional (pre-existing) | `iframeDocument`/`iframeWindow` are module singletons; several editors on one page can cross-wire toolbar actions (see [CODE_AUDIT_AND_RECOMMENDATIONS.md](./CODE_AUDIT_AND_RECOMMENDATIONS.md)). This is an integrity issue, not an XSS issue, and it was not changed in the audit. **Resolved afterwards** by the per-instance `EditorContext` ([IFRAME_REMOVAL_PLAN §16](./IFRAME_REMOVAL_PLAN.md#16-phase-1-result-per-instance-editorcontext-iframe-kept)). |

## 7. Verification status

| Requirement | Status |
| :--- | :--- |
| No arbitrary user-provided JavaScript is executed | PASS (jsdom canary, Chrome and Edge tests including a simulated sanitizer bypass) |
| No iframe dependency | **FAIL / requires approval**: the editor host iframe is kept (SEC-17). The content iframe is restricted to sandboxed allow-listed video players. |
| HTML sanitization implemented and tested | PASS |
| CSS and URL restrictions | PASS |
| Backend sanitization | NOT VERIFIED (no backend) |
| Functionality preserved | PASS, with the documented behavior changes in [SECURITY_CHANGELOG.md](./SECURITY_CHANGELOG.md#behavior-changes-requiring-approval) |
| Restrictive CSP | PASS (host CSP without `unsafe-eval`/inline scripts, frame CSP `script-src 'none'`; Chrome 158, Edge 158) |
| Workers unavailable | PASS (the editor uses no Worker; tested with `window.Worker` removed) |
| Browser compatibility | PARTIALLY VERIFIED (Chrome 158 and Edge 158 PASS; Firefox and Safari NOT VERIFIED) |
