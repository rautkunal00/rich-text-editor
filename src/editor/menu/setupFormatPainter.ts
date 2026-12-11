import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { showToolbarHint } from '../shared/toolbarHint';

export const setupFormatPainter = (editor: Editor) => {
  const ctx = getContext(editor);
  const painterBtn = ctx.root.getElementById('format-painter-btn');
  // Per-editor painter state (it used to be module-level, so arming the painter in one editor painted the next
  // selection in another editor).
  const painter: NonNullable<typeof ctx.state.formatPainter> = { copiedMarks: [], active: false };
  ctx.state.formatPainter = painter;

  painterBtn?.addEventListener('click', () => {
    const { from, to, empty } = editor.state.selection;

    if (empty || from === to) {
      showToolbarHint(painterBtn, 'Select text to copy formatting from.');
      return;
    }

    // copying the format
    const slice = editor.state.doc.cut(from, to);
    const marksSet = new Set<string>();
    painter.copiedMarks = [];

    slice.content.descendants((node) => {
      node.marks.forEach((mark) => {
        if (!marksSet.has(mark.type.name)) {
          marksSet.add(mark.type.name);
          painter.copiedMarks.push({ type: mark.type.name, attrs: mark.attrs });
        }
      });
      return true;
    });

    if (painter.copiedMarks.length > 0) {
      painter.active = true;
      painterBtn.classList.add('active');
    }
  });

  // Applying the copied format
  const applyFormattingIfNeeded = () => {
    if (!painter.active || painter.copiedMarks.length === 0) return;

    const { from, to, empty } = editor.state.selection;
    if (empty || from === to) return;

    let chain = editor.chain().focus().setTextSelection({ from, to });

    painter.copiedMarks.forEach(({ type, attrs }) => {
      chain = chain.setMark(type, attrs);
    });

    chain.run();

    painter.active = false;
    painter.copiedMarks = [];
    painterBtn?.classList.remove('active');
  };

  // Listening for the user finalizing a selection in THIS editor
  ctx.listen(ctx.root, 'mouseup', applyFormattingIfNeeded);
  ctx.listen(ctx.root, 'keyup', (e) => {
    const key = (e as KeyboardEvent).key;
    if (key === 'Shift' || key.startsWith('Arrow')) {
      applyFormattingIfNeeded();
    }
  });
};
