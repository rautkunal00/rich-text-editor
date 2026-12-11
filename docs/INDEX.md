# Wolken Rich Text Editor Documentation Hub

Welcome to the comprehensive documentation suite for the **Wolken Rich Text Editor** (`wolken-rich-text-editor`).

---

## 📚 Documentation Index

| Document | Description |
| :--- | :--- |
| **[Complete Features Catalog](./FEATURES.md)** | Exhaustive catalog and feature matrix of all 50+ built-in features, media types, lists, and tools. |
| **[Architecture & System Design](./ARCHITECTURE.md)** | Deep-dive into Web Component encapsulation, per-editor Shadow DOM isolation, lifecycle management, and ProseMirror/Tiptap engine internals. |
| **[Extensions & Features Reference](./EXTENSIONS_AND_FEATURES.md)** | Detailed specification of all 20+ custom extensions (Resizable Images, Aligned Headings/Paragraphs, Page Breaks, Table of Contents, Ace Source Editor, Format Painter). |
| **[Toolbar & Menu System](./TOOLBAR_AND_MENU_SYSTEM.md)** | Comprehensive catalog of all 32 toolbar items, custom color pickers, modal popups, keyboard shortcuts, and active state synchronization. |
| **[API Reference](./API_REFERENCE.md)** | Definitive reference for all methods (`setContent`, `getContent`), properties, HTML attributes, lifecycle hooks, and DOM events. |
| **[Framework Integration Guide](./INTEGRATION_GUIDE.md)** | Official React, Vue 3 and Angular 14+ wrappers, plus copy-paste guides for the raw element in Vanilla JS, React / TSX, Next.js (App & Pages Router), Angular, and Vue 3. |
| **[Framework Demos](../examples/README.md)** | Runnable React, Vue and Angular 14 demo apps using the wrappers in `packages/` and the core `dist/` build. |
| **[Security & HTML Sanitization](./SECURITY_AND_SANITIZATION.md)** | Threat model, DOMPurify allow-lists, URL and CSS policies, embed rules, host CSP requirements and recommendations. |
| **[Security Architecture](./SECURITY_ARCHITECTURE.md)** | Trust boundaries, sanitization pipeline, JavaScript execution policy, CSP requirements and backend responsibilities. |
| **[Security Audit Report](./SECURITY_AUDIT_REPORT.md)** | Findings (severity, exploitation, remediation), dependency audit, residual risks and verification status. |
| **[Security Changelog](./SECURITY_CHANGELOG.md)** | Every security change with previous/new behavior, impact, alternatives, tests and result, and behavior changes needing approval. |
| **[Security Test Report](./SECURITY_TEST_REPORT.md)** | Test environment, security and regression cases, results, pre-existing issues and unverified cases. |
| **[Copy-Paste Test Report](./COPY_PASTE_TEST_REPORT.md)** | Copy/cut/paste test coverage (unit, integration, real-browser), results, defects found (CP-DEF-01..03, CP-SEC-01), documented limitations. Case catalogue: [COPY_PASTE_TEST_CASES.md](./COPY_PASTE_TEST_CASES.md). |
| **[Iframe Removal Plan](./IFRAME_REMOVAL_PLAN.md)** | Migration from the `srcdoc` iframe to per-instance Shadow DOM: inventory, target architecture, file-by-file changes, multi-instance isolation, tests, phases, risks and decisions. All phases done in 3.0.0 (results §15–§17). |
| **[Security Decisions](./SECURITY_DECISIONS.md)** | Why iframes, arbitrary JavaScript and runtime CDNs are not allowed, why Workers are optional, the Shadow DOM plan, and accepted risks. |
| **[Development & Contributing](./DEVELOPMENT_AND_CONTRIBUTING.md)** | Local development environment setup, build pipelines, SASS compilation, and step-by-step instructions for adding extensions and toolbar items. |
| **[Codebase Audit & Recommendations](./CODE_AUDIT_AND_RECOMMENDATIONS.md)** | Technical audit highlighting architectural considerations (schema conflicts, packaging, testing; multi-instance singletons, listener leaks and CDN dependencies now resolved). |
| **[Project Changelog](../CHANGELOG.md)** | Chronological history of all releases, version upgrades, fixes, and architectural milestones. |

---

## ⚡ Quick Start

```html
<!-- Register custom element -->
<script type="module" src="./dist/wolken-rich-text-editor.es.min.js"></script>

<!-- Declare in HTML -->
<wolken-rich-text-editor
  id="my-editor"
  height="450px"
  show-toolbar="true"
  display-word-count="true"
  resize="true"
></wolken-rich-text-editor>

<script type="module">
  const editor = document.getElementById('my-editor');
  
  editor.addEventListener('ready', () => {
    editor.setContent('<h2>Welcome to Wolken Editor</h2><p>Start typing...</p>');
  });

  editor.onUpdate(() => {
    editor.getContent().then(html => console.log('Updated HTML:', html));
  });
</script>
```
