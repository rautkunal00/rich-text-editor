import { Editor } from "@tiptap/core";
import { getContext } from '../context';

export const setupUndoRedo = (editor: Editor) => {
  const { root } = getContext(editor);
   root.getElementById('undo-btn')?.addEventListener('click', () => {
    editor.chain().focus().undo().run();
  });

  root.getElementById('redo-btn')?.addEventListener('click', () => {
    editor.chain().focus().redo().run();
  });
}