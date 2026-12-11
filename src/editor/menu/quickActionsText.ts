import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { EditorOptions } from '../../globalInterface';
import { openLinkDialog } from './addLink';
import { openAiDialog } from './aiAsk';

const ICONS = {
  bold: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12h9a4 4 0 0 1 0 8H6v-8zm0-8h8a4 4 0 0 1 0 8H6V4z"/></svg>`,
  italic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></svg>`,
  underline: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v7a6 6 0 0 0 12 0V3"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`,
  strike: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></svg>`,
  code: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  link: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  highlight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h3l6-6"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>`,
  ai: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/></svg>`,
  clear: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/><line x1="18" y1="15" x2="22" y2="19"/><line x1="22" y1="15" x2="18" y2="19"/></svg>`,
};

/**
 * Whether the browser's DOM selection inside the editor's shadow root is collapsed (or absent). Engines expose
 * it differently: Chromium has ShadowRoot.getSelection(); Safari and recent Firefox have
 * Selection.getComposedRanges(); otherwise document.getSelection() sees shadow nodes directly.
 */
function isDomSelectionCollapsed(root: Document | ShadowRoot, doc: Document): boolean {
  const selection = doc.getSelection();
  if (!selection || selection.rangeCount === 0) return true;
  if (root === doc) return selection.isCollapsed;
  // Standard and correct in Chrome, Edge, Firefox and Safari: ranges with the real nodes inside the shadow root.
  // (document.getSelection() alone is retargeted to the host, so it looks collapsed.)
  const composed = (selection as Selection & { getComposedRanges?: (...args: unknown[]) => StaticRange[] }).getComposedRanges;
  if (typeof composed === 'function') {
    // Current signature takes { shadowRoots }; Safari's first versions take the shadow roots as arguments.
    for (const args of [[{ shadowRoots: [root] }], [root]]) {
      try {
        const ranges = composed.apply(selection, args);
        if (ranges.length) return ranges[0].collapsed;
      } catch {
        // Try the other signature.
      }
    }
  }
  // Older Chromium: non-standard ShadowRoot.getSelection().
  const own = (root as ShadowRoot & { getSelection?: () => Selection | null }).getSelection?.();
  return own ? own.rangeCount === 0 || own.isCollapsed : selection.isCollapsed;
}

