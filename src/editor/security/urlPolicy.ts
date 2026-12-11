/**
 * URL policy (security control).
 *
 * WHAT IT PROTECTS: every URL that ends up in editor content (links, images,
 * audio/video, pasted or imported HTML, user-typed URLs).
 * RISK PREVENTED: script execution through `javascript:` / `vbscript:` /
 * `data:text/html` style URLs, SVG-in-data-URI payloads and unapproved custom
 * schemes.
 * ASSUMPTIONS: callers apply this to the final attribute value, after HTML
 * entity decoding (the DOM does that for us).
 * DO NOT relax the scheme lists or the data-URI pattern without a security review.
 */

/** Approved schemes per usage. Anything else is rejected. */
const LINK_SCHEMES = new Set(['http', 'https', 'mailto', 'tel', 'ftp']);
const RESOURCE_SCHEMES = new Set(['http', 'https']);

/**
 * Only raster images may be inlined as data URIs. `image/svg+xml` and
 * `text/html` are deliberately excluded.
 */
const SAFE_IMAGE_DATA_URI = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp);base64,[a-z0-9+/]+=*$/i;

/**
 * Browsers ignore ASCII whitespace/control characters inside and around the
 * scheme (`java\tscript:`), so strip them before looking at the scheme. Zero
 * width and bidi characters are stripped too, so they cannot hide a scheme.
 */
// eslint-disable-next-line no-control-regex
const IGNORED_CHARS = /[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u2060\ufeff]/g;

const SCHEME = /^([a-z][a-z0-9+.\-]*):/i;

export type UrlKind = 'link' | 'image' | 'media';

/**
 * Returns the trimmed URL when it is safe for the given usage, otherwise `null`.
 * Relative URLs, fragments (`#id`) and protocol-relative URLs are allowed.
 */
export function sanitizeUrl(value: unknown, kind: UrlKind): string | null {
    if (typeof value !== 'string') return null;
    const compact = value.replace(IGNORED_CHARS, '');
    if (compact === '') return '';
    const match = SCHEME.exec(compact);
    if (!match) return value.trim();
    const scheme = match[1].toLowerCase();
    if (scheme === 'data') {
        return kind === 'image' && SAFE_IMAGE_DATA_URI.test(compact) ? compact : null;
    }
    const allowed = kind === 'link' ? LINK_SCHEMES : RESOURCE_SCHEMES;
    return allowed.has(scheme) ? value.trim() : null;
}

/**
 * Image sources: http/https/relative, or a base64 raster `data:image/(png|jpeg|gif|webp|avif|bmp)` URI when
 * `allowBase64` is true. SVG data URIs are rejected because SVG can carry script.
 */
export const safeImageSrc = (src: unknown, allowBase64 = true): string | null => {
    const safe = sanitizeUrl(src, 'image');
    if (!safe) return null;
    if (!allowBase64 && /^data:/i.test(safe)) return null;
    return safe;
};

export const isSafeUrl = (value: unknown, kind: UrlKind): boolean => sanitizeUrl(value, kind) !== null;
