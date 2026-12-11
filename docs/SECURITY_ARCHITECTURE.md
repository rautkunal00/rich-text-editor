# Security Architecture

How the editor handles untrusted content, where the trust boundaries are, and which control sits on each path. The rationale behind the design choices is in [SECURITY_DECISIONS.md](./SECURITY_DECISIONS.md). Sanitizer details are in [SECURITY_AND_SANITIZATION.md](./SECURITY_AND_SANITIZATION.md).

## 1. Overall architecture

```mermaid
flowchart TB
    subgraph Host["Host page (integrator origin, host CSP)"]
        WC["&lt;wolken-rich-text-editor&gt; custom element (src/index.ts)"]
        Code["All editor JavaScript: Tiptap/ProseMirror, toolbar, dialogs,<br/>DOMPurify, bundled Lucide / iro / Ace (src/editor/vendor.ts)"]
    end
    subgraph Frame["Editor shadow root (open, one per editor)<br/>same document, origin and realm as the host; host CSP applies"]
        DOM["Toolbar DOM, ProseMirror DOM, dialogs, preview"]
        Embeds["Allow-listed video players<br/>(sandboxed cross-origin iframes)"]
    end
    WC --> Code
    Code -- "builds and drives the DOM" --> DOM
    DOM --> Embeds
```

- **One JavaScript realm, one document.** Every line of editor code runs in the host page, and the editor DOM lives in a shadow root of the host page's document. The editor has no iframe (removed in 3.0.0, [IFRAME_REMOVAL_PLAN](./IFRAME_REMOVAL_PLAN.md)).
- **Shadow DOM provides CSS isolation, not security isolation.** Anything that executes in the editor DOM has the host's privileges. That is why content must never be able to execute there (sections 3 and 5), and why **the host page's CSP must forbid inline script** (section 6). The frame CSP `script-src 'none'` that used to be a second layer no longer exists.
- **No Workers.** See D3 in the decisions document.

## 2. Tiptap integration

`src/editor/header.ts` creates the `Editor` with `getExtensions()` (`src/editor/extensions.ts`). Security-relevant schema members:

| Extension | Control |
| :--- | :--- |
| `SanitizePaste` (first in the list) | `transformPastedHTML` runs `sanitizeHTML` on paste and drop |
| `ResizableImage` + `ResizableImageView` | `safeImageSrc` on parse, render, node view, `setImage`, `updateImage`, Markdown input rule |
| `AudioNode` | URL policy on parse and render; only `src` and `controls` rendered |
| `IframeNode` (legacy) | YouTube-nocookie/Vimeo only; constant `sandbox`/`allow`/`referrerpolicy` |
| `Video` | `parseVideoUrl` normalization; constant `sandbox` (`IFRAME_SANDBOX`); click-to-play card (thumbnail URL built from the validated ID only, DOM APIs only); the player iframe exists only after play |
| `TableWithAttrs`, rows, cells | Every style string through `sanitizeStyle` |
| `Link` (Tiptap) | Tiptap's own protocol allow-list (blocks `javascript:`); output additionally URL-filtered by `sanitizeHTML` |
| Marks that render `style` (`TextColor`, `FontFamily`, `FontSize`, alignment, line height, list style) | Values come from CSSOM parsing (single property) or trusted commands; output CSS-filtered by `sanitizeHTML` |

Tiptap is pinned at 3.35.1 or later. Earlier versions are affected by GHSA-cp6q-959q-f8rh (`mergeAttributes` and `__proto__`).

## 3. HTML sanitization pipeline

```mermaid
flowchart LR
    In["Untrusted HTML"] --> Size{"≤ MAX_HTML_LENGTH?"}
    Size -- no --> Reject["rejected as a whole<br/>(setContent returns false)"]
    Size -- yes --> DP["DOMPurify (dedicated instance)<br/>explicit tag/attribute allow-list"]
    DP --> Hooks["DOM hooks: URL policy · CSS policy ·<br/>iframe allow-list · checkbox-only input ·<br/>rel=noopener · empty-block cleanup"]
    Hooks --> Ser["single serialization"]
    Ser --> Schema["ProseMirror schema parse<br/>(node/mark attribute checks)"]
    Schema --> View["Editor DOM in the shadow root<br/>(host CSP)"]
```

