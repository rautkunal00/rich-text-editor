# Security & HTML Sanitization

Rich text editors accept arbitrary HTML, parse it into a DOM/ProseMirror tree and serialize it back. The **Wolken Rich Text Editor** layers four controls:

1. **`sanitizeHTML()`**: DOMPurify with explicit allow-lists, plus DOM hooks for the URL policy, CSS policy and embed allow-list.
2. **Schema-level checks** in every node/mark that renders a URL or style (paste, Markdown, commands and JSON all pass through them).
3. **Paste/drop sanitization** (`SanitizePaste`).
4. **Host page CSP without inline script** (required since the editor iframe was removed), so injected script cannot run even if the first three layers miss something.

For the full picture, see [Security architecture](./SECURITY_ARCHITECTURE.md), [Security decisions](./SECURITY_DECISIONS.md), the [Audit report](./SECURITY_AUDIT_REPORT.md), the [Security changelog](./SECURITY_CHANGELOG.md) and the [Test report](./SECURITY_TEST_REPORT.md).

---

## 1. Threat model

```mermaid
flowchart LR
    UserInput["Untrusted HTML: API, initial content,<br/>paste/drop, source dialog, storage"] --> Size["Size limit"]
    Size --> Sanitizer["DOMPurify allow-list + DOM hooks<br/>(single serialization)"]
    Sanitizer --> ProseMirror["Schema checks (URLs, styles, embeds)"]
    ProseMirror --> Frame["Editor shadow root (host CSP, no inline script)"]
    Frame --> Display["Static rendering"]

    subgraph BlockedVectors["Blocked"]
        A["script, svg, math, object, embed, form, button, style, link, meta, base, template"]
        B["All on* handlers (allow-list, not deny-list)"]
        C["javascript:, vbscript:, data:text/html, data:image/svg+xml, unknown schemes"]
        D["Arbitrary iframes, srcdoc, content-controlled sandbox"]
        E["CSS url(), @import, expression, behavior, position:fixed overlays"]
    end
```

## 2. `sanitizeHTML(html, options?)`

Source: [`src/editor/extensions/sanitizer.ts`](../src/editor/extensions/sanitizer.ts).

Used by `setContent()`, `getContent()`, initial `content`, paste/drop, the HTML source dialog and the preview.

| Option | Default | Meaning |
| :--- | :--- | :--- |
| `dropEmptyBlocks` | `true` | Remove empty `<p>`/`<div>` (whitespace, `&nbsp;`, `<br>` only). Paste passes `false` to keep blank lines. |
| `maxLength` | `MAX_HTML_LENGTH` (50,000,000) | Larger input returns `''` (rejected whole). `getContent()` passes `Infinity`. |

### 2.1 Allowed elements
`a`, `abbr`, `audio`, `b`, `blockquote`, `br`, `caption`, `cite`, `code`, `col`, `colgroup`, `dd`, `del`, `div`, `dl`, `dt`, `em`, `figcaption`, `figure`, `h1`–`h6`, `hr`, `i`, `iframe`*, `img`, `input`*, `ins`, `kbd`, `label`, `li`, `mark`, `ol`, `p`, `pre`, `q`, `s`, `samp`, `small`, `span`, `strike`, `strong`, `sub`, `sup`, `table`, `tbody`, `td`, `tfoot`, `th`, `thead`, `tr`, `u`, `ul`, `video`.

\* `iframe` survives only with a YouTube/Vimeo player URL (rebuilt with fixed attributes). `input` survives only as `type="checkbox"` (task lists).

Explicitly forbidden: `script`, `object`, `embed`, `link`, `base`, `style`, `form`, `button`, `svg`, `math`, `meta`, `template`.

### 2.2 Allowed attributes
`class`, `id`, `style`*, `title`, `lang`, `dir`, `data-*`, `aria-*`, `role`, `href`*, `target`, `rel`, `src`*, `alt`, `width`, `height`, `loading`, `poster`*, `preload`, `controls`, `start`, `type`, `checked`, `disabled`, `colspan`, `rowspan`, `colwidth`, `valign`, `axis`, `align`, `nowrap`, `border`, `bgcolor`, and `allowfullscreen`/`frameborder`/`allow`/`referrerpolicy`/`sandbox` (rebuilt for allow-listed iframes only).

\* Further filtered by the URL policy or the CSS policy below. Links with `target` receive `rel="noopener noreferrer"`.

### 2.3 URL policy
Source: [`src/editor/security/urlPolicy.ts`](../src/editor/security/urlPolicy.ts). Control, whitespace, zero-width and bidi characters are stripped before the scheme is read (`java\tscript:` is caught).

| Kind | Allowed |
| :--- | :--- |
| Links (`href`, `cite`) | `http`, `https`, `mailto`, `tel`, `ftp`, relative, `#fragment` |
| Media (`src` on audio/video/iframe, stylesheets) | `http`, `https`, relative |
| Images (`img src`, `poster`) | as media, plus `data:image/(png\|jpeg\|gif\|webp\|avif\|bmp);base64,…` |

