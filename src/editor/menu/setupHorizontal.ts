import { Editor } from '@tiptap/core'
import { getContext } from '../context';

export const setupHorizontalRule = (editor: Editor) => {
  const { root } = getContext(editor);
  const button = root.getElementById('horizontal-btn');
  if (!button) return;

  button.addEventListener('click', () => {
    editor.chain().focus().setHorizontalRule().run();
  })
}
