import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const setupCapitalizationMenu = (editor: Editor) => {
  const { root } = getContext(editor);
  const capitalizeSelect = root.getElementById('capitalize-select') as HTMLSelectElement | null;
  if (!capitalizeSelect) return;

  // Default to Lowercase
  capitalizeSelect.value = 'Lowercase';

  capitalizeSelect.addEventListener('change', () => {
    const value = capitalizeSelect.value;
    const { state } = editor;
    const { from, to } = state.selection;

    let targetFrom = from;
    let targetTo = to;

    // If selection is collapsed, transform word at cursor
    if (from === to) {
      const $pos = state.selection.$from;
      const textBefore = $pos.parent.textBetween(0, $pos.parentOffset, undefined, '\ufffc');
      const textAfter = $pos.parent.textBetween($pos.parentOffset, $pos.parent.content.size, undefined, '\ufffc');
      const startMatch = textBefore.match(/[a-zA-Z0-9_-]+$/);
      const endMatch = textAfter.match(/^[a-zA-Z0-9_-]+/);
      if (startMatch || endMatch) {
        targetFrom = from - (startMatch ? startMatch[0].length : 0);
        targetTo = to + (endMatch ? endMatch[0].length : 0);
      }
    }

    if (targetFrom === targetTo) return;

    const selectedText = state.doc.textBetween(targetFrom, targetTo, ' ');
    if (!selectedText) return;

    let transformed = selectedText;

    switch (value) {
      case 'Uppercase':
        transformed = selectedText.toUpperCase();
        break;
      case 'Lowercase':
        transformed = selectedText.toLowerCase();
        break;
      case 'Capitalize':
        transformed = selectedText.toLowerCase().replace(/(?:^|\s)\w/g, c => c.toUpperCase());
        break;
      default:
        return;
    }

    if (transformed !== selectedText) {
      editor
        .chain()
        .focus()
        .insertContentAt({ from: targetFrom, to: targetTo }, transformed)
        .setTextSelection({ from: targetFrom, to: targetFrom + transformed.length })
        .run();
    }
  });

  const syncCapitalization = () => {
    const { state } = editor;
    const { from, to } = state.selection;
    if (from === to) {
      capitalizeSelect.value = 'Lowercase';
      return;
    }

    const selectedText = state.doc.textBetween(from, to, ' ');
    if (!selectedText || !/[a-zA-Z]/.test(selectedText)) {
      capitalizeSelect.value = 'Lowercase';
      return;
    }

    // Check all uppercase
    if (selectedText === selectedText.toUpperCase()) {
      capitalizeSelect.value = 'Uppercase';
      return;
    }

    // Check if capitalized / Title Case
    const words = selectedText.trim().split(/\s+/).filter(w => /[a-zA-Z]/.test(w));
    const isCapitalized = words.length > 0 && words.every(w => {
      const firstLetterMatch = w.match(/[a-zA-Z]/);
      return firstLetterMatch && firstLetterMatch[0] === firstLetterMatch[0].toUpperCase();
    });

    if (isCapitalized) {
      capitalizeSelect.value = 'Capitalize';
      return;
    }

    // Default to Lowercase
    capitalizeSelect.value = 'Lowercase';
  };

  editor.on('selectionUpdate', syncCapitalization);
  editor.on('transaction', syncCapitalization);
  editor.on('create', syncCapitalization);
  editor.on('focus', syncCapitalization);
};
