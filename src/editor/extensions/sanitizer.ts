import DOMPurify from 'dompurify';
import { IFRAME_ALLOW, IFRAME_SANDBOX, parseVideoUrl } from './video';
import { sanitizeUrl, UrlKind } from '../security/urlPolicy';

/**
 * HTML sanitization pipeline (security control).
 *
 * WHAT IT PROTECTS: every HTML string that enters or leaves the editor
 * (setContent, getContent, initial content, pasted HTML, HTML source dialog,
 * preview).
 * RISK PREVENTED: stored/DOM XSS, mutation XSS, script-capable embeds
 * (iframe/object/embed/svg/math), CSS based data exfiltration or UI redress,
 * dangerous URL schemes and denial of service through huge payloads.
 *
 * Pipeline:
 *   1. size limit
 *   2. DOMPurify with an explicit tag / attribute allow-list (no USE_PROFILES,
 *      which would silently re-enable form, style, svg-adjacent elements)
 *   3. DOM based hardening on the sanitized tree (URLs, style attributes,
 *      iframe allow-list, checkbox inputs, rel on target=_blank)
 *   4. serialize ONCE. No regex/string rewriting after serialization, because
 *      that can turn sanitized markup into something different once re-parsed
 *      (mutation XSS).
 *
 * ASSUMPTIONS: runs in a browser realm with a DOM. The server must sanitize
 * independently (see docs/SECURITY_ARCHITECTURE.md). Do not change the
 * allow-lists, the iframe rules or the CSS policy without a security review.
 */

/**
 * Maximum accepted length (characters) of untrusted HTML input: setContent, initial content, paste and the
 * source dialog. Larger input is rejected as a whole, never truncated (truncation could cut markup mid-tag).
 * 50M characters leaves room for several inline images of up to MAX_INLINE_IMAGE_BYTES each.
 * getContent() does not apply the limit to the editor's own output.
 */
export const MAX_HTML_LENGTH = 50_000_000;

const ALLOWED_TAGS = [
    'a', 'abbr', 'audio', 'b', 'blockquote', 'br', 'caption', 'cite', 'code', 'col', 'colgroup',
    'dd', 'del', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'hr', 'i', 'iframe', 'img', 'input', 'ins', 'kbd', 'label', 'li', 'mark', 'ol', 'p', 'pre', 'q',
    's', 'samp', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot',
    'th', 'thead', 'tr', 'u', 'ul', 'video',
    // DOMPurify's parse root. It is never serialized (output is body.innerHTML), but if it is not allowed
    // DOMPurify may visit it as a disallowed node and deep-clone the whole tree (stack overflow on deep input).
    'body',
];

const ALLOWED_ATTR = [
    'class', 'id', 'style', 'title', 'lang', 'dir',
    'href', 'target', 'rel', 'src', 'alt', 'width', 'height', 'loading', 'poster', 'preload', 'controls',
    'role', 'start', 'type', 'checked', 'disabled',
    'colspan', 'rowspan', 'colwidth', 'valign', 'axis', 'align', 'nowrap', 'border', 'bgcolor',
    // Only meaningful on the allow-listed iframe; the iframe handler below rebuilds its attributes.
    'allowfullscreen', 'frameborder', 'allow', 'referrerpolicy', 'sandbox',
];

const URL_ATTRS: Record<string, UrlKind> = { href: 'link', src: 'media', poster: 'image', cite: 'link' };

/* ----------------------------- CSS policy ----------------------------- */

/** Properties the editor itself produces or that are needed for legitimate formatting. */
const ALLOWED_CSS = new Set([
    'color', 'background-color', 'text-align', 'text-decoration', 'text-indent', 'text-transform',
    'font-weight', 'font-style', 'font-size', 'font-family', 'line-height', 'letter-spacing', 'word-spacing',
    'white-space', 'vertical-align', 'direction', 'unicode-bidi', 'list-style-type',
    'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height', 'aspect-ratio',
    'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom',
    'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom',
    'border', 'border-width', 'border-style', 'border-color', 'border-collapse', 'border-spacing',
    'border-top', 'border-bottom', 'border-left', 'border-right', 'border-radius', 'table-layout',
    'float', 'display', 'position', 'top', 'left', 'right', 'bottom',
]);

