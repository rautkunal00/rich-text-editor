import { Editor } from '@tiptap/core';
import { getContext } from '../context';

export const addAdditionalButtons = (editor: Editor) => {
  const { root } = getContext(editor);
    root.getElementById('insert-datetime-btn')?.addEventListener('click', () => {
        const now = new Date();
        const formattedDate = now.toLocaleString();
        editor.chain().focus().insertContent(formattedDate).run();
    });
    root.getElementById('visual-block-btn')?.addEventListener('click', () => {
        editor.commands.toggleVisualBlocks();
    });
    root.getElementById('visual-chars-btn')?.addEventListener('click', () => {
        editor.commands.toggleVisualCharacters();
    });

    const codeBtn = root.getElementById('toggle-code-btn');
    codeBtn?.addEventListener('click', () => {
        editor.chain().focus().toggleCode().run();
    });

    const sync = () => {
        if (codeBtn) {
            if (editor.isActive('code')) {
                codeBtn.classList.add('active');
            } else {
                codeBtn.classList.remove('active');
            }
        }
    };

    editor.on('update', sync);
    editor.on('selectionUpdate', sync);
};