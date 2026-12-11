/**
 * Converts a local image file (file picker, drag and drop, clipboard) into a data URI the URL policy accepts.
 *
 * SECURITY:
 *  - Raster images (png/jpeg/gif/webp/avif/bmp) are inlined as-is.
 *  - SVG files are rasterized to PNG through a canvas. An inline `data:image/svg+xml` URI can carry script and
 *    is rejected by the URL policy, so this keeps SVG upload working without storing SVG markup in content.
 *    The SVG is only ever loaded into an <img> element, where browsers do not run its scripts.
 *  - Files larger than MAX_INLINE_IMAGE_BYTES are refused, to bound document size (memory/DoS) when no
 *    onImageUpload handler is configured. Integrators that need larger images should use onImageUpload.
 * Do not inline other MIME types or skip the size check without a security review.
 */
export const MAX_INLINE_IMAGE_BYTES = 10 * 1024 * 1024;

const RASTER_TYPES = /^image\/(?:png|jpe?g|gif|webp|avif|bmp)$/i;

export class ImageFileError extends Error {}

const readAsDataUrl = (file: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new ImageFileError('Failed to read file.'));
        reader.readAsDataURL(file);
    });

const rasterizeSvg = (file: Blob, doc: Document): Promise<string> =>
    new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const width = Math.min(img.naturalWidth || 300, 4096);
                const height = Math.min(img.naturalHeight || 150, 4096);
                const canvas = doc.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) throw new ImageFileError('SVG conversion is not supported in this browser.');
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/png'));
            } catch (error) {
                reject(error instanceof ImageFileError ? error : new ImageFileError('Failed to convert SVG image.'));
            } finally {
                URL.revokeObjectURL(url);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new ImageFileError('Failed to read SVG image.'));
        };
        img.src = url;
    });

export async function imageFileToDataUrl(file: File, doc: Document = document): Promise<string> {
    if (file.size > MAX_INLINE_IMAGE_BYTES) {
        throw new ImageFileError(`Image is larger than ${MAX_INLINE_IMAGE_BYTES / (1024 * 1024)} MB.`);
    }
    if (file.type === 'image/svg+xml') return rasterizeSvg(file, doc);
    if (!RASTER_TYPES.test(file.type)) throw new ImageFileError('Unsupported image type.');
    return readAsDataUrl(file);
}
