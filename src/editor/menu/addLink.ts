import { Editor } from '@tiptap/core';
import { getContext, type EditorContext } from '../context';
import { createModal } from '../shared/modal';
import { renderIcons } from '../vendor';

/**
 * Opens a link in a new browser tab. Passing window features (e.g. 'noopener,noreferrer') to
 * window.open makes browsers open a separate popup window, so a temporary anchor is clicked instead.
 */
const openLinkInNewTab = (ctx: EditorContext, href: string) => {
  if (!href || /^\s*(javascript|vbscript|data):/i.test(href)) return;
  const a = ctx.doc.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  ctx.overlayLayer.appendChild(a);
  a.click();
  a.remove();
};

const BUBBLE_ICONS = {
  link: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
  copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  copied: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  open: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  unlink: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18.84 12.25 1.72-1.71a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="m5.16 11.75-1.72 1.71a5 5 0 0 0 7.07 7.07l1.71-1.71"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
};

// The link bubble and its link are per editor: ctx.state.linkBubble / ctx.state.activeLink.

// fetching existing anchor ids
const getAnchorIds = (editor: Editor): string[] => {
  const ids = new Set<string>();

  editor.state.doc.descendants((node) => {
    if (node.attrs?.id) {
      ids.add(node.attrs.id);
    }

    if (node.marks) {
      node.marks.forEach((mark) => {
        if (mark.attrs?.id) {
          ids.add(mark.attrs.id);
        }
      });
    }
  });

  return Array.from(ids);
};

const createLinkPopup = (
  editor: Editor,
  initialData?: { href?: string; text?: string; target?: string },
): HTMLDivElement => {
  const ctx = getContext(editor);
  const isEditing = Boolean(initialData?.href);
  const modal = createModal(
    { title: isEditing ? 'Edit Link' : 'Insert Link', width: '380px' },
    editor,
  );

  const inputText = modal.addTextInput({
    id: 'link-text',
    placeholder: 'Text to display…',
    value: initialData?.text || '',
  });
  modal.addField('Text to display:', inputText);

  const inputUrl = modal.addTextInput({
    id: 'link-url',
    type: 'url',
    placeholder: 'https://example.com or mailto:…',
    value: initialData?.href && !initialData.href.startsWith('#') ? initialData.href : '',
  });
  modal.addField('URL:', inputUrl);

  const anchorInput = modal.addTextInput({
    id: 'link-anchor',
    placeholder: 'Select or type anchor name',
    value: initialData?.href && initialData.href.startsWith('#') ? initialData.href : '',
  });
  anchorInput.setAttribute('list', 'existing-anchor-ids');

  const datalist = ctx.doc.createElement('datalist');
  datalist.id = 'existing-anchor-ids';
  getAnchorIds(editor).forEach((id) => {
    const option = ctx.doc.createElement('option');
    option.value = `#${id}`;
    datalist.appendChild(option);
  });
  modal.body.appendChild(datalist);
  modal.addField('Anchor (optional):', anchorInput, 'Link directly to a heading or bookmark on this page');

  const { checkbox } = modal.addCheckbox('Open in new tab', initialData?.target === '_blank', 'link-target');

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });

  const submitAction = () => {
    modal.hideError();
    let url = inputUrl.value.trim();
    let anchor = anchorInput.value.trim();
    const openInNewWindow = checkbox.checked;
    const text = inputText.value.trim();

    if (anchor) {
      if (!anchor.startsWith('#')) {
        anchor = '#' + anchor;
      }
      url = anchor;
    } else if (
      url &&
      !url.startsWith('http://') &&
      !url.startsWith('https://') &&
      !url.startsWith('#') &&
      !url.startsWith('mailto:') &&
      !url.startsWith('tel:')
    ) {
      if (url.includes('.')) {
        url = 'https://' + url;
      } else {
        url = '#' + url;
      }
    }

    if (!url) {
      if (editor.isActive('link')) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run();
        (editor.commands as any).closePopup?.();
      } else {
        modal.showError('Please enter a URL or select an anchor.');
      }
      return;
    }

    const target = openInNewWindow ? '_blank' : null;
    const rel = openInNewWindow ? 'noopener noreferrer' : null;

    if (editor.isActive('link')) {
      editor.chain().focus().extendMarkRange('link').run();
      const { from, to } = editor.state.selection;
      const currentText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : '';

      if (text && text !== currentText) {
        editor.chain().focus().insertContent({
          type: 'text',
          text,
          marks: [{ type: 'link', attrs: { href: url, target, rel } }],
        }).run();
      } else {
        editor.chain().focus().setLink({ href: url, target, rel }).run();
      }
    } else {
      if (text) {
        editor.chain().focus().insertContent({
          type: 'text',
          text,
          marks: [{ type: 'link', attrs: { href: url, target, rel } }],
        }).run();
      } else {
        editor.chain().focus().setLink({ href: url, target, rel }).run();
      }
    }

    (editor.commands as any).closePopup?.();
  };

  const saveBtn = modal.createButton(isEditing ? 'Update Link' : 'Insert Link', 'primary', submitAction);

  [inputText, inputUrl, anchorInput].forEach((input) => {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitAction();
      }
    });
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(saveBtn);

  return modal.card;
};

