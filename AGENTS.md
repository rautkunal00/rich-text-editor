# Repository Guidelines & Behavioral Rules

## 1. Documentation Maintenance Protocol

Whenever any code changes, new features, bug fixes, or enhancements are made to this project, **all relevant documentation files must be updated concurrently**:

### Documentation Sync Checklist

1. **New or Modified Features**:
   - Update [`docs/FEATURES.md`](docs/FEATURES.md) (Feature Matrix table and detailed feature description).
2. **New or Modified Tiptap Extensions / Nodes / Marks / NodeViews**:
   - Update [`docs/EXTENSIONS_AND_FEATURES.md`](docs/EXTENSIONS_AND_FEATURES.md).
3. **Toolbar Buttons, Dropdowns, Palettes, or Popup Modals**:
   - Update [`docs/TOOLBAR_AND_MENU_SYSTEM.md`](docs/TOOLBAR_AND_MENU_SYSTEM.md) (`toolbarConfig`, ID, icon, behavior).
4. **Public APIs, Attributes, Properties, Options, or Events**:
   - Update [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md) and [`src/globalInterface.ts`](src/globalInterface.ts).
5. **Architectural Changes (Iframe, Sandboxing, Web Component, Lifecycle)**:
   - Update [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
6. **Security & Sanitization (DOMPurify tags/attributes, anti-WAF rules)**:
   - Update [`docs/SECURITY_AND_SANITIZATION.md`](docs/SECURITY_AND_SANITIZATION.md).
7. **Framework Integrations (React, Next.js, Angular, Vue)**:
   - Update [`docs/INTEGRATION_GUIDE.md`](docs/INTEGRATION_GUIDE.md).
8. **Build Scripts, Dependencies, or Contribution Workflows**:
   - Update [`docs/DEVELOPMENT_AND_CONTRIBUTING.md`](docs/DEVELOPMENT_AND_CONTRIBUTING.md).
9. **Master Index & Root Readme**:
   - Update [`docs/INDEX.md`](docs/INDEX.md) and [`README.md`](README.md).

---

## 2. Verification Protocol

Before completing any task:
1. Run `npm run build` to ensure SCSS compiles, TypeScript declarations emit without error, and Vite outputs both ESM and UMD bundles cleanly.
2. Confirm that no stale or broken references exist across the documentation suite.
