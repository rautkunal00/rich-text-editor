import type { Editor } from "@tiptap/core";
import { getContext } from "./context";
import { highlightInit } from "./menu/highlight";
import { textColorInit } from "./menu/textColor";
import { EditorOptions } from "../globalInterface";
import { getToolbarIcon } from "./icons";
import { enhanceSelect } from "./shared/selectDropdown";

export type ToolbarItem =
    | { type: 'divider' }
    | {
        type: 'button' | 'select' | 'palette' | 'listpicker';
        id: string;
        label: string;
        icon?: string;
        options?: string[];
    };

export const createToolbar = (editor: Editor, editorConfig: EditorOptions = {}): HTMLElement => {
    const ctx = getContext(editor);
    const doc = ctx.doc;
    const toolbarConfig: ToolbarItem[] = [
        // 1. History, Edit & AI
        { type: 'button', id: 'undo', label: 'Undo', icon: 'undo' },
        { type: 'button', id: 'redo', label: 'Redo', icon: 'redo' },
        { type: 'button', id: 'format-painter', label: 'Format Painter', icon: 'format-painter' },
        { type: 'button', id: 'clear-formatting', label: 'Clear Formatting', icon: 'clear-formatting' },
        { type: 'button', id: 'ai-ask', label: 'Ask AI', icon: 'ai-ask' },
        { type: 'divider' },

        // 2. Typography & Hierarchy
        {
            type: 'select',
            id: 'heading-select',
            label: 'Headings',
            options: ['Paragraph', 'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Heading 5', 'Heading 6'],
        },
        {
            type: 'select',
            id: 'font-family-select',
            label: 'Font Family',
            options: [
                'Arial, sans-serif',
                "'Helvetica', sans-serif",
                "'Times New Roman', serif",
                "'Georgia', serif",
                "'Courier New', monospace",
                "'Lucida Console', monospace",
                "'Comic Sans MS', cursive",
                "'Trebuchet MS', sans-serif",
                "'Verdana', sans-serif",
                "'Roboto', sans-serif",
                "'Open Sans', sans-serif",
                "'Lato', sans-serif",
                "'Montserrat', sans-serif",
                "'Oswald', sans-serif",
                "'Poppins', sans-serif",
                "'Noto Sans', sans-serif",
                "'Merriweather', serif",
                "'Source Sans Pro', sans-serif",
                "'Playfair Display', serif",
                "'Fira Code', monospace"
            ],
        },
        {
            type: 'select',
            id: 'font-size-select',
            label: 'Font Size',
            options: ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px'],
        },
        {
            type: 'select',
            id: 'line-height-select',
            label: 'Line Height',
            options: ['↕', '1', '1.1', '1.2', '1.3', '1.4', '1.5', '2'],
        },
        {
            type: 'select',
            id: 'capitalize-select',
            label: 'Capitalization',
            options: ['Lowercase', 'Uppercase', 'Capitalize']
        },
        { type: 'divider' },

        // 3. Text Formatting & Color
        { type: 'button', id: 'bold', label: 'Bold', icon: 'bold' },
        { type: 'button', id: 'italic', label: 'Italic', icon: 'italic' },
        { type: 'button', id: 'underline', label: 'Underline', icon: 'underline' },
        { type: 'button', id: 'strikethrough', label: 'Strikethrough', icon: 'strikethrough' },
        { type: 'button', id: 'subscript', label: 'Subscript', icon: 'subscript' },
        { type: 'button', id: 'superscript', label: 'Superscript', icon: 'superscript' },
        { type: 'button', id: 'toggle-code', label: 'Inline Code', icon: 'toggle-code' },
        { type: 'palette', id: 'text-color', label: 'Text Color', icon: 'text-color' },
        { type: 'palette', id: 'highlight-color', label: 'Highlight Color', icon: 'highlight-color' },
        { type: 'divider' },

        // 4. Alignment & Direction
        { type: 'button', id: 'align-left', label: 'Left', icon: 'align-left' },
        { type: 'button', id: 'align-center', label: 'Center', icon: 'align-center' },
        { type: 'button', id: 'align-right', label: 'Right', icon: 'align-right' },
        { type: 'button', id: 'align-justify', label: 'Justify', icon: 'align-justify' },
        { type: 'button', id: 'outdent', label: 'Decrease Indent', icon: 'outdent' },
        { type: 'button', id: 'indent', label: 'Increase Indent', icon: 'indent' },
        { type: 'button', id: 'left-to-right', label: 'Left to Right', icon: 'left-to-right' },
        { type: 'button', id: 'right-to-left', label: 'Right to Left', icon: 'right-to-left' },
        { type: 'divider' },

        // 5. Lists & Blocks
        { type: 'listpicker', id: 'bullet-list', label: 'Bullet List', icon: 'bullet-list' },
        { type: 'listpicker', id: 'ordered-list', label: 'Numbered List', icon: 'ordered-list' },
        { type: 'button', id: 'checklist', label: 'Checklist', icon: 'checklist' },
        { type: 'button', id: 'blockquote', label: 'Blockquote', icon: 'blockquote' },
        { type: 'button', id: 'code-block', label: 'Code Block', icon: 'code-block' },
        { type: 'button', id: 'horizontal', label: 'Horizontal Line', icon: 'horizontal' },
        { type: 'button', id: 'page-break', label: 'Page Break', icon: 'page-break' },
        { type: 'divider' },

        // 6. Inserts & Objects
        { type: 'button', id: 'add-link', label: 'Add Link', icon: 'add-link' },
        { type: 'button', id: 'add-anchor', label: 'Add Anchor', icon: 'add-anchor' },
        { type: 'button', id: 'image-upload', label: 'Add Image', icon: 'image-upload' },
        { type: 'button', id: 'media-upload', label: 'Add Media (Video / Audio)', icon: 'media-upload' },
        { type: 'button', id: 'insert-table', label: 'Insert Table', icon: 'insert-table' },
        { type: 'button', id: 'toc', label: 'Table of Contents', icon: 'toc' },
        { type: 'button', id: 'insert-emoji-char', label: 'Insert Special Characters & Emoji', icon: 'insert-emoji-char' },
        { type: 'button', id: 'insert-datetime', label: 'Insert Date & Time', icon: 'insert-datetime' },
        { type: 'divider' },

        // 7. Tools, Views & Fullscreen
        { type: 'button', id: 'open-search-dialog', label: 'Search & Replace', icon: 'open-search-dialog' },
        { type: 'button', id: 'visual-block', label: 'Visual Blocks', icon: 'visual-block' },
        { type: 'button', id: 'visual-chars', label: 'Visual Characters', icon: 'visual-chars' },
        { type: 'button', id: 'source-code', label: 'Source Code (Ace)', icon: 'source-code' },
        { type: 'button', id: 'preview', label: 'Preview', icon: 'preview' },
        { type: 'button', id: 'fullscreen', label: 'Fullscreen', icon: 'fullscreen' },
    ];

    const toolbar = doc.createElement('div');
    toolbar.className = 'toolbar';

    toolbarConfig.forEach((item) => {
        if (item.type === 'divider') {
            const divider = doc.createElement('div');
            divider.className = 'toolbar-divider';
            toolbar.appendChild(divider);
            return;
        }

        const { type, id, label, icon, options } = item;

        if (type === 'button') {
            const button = doc.createElement('button');
            button.id = `${id}-btn`;
            button.title = label;
            button.setAttribute('aria-label', label);
            button.className = 'toolbar-button';
            if (id === 'ai-ask') {
                button.classList.add('ai-ask-btn');
            }

            const svg = getToolbarIcon(id);
            if (svg) {
                button.innerHTML = svg;
            } else if (icon) {
                button.innerHTML = `<i data-lucide="${icon}"></i>`;
            } else {
                button.textContent = label;
            }
            toolbar.appendChild(button);
        } else if (type === 'select' && options) {
            const select = doc.createElement('select');
            select.id = id;
            select.className = 'toolbar-select';

            // Remove placeholder label options for dropdowns with concrete defaults
            const skipDefaultOption = [
                'heading-select',
                'font-family-select',
                'font-size-select',
                'line-height-select',
                'capitalize-select',
            ].includes(id);

            let defaultOption: HTMLOptionElement | null = null;
            if (!skipDefaultOption) {
                defaultOption = doc.createElement('option');
                defaultOption.value = '';
                defaultOption.textContent = label;
                defaultOption.title = label;
                select.appendChild(defaultOption);
            }

            options.forEach((opt) => {
                const option = doc.createElement('option');
                option.value = opt;

                if (id === 'font-family-select') {
                    const cleanName = opt.replace(/['"]+/g, '').split(',')[0].trim();
                    option.textContent = cleanName;
                    option.title = opt.replace(/['"]+/g, '');
                    option.style.fontFamily = opt;
                } else if (id === 'heading-select') {
                    if (opt.toLowerCase() === 'paragraph') {
                        option.textContent = 'Paragraph (Normal)';
                    } else {
                        option.textContent = opt;
                        const num = parseInt(opt.replace(/\D+/g, ''), 10);
                        if (num === 1) { option.style.fontSize = '16px'; option.style.fontWeight = '700'; }
                        else if (num === 2) { option.style.fontSize = '15px'; option.style.fontWeight = '700'; }
                        else if (num === 3) { option.style.fontSize = '14px'; option.style.fontWeight = '600'; }
                        else if (num === 4) { option.style.fontSize = '13px'; option.style.fontWeight = '600'; }
                        else if (num === 5) { option.style.fontSize = '12px'; option.style.fontWeight = '600'; }
                        else if (num === 6) { option.style.fontSize = '11px'; option.style.fontWeight = '600'; }
                    }
                    option.title = option.textContent;
                } else if (id === 'font-size-select') {
                    option.textContent = opt;
                    option.title = opt;
                    option.style.fontSize = opt;
                } else if (id === 'line-height-select') {
                    const map: Record<string, string> = {
                        '↕': '↕ Default',
                        '1': '1.0 (Single)',
                        '1.1': '1.1',
                        '1.2': '1.2',
                        '1.3': '1.3',
                        '1.4': '1.4',
                        '1.5': '1.5 (150%)',
                        '2': '2.0 (Double)',
                    };
                    option.textContent = map[opt] || opt;
                    option.title = option.textContent;
                } else if (id === 'capitalize-select') {
                    const map: Record<string, string> = {
                        'Lowercase': 'lowercase',
                        'Uppercase': 'UPPERCASE',
                        'Capitalize': 'Capitalize Each Word',
                    };
                    option.textContent = map[opt] || opt;
                    option.title = option.textContent;
                    if (opt === 'Uppercase') option.style.textTransform = 'uppercase';
                    else if (opt === 'Lowercase') option.style.textTransform = 'lowercase';
                    else if (opt === 'Capitalize') option.style.textTransform = 'capitalize';
                } else {
                    option.textContent = opt.replace(/['"]+/g, '');
                    option.title = option.textContent;
                }

                select.appendChild(option);
            });

            if (id === 'heading-select') {
                select.value = 'Paragraph';
            } else if (id === 'font-family-select') {
                select.value = 'Arial, sans-serif';
            } else if (id === 'font-size-select') {
                select.value = '12px';
            } else if (id === 'line-height-select') {
                select.value = '↕';
            } else if (id === 'capitalize-select') {
                select.value = 'Lowercase';
            }

            const initialSelected = select.options[select.selectedIndex];
            select.title = initialSelected ? (initialSelected.textContent || '') : (defaultOption?.textContent || label);
            select.addEventListener('change', () => {
                const selected = select.options[select.selectedIndex];
                select.title = selected ? (selected.textContent || '') : (defaultOption?.textContent || label);
            });
            // Styled option list instead of the OS-drawn popup
            enhanceSelect(select);

            toolbar.appendChild(select);
        } else if (type === 'listpicker') {
            // Split button: main part toggles the list, the arrow opens the style grid (src/editor/menu/lists.ts)
            const split = doc.createElement('div');
            split.id = `${id}-split`;
            split.className = 'toolbar-split';

            const mainBtn = doc.createElement('button');
            mainBtn.type = 'button';
            mainBtn.id = `${id}-btn`;
            mainBtn.title = label;
            mainBtn.setAttribute('aria-label', label);
            mainBtn.className = 'toolbar-button toolbar-split-main';
            mainBtn.innerHTML = getToolbarIcon(icon || id) || label;

            const arrowBtn = doc.createElement('button');
            arrowBtn.type = 'button';
            arrowBtn.id = `${id}-arrow-btn`;
            arrowBtn.title = `${label} styles`;
            arrowBtn.setAttribute('aria-label', `${label} styles`);
            arrowBtn.setAttribute('aria-haspopup', 'true');
            arrowBtn.setAttribute('aria-expanded', 'false');
            arrowBtn.className = 'toolbar-button toolbar-split-arrow';
            arrowBtn.innerHTML = getToolbarIcon('chevron-down') || '▾';

            split.appendChild(mainBtn);
            split.appendChild(arrowBtn);
            toolbar.appendChild(split);
        } else if (type === 'palette') {
            const button = doc.createElement('button');
            button.id = `${id}-btn`;
            button.title = label;
            button.setAttribute('aria-label', label);
            button.className = 'toolbar-button';

            const svg = getToolbarIcon(id);
            if (svg) {
                button.innerHTML = svg;
            } else if (icon) {
                button.innerHTML = `<i data-lucide="${icon}"></i>`;
            } else {
                button.textContent = label;
            }
            toolbar.appendChild(button);

            switch (id) {
                case 'text-color':
                    textColorInit(button, editor, toolbar);
                    break;
                case 'highlight-color':
                    highlightInit(button, editor, toolbar);
                    break;
            }
        }
    });

    // Single-row toolbar with a "more" (three dots) button that expands the remaining rows
    const moreBtn = doc.createElement('button');
    moreBtn.id = 'toolbar-more-btn';
    moreBtn.type = 'button';
    moreBtn.className = 'toolbar-more-btn';
    moreBtn.title = 'More options';
    moreBtn.setAttribute('aria-label', 'More options');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.style.display = 'none';
    moreBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    toolbar.appendChild(moreBtn);

    const setExpanded = (expanded: boolean) => {
        toolbar.classList.toggle('expanded', expanded);
        moreBtn.setAttribute('aria-expanded', String(expanded));
        moreBtn.title = expanded ? 'Fewer options' : 'More options';
        moreBtn.classList.toggle('active', expanded);
    };
    moreBtn.addEventListener('click', () => setExpanded(!toolbar.classList.contains('expanded')));

    // Collapsed toolbar shows COLLAPSED_ROWS rows. When items wrap onto more rows, the "more" button appears
    // at the right end of the last collapsed row; the extra rows are clipped and made invisible (not focusable).
    const COLLAPSED_ROWS = 2;
    const updateOverflow = () => {
        const items = Array.from(toolbar.children).filter((el) =>
            el !== moreBtn && (el.classList.contains('toolbar-button') || el.classList.contains('toolbar-select') || el.classList.contains('toolbar-divider') || el.classList.contains('toolbar-split'))
        ) as HTMLElement[];
        if (!items.length || !toolbar.offsetWidth) return;

        // Group items into visual rows by their vertical centre (DOM order is row order)
        const rows: HTMLElement[][] = [];
        let rowCenter = -Infinity;
        items.forEach((el) => {
            const center = el.offsetTop + el.offsetHeight / 2;
            if (center > rowCenter + 8) {
                rows.push([]);
                rowCenter = center;
            }
            rows[rows.length - 1].push(el);
        });

        const overflowing = rows.length > COLLAPSED_ROWS;
        toolbar.classList.toggle('has-overflow', overflowing);
        moreBtn.style.display = overflowing ? '' : 'none';
        items.forEach((el) => el.classList.remove('toolbar-overflow-item'));

        if (!overflowing) {
            if (toolbar.classList.contains('expanded')) setExpanded(false);
            toolbar.style.removeProperty('--toolbar-collapsed-height');
            return;
        }

        rows.slice(COLLAPSED_ROWS).forEach((row) => row.forEach((el) => el.classList.add('toolbar-overflow-item')));

        const lastRow = rows[COLLAPSED_ROWS - 1];
        const top = Math.min(...lastRow.map((el) => el.offsetTop));
        const bottom = Math.max(...lastRow.map((el) => el.offsetTop + el.offsetHeight));
        const cs = ctx.win.getComputedStyle(toolbar);
        const collapsedHeight = bottom + parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth);
        toolbar.style.setProperty('--toolbar-collapsed-height', `${Math.ceil(collapsedHeight)}px`);
        moreBtn.style.top = `${Math.round((top + bottom) / 2 - moreBtn.offsetHeight / 2)}px`;
    };
    const RO = (ctx.win as any).ResizeObserver || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (RO) {
        const observer = new RO(updateOverflow);
        observer.observe(toolbar);
        ctx.onDestroy(() => observer.disconnect());
    }
    return toolbar;
};
