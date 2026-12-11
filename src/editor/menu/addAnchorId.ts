import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import { createModal } from '../shared/modal';

export const setupAddAnchorDialog = (editor: Editor) => {
  const { root } = getContext(editor);
  function isValidAnchorId(anchorId: string): boolean {
    return /^[A-Za-z][A-Za-z0-9-_:.]*$/.test(anchorId);
  }

  function insertAnchor(anchorId: string) {
    editor.chain().focus().setMark('anchorMark', { id: anchorId }).run();
    const { to } = editor.state.selection;
    editor.chain().setTextSelection(to).unsetMark('anchorMark').run();
  }

  function createAnchorPopup(): HTMLDivElement {
    const modal = createModal({ title: 'Add Anchor Bookmark', width: '340px' }, editor);

    const input = modal.addTextInput({
      id: 'anchor-id-input',
      placeholder: 'e.g. section-overview',
    });
    modal.addField('Anchor ID:', input, 'Must start with a letter and contain only letters, numbers, hyphens, or underscores.');

    const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
      editor.commands.closePopup();
    });

    const addAction = () => {
      const anchorId = input.value.trim();
      if (!isValidAnchorId(anchorId)) {
        modal.showError('Invalid ID. Must start with a letter and contain only letters, digits, -, _, :, or .');
        return;
      }

      if (editor.state.selection.empty) {
        modal.showError('Please select some text before adding an anchor.');
        return;
      }

      modal.hideError();
      insertAnchor(anchorId);
      editor.commands.closePopup();
    };

    const addBtn = modal.createButton('Add Anchor', 'primary', addAction);

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addAction();
      }
    });

    modal.actions.appendChild(cancelBtn);
    modal.actions.appendChild(addBtn);

    return modal.card;
  }

  const addAnchorBtn = root.getElementById('add-anchor-btn');
  addAnchorBtn?.addEventListener('click', () => {
    if (editor.state.selection.empty) {
      alert('Please select some text before adding an anchor bookmark.');
      return;
    }

    const popupContent = createAnchorPopup();
    editor.commands.showPopup({
      html: popupContent,
      center: true,
      closeOnOutsideClick: true,
    });
  });
};
