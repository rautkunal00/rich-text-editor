import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { updateButtonState } from '../shared/editorToolBar';
import { syncToolbarState } from '../shared/editorToolBar';



export const setupFormatting = (editor: Editor) => {
  const { root } = getContext(editor);
    const boldButton = root.getElementById('bold-btn');
    const italicButton = root.getElementById('italic-btn');
    const underlineButton = root.getElementById('underline-btn');
    const strikethroughButton = root.getElementById('strikethrough-btn');

    boldButton?.addEventListener('click', () => {
        editor.chain().focus().toggleBold().run();
    });

    italicButton?.addEventListener('click', () => {
        editor.chain().focus().toggleItalic().run();
    });

    underlineButton?.addEventListener('click', () => {
        editor.chain().focus().toggleUnderline().run();
    });

    strikethroughButton?.addEventListener('click', () => {
        editor.chain().focus().toggleStrike().run();
    });

    const sync = () => {
        syncToolbarState(editor, {
            bold: boldButton,
            italic: italicButton,
            underline: underlineButton,
            strike: strikethroughButton,
        });
    };
    editor.on('update', sync);
    editor.on('selectionUpdate', sync);

}