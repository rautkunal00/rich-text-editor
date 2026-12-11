import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const pageBreakMenu = (editor: Editor) => {
  const { root } = getContext(editor);
  const pageBreakBtn = root.getElementById('page-break-btn');

  if (!pageBreakBtn) {
    console.warn('Page Break button not found in the editor toolbar');
    return;
  }

  pageBreakBtn.addEventListener('click', () => {
    editor.chain().focus().insertPageBreak().run();
  });
};
