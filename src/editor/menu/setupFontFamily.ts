import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const DEFAULT_FONT_FAMILY = 'Arial, sans-serif';

export const setupFontFamily = (editor: Editor) => {
  const { root, doc } = getContext(editor);
  const select = root.getElementById('font-family-select') as HTMLSelectElement | null;
  if (!select) return;

  // Pre-select Arial by default if present
  const hasDefault = Array.from(select.options).some(
    opt => opt.value.toLowerCase().replace(/['"]+/g, '').includes('arial')
  );
  if (hasDefault) {
    const defaultOpt = Array.from(select.options).find(
      opt => opt.value.toLowerCase().replace(/['"]+/g, '').includes('arial')
    );
    if (defaultOpt) select.value = defaultOpt.value;
  }

  select.addEventListener('change', () => {
    const family = select.value;
    if (family) {
      editor.chain().focus().setFontFamily(family).run();
    } else {
      editor.chain().focus().unsetFontFamily().run();
    }
  });

  // Keep dropdown reactively synchronized with cursor/selection
  const syncFontFamily = () => {
    let current = editor.getAttributes('fontFamily')?.fontFamily || editor.getAttributes('textStyle')?.fontFamily;

    // Fallback: check DOM parent styling at cursor position if mark is omitted
    if (!current && editor.state.selection) {
      try {
        const fromPos = editor.state.selection.from;
        const domNode = editor.view.domAtPos(fromPos)?.node;
        const elem = domNode instanceof HTMLElement ? domNode : domNode?.parentElement;
        const withFont = elem?.closest?.('[style*="font-family"]') as HTMLElement | null;
        if (withFont?.style?.fontFamily) {
          current = withFont.style.fontFamily;
        }
      } catch {
        // Ignore selection bounds errors
      }
    }

    if (current) {
      const normalizedCurrent = current.replace(/['"]+/g, '').toLowerCase().trim();
      const baseCurrent = normalizedCurrent.split(',')[0].trim();

      const match = Array.from(select.options).find(opt => {
        const optVal = opt.value.replace(/['"]+/g, '').toLowerCase().trim();
        const optBase = optVal.split(',')[0].trim();
        const optText = opt.textContent?.toLowerCase().trim() || '';
        return optVal === normalizedCurrent || optBase === baseCurrent || optText === baseCurrent;
      });

      if (match) {
        select.value = match.value;
        return;
      }

      // If text carries a custom font-family not in presets, append dynamically
      const customOpt = doc.createElement('option');
      customOpt.value = current;
      customOpt.textContent = current.replace(/['"]+/g, '');
      select.appendChild(customOpt);
      select.value = current;
      return;
    }

    // Default to Arial, sans-serif when unstyled
    const defaultOpt = Array.from(select.options).find(
      opt => opt.value.toLowerCase().replace(/['"]+/g, '').includes('arial')
    );
    select.value = defaultOpt ? defaultOpt.value : DEFAULT_FONT_FAMILY;
  };

  editor.on('selectionUpdate', syncFontFamily);
  editor.on('transaction', syncFontFamily);
  editor.on('create', syncFontFamily);
  editor.on('focus', syncFontFamily);
};
