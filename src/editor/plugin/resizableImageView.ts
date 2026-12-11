import type { Node as PMNode } from 'prosemirror-model';
import type { Editor } from '@tiptap/core';
import type { EditorView } from 'prosemirror-view';
import { getContext } from '../context';
import { openImageModal } from '../menu/images';
import { safeImageSrc } from '../security/urlPolicy';

interface ResizableImageViewProps {
  node: PMNode;
  view: EditorView;
  getPos: () => number;
  editor: Editor;
}

function applySize(img: HTMLImageElement, width: number | null | undefined, height: number | null | undefined): void {
  img.style.width = width ? `${width}px` : '';
  // A preferred aspect ratio keeps explicit dimensions responsive when max-width clamps the image.
  img.style.aspectRatio = width && height ? `${width} / ${height}` : '';
  img.style.height = width && height ? 'auto' : height ? `${height}px` : 'auto';
}

export class ResizableImageView {
  dom: HTMLElement;
  img: HTMLImageElement;
  private node: PMNode;
  private view: EditorView;
  private getPos: () => number;
  private editor: Editor;
  private aspectRatio: number | null = null;

  constructor({ node, view, getPos, editor }: ResizableImageViewProps) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.editor = editor;

    this.aspectRatio = node.attrs.width && node.attrs.height
      ? node.attrs.width / node.attrs.height
      : null;

    this.dom = document.createElement('div');
    this.dom.contentEditable = 'false';
    this.dom.className = 'resizable-image-wrapper';
    this.dom.style.position = 'relative';
    this.dom.style.display = 'inline-block';
    this.dom.style.maxWidth = '100%';

    // Main image element
    this.img = document.createElement('img');
    const safeSrc = safeImageSrc(node.attrs.src, this.allowBase64());
    if (safeSrc) this.img.src = safeSrc;
    this.img.alt = node.attrs.alt || '';
    this.img.style.display = 'block';
    this.img.style.userSelect = 'none';
    this.img.style.maxWidth = '100%';

    applySize(this.img, node.attrs.width, node.attrs.height);

    this.dom.addEventListener('click', (e) => {
      e.stopPropagation();
      const pos = this.getPos();
      if (typeof pos === 'number') {
        this.editor.commands.setNodeSelection(pos);
      }
    });

    this.img.addEventListener('dblclick', this.openEditPopup);
    this.dom.appendChild(this.img);

    this.addResizeHandles();
  }

  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode', 'is-selected');
    this.img.style.outline = '2px solid #2563eb';
    this.img.style.outlineOffset = '2px';
  }

  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode', 'is-selected');
    this.img.style.outline = '';
    this.img.style.outlineOffset = '';
  }

  addResizeHandles() {
    const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;

    corners.forEach(corner => {
      const handle = document.createElement('div');
      handle.className = `resize-handle ${corner}`;
      Object.assign(handle.style, {
        width: '10px',
        height: '10px',
        backgroundColor: '#ffffff',
        border: '1px solid #3b82f6',
        borderRadius: '2px',
        position: 'absolute',
        zIndex: '10',
        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
      });

      // Position handle
      switch (corner) {
        case 'top-left':
          handle.style.top = '-5px';
          handle.style.left = '-5px';
          handle.style.cursor = 'nwse-resize';
          break;
        case 'top-right':
          handle.style.top = '-5px';
          handle.style.right = '-5px';
          handle.style.cursor = 'nesw-resize';
          break;
        case 'bottom-left':
          handle.style.bottom = '-5px';
          handle.style.left = '-5px';
          handle.style.cursor = 'nesw-resize';
          break;
        case 'bottom-right':
          handle.style.bottom = '-5px';
          handle.style.right = '-5px';
          handle.style.cursor = 'nwse-resize';
          break;
      }

      this.addDragHandler(handle);
      this.dom.appendChild(handle);
    });
  }

  addDragHandler(handle: HTMLDivElement) {
    let startX = 0;
    let startY = 0;
    let startWidth = 0;
    let startHeight = 0;

    const onMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const diffX = e.clientX - startX;
      const diffY = e.clientY - startY;

      const newWidth = Math.max(20, startWidth + diffX);
      const newHeight = this.aspectRatio
        ? Math.round(newWidth / this.aspectRatio)
        : Math.max(20, startHeight + diffY);

      applySize(this.img, newWidth, newHeight);

      const transaction = this.view.state.tr.setNodeMarkup(this.getPos(), undefined, {
        ...this.node.attrs,
        width: newWidth,
        height: newHeight,
      });
      this.view.dispatch(transaction);
    };

    let removeDragListeners = () => {};
    const onMouseUp = () => {
      removeDragListeners();
      const pos = this.getPos();
      if (typeof pos === 'number') {
        this.editor.commands.setNodeSelection(pos);
      }
    };

    handle.addEventListener('mousedown', (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.editor.isEditable) return; // read-only (disabled) mode
      startX = e.clientX;
      startY = e.clientY;
      startWidth = this.img.offsetWidth;
      startHeight = this.img.offsetHeight;
      if (!this.aspectRatio && startWidth && startHeight) {
        this.aspectRatio = startWidth / startHeight;
      }

      // Drag listeners on this editor's window, registered through the context (freed on destroy).
      const ctx = getContext(this.editor);
      const removeMove = ctx.listen(ctx.win, 'mousemove', onMouseMove);
      const removeUp = ctx.listen(ctx.win, 'mouseup', onMouseUp);
      removeDragListeners = () => {
        removeMove();
        removeUp();
      };
    });
  }

  openEditPopup = (e?: Event) => {
    e?.stopPropagation();
    if (!this.editor.isEditable) return; // read-only (disabled) mode
    const pos = this.getPos();
    if (typeof pos === 'number') {
      this.editor.commands.setNodeSelection(pos);
    }
    openImageModal(this.editor);
  };

  private allowBase64(): boolean {
    const ext = this.editor.extensionManager.extensions.find((e) => e.name === 'resizableImage');
    return (ext?.options as { allowBase64?: boolean } | undefined)?.allowBase64 !== false;
  }

  update(node: PMNode) {
    if (node.type !== this.node.type) return false;

    this.node = node;
    const { width, height, alt, src } = node.attrs;

    // SECURITY: the node view writes img.src directly, so it re-validates (attrs may come from updateAttributes/JSON).
    const safeSrc = safeImageSrc(src, this.allowBase64());
    if (!safeSrc) {
      this.img.removeAttribute('src');
    } else if (this.img.getAttribute('src') !== safeSrc) {
      this.img.src = safeSrc;
    }
    applySize(this.img, width, height);
    this.img.alt = alt || '';

    this.aspectRatio = width && height ? width / height : null;

    return true;
  }
}
