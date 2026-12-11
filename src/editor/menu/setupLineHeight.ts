import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { LINE_HEIGHTS } from '../extensions/lineHeight';

export const setupLineHeight = (editor: Editor) => {
  const { root, doc } = getContext(editor);
    const lineHeightSelect = root.getElementById('line-height-select') as HTMLSelectElement | null;
    if (!lineHeightSelect) return;

    lineHeightSelect.value = '↕';

    lineHeightSelect.addEventListener('change', () => {
        const value = lineHeightSelect.value;
        if (!value || value === '↕') {
            editor.chain().focus().unsetLineHeight().run();
        } else {
            editor.chain().focus().setLineHeight(value).run();
        }
    });

    const updateSelect = () => {
        const block = editor.isActive('heading')
            ? 'heading'
            : editor.isActive('blockquote')
            ? 'blockquote'
            : 'paragraph';

        const current = (editor.getAttributes(block).lineHeight as string | null) ?? '';

        // If the current block has a custom line-height (e.g. from pasted HTML) not in default options, ensure it appears
        if (current && !LINE_HEIGHTS.includes(current)) {
            let exists = false;
            for (let i = 0; i < lineHeightSelect.options.length; i++) {
                if (lineHeightSelect.options[i].value === current) {
                    exists = true;
                    break;
                }
            }
            if (!exists) {
                const opt = doc.createElement('option');
                opt.value = current;
                opt.textContent = current;
                lineHeightSelect.appendChild(opt);
            }
        }

        lineHeightSelect.value = current || '↕';
    };

    editor.on('selectionUpdate', updateSelect);
    editor.on('transaction', updateSelect);
    editor.on('create', updateSelect);
    editor.on('focus', updateSelect);
};
