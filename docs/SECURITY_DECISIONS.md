# Security Decisions

Each decision states the choice, the reasons, the alternatives considered and what would make us revisit it.

## D1. Editor host iframe kept and hardened; Shadow DOM migration deferred
> [!NOTE]
> **Update 2026-12-01: superseded.** The Shadow DOM migration was carried out ([IFRAME_REMOVAL_PLAN §17](./IFRAME_REMOVAL_PLAN.md#17-phase-2-result-shadow-dom-mount-iframe-removed)); the editor no longer has an iframe. The frame CSP layer is gone, so the host page's CSP must forbid inline script ([Security Architecture §6](./SECURITY_ARCHITECTURE.md#6-content-security-policy), SC-19). The record below is the audit-time decision.


- **Requirement**: the target architecture says "iframe: not permitted".
- **Finding**: the editor is built on a same-origin `srcdoc` iframe. Mounting, every menu module (`iframeDocument`/`iframeWindow`), fullscreen, auto-resize, the colour picker, the source dialog and the preview depend on it.
- **Decision (agreed with the project owner during the audit)**: keep the iframe for now and harden it. Removing it is a rewrite, not a scoped security fix, and would put every feature at risk.
- **Why the iframe is a problem**: it gives a false sense of isolation. Being same-origin, it is not a security boundary. Anything that executes inside it has the host's privileges (SEC-01 showed exactly that).
- **Hardening applied**: the frame CSP `script-src 'none'` (nothing can execute inside it, verified in Chrome and Edge), no scripts loaded into it, sanitization on every entry path, and schema-level checks.
- **Never** add `sandbox` with `allow-scripts allow-same-origin` to this frame as a "security" measure, and never use iframes as a workaround for sanitization.
- **Revisit**: a Shadow DOM migration is now planned in [IFRAME_REMOVAL_PLAN.md](./IFRAME_REMOVAL_PLAN.md) (a `ShadowRoot` per element with constructable stylesheets and a per-instance context, which also fixes the multi-instance singleton problem in `globalVariables.ts`). It removes the frame CSP layer, so the host CSP becomes mandatory (plan §7).

## D2. Arbitrary JavaScript from content is never executed

- A rich text document is data. Executing content script in an origin that holds the user's session is XSS by definition.
- Enforced in three independent layers: the sanitizer, the schema checks, and the CSP (the frame CSP at audit time; since the iframe removal, the host page's CSP, which must forbid inline script). Application callbacks (`onImageUpload`, `onAiAsk`, `onUpdate`, …) are integrator code and are trusted. Their *results* are treated as data.
- `eval`, `new Function` and dynamic `<script>` creation are not used. Third-party code is bundled, not fetched.

## D3. Web Workers are not used (optional by design)

- No feature needs background processing at current document sizes: sanitizing 2 MB of deeply nested HTML takes about 1–2 s in jsdom and less in browsers.
- A worker would not be a security sandbox (same origin, `fetch` available), and it would require `worker-src` allowances.
- Ace's worker was disabled because it fetches worker code at runtime (D5).
- **Revisit** if sanitizing very large documents blocks the UI. A worker must then run DOMPurify on a worker-side DOM, validate message size and type, be terminable, and remain optional (fallback to the main thread).

## D4. Shadow DOM not introduced in this change

- CSS isolation already exists through the frame, so introducing Shadow DOM *in addition* adds risk without security gain.
- Shadow DOM is the right long-term replacement for the iframe (D1). It is not a security boundary either: script in the page can reach an open or closed shadow root.

## D5. Third-party UI libraries bundled; runtime CDN loading removed

- `unpkg.com/lucide@latest` and `@jaames/iro@5` floated, and none of the three scripts had SRI. A CDN compromise would have run arbitrary code in every integrating application.
- The alternative of pinning plus SRI keeps a runtime dependency on third-party availability, requires CDN hosts in every integrator's CSP, and still needs code in the frame realm. Bundling removes all three issues.
- Cost: bundle +~1 MB raw / +~230 KB gzip (mostly Ace, which users previously downloaded from cdnjs anyway). Ace's HTML syntax-check worker is off (it loaded code at runtime).
- Ace's module loader is replaced by one that refuses all loads. Any future Ace mode or theme must be imported statically in `src/editor/vendor.ts`.

## D6. Sanitize on the frontend *and* the backend

- Frontend sanitization protects the editing session and the editor's own DOM, and gives immediate feedback.
- It cannot protect stored data. An attacker can send any HTML to the API without the editor. Other consumers (emails, admin views, mobile apps) never run the editor.
- So the backend must sanitize on write (and encode or sanitize on output for other contexts). See [SECURITY_ARCHITECTURE.md §8](./SECURITY_ARCHITECTURE.md#8-backend-responsibilities). Backend verification is **NOT VERIFIED** in this audit (no backend code).

## D7. Allow-lists instead of deny-lists

- The previous sanitizer removed 18 named event handlers. Browsers support well over 100 (`onpointerdown`, `onanimationstart`, `onbeforetoggle`, …). Explicit allow-lists of tags, attributes, URL schemes and CSS properties fail closed when browsers add features.

## D8. No string rewriting after sanitization

- `removeWAFTraps` ran regexes on DOMPurify's output. Re-parsing a string that was modified after sanitization can produce a different tree (the mutation-XSS class). The same clean-ups now run as DOM hooks before DOMPurify serializes once. The rule applies to all future changes.

## D9. CSS: functionality-preserving allow-list

- All formatting the editor produces is kept (colours, fonts, sizes, alignment, line height, list style, margins and padding, borders, table layout, widths and heights).
- Removed: anything that loads resources (`url()`, `image-set`, `@import`), legacy script vectors (`expression`, `behavior`, `-moz-binding`), and positioning outside video embeds (overlays/UI redress). Pasted content that relied on background images loses them. This is an accepted limitation.

## D10. Video embeds: allow-listed, sandboxed third-party iframes

- Users need YouTube and Vimeo. A link card would remove inline playback, a visible feature.
- Accepted URLs are normalized to `www.youtube-nocookie.com/embed/<id>` and `player.vimeo.com/video/<id>`. `sandbox` = `allow-scripts allow-same-origin allow-presentation allow-popups`. The players run in **their own** origin. No top navigation, forms or modals.
- Accepted residual risk: the providers' own tracking and network requests when a document with an embed is viewed.

## D11. SVG images rasterized instead of rejected

- Inline `data:image/svg+xml` can carry script and is a common sanitizer bypass when HTML is reused elsewhere. Rejecting SVG uploads would silently remove a feature, so local SVG files are rasterized to PNG on upload. SVG served from an integrator's own server through `onImageUpload` remains possible.

## D12. Size limits

- 50,000,000 characters for untrusted HTML (several 10 MB inline images fit) and 10 MB per inline image. Oversized input is refused as a whole, with feedback (`setContent()` returns `false`, the dialog shows an error), never truncated. `getContent()` is not limited, so the editor never loses the user's own content on export.

## Accepted limitations and residual risks

See [SECURITY_AUDIT_REPORT.md §6](./SECURITY_AUDIT_REPORT.md#6-residual-risks-and-limitations). In short: the same-origin frame (D1), third-party embeds (D10), remote images in content, `style-src 'unsafe-inline'`, no Trusted Types, dormant Ace loader code, an unverified backend, and unverified Firefox/Safari.
