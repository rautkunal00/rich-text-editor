import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { syncToolbarState } from '../shared/editorToolBar';
export const superscriptSubscript = (editor: Editor) => {
  const { root } = getContext(editor);

    root.getElementById('superscript-btn')?.addEventListener('click', () => {
        
        const isActive = editor.isActive('superscript');

        if(isActive){
            editor.chain().focus().unsetSuperscript().run();
            editor.view.dispatch(editor.state.tr.setStoredMarks([]));
        } else {
            editor.chain().focus().toggleSuperscript().run();
        }
    });
    
    root.getElementById('subscript-btn')?.addEventListener('click', () => {
        
        const isActive = editor.isActive('subscript');

        if(isActive){
            editor.chain().focus().unsetSubscript().run();
            editor.view.dispatch(editor.state.tr.setStoredMarks([]));
        } else{
            editor.chain().focus().setSubscript().run();
        }
    });

    const superscriptButton = root.getElementById('superscript-btn');
    const subscriptButton = root.getElementById('subscript-btn');



    const sync = () => {
        syncToolbarState(editor, {
            superscript: superscriptButton,
            subscript: subscriptButton,
        });
    };


    editor.on('update', sync);
    editor.on('selectionUpdate', sync);

}
