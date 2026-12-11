/**
 * Loads an integrator-provided stylesheet (`cssFiles` option) into the editor's shadow root, so it styles only
 * that editor. Callers must validate the URL first (src/index.ts only passes http(s)/relative URLs).
 *
 * SECURITY: the former `loadScript` helper was removed. The editor no longer injects <script> elements;
 * third-party libraries are bundled (src/editor/vendor.ts).
 */
export const loadCSS = (href: string, target: ParentNode & Node = document.head) => {
    return new Promise<void>((resolve, reject) => {
        const doc = target.ownerDocument ?? document;
        const link = doc.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = () => {
            if (typeof ShadowRoot !== 'undefined' && target instanceof ShadowRoot) hoistFontFaces(link, doc);
            resolve();
        };
        link.onerror = () => reject(`Failed to load CSS: ${href}`);
        target.appendChild(link);
    });
};

/**
 * One document-level sheet per document for @font-face rules hoisted out of `cssFiles` stylesheets. It holds only
 * font declarations (no editor state) and is shared by all editors of that document.
 */
const fontSheets = new WeakMap<Document, { sheet: CSSStyleSheet; seen: Set<string> }>();

/**
 * Chromium does not apply @font-face rules declared in a shadow root, so fonts from `cssFiles` would not load.
 * Copies them into a document-level constructable stylesheet (IFRAME_REMOVAL_PLAN §5.2, decision O4).
 * Only readable sheets can be copied: same-origin ones (cross-origin sheets are readable only with CORS, which
 * would need `crossorigin` on the link and break stylesheets served without CORS). For cross-origin font
 * stylesheets (e.g. Google Fonts) the documented rule applies: load them on the page.
 * The copied rules are font declarations only; they style nothing on the page by themselves.
 */
function hoistFontFaces(link: HTMLLinkElement, doc: Document): void {
    let rules: CSSRuleList | undefined;
    try {
        rules = link.sheet?.cssRules;
    } catch {
        return; // cross-origin without CORS: not readable
    }
    if (!rules) return;
    const fontRules = Array.from(rules).filter((rule) => rule.constructor.name === 'CSSFontFaceRule' || rule.cssText.startsWith('@font-face'));
    if (!fontRules.length) return;
    let entry = fontSheets.get(doc);
    if (!entry) {
        try {
            const sheet = new CSSStyleSheet();
            doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
            entry = { sheet, seen: new Set() };
            fontSheets.set(doc, entry);
        } catch {
            return; // no constructable stylesheets: nothing to hoist into
        }
    }
    for (const rule of fontRules) {
        if (entry.seen.has(rule.cssText)) continue;
        try {
            entry.sheet.insertRule(rule.cssText, entry.sheet.cssRules.length);
            entry.seen.add(rule.cssText);
        } catch {
            // Rule rejected by the browser: skip it.
        }
    }
}
