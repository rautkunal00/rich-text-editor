import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const DEFAULT_FONT_SIZE = '12px';

export const setupFontSize = (editor: Editor) => {
  const { root, doc } = getContext(editor);
  const select = root.getElementById('font-size-select') as HTMLSelectElement | null;
  if (!select) return;

  // Pre-select 12px by default
  const hasDefault = Array.from(select.options).some(opt => opt.value === DEFAULT_FONT_SIZE);
  if (hasDefault) {
    select.value = DEFAULT_FONT_SIZE;
  }

  select.addEventListener('change', () => {
    const size = select.value;
    if (size) {
      editor.chain().focus().setFontSize(size).run();
    } else {
      editor.chain().focus().unsetFontSize().run();
    }
  });

  // Keep dropdown reactively synchronized with cursor/selection
  const syncFontSize = () => {
    let current = editor.getAttributes('fontSize')?.fontSize || editor.getAttributes('textStyle')?.fontSize;

    // Fallback: check DOM parent styling at cursor position if mark is omitted
    if (!current && editor.state.selection) {
      try {
        const fromPos = editor.state.selection.from;
        const domNode = editor.view.domAtPos(fromPos)?.node;
        const elem = domNode instanceof HTMLElement ? domNode : domNode?.parentElement;
        const withSize = elem?.closest?.('[style*="font-size"]') as HTMLElement | null;
        if (withSize?.style?.fontSize) {
          current = withSize.style.fontSize;
        }
      } catch {
        // Ignore selection bounds errors
      }
    }

    if (current) {
      const normalizedCurrent = String(current).trim().toLowerCase();
      const match = Array.from(select.options).find(
        opt => opt.value.toLowerCase() === normalizedCurrent ||
               opt.value.replace('px', '') === normalizedCurrent.replace('px', '')
      );

      if (match) {
        select.value = match.value;
        return;
      }

      // If text carries a custom font-size not in presets, append dynamically
      const customOpt = doc.createElement('option');
      customOpt.value = String(current);
      customOpt.textContent = String(current);
      select.appendChild(customOpt);
      select.value = String(current);
      return;
    }

    // Default to 12px when unstyled
    select.value = DEFAULT_FONT_SIZE;
  };

  editor.on('selectionUpdate', syncFontSize);
  editor.on('transaction', syncFontSize);
  editor.on('create', syncFontSize);
  editor.on('focus', syncFontSize);
};
