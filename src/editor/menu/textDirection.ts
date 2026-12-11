import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const textDirectionMenu = (editor: Editor) => {
  const { root } = getContext(editor);
    
  root.getElementById('left-to-right-btn')?.addEventListener('click', () => {
    const isLTRActive = editor.isActive('paragraph', { dir: 'ltr' });
    if (isLTRActive) {
      editor.chain().focus().updateAttributes('paragraph', { dir: null }).run();
    } else {
      editor.chain().focus().setLTR().run();
    }
  });

  root.getElementById('right-to-left-btn')?.addEventListener('click', () => {
    const isRTLActive = editor.isActive('paragraph', { dir: 'rtl' });
    if (isRTLActive) {
      editor.chain().focus().updateAttributes('paragraph', { dir: null }).run();
    } else {
      editor.chain().focus().setRTL().run();
    }
  });
};
