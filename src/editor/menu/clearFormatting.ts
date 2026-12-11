import { Editor } from '@tiptap/core'
import { getContext } from '../context';

export const setupClearFormatting  = (editor: Editor) => {
  const { root } = getContext(editor);
  const button = root.getElementById('clear-formatting-btn')
  if (!button) return

  button.addEventListener('click', () => {
    editor.chain().focus().unsetAllMarks().clearNodes().run()
  })
}