export const openLinkDialog = (editor: Editor, linkElement?: HTMLAnchorElement) => {
  const ctx = getContext(editor);
  let existingHref = '';
  let existingTarget = '';
  let existingText = '';

  if (linkElement) {
    existingHref = linkElement.getAttribute('href') || '';
    existingTarget = linkElement.getAttribute('target') || '';
    existingText = linkElement.textContent || '';
  } else if (editor.isActive('link')) {
    const attrs = editor.getAttributes('link');
    existingHref = attrs.href || '';
    existingTarget = attrs.target || '';
    editor.chain().focus().extendMarkRange('link').run();
    const { from, to } = editor.state.selection;
    existingText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : '';
  } else {
    const { from, to } = editor.state.selection;
    existingText = from !== to ? editor.state.doc.textBetween(from, to, ' ') : '';
  }

  const popupContent = createLinkPopup(editor, {
    href: existingHref,
    target: existingTarget,
    text: existingText,
  });

  (editor.commands as any).showPopup?.({
    html: popupContent,
    center: true,
    closeOnOutsideClick: true,
  });

  renderIcons(ctx.root);
};

export const hideLinkBubble = (editor: Editor) => {
  const ctx = getContext(editor);
  if (ctx.state.linkBubble) {
    ctx.state.linkBubble.style.display = 'none';
    ctx.state.linkBubble.classList.remove('visible');
    ctx.state.activeLink = null;
  }
};