Entry points and the controls applied to each:

| Entry point | Sanitizer | Schema checks | Host CSP (no inline script) |
| :--- | :---: | :---: | :---: |
| `setContent(html)` (API, attribute wrappers) | yes | yes | yes |
| `editorConfig.content` (initial HTML) | yes | yes | yes |
| Paste and drop of HTML | yes (`SanitizePaste`) | yes | yes |
| HTML source dialog | yes | yes | yes |
| Markdown (`setContent(md, {format:'markdown'})`, Markdown paste) | n/a | yes | yes |
| Toolbar commands and dialogs (image, link, media) | n/a | yes, plus URL checks in the dialog | yes |
| `getContent()` (export) | yes (no size limit) | n/a | n/a |
| Preview | yes | n/a | yes |

Rules that must hold:
1. Never modify the HTML string after `sanitizeHTML()` returns it. Do DOM changes in the sanitizer hooks.
2. Every new node or mark that renders a URL or style must validate it in `parseHTML` **and** `renderHTML` (and in any node view), using `src/editor/security/urlPolicy.ts` and `sanitizeStyle`.
3. Never interpolate content into `innerHTML` templates. Assign sanitized HTML to a dedicated container, or use `textContent`.

## 4. CSS isolation

- Each editor's shadow root isolates editor CSS from host CSS in both directions; `.wolken-root { all: initial }` stops inherited page styles (verified by `tests/e2e/css-isolation.spec.ts` against a hostile page).
- Ace runs in strict-CSP mode. Its static stylesheet is adopted by each shadow root only. The browser tests check that no `.ace_*` rule reaches the host.
- The host page receives one small static stylesheet (`#wolken-editor-host-styles`: border, focus ring, fullscreen).
- Content CSS is limited to an allow-list of formatting properties. Values cannot load resources (`url(`, `image-set`, `@import`) or escape the declaration, and positioning is allowed only inside video embeds.
- `cssFiles` (integrator configuration) may add stylesheets from http(s) or relative URLs only.

## 5. JavaScript execution policy

- Only application JavaScript shipped in the bundle runs. The bundle contains no `eval` and no `new Function`. No `<script>` element is ever created by the editor (`loadScript` was removed).
- Content can never provide script. Script elements, handlers, `javascript:` URLs, SVG, MathML and `srcdoc` are all removed, and the host CSP (without `'unsafe-inline'` in `script-src`) blocks them even if one slipped through (verified by injecting them directly into the shadow root in the browser tests).
- Event handlers are registered with `addEventListener` or DOM properties from the host realm, never through attributes.
- Remaining `innerHTML` writes and their data sources:

| Location | Data |
| :--- | :--- |
| `toolbar.ts`, `quickActionsText.ts`, `tables.ts`, `footer.ts`, `modal.ts`, `selectDropdown.ts`, `fullScreen.ts`, `addLink.ts` (icons) | Static SVG strings from `icons.ts` or literals |
| `toolbar.ts` `<i data-lucide="${icon}">` | `icon` comes from the built-in toolbar configuration (not user input) |
| `index.ts` loader, `popup.ts` style, `images.ts` status messages | Static literals |
| `showPreview.ts` `#preview-content` | `sanitizeHTML()` output |
| `colorPicker.ts` restore of `dataset.originalContent` | The button's own earlier static markup |
| Clearing (`innerHTML = ''`) | — |

- `table-of-content.ts` inserts `outerHTML` built with DOM APIs (`textContent`, `href = '#' + id`). It is parsed by the schema.

## 6. Content Security Policy

### 6.1 The host page's CSP is the only CSP

