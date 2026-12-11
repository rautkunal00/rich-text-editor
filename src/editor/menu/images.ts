import { Editor } from '@tiptap/core';
import { NodeSelection } from 'prosemirror-state';
import { getContext } from '../context';
import { EditorOptions } from '../../globalInterface';
import { createModal } from '../shared/modal';
import { imageFileToDataUrl, ImageFileError } from '../security/imageFiles';
import { safeImageSrc } from '../security/urlPolicy';

export const setupImageUpload = (editor: Editor, editorElement: HTMLDivElement, config: EditorOptions = {}) => {
  const ctx = getContext(editor);
  const imageBtn = ctx.root.getElementById('image-upload-btn');

  imageBtn?.addEventListener('click', () => {
    openImageModal(editor, config);
  });

  // Keep Image button active state synchronized with editor selection
  const syncImageBtnState = () => {
    if (!imageBtn) return;
    const { selection } = editor.state;
    const isImageNode = selection instanceof NodeSelection && (selection.node.type.name === 'resizableImage' || selection.node.type.name === 'image');
    const isImgActive = isImageNode || editor.isActive('resizableImage') || editor.isActive('image');
    if (isImgActive) {
      imageBtn.classList.add('active');
      imageBtn.setAttribute('aria-pressed', 'true');
    } else {
      imageBtn.classList.remove('active');
      imageBtn.setAttribute('aria-pressed', 'false');
    }
  };

  editor.on('selectionUpdate', syncImageBtnState);
  editor.on('transaction', syncImageBtnState);

  // Drag and drop for images
  editorElement.addEventListener('dragover', (event: Event) => {
    event.preventDefault();
  });

  editorElement.addEventListener('drop', (event: Event) => {
    event.preventDefault();
    if (!editor.isEditable) return; // read-only (disabled) mode
    const dragEvent = event as DragEvent;
    if (!dragEvent.dataTransfer) return;
    const files = Array.from(dragEvent.dataTransfer.files);
    files.forEach((file) => {
      if (file.type.startsWith('image/')) {
        if (config.onImageUpload) {
          config.onImageUpload(file).then((src) => {
            editor.chain().focus().setImage({ src, alt: file.name }).run();
          }).catch(console.error);
        } else {
          // Security: raster types only, SVG rasterized, size-limited (see security/imageFiles.ts).
          imageFileToDataUrl(file, ctx.doc)
            .then((src) => editor.chain().focus().setImage({ src, alt: file.name }).run())
            .catch((error) => console.warn('WolkenRichTextEditor: dropped image rejected:', error?.message || error));
        }
      }
    });
  });
};