### 2.4 CSS policy (`sanitizeStyle`)
- Allowed properties: colour/background colour, text alignment, decoration, indent, transform, font weight/style/size/family, line height, letter/word spacing, white space, vertical align, direction, list style type, width/height (and min/max), aspect ratio, margins, paddings, borders, border collapse/spacing/radius, table layout, float, display (limited values). `position` (`relative`/`absolute` only) and `top`/`left`/`right`/`bottom` are allowed **only inside video embeds**.
- Rejected values: `url(`, `image-set`, `expression`, `javascript`, `behavior`, `binding`, `@`, `\`, `<`, `>`, `{`, `}`, `/*`, characters outside a safe set, and values longer than 300 characters.

### 2.5 Clean-ups (formerly `removeWAFTraps`)
Empty `<p>`/`<div>` wrappers (including TinyMCE `data-mce-bogus` `<br>` paragraphs) and `<img>` without a usable `src` are removed, as before, but inside the sanitizer's DOM pass. The output is never rewritten with regexes after serialization (mutation XSS). See [Security decisions D8](./SECURITY_DECISIONS.md#d8-no-string-rewriting-after-sanitization).

## 3. Schema-level checks
- Images: `safeImageSrc` on parse, render, node view, `setImage`/`updateImage`, Markdown input rule.
- Audio: URL policy on parse and render.
- `IframeNode`/`Video`: `parseVideoUrl` (YouTube → `youtube-nocookie.com/embed/<id>`, Vimeo → `player.vimeo.com/video/<id>`), with constant `sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"`.
- Tables, rows, cells: every style string through `sanitizeStyle`.
- Local image files ([`src/editor/security/imageFiles.ts`](../src/editor/security/imageFiles.ts)): raster types inlined, SVG rasterized to PNG, 10 MB limit (`MAX_INLINE_IMAGE_BYTES`).

## 4. Hyperlink navigation protection
1. **Single click** on a link inside the editor never navigates. It opens the floating link bubble (URL preview, Copy, Edit, Open, Unlink).
2. **Ctrl/Cmd + click** opens the link in a new tab through a temporary anchor with `target="_blank" rel="noopener noreferrer"`. `javascript:`, `vbscript:` and `data:` URLs are never opened.

## 5. Editor mount and CSP
Each editor mounts in an open **shadow root** for **CSS isolation**. It shares the host page's document, origin and script realm, so it is not a security boundary, and the host page's CSP is the only CSP that applies to it. **The host CSP must not allow inline script** (`'unsafe-inline'`/`'unsafe-eval'` in `script-src`); see section 6.

Until the iframe was removed, the editor frame carried this policy of its own (kept for reference):

```
default-src 'none'; script-src 'none'; style-src 'self' 'unsafe-inline' https: http:;
img-src 'self' https: http: data: blob:; media-src 'self' https: http: blob:; font-src 'self' https: http: data:;
frame-src https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'none'; worker-src 'none';
object-src 'none'; base-uri 'none'; form-action 'none'
```

Lucide, iro and Ace are bundled ([`src/editor/vendor.ts`](../src/editor/vendor.ts)). No script is loaded at runtime.

## 6. Recommendations for host applications

1. **Content Security Policy.** No CDN hosts and no `'unsafe-eval'` are needed:
   ```http
   Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' https:; frame-src https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'
   ```
   `script-src` without `'unsafe-inline'` is **required** (it is the only layer behind the sanitizer). `style-src 'unsafe-inline'` is required (formatting `style` attributes and a few editor `<style>` elements). Add your upload and AI endpoints to `connect-src`.
2. **Server-side sanitization is mandatory.** Sanitize on write with an equivalent allow-list, authorize every document read and write, and sanitize or encode again when rendering stored HTML elsewhere. See [SECURITY_ARCHITECTURE.md §8](./SECURITY_ARCHITECTURE.md#8-backend-responsibilities).
3. **`onImageUpload`** should validate and re-encode files server-side and return an https URL. Never serve user SVG inline from the application origin.

## Paste depth limit and Markdown link policy
- Pasted/dropped HTML deeper than 256 nested elements is collapsed to plain text below that depth (`limitDepth` in `sanitizePaste.ts`) and re-sanitized, so a hostile deeply nested payload cannot overflow ProseMirror's recursive parser and abort the paste.
- Markdown pasted as `text/plain` is parsed by `MarkdownPaste`; links whose href fails the URL policy (`javascript:`, `data:text/html`, ...) are removed from the parsed document before it is inserted, so they never reach the internal model (`getJSON()`) either.
- Raw HTML inside pasted plain text is never interpreted: `escapeRawHtml` backslash-escapes tags (`<b>`, `<script>`, `<img ...>`) and entity references before the Markdown parser sees them, so they stay visible text. Code fences, inline code and `<https://...>` autolinks are exempt.

## Paste cleanup order

Paste HTML flows `cleanPastedHTML` (inert DOMParser document, only moves/renames nodes) then `sanitizeHTML` then the depth limit. RTF output (`rtf.ts`) enters the same path; its only URLs are HYPERLINK targets and `data:` PNG/JPEG, both re-checked by the sanitizer.
