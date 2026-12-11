import { Editor } from '@tiptap/core';
import { getContext } from '../context';

type Level = 1 | 2 | 3 | 4 | 5 | 6;

export const setupHeadingStyle = (editor: Editor) => {
  const { root } = getContext(editor);
    const select = root.getElementById('heading-select') as HTMLSelectElement | null;
    if (!select) return;

    select.value = 'Paragraph';

    select.addEventListener('change', () => {
        const value = select.value;
        const lower = value.toLowerCase().trim();

        if (lower === 'paragraph' || lower === '') {
            editor.chain().focus().setParagraph().run();
        } else if (lower.startsWith('heading') || lower.startsWith('h')) {
            const numMatch = lower.match(/\d+/);
            if (numMatch) {
                const level = parseInt(numMatch[0], 10) as Level;
                if (level >= 1 && level <= 6) {
                    editor.chain().focus().toggleHeading({ level }).run();
                }
            }
        }
    });

    const syncHeading = () => {
        let activeLevel: Level | null = null;
        for (let level = 1; level <= 6; level++) {
            if (editor.isActive('heading', { level: level as Level })) {
                activeLevel = level as Level;
                break;
            }
        }

        if (activeLevel !== null) {
            const target = `Heading ${activeLevel}`;
            const targetShort = `h${activeLevel}`;
            const match = Array.from(select.options).find(
                opt => opt.value === target || opt.value.toLowerCase() === targetShort
            );
            if (match) {
                select.value = match.value;
                return;
            }
        }

        if (editor.isActive('paragraph')) {
            const match = Array.from(select.options).find(
                opt => opt.value.toLowerCase() === 'paragraph'
            );
            if (match) {
                select.value = match.value;
                return;
            }
        }

        select.value = 'Paragraph';
    };

    editor.on('selectionUpdate', syncHeading);
    editor.on('transaction', syncHeading);
    editor.on('create', syncHeading);
    editor.on('focus', syncHeading);
};
