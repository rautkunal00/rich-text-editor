import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const setupIndent = (editor: Editor) => {
  const { root } = getContext(editor);
  root.getElementById('outdent-btn')?.addEventListener('click', () => {
    editor.chain().focus().outdent().run();
  });

  root.getElementById('indent-btn')?.addEventListener('click', () => {
    editor.chain().focus().indent().run();
  });
};
