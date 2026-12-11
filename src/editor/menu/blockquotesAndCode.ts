import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { updateButtonState } from '../shared/editorToolBar';

export const setupBlockquotesAndCode = (editor: Editor) => {
  const { root } = getContext(editor);
  const blockquoteBtn = root.getElementById('blockquote-btn');
  const codeBlockBtn = root.getElementById('code-block-btn');

  blockquoteBtn?.addEventListener('click', () => {
    editor.chain().focus().toggleBlockquote().run();
  });

  codeBlockBtn?.addEventListener('click', () => {
    editor.chain().focus().toggleCodeBlock().run();
  });

  const sync = () => {
    if (blockquoteBtn) {
      updateButtonState(blockquoteBtn, editor.isActive('blockquote'));
    }
    if (codeBlockBtn) {
      updateButtonState(codeBlockBtn, editor.isActive('codeBlock'));
    }
  };

  editor.on('update', sync);
  editor.on('selectionUpdate', sync);
};