export function setupQuickActionsText(
  editor: Editor,
  editorElement?: HTMLElement,
  config: EditorOptions = {}
) {
  const ctx = getContext(editor);
  const { doc, root } = ctx;
  const container = editorElement || (root.querySelector('.tiptap-editor') as HTMLElement) || ctx.container;
  if (!container) return;

  container.style.position = 'relative';

  const bar = doc.createElement('div');
  bar.className = 'wolken-quick-actions-bar';

  const createBtn = (title: string, svg: string, action: () => void, extraClass = '') => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = `quick-action-btn${extraClass ? ' ' + extraClass : ''}`;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.innerHTML = svg;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      action();
    });
    return btn;
  };

  const createDivider = () => {
    const div = doc.createElement('div');
    div.className = 'quick-action-divider';
    return div;
  };

  // Text Style / Heading Select
  const styleSelect = doc.createElement('select');
  styleSelect.className = 'quick-style-select';
  styleSelect.title = 'Text Style';
  styleSelect.setAttribute('aria-label', 'Text Style');

  const styleOptions = [
    { label: 'Normal', value: 'p' },
    { label: 'Heading 1', value: 'h1' },
    { label: 'Heading 2', value: 'h2' },
    { label: 'Heading 3', value: 'h3' },
    { label: 'Quote', value: 'quote' },
  ];

  styleOptions.forEach((opt) => {
    const el = doc.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    styleSelect.appendChild(el);
  });

  styleSelect.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });

  styleSelect.addEventListener('change', () => {
    const val = styleSelect.value;
    if (val === 'p') {
      editor.chain().focus().setParagraph().run();
    } else if (val === 'h1') {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    } else if (val === 'h2') {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (val === 'h3') {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    } else if (val === 'quote') {
      editor.chain().focus().toggleBlockquote().run();
    }
  });

  bar.appendChild(styleSelect);
  bar.appendChild(createDivider());

  // Formatting buttons
  const boldBtn = createBtn('Bold (Ctrl+B)', ICONS.bold, () => editor.chain().focus().toggleBold().run());
  const italicBtn = createBtn('Italic (Ctrl+I)', ICONS.italic, () => editor.chain().focus().toggleItalic().run());
  const underlineBtn = createBtn('Underline (Ctrl+U)', ICONS.underline, () => editor.chain().focus().toggleUnderline().run());
  const strikeBtn = createBtn('Strikethrough', ICONS.strike, () => editor.chain().focus().toggleStrike().run());
  const codeBtn = createBtn('Inline Code', ICONS.code, () => editor.chain().focus().toggleCode().run());

  bar.appendChild(boldBtn);
  bar.appendChild(italicBtn);
  bar.appendChild(underlineBtn);
  bar.appendChild(strikeBtn);
  bar.appendChild(codeBtn);

  bar.appendChild(createDivider());

  // Link button
  const linkBtn = createBtn('Link (Ctrl+K)', ICONS.link, () => {
    if (editor.isActive('link')) {
      editor.chain().focus().unsetLink().run();
    } else {
      openLinkDialog(editor);
    }
  });
  bar.appendChild(linkBtn);

  // Highlight button
  const highlightBtn = createBtn('Highlight Text', ICONS.highlight, () => {
    editor.chain().focus().toggleHighlight().run();
  });
  bar.appendChild(highlightBtn);

  // AI Ask button
  const aiBtn = createBtn('Ask AI ✨', ICONS.ai, () => {
    const { from, to } = editor.state.selection;
    const text = from !== to ? editor.state.doc.textBetween(from, to, ' ') : '';
    const handler = config.onAiAsk || (async ({ selectedText, instruction }) => {
      await new Promise(r => setTimeout(r, 600));
      return `[AI Generation for: "${instruction}"]\n\n${
        selectedText 
          ? `Enhanced draft:\n${selectedText}`
          : `Draft output based on instruction: "${instruction}"`
      }\n\n💡 Tip: Connect a live LLM endpoint by defining:\neditor.onAiAsk = async ({ selectedText, instruction }) => { return '...'; };`;
    });
    openAiDialog(editor, text, handler);
  }, 'ai-btn');
  bar.appendChild(aiBtn);

  bar.appendChild(createDivider());

  // Clear formatting
  const clearBtn = createBtn('Clear Formatting', ICONS.clear, () => {
    editor.chain().focus().unsetAllMarks().clearNodes().run();
  });
  bar.appendChild(clearBtn);

  container.appendChild(bar);

  const hideBar = () => {
    bar.style.display = 'none';
    bar.classList.remove('visible');
  };

  const updateBar = () => {
    if (!editor || editor.isDestroyed) {
      hideBar();
      return;
    }

    const { selection } = editor.state;
    // Hide if no selection, collapsed, or node selection
    if (!selection || selection.empty || (selection as any).node) {
      hideBar();
      return;
    }

    // Hide if selection is inside a code block
    if (editor.isActive('codeBlock')) {
      hideBar();
      return;
    }

    // As before, the bar only shows while the browser's own (DOM) selection is not collapsed. Right after a click
    // (for example on a link, which selects the link text) it still is, and the link bubble shows alone.
    if (isDomSelectionCollapsed(ctx.root, ctx.doc)) {
      hideBar();
      return;
    }

    // The DOM range of the editor selection, built from ProseMirror positions. window.getSelection() cannot be
    // used: inside a shadow root it reports the host element in Chromium and needs getComposedRanges in Safari.
    // domAtPos gives the same endpoints ProseMirror writes into the DOM selection, so the rectangle is unchanged.
    let rect: DOMRect;
    try {
      const start = editor.view.domAtPos(selection.from);
      const end = editor.view.domAtPos(selection.to);
      const range = ctx.doc.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      if (range.collapsed) {
        hideBar();
        return;
      }
      rect = range.getBoundingClientRect();
    } catch {
      hideBar();
      return;
    }
    if (rect.width === 0 && rect.height === 0) {
      hideBar();
      return;
    }

    // Show bar to measure dimensions
    bar.style.display = 'inline-flex';
    bar.classList.add('visible');

    // Update active button states
    boldBtn.classList.toggle('active', editor.isActive('bold'));
    italicBtn.classList.toggle('active', editor.isActive('italic'));
    underlineBtn.classList.toggle('active', editor.isActive('underline'));
    strikeBtn.classList.toggle('active', editor.isActive('strike'));
    codeBtn.classList.toggle('active', editor.isActive('code'));
    linkBtn.classList.toggle('active', editor.isActive('link'));
    highlightBtn.classList.toggle('active', editor.isActive('highlight'));

    if (editor.isActive('heading', { level: 1 })) {
      styleSelect.value = 'h1';
    } else if (editor.isActive('heading', { level: 2 })) {
      styleSelect.value = 'h2';
    } else if (editor.isActive('heading', { level: 3 })) {
      styleSelect.value = 'h3';
    } else if (editor.isActive('blockquote')) {
      styleSelect.value = 'quote';
    } else {
      styleSelect.value = 'p';
    }

    const containerRect = container.getBoundingClientRect();
    const barHeight = bar.offsetHeight || 34;
    const barWidth = bar.offsetWidth || 340;

    // Position above selection by default
    let top = (rect.top - containerRect.top) + container.scrollTop - barHeight - 8;

    // If selection is at the top of container viewport, place below selection
    const minTop = container.scrollTop + 4;
    if (top < minTop) {
      top = (rect.bottom - containerRect.top) + container.scrollTop + 8;
    }

    // Horizontal center
    let left = (rect.left + rect.width / 2 - containerRect.left) + container.scrollLeft - (barWidth / 2);

    // Keep within horizontal container boundaries
    const maxLeft = container.clientWidth + container.scrollLeft - barWidth - 8;
    const minLeft = container.scrollLeft + 8;
    if (left > maxLeft) left = maxLeft;
    if (left < minLeft) left = minLeft;

    bar.style.top = `${Math.round(top)}px`;
    bar.style.left = `${Math.round(left)}px`;
  };

  editor.on('selectionUpdate', updateBar);
  editor.on('transaction', updateBar);
  editor.on('focus', updateBar);

  const blurHandler = () => {
    setTimeout(() => {
      if (!editor.isFocused && !bar.contains(root.activeElement)) {
        hideBar();
      }
    }, 180);
  };
  editor.on('blur', blurHandler);

  container.addEventListener('scroll', updateBar, { passive: true });
  // `resize` on the editor viewport: fired when the editor box changes size, as the frame window's was.
  const removeResize = ctx.listen(ctx.viewportElement, 'resize', updateBar, { passive: true });

  editor.on('destroy', () => {
    bar.remove();
    container.removeEventListener('scroll', updateBar);
    removeResize();
  });
}
