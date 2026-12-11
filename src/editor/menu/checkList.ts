import { Editor } from '@tiptap/core'
import { getContext } from '../context';

export const setupChecklist = (editor: Editor) => {
  const { root } = getContext(editor);
  const btn = root.getElementById('checklist-btn');
  if (!btn) return;

  btn.addEventListener('click', () => {
    editor.chain().focus().toggleTaskList().run();
  });

  const sync = () => {
    if (editor.isActive('taskList')) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  };

  editor.on('update', sync);
  editor.on('selectionUpdate', sync);
};
