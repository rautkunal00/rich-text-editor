import { Editor, Extension } from '@tiptap/core';
import { getExtensions } from './extensions';
import { sanitizeHTML } from './extensions/sanitizer';
import { bindEditor, type EditorContext } from './context';

export const createEditor = (editorElement: HTMLDivElement, editorConfig: any = {}, ctx: EditorContext): Editor => {
    const isMarkdown = editorConfig?.format === 'markdown';
    const rawContent = editorConfig?.content || '';
    // Security: initial HTML content gets the same sanitization as setContent(). Markdown is parsed by the
    // schema, whose node/mark attributes validate URLs and styles themselves.
    const initialContent = isMarkdown ? rawContent : sanitizeHTML(rawContent);

    // Binds the per-instance context before the editor view (and its node views) is created, so every
    // extension, node view and command can call getContext(editor) from the start.
    const ContextBinding = Extension.create({
        name: 'wolkenContextBinding',
        onBeforeCreate() {
            bindEditor(ctx, this.editor);
        },
    });

    const editor = new Editor({
        element: editorElement,
        extensions: [ContextBinding, ...getExtensions(editorConfig)],
        editable: !editorConfig.disabled,
        content: initialContent,
        ...(isMarkdown && initialContent ? { contentType: 'markdown' as const } : {}),
    });

    ctx.listen(editorElement, 'mousedown', (event) => {
        if (editor.isEmpty) {
            event.preventDefault();
            editor.commands.focus('start');
        }
    });

    return editor;
};
