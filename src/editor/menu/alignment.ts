import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { updateButtonState } from '../shared/editorToolBar';
import { syncToolbarState } from '../shared/editorToolBar';


export const setupAlignment = (editor: Editor) => {
  const { root } = getContext(editor);
    const leftButton = root.getElementById('align-left-btn');
    const centerButton = root.getElementById('align-center-btn');
    const rightButton = root.getElementById('align-right-btn');
    const justifyButton = root.getElementById('align-justify-btn');


    // Add click handlers
    leftButton?.addEventListener('click', () => {
        editor.chain().focus().setTextAlign('left').run();
    });

    centerButton?.addEventListener('click', () => {
        editor.chain().focus().setTextAlign('center').run();
    });

    rightButton?.addEventListener('click', () => {
        editor.chain().focus().setTextAlign('right').run();
    });

    justifyButton?.addEventListener('click', () => {
        editor.chain().focus().setTextAlign('justify').run();
    });

    const sync = () => {
        syncToolbarState(editor, {
            leftAlign: leftButton,
            centerAlign: centerButton,
            rightAlign: rightButton,
            justifyAlign: justifyButton,
        });
    };

    editor.on('update', sync);
    editor.on('selectionUpdate', sync);

}