function createLinkBubble(editor: Editor, container: HTMLElement): HTMLDivElement {
  const ctx = getContext(editor);
  const bubble = ctx.doc.createElement('div');
  bubble.className = 'wolken-link-bubble-popup';

  const previewAnchor = ctx.doc.createElement('a');
  previewAnchor.className = 'link-url-preview';
  previewAnchor.target = '_blank';
  previewAnchor.rel = 'noopener noreferrer';
  previewAnchor.innerHTML = `${BUBBLE_ICONS.link} <span class="link-url-text"></span>`;
  previewAnchor.addEventListener('click', (e) => {
    e.preventDefault();
    if (previewAnchor.href) {
      openLinkInNewTab(ctx, previewAnchor.href);
    }
  });

  const divider = ctx.doc.createElement('div');
  divider.className = 'bubble-divider';

  const editBtn = ctx.doc.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'bubble-btn edit-btn';
  editBtn.title = 'Edit link';
  editBtn.setAttribute('aria-label', 'Edit link');
  editBtn.innerHTML = `${BUBBLE_ICONS.edit} <span>Edit</span>`;
  editBtn.addEventListener('mousedown', (e) => e.preventDefault());
  editBtn.addEventListener('click', (e) => {
    e.preventDefault();
    const link = ctx.state.activeLink;
    hideLinkBubble(editor);
    if (link) {
      openLinkDialog(editor, link);
    }
  });

  const copyBtn = ctx.doc.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'bubble-btn copy-btn';
  copyBtn.title = 'Copy link';
  copyBtn.setAttribute('aria-label', 'Copy link');
  copyBtn.innerHTML = BUBBLE_ICONS.copy;
  copyBtn.addEventListener('mousedown', (e) => e.preventDefault());
  copyBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (ctx.state.activeLink) {
      const href = ctx.state.activeLink.getAttribute('href') || '';
      try {
        ctx.win.navigator.clipboard.writeText(href);
        copyBtn.innerHTML = BUBBLE_ICONS.copied;
        setTimeout(() => {
          copyBtn.innerHTML = BUBBLE_ICONS.copy;
        }, 1500);
      } catch {
        // fallback
      }
    }
  });

  const openBtn = ctx.doc.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'bubble-btn open-btn';
  openBtn.title = 'Open link in new tab (or Ctrl+Click)';
  openBtn.setAttribute('aria-label', 'Open link in new tab');
  openBtn.innerHTML = BUBBLE_ICONS.open;
  openBtn.addEventListener('mousedown', (e) => e.preventDefault());
  openBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (ctx.state.activeLink) {
      const href = ctx.state.activeLink.getAttribute('href') || '';
      if (href.startsWith('#')) {
        const id = href.slice(1);
        // Editor content first, then the host page (links may target an element outside the editor).
        const el = ctx.root.getElementById(id) ?? ctx.doc.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (href) {
        openLinkInNewTab(ctx, href);
      }
    }
  });

  const unlinkBtn = ctx.doc.createElement('button');
  unlinkBtn.type = 'button';
  unlinkBtn.className = 'bubble-btn unlink-btn danger';
  unlinkBtn.title = 'Remove link';
  unlinkBtn.setAttribute('aria-label', 'Remove link');
  unlinkBtn.innerHTML = BUBBLE_ICONS.unlink;
  unlinkBtn.addEventListener('mousedown', (e) => e.preventDefault());
  unlinkBtn.addEventListener('click', (e) => {
    e.preventDefault();
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    hideLinkBubble(editor);
  });

  bubble.append(previewAnchor, divider, editBtn, copyBtn, openBtn, unlinkBtn);
  return bubble;
}

function positionLinkBubble(link: HTMLAnchorElement, container: HTMLElement, bubble: HTMLDivElement) {
  const containerRect = container.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  const bubbleHeight = bubble.offsetHeight || 30;
  const bubbleWidth = bubble.offsetWidth || 280;

  let top = linkRect.bottom - containerRect.top + container.scrollTop + 6;
  const maxTop = container.clientHeight + container.scrollTop - bubbleHeight - 6;

  if (top > maxTop) {
    top = linkRect.top - containerRect.top + container.scrollTop - bubbleHeight - 6;
  }

  let left = linkRect.left - containerRect.left + container.scrollLeft;
  const maxLeft = container.clientWidth + container.scrollLeft - bubbleWidth - 8;
  const minLeft = container.scrollLeft + 8;
  if (left > maxLeft) left = maxLeft;
  if (left < minLeft) left = minLeft;

  bubble.style.top = `${Math.round(top)}px`;
  bubble.style.left = `${Math.round(left)}px`;
}

export function showLinkBubble(editor: Editor, link: HTMLAnchorElement, container: HTMLElement) {
  const ctx = getContext(editor);
  ctx.state.activeLink = link;
  if (!ctx.state.linkBubble) {
    ctx.state.linkBubble = createLinkBubble(editor, container);
    container.appendChild(ctx.state.linkBubble);
  }

  const href = link.getAttribute('href') || '';
  const textSpan = ctx.state.linkBubble.querySelector('.link-url-text') as HTMLElement;
  const previewAnchor = ctx.state.linkBubble.querySelector('.link-url-preview') as HTMLAnchorElement;

  if (textSpan) {
    textSpan.textContent = href.length > 35 ? href.slice(0, 32) + '…' : href;
  }
  if (previewAnchor) {
    previewAnchor.href = href;
    previewAnchor.title = href;
  }

  ctx.state.linkBubble.style.display = 'inline-flex';
  ctx.state.linkBubble.classList.add('visible');

  positionLinkBubble(link, container, ctx.state.linkBubble);
}