export function openImageModal(editor: Editor, config: EditorOptions = {}) {
  const ctx = getContext(editor);
  const doc = ctx.doc;
  const effectiveConfig = Object.keys(config).length ? config : ctx.config;
  const { selection } = editor.state;
  const isNodeSel = selection instanceof NodeSelection && (selection.node.type.name === 'resizableImage' || selection.node.type.name === 'image');
  const isEditing = isNodeSel || editor.isActive('resizableImage') || editor.isActive('image');

  let currentAttrs: { src?: string; alt?: string; width?: number | null; height?: number | null } = {};
  if (isNodeSel) {
    currentAttrs = (selection as NodeSelection).node.attrs;
  } else if (isEditing) {
    currentAttrs = editor.getAttributes('resizableImage') || editor.getAttributes('image') || {};
  }

  const modal = createModal({
    title: isEditing ? 'Edit Image' : 'Insert Image',
    width: '400px'
  }, editor);

  // Status message container (for uploads & errors)
  const statusContainer = doc.createElement('div');
  statusContainer.style.fontSize = '12px';
  statusContainer.style.marginTop = '2px';
  statusContainer.style.marginBottom = '6px';

  // File upload input
  const fileInput = doc.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.className = 'wolken-modal-input';
  fileInput.style.padding = '4px';

  modal.addField(
    isEditing ? 'Replace Image File:' : 'Choose Image File:',
    fileInput,
    'Upload an image from your computer (JPG, PNG, GIF, SVG, WebP).'
  );
  modal.body.appendChild(statusContainer);

  const urlInput = modal.addTextInput({
    placeholder: 'https://example.com/image.png',
    type: 'url',
    value: currentAttrs.src || ''
  });
  modal.addField('Image URL:', urlInput);

  const altInput = modal.addTextInput({
    placeholder: 'Description for accessibility & screen readers',
    value: currentAttrs.alt || ''
  });
  modal.addField('Alternative Text (Alt):', altInput);

  const dimRow = doc.createElement('div');
  dimRow.style.display = 'flex';
  dimRow.style.gap = '10px';

  const widthContainer = doc.createElement('div');
  widthContainer.style.flex = '1';
  const widthLabel = doc.createElement('label');
  widthLabel.className = 'wolken-modal-label';
  widthLabel.textContent = 'Width (px):';
  const widthInput = doc.createElement('input');
  widthInput.type = 'number';
  widthInput.min = '1';
  widthInput.max = '10000';
  widthInput.placeholder = 'Auto';
  widthInput.className = 'wolken-modal-input';
  widthInput.value = currentAttrs.width ? String(currentAttrs.width) : '';
  widthContainer.appendChild(widthLabel);
  widthContainer.appendChild(widthInput);

  const heightContainer = doc.createElement('div');
  heightContainer.style.flex = '1';
  const heightLabel = doc.createElement('label');
  heightLabel.className = 'wolken-modal-label';
  heightLabel.textContent = 'Height (px):';
  const heightInput = doc.createElement('input');
  heightInput.type = 'number';
  heightInput.min = '1';
  heightInput.max = '10000';
  heightInput.placeholder = 'Auto';
  heightInput.className = 'wolken-modal-input';
  heightInput.value = currentAttrs.height ? String(currentAttrs.height) : '';
  heightContainer.appendChild(heightLabel);
  heightContainer.appendChild(heightInput);

  dimRow.appendChild(widthContainer);
  dimRow.appendChild(heightContainer);
  modal.body.appendChild(dimRow);

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });

  const submitBtn = modal.createButton(
    isEditing ? 'Update Image' : 'Insert Image',
    'primary',
    () => {
      const src = urlInput.value.trim();
      if (!src) return;
      // Security: tell the user instead of silently ignoring a URL the image policy rejects.
      if (!safeImageSrc(src)) {
        modal.showError('Unsupported image URL. Use an http(s) address or upload a PNG, JPEG, GIF, WebP, AVIF, BMP or SVG file.');
        return;
      }

      const widthVal = widthInput.value.trim() ? parseInt(widthInput.value.trim(), 10) : null;
      const heightVal = heightInput.value.trim() ? parseInt(heightInput.value.trim(), 10) : null;

      const attrs = {
        src,
        alt: altInput.value.trim(),
        width: widthVal && !isNaN(widthVal) && widthVal > 0 ? widthVal : null,
        height: heightVal && !isNaN(heightVal) && heightVal > 0 ? heightVal : null,
      };

      if (isEditing) {
        // Edit existing image in place preserving selection
        const pos = editor.state.selection.from;
        const nodeType = editor.schema.nodes.resizableImage ? 'resizableImage' : 'image';
        editor.chain().focus().updateAttributes(nodeType, attrs).setNodeSelection(pos).run();
      } else {
        editor.chain().focus().setImage(attrs).run();
      }
      (editor.commands as any).closePopup?.();
    }
  );

  let uploadRequestId = 0;
  fileInput.addEventListener('change', async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const currentReq = ++uploadRequestId;
    statusContainer.innerHTML = '<span style="color: #2563eb;">Uploading image…</span>';
    submitBtn.disabled = true;

    if (effectiveConfig.onImageUpload) {
      try {
        const uploadedSrc = await effectiveConfig.onImageUpload(file);
        if (currentReq !== uploadRequestId) return;
        urlInput.value = uploadedSrc;
        if (!altInput.value.trim()) {
          altInput.value = file.name;
        }
        statusContainer.innerHTML = '<span style="color: #16a34a;">Upload successful! Ready to save.</span>';
      } catch (err: any) {
        if (currentReq !== uploadRequestId) return;
        const msg = err instanceof Error ? err.message : 'Image upload failed. Try again.';
        // SECURITY: the message comes from the integrator's onImageUpload rejection (possibly a server
        // response), so it is written as text, never as HTML.
        const errorSpan = doc.createElement('span');
        errorSpan.style.color = '#dc2626';
        errorSpan.textContent = msg;
        statusContainer.replaceChildren(errorSpan);
      } finally {
        if (currentReq === uploadRequestId) {
          submitBtn.disabled = false;
        }
      }
    } else {
      // Security: raster types only, SVG rasterized to PNG, size-limited (see security/imageFiles.ts).
      imageFileToDataUrl(file, doc)
        .then((src) => {
          if (currentReq !== uploadRequestId) return;
          urlInput.value = src;
          if (!altInput.value.trim()) {
            altInput.value = file.name;
          }
          statusContainer.innerHTML = '<span style="color: #16a34a;">Image loaded! Ready to save.</span>';
          submitBtn.disabled = false;
        })
        .catch((error) => {
          if (currentReq !== uploadRequestId) return;
          const errorSpan = doc.createElement('span');
          errorSpan.style.color = '#dc2626';
          errorSpan.textContent = error instanceof ImageFileError ? error.message : 'Failed to read file.';
          statusContainer.replaceChildren(errorSpan);
          submitBtn.disabled = false;
        });
    }
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(submitBtn);

  (editor.commands as any).showPopup?.({
    html: modal.card,
    center: true,
    closeOnOutsideClick: true,
    onMount: () => {
      urlInput.focus();
    }
  });
}