/** Properties that position content; only valid inside an allow-listed video embed. */
const EMBED_ONLY_CSS = new Set(['position', 'top', 'left', 'right', 'bottom']);

/** Anything that can load a resource, run script or break out of the declaration. */
const FORBIDDEN_CSS_VALUE = /url\s*\(|image-set|expression|javascript|behaviou?r|binding|@|\\|[<>{}]|\/\*/i;
const SAFE_CSS_CHARS = /^[\w\s#%.,()+\-/"'!*]*$/;
const MAX_CSS_VALUE_LENGTH = 300;

const CSS_VALUE_RULES: Record<string, RegExp> = {
    position: /^(?:relative|absolute)$/i,
    display: /^(?:block|inline|inline-block|table|table-cell|table-row|list-item)$/i,
    float: /^(?:left|right|none)$/i,
};

function splitDeclarations(css: string): string[] {
    const parts: string[] = [];
    let current = '';
    let depth = 0;
    let quote = '';
    for (const ch of css) {
        if (quote) {
            if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '(') {
            depth++;
        } else if (ch === ')') {
            depth = Math.max(0, depth - 1);
        } else if (ch === ';' && depth === 0) {
            parts.push(current);
            current = '';
            continue;
        }
        current += ch;
    }
    if (current.trim()) parts.push(current);
    return parts;
}

/** Keeps only allow-listed properties with values that cannot load resources or run script. */
export function sanitizeStyle(style: string, insideEmbed: boolean): string {
    const kept: string[] = [];
    for (const declaration of splitDeclarations(style)) {
        const colon = declaration.indexOf(':');
        if (colon < 1) continue;
        const prop = declaration.slice(0, colon).trim().toLowerCase();
        const value = declaration.slice(colon + 1).trim().replace(/\s*!important$/i, '');
        if (!ALLOWED_CSS.has(prop)) continue;
        if (EMBED_ONLY_CSS.has(prop) && !insideEmbed) continue;
        if (!value || value.length > MAX_CSS_VALUE_LENGTH) continue;
        if (FORBIDDEN_CSS_VALUE.test(value) || !SAFE_CSS_CHARS.test(value)) continue;
        const rule = CSS_VALUE_RULES[prop];
        if (rule && !rule.test(value)) continue;
        kept.push(`${prop}: ${value}`);
    }
    return kept.join('; ');
}

/* --------------------------- DOM hardening ---------------------------- */

function hardenIframe(iframe: Element): void {
    const parsed = parseVideoUrl(iframe.getAttribute('src') ?? '');
    // Only YouTube-nocookie / Vimeo player URLs (normalized by parseVideoUrl) survive. Everything else,
    // including srcdoc and javascript:/data: frames, is removed.
    if (!parsed || parsed.kind !== 'iframe') {
        iframe.remove();
        return;
    }
    const style = sanitizeStyle(iframe.getAttribute('style') ?? '', !!iframe.closest('[data-video-embed]'));
    for (const attr of Array.from(iframe.attributes)) iframe.removeAttribute(attr.name);
    iframe.textContent = '';
    iframe.setAttribute('src', parsed.src);
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allowfullscreen', 'true');
    iframe.setAttribute('allow', IFRAME_ALLOW);
    iframe.setAttribute('sandbox', IFRAME_SANDBOX);
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('loading', 'lazy');
    if (style) iframe.setAttribute('style', style);
}

function hardenElement(el: Element): void {
    const tag = el.tagName.toLowerCase();

    if (tag === 'iframe') {
        hardenIframe(el);
        return;
    }

    if (tag === 'input') {
        // Only the task-list checkbox is needed. Any other input type is a form control.
        if ((el.getAttribute('type') ?? '').toLowerCase() !== 'checkbox') {
            el.remove();
            return;
        }
        for (const attr of Array.from(el.attributes)) {
            if (!['type', 'checked', 'disabled'].includes(attr.name)) el.removeAttribute(attr.name);
        }
    }

    for (const [attr, defaultKind] of Object.entries(URL_ATTRS)) {
        if (!el.hasAttribute(attr)) continue;
        const kind: UrlKind = attr === 'src' && tag === 'img' ? 'image' : defaultKind;
        const safe = sanitizeUrl(el.getAttribute(attr), kind);
        if (safe === null) el.removeAttribute(attr);
        else el.setAttribute(attr, safe);
    }
    // <img> without a usable source is dropped (kept from the previous implementation).
    if (tag === 'img' && !el.getAttribute('src')) {
        el.remove();
        return;
    }

    if (el.hasAttribute('style')) {
        const style = sanitizeStyle(el.getAttribute('style') ?? '', !!el.closest('[data-video-embed]'));
        if (style) el.setAttribute('style', style);
        else el.removeAttribute('style');
    }

    // Prevent window.opener access from links that open a new browsing context.
    if (tag === 'a' && el.hasAttribute('target')) {
        const rel = new Set((el.getAttribute('rel') ?? '').split(/\s+/).filter(Boolean));
        rel.add('noopener');
        rel.add('noreferrer');
        el.setAttribute('rel', Array.from(rel).join(' '));
    }
}

const isBlank = (text: string | null) => (text ?? '').replace(/[\s\u00a0]+/g, '') === '';

/** Empty paragraph/div wrappers are dropped (kept from the previous implementation). Page breaks are real content. */
function isEmptyWrapper(el: Element): boolean {
    if (el.hasAttribute('data-page-break')) return false;
    return Array.from(el.childNodes).every(
        (n) => (n.nodeType === 3 && isBlank(n.textContent)) || (n.nodeType === 1 && (n as Element).tagName === 'BR'),
    );
}

const PURIFY_CONFIG = {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: true,
    ALLOW_ARIA_ATTR: true,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    FORBID_TAGS: ['script', 'object', 'embed', 'link', 'base', 'style', 'form', 'button', 'svg', 'math', 'meta', 'template'],
};

type Purifier = ReturnType<typeof DOMPurify>;
let purifier: Purifier | null = null;

/**
 * A dedicated DOMPurify instance, so the hooks below never leak into (or get removed by) another
 * DOMPurify user on the host page. The hooks run on DOMPurify's own inert document, and DOMPurify
 * serializes the result once. That avoids a second parse/serialize round trip (mutation XSS).
 */
function getPurifier(): Purifier {
    if (purifier) return purifier;
    const instance = DOMPurify(window);
    instance.addHook('afterSanitizeElements', (node) => {
        const el = node as Element;
        if (!dropEmptyBlocks) return;
        if (el.nodeType === 1 && (el.tagName === 'P' || el.tagName === 'DIV') && isEmptyWrapper(el)) el.remove();
    });
    instance.addHook('afterSanitizeAttributes', (node) => {
        if ((node as Element).nodeType === 1 && node.parentNode) hardenElement(node as Element);
    });
    purifier = instance;
    return instance;
}

/** Set for the duration of one sanitize() call (sanitize is synchronous, so this cannot interleave). */
let dropEmptyBlocks = true;

export interface SanitizeOptions {
    /**
     * Remove empty `<p>` / `<div>` wrappers. Defaults to true, which is the long-standing behavior of
     * setContent/getContent. Paste passes false so pasted blank lines are kept as before.
     */
    dropEmptyBlocks?: boolean;
    /** Maximum input length; defaults to MAX_HTML_LENGTH. getContent passes Infinity for the editor's own output. */
    maxLength?: number;
}

export const sanitizeHTML = (value: string, options: SanitizeOptions = {}): string => {
    if (typeof value !== 'string' || value === '') return '';
    if (value.length > (options.maxLength ?? MAX_HTML_LENGTH)) {
        console.warn(`WolkenRichTextEditor: HTML larger than ${MAX_HTML_LENGTH} characters was rejected.`);
        return '';
    }
    dropEmptyBlocks = options.dropEmptyBlocks !== false;
    try {
        return (getPurifier().sanitize(value, PURIFY_CONFIG) as unknown as string).trim();
    } finally {
        dropEmptyBlocks = true;
    }
};
