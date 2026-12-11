import { Editor } from "@tiptap/core";
import { getContext } from "../context";
import { sanitizeHTML } from "../extensions/sanitizer";
import { toClickToPlay } from "../extensions/video";

export const showPreview = (editor: Editor) => {
  const previewBtn = getContext(editor).root.getElementById('preview-btn');
  if (previewBtn) {
    previewBtn.addEventListener('click', () => {
      showPreviewOverLay(editor);
    });
  }
};

function showPreviewOverLay(editor: Editor) {
  const ctx = getContext(editor);
  const { root, doc } = ctx;
  const existingPreview = root.getElementById('editor-preview-overlay');
  if (existingPreview) existingPreview.remove();

  // SECURITY: the preview is static HTML/CSS. The document HTML is sanitized (same pipeline as getContent) and
  // inserted into its own container. It is never interpolated into the dialog's markup template.
  const htmlContent = sanitizeHTML(editor.getHTML());

  const previewOverLay = doc.createElement('div');
  previewOverLay.id = 'editor-preview-overlay';
  // Same header and close button as the other dialogs (shared/modal.ts)
  previewOverLay.className = 'wolken-modal-card preview-container';
  previewOverLay.setAttribute('role', 'dialog');
  previewOverLay.setAttribute('aria-label', 'Preview');
  previewOverLay.innerHTML = `
    <div class="wolken-modal-header">
      <h3 class="wolken-modal-title">Preview</h3>
      <button type="button" id="close-preview-btn" class="wolken-modal-close" title="Close preview (Esc)" aria-label="Close preview">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
      </button>
    </div>
    <div id="preview-content" class="preview-content"></div>
  `;
  const previewContent = previewOverLay.querySelector('#preview-content') as HTMLElement;
  previewContent.innerHTML = htmlContent;
  // Video embeds as click-to-play cards, as in the editor: no player loads until the user plays it.
  toClickToPlay(previewContent, doc);

  const overlay = doc.createElement('div');
  overlay.id = 'editor-preview-overlay-bg';
  overlay.style.position = 'fixed';
  overlay.style.top = '0';
  overlay.style.left = '0';
  overlay.style.width = '100%';
  overlay.style.height = '100%';
  overlay.style.background = 'rgba(0, 0, 0, 0.3)';
  overlay.style.zIndex = '9998';
  overlay.style.transition = 'background 0.2s ease-in-out';
  ctx.overlayLayer.appendChild(overlay);
  ctx.overlayLayer.appendChild(previewOverLay);
  ctx.container.style.overflow = "hidden";

  // Listeners are scoped to this editor and registered through the context, so they are also removed if the
  // editor is destroyed while the preview is open.
  let removeOutside: (() => void) | undefined;
  const cleanUp = () => {
    overlay.remove();
    previewOverLay.remove();
    removeEsc();
    removeOutside?.();
  };
  const closeBtn = root.getElementById('close-preview-btn');
  closeBtn?.addEventListener('click', cleanUp);
  const removeEsc = ctx.listen(root, 'keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Escape') {
      cleanUp();
    }
  });
  setTimeout(() => {
    if (!previewOverLay.isConnected) return;
    removeOutside = ctx.listen(root, 'click', (e) => {
      if (!previewOverLay.contains(e.target as Node)) {
        cleanUp();
      }
    });
  }, 0);
}
