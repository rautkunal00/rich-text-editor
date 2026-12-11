import type { EditorContext } from "./context";
import { EditorOptions } from "../globalInterface";

export const createFooter = (
    editorElement: HTMLDivElement,
    footerElement: HTMLDivElement,
    config: EditorOptions = {},
    ctx: EditorContext,
): void => {
    const doc = ctx.doc;
    footerElement.classList.add('footer');

    const footerContainer = doc.createElement('div');
    footerContainer.classList.add('footer-container');
    footerElement.appendChild(footerContainer);

    // Record word count and character count in footer (all additional info removed)
    if (config.displayWordCount !== false) {
        const statsSpan = doc.createElement('span');
        statsSpan.id = 'word-count';
        statsSpan.className = 'editor-footer-stats';
        statsSpan.textContent = 'Words: 0 · Characters: 0';
        footerContainer.appendChild(statsSpan);
    }

    if (config.resize) {
        const dragIcon = doc.createElement('span');
        dragIcon.className = 'resize-drag-icon';
        dragIcon.title = 'Resize Editor';
        dragIcon.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 15 6 6m-6-6v4.8m0-4.8h4.8"/><path d="M9 19.8V15m0 0H4.2m4.8 0L3 21"/><path d="M15 4.2V9m0 0h4.8M15 9l6-6"/><path d="M9 4.2V9m0 0H4.2M9 9 3 3"/></svg>`;

        footerElement.appendChild(dragIcon);

        dragIcon.addEventListener('mousedown', (e) => {
            e.preventDefault();

            const startY = e.clientY;
            const startHeight = editorElement.offsetHeight;
            const editorHeight = parseFloat(config.height || '200');
            const minHeight = editorHeight || 100;

            const onMouseMove = (moveEvent: MouseEvent) => {
                const deltaY = moveEvent.clientY - startY;
                const newHeight = Math.max(minHeight, startHeight + deltaY);
                editorElement.style.height = `${newHeight}px`;
            };
            const onMouseUp = () => {
                removeMove();
                removeUp();
            };
            // On the host document, so a release outside the editor still ends the drag.
            const removeMove = ctx.listen(ctx.doc, 'mousemove', onMouseMove);
            const removeUp = ctx.listen(ctx.doc, 'mouseup', onMouseUp);
        });
    }
};
