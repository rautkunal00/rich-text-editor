import { Editor } from "@tiptap/core";
import { getContext } from "../context";
import { MAX_HTML_LENGTH, sanitizeHTML } from "../extensions/sanitizer";
import { createModal } from "../shared/modal";
import { ace } from "../vendor";

export const addEditSource = (editor: Editor) => {
  const button = getContext(editor).root.getElementById('source-code-btn');
  if (!button) return;

  button.addEventListener('click', () => {
    openSourceEditorPopup(editor);
  });
};

const openSourceEditorPopup = (editor: Editor) => {
  const ctx = getContext(editor);
  const { doc } = ctx;
  const modal = createModal({ title: 'Edit HTML Source', width: '640px' }, editor);
  // One Ace instance per open dialog (it used to live on the frame window and outlive the dialog).
  ctx.state.aceEditor?.destroy?.();
  ctx.state.aceEditor = null;
  let aceEditor: any = null;

  const editorDiv = doc.createElement('div');
  editorDiv.id = 'source-editor';
  editorDiv.style.cssText = 'height: 320px; width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; box-sizing: border-box;';

  // Fallback textarea in case ace is not loaded
  const fallbackTextarea = doc.createElement('textarea');
  fallbackTextarea.className = 'wolken-modal-textarea';
  fallbackTextarea.style.cssText = 'height: 320px; width: 100%; font-family: monospace; font-size: 13px; display: none;';
  fallbackTextarea.value = editor.getHTML();

  modal.body.appendChild(editorDiv);
  modal.body.appendChild(fallbackTextarea);

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    editor.commands.closePopup();
  });

  const saveBtn = modal.createButton('Save HTML', 'primary', () => {
    let rawHTML = '';
    if (aceEditor?.getValue) {
      rawHTML = aceEditor.getValue();
    } else {
      rawHTML = fallbackTextarea.value;
    }
    // Security: oversized input is refused here so the dialog never replaces the document with an empty result.
    if (rawHTML.length > MAX_HTML_LENGTH) {
      modal.showError('The HTML is too large to apply.');
      return;
    }
    const sanitized = sanitizeHTML(rawHTML);
    editor.commands.setContent(sanitized, { emitUpdate: false });
    editor.commands.closePopup();
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(saveBtn);

  editor.commands.showPopup({
    html: modal.card,
    center: true,
    closeOnOutsideClick: true,
    onMount: () => {
      if (ace && editorDiv) {
        try {
          aceEditor = ace.edit(editorDiv, {
            mode: 'ace/mode/html',
            theme: 'ace/theme/monokai',
            fontSize: '13px',
            wrap: true,
            tabSize: 2,
            enableBasicAutocompletion: true,
            enableLiveAutocompletion: true,
            // Security: Ace's HTML syntax-check worker would be fetched at runtime. Ace is bundled and its
            // dynamic loader is disabled (src/editor/vendor.ts), so the worker is turned off.
            useWorker: false,
          });
          ctx.state.aceEditor = aceEditor;
          // Ace appends its autocomplete popup to `document.body` by default, i.e. the HOST page, outside this
          // editor's shadow root and its Ace CSS (unstyled, shifts the page layout). Give this editor's completer
          // a parent inside the editor (bug noted in IFRAME_REMOVAL_PLAN §1.3).
          const { Autocomplete } = (ace as any).require('ace/autocomplete');
          Autocomplete.for(aceEditor).parentNode = ctx.overlayLayer;
          aceEditor.setValue(editor.getHTML(), 1);
        } catch (e) {
          console.warn('Failed to initialize Ace Editor, falling back to textarea', e);
          editorDiv.style.display = 'none';
          fallbackTextarea.style.display = 'block';
        }
      } else {
        editorDiv.style.display = 'none';
        fallbackTextarea.style.display = 'block';
      }
    },
  });
};