export const setupAddLink = (editor: Editor, editorElement?: HTMLElement) => {
  const ctx = getContext(editor);
  const container =
    editorElement || (ctx.root.querySelector('.tiptap-editor') as HTMLElement) || ctx.container;

  // Toolbar button
  const button = ctx.root.getElementById('add-link-btn');
  button?.addEventListener('click', () => {
    openLinkDialog(editor);
  });

  const sync = () => {
    if (button) {
      if (editor.isActive('link')) button.classList.add('active');
      else button.classList.remove('active');
    }
  };
  editor.on('update', sync);
  editor.on('selectionUpdate', sync);

  // Link click handler: intercept normal click vs Ctrl+click
  container.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const link = target.closest('a') as HTMLAnchorElement | null;
    if (!link || !editor.view.dom.contains(link)) return;

    // Ignore TOC internal anchor jumps
    if (link.classList.contains('toc-anchor')) return;

    const href = link.getAttribute('href') || '';

    if (e.ctrlKey || e.metaKey) {
      // Ctrl+Click (or Cmd+Click on Mac) -> redirect / follow link
      e.preventDefault();
      if (href.startsWith('#')) {
        const id = href.slice(1);
        // Editor content first, then the host page (links may target an element outside the editor).
        const el = ctx.root.getElementById(id) ?? ctx.doc.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (href) {
        openLinkInNewTab(ctx, href);
      }
      return;
    }

    // Normal click: do NOT redirect!
    e.preventDefault();

    // Read-only (disabled) mode: no link bubble (it offers Edit and Unlink)
    if (!editor.isEditable) return;

    // Select link in Tiptap
    editor.chain().focus().extendMarkRange('link').run();

    // Show floating link bubble popup for quick editing
    showLinkBubble(editor, link, container);
  });

  // Double click: immediately open edit link modal
  container.addEventListener('dblclick', (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const link = target.closest('a') as HTMLAnchorElement | null;
    if (!link || !editor.view.dom.contains(link)) return;

    if (link.classList.contains('toc-anchor')) return;

    e.preventDefault();
    if (!editor.isEditable) return; // read-only (disabled) mode
    hideLinkBubble(editor);
    openLinkDialog(editor, link);
  });

  // Hide bubble when selection leaves link
  editor.on('selectionUpdate', () => {
    if (!editor.isActive('link')) {
      hideLinkBubble(editor);
    }
  });

  // Dismiss on outside click
  ctx.listen(ctx.root, 'mousedown', (e: MouseEvent) => {
    if (ctx.state.linkBubble && ctx.state.linkBubble.classList.contains('visible')) {
      const target = e.target as HTMLElement;
      if (!ctx.state.linkBubble.contains(target) && !target.closest('a')) {
        hideLinkBubble(editor);
      }
    }
  });

  // Dismiss on Escape
  ctx.listen(ctx.root, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      hideLinkBubble(editor);
    }
  });

  container.addEventListener(
    'scroll',
    () => {
      if (ctx.state.linkBubble && ctx.state.activeLink && ctx.state.linkBubble.classList.contains('visible')) {
        positionLinkBubble(ctx.state.activeLink, container, ctx.state.linkBubble);
      }
    },
    { passive: true },
  );

  editor.on('destroy', () => {
    hideLinkBubble(editor);
    if (ctx.state.linkBubble) {
      ctx.state.linkBubble.remove();
      ctx.state.linkBubble = null;
    }
  });
};

