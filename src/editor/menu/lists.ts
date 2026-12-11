import { Editor } from '@tiptap/core';
import { getContext } from '../context';

type ListKind = 'bullet' | 'ordered';

interface ListStyleOption {
    /** Value stored in the list's `listStyleType` attribute (`null` = browser default nesting) */
    value: string | null;
    label: string;
    /** Three row markers drawn in the preview tile */
    markers: string[];
}

// Bullet markers are drawn with CSS shapes; these tokens select the shape class
const BULLET_OPTIONS: ListStyleOption[] = [
    { value: null, label: 'Default', markers: ['disc', 'circle', 'square'] },
    { value: 'disc', label: 'Disc', markers: ['disc', 'disc', 'disc'] },
    { value: 'circle', label: 'Circle', markers: ['circle', 'circle', 'circle'] },
    { value: 'square', label: 'Square', markers: ['square', 'square', 'square'] },
];

const ORDERED_OPTIONS: ListStyleOption[] = [
    { value: 'decimal', label: 'Decimal', markers: ['1.', '2.', '3.'] },
    { value: 'lower-alpha', label: 'Lower Alpha', markers: ['a.', 'b.', 'c.'] },
    { value: 'lower-greek', label: 'Lower Greek', markers: ['α.', 'β.', 'γ.'] },
    { value: 'lower-roman', label: 'Lower Roman', markers: ['i.', 'ii.', 'iii.'] },
    { value: 'upper-alpha', label: 'Upper Alpha', markers: ['A.', 'B.', 'C.'] },
    { value: 'upper-roman', label: 'Upper Roman', markers: ['I.', 'II.', 'III.'] },
];

const NODE_TYPE: Record<ListKind, 'bulletList' | 'orderedList'> = {
    bullet: 'bulletList',
    ordered: 'orderedList',
};


export const setupLists = (editor: Editor) => {
    const ctx = getContext(editor);
    (['bullet', 'ordered'] as ListKind[]).forEach((kind) => {
        const id = kind === 'bullet' ? 'bullet-list' : 'ordered-list';
        const mainBtn = ctx.root.getElementById(`${id}-btn`);
        const arrowBtn = ctx.root.getElementById(`${id}-arrow-btn`);

        mainBtn?.addEventListener('click', () => {
            if (kind === 'bullet') editor.chain().focus().toggleBulletList().run();
            else editor.chain().focus().toggleOrderedList().run();
        });

        arrowBtn?.addEventListener('click', () => {
            const wasOpen = ctx.state.activeListDropdown?.kind === kind;
            ctx.state.activeListDropdown?.close();
            if (!wasOpen) openListStyleDropdown(editor, kind, arrowBtn.closest('.toolbar-split') as HTMLElement || arrowBtn, arrowBtn);
        });
    });

    const syncLists = () => {
        (['bullet', 'ordered'] as ListKind[]).forEach((kind) => {
            const id = kind === 'bullet' ? 'bullet-list' : 'ordered-list';
            ctx.root.getElementById(`${id}-btn`)?.classList.toggle('active', editor.isActive(NODE_TYPE[kind]));
        });
    };
    editor.on('selectionUpdate', syncLists);
    editor.on('transaction', syncLists);
    editor.on('create', syncLists);
    editor.on('focus', syncLists);
};

/** Returns the style of the list at the cursor, or `undefined` when the cursor is not in that list type */
const getCurrentStyle = (editor: Editor, kind: ListKind): string | null | undefined => {
    const nodeType = NODE_TYPE[kind];
    if (!editor.isActive(nodeType)) return undefined;
    const value = editor.getAttributes(nodeType).listStyleType;
    if (!value) return kind === 'ordered' ? 'decimal' : null;
    return value;
};

const createTile = (doc: Document, kind: ListKind, option: ListStyleOption, selected: boolean): HTMLButtonElement => {
    const tile = doc.createElement('button');
    tile.type = 'button';
    tile.className = `list-style-tile${selected ? ' selected' : ''}`;
    tile.title = option.label;
    tile.setAttribute('aria-label', option.label);
    tile.setAttribute('aria-pressed', String(selected));

    option.markers.forEach((marker, index) => {
        const row = doc.createElement('span');
        row.className = 'list-style-row';
        // The default bullet tile indents each level, mirroring nested list rendering
        if (kind === 'bullet' && option.value === null) row.style.paddingLeft = `${index * 3}px`;

        const mark = doc.createElement('span');
        if (kind === 'bullet') {
            mark.className = `list-style-bullet ${marker}`;
        } else {
            mark.className = 'list-style-marker';
            mark.textContent = marker;
        }

        const bar = doc.createElement('span');
        bar.className = 'list-style-bar';

        row.appendChild(mark);
        row.appendChild(bar);
        tile.appendChild(row);
    });
    return tile;
};

function openListStyleDropdown(editor: Editor, kind: ListKind, anchor: HTMLElement, arrowBtn: HTMLElement) {
    const options = kind === 'bullet' ? BULLET_OPTIONS : ORDERED_OPTIONS;
    const current = getCurrentStyle(editor, kind);

    const ctx = getContext(editor);
    const panel = ctx.doc.createElement('div');
    panel.className = `wolken-list-style-dropdown ${kind}`;
    panel.setAttribute('role', 'menu');

    options.forEach((option) => {
        const tile = createTile(ctx.doc, kind, option, current !== undefined && current === option.value);
        tile.addEventListener('mousedown', (e) => e.preventDefault());
        tile.addEventListener('click', () => {
            close();
            applyListStyle(editor, kind, option.value);
        });
        panel.appendChild(tile);
    });

    panel.style.visibility = 'hidden';
    ctx.overlayLayer.appendChild(panel);

    const anchorRect = ctx.toLocal(anchor.getBoundingClientRect());
    const viewportWidth = ctx.viewport().width;
    let left = anchorRect.left;
    if (left + panel.offsetWidth > viewportWidth - 8) left = viewportWidth - panel.offsetWidth - 8;
    if (left < 8) left = 8;
    panel.style.top = `${anchorRect.bottom + 2}px`;
    panel.style.left = `${left}px`;
    panel.style.visibility = 'visible';
    arrowBtn.setAttribute('aria-expanded', 'true');
    arrowBtn.classList.add('open');

    const onOutsideClick = (event: Event) => {
        const target = event.target as Node;
        if (!panel.contains(target) && !arrowBtn.contains(target)) close();
    };
    const onKeyDown = (event: Event) => {
        if ((event as KeyboardEvent).key === 'Escape') close();
    };

    function close() {
        removeOutside();
        removeKey();
        panel.remove();
        arrowBtn.setAttribute('aria-expanded', 'false');
        arrowBtn.classList.remove('open');
        if (ctx.state.activeListDropdown?.close === close) ctx.state.activeListDropdown = null;
    }

    const removeOutside = ctx.listen(ctx.root, 'mousedown', onOutsideClick, true);
    const removeKey = ctx.listen(ctx.root, 'keydown', onKeyDown, true);
    ctx.state.activeListDropdown = { kind, close };
}

const applyListStyle = (editor: Editor, kind: ListKind, style: string | null) => {
    const nodeType = NODE_TYPE[kind];
    if (!editor.isActive(nodeType)) {
        editor.chain().focus().toggleList(nodeType, 'listItem').updateAttributes(nodeType, { listStyleType: style }).run();
    } else {
        editor.chain().focus().updateAttributes(nodeType, { listStyleType: style }).run();
    }
};
