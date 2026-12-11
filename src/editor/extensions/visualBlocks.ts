import { Extension } from '@tiptap/core'
import { getContext } from '../context'

export const VisualBlocks = Extension.create({
    name: 'visualBlocks',

    addCommands() {
        return {
            toggleVisualBlocks: () => () => {
                const editorHTML = getContext(this.editor).root.querySelector('.tiptap-editor') as HTMLElement;
                editorHTML.classList.toggle('tiptap-visual-blocks');
                return true;
            }
        }
    }
})