Until the iframe was removed, the editor frame carried its own policy (`script-src 'none'`, delivered as a `<meta http-equiv>` in its `srcdoc`). The editor now lives in the host page's document, so the policy set by the integrator is the only one that applies. **Requirement: `script-src` must not allow `'unsafe-inline'` or `'unsafe-eval'`.** With such a policy, inline event handlers, `javascript:` URLs and script in `srcdoc` frames cannot run even if they got past the sanitizer; `npm run test:browser` verifies this by writing them straight into the editor's shadow root. A page whose CSP allows inline script has no second layer behind the sanitizer.

### 6.2 Host page (set by the integrator), recommended baseline

```
default-src 'self';
script-src 'self';                       # no 'unsafe-eval', no 'unsafe-inline', no CDN hosts needed
style-src 'self' 'unsafe-inline';        # required: formatting style attributes and a few editor <style> elements
img-src 'self' data: blob: https:;       # narrow to your image hosts if possible
media-src 'self' https:;
frame-src https://www.youtube-nocookie.com https://player.vimeo.com;
connect-src 'self';                      # plus your upload / AI endpoints
worker-src 'none';                       # the editor uses no workers
object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'
```

This exact policy (without `frame-ancestors`) is what the browser tests use. `require-trusted-types-for 'script'` is **not** compatible (static `innerHTML` writes, see section 5).

## 7. Web Workers

The editor uses no Web Workers and works when `Worker` is unavailable (tested). Ace's optional syntax-check worker is disabled because it fetches code at runtime and needs `worker-src blob:`. Workers would not be a security sandbox and are not used as one.

## 8. Backend responsibilities

This repository contains no backend. **The integrator's server is the real security boundary.** Frontend sanitization can be bypassed by calling the API directly. The server must:

1. **Sanitize HTML on write** with a maintained server-side sanitizer and an allow-list equivalent to `sanitizer.ts`. Examples: DOMPurify on Node.js with `jsdom`, `sanitize-html` (Node.js), OWASP Java HTML Sanitizer, `HtmlSanitizer` (.NET), `nh3`/`bleach` (Python). Do not assume the browser DOMPurify build works unchanged on the server: it needs a DOM implementation (for example `jsdom`) and the same hooks (URL policy, CSS policy, iframe allow-list).
2. **Validate the request**: size limit (≤ 50 MB, or your own lower one), content type, UTF-8, and expected format (HTML or Markdown).
3. **Authenticate and authorize** every read and write of stored documents (per-document ownership, no IDOR).
4. **Re-sanitize or encode on output** when HTML is rendered outside the editor (emails, admin portals, PDFs, mobile clients). Never place stored HTML in a context other than HTML body content without encoding for that context.
5. **Serve stored HTML with a CSP** in any page that renders it, and with `Content-Type: text/html; charset=utf-8` plus `X-Content-Type-Options: nosniff`.
6. **Validate uploads** (`onImageUpload`): MIME sniffing, size limits, re-encoding of images, a separate non-script origin or `Content-Disposition` for user files, no SVG served inline from the application origin.
7. **Avoid logging document bodies** or AI prompts containing personal data. Return generic error messages (the editor shows `onImageUpload` rejection messages as text).

## 9. Trust boundaries and data flow

| Boundary | Trusted side | Untrusted side | Control |
| :--- | :--- | :--- | :--- |
| Content → editor | Editor code | HTML/Markdown from users, clipboard, storage, the source dialog | Sanitizer, schema checks, host CSP |
| Editor → host app | Host app | `getContent()` output | Sanitized again on export; the backend must still sanitize |
| Integrator config → editor | Integrator | — | `cssFiles` URL check; `content` sanitized; callbacks (`onImageUpload`, `onAiAsk`) are trusted code |
| Callback results → editor | Editor | Upload URL, AI response text, error messages | Upload URL through `safeImageSrc`; AI text inserted as a text node; error messages as `textContent` |
| Editor → third-party embeds | Editor | YouTube/Vimeo players | Allow-listed hosts, `sandbox` without top navigation or forms, `frame-src`; players load only on user play (before that, only the YouTube thumbnail image from `i.ytimg.com`) |
| Build → runtime | Pinned npm packages (lockfile, registry signatures) | Public CDNs (no longer used) | Bundling; Ace loader disabled |
