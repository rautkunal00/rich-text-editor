import type { Editor } from '@tiptap/core';
import { getContext } from '../context';

export interface ModalConfig {
  title: string;
  width?: string;
  onClose?: () => void;
}

export interface ModalInstance {
  card: HTMLDivElement;
  header: HTMLDivElement;
  body: HTMLDivElement;
  actions: HTMLDivElement;
  closeBtn: HTMLButtonElement;
  errorEl: HTMLDivElement;
  showError: (message: string) => void;
  hideError: () => void;
  addField: (label: string, element: HTMLElement, hint?: string) => HTMLDivElement;
  addTextInput: (opts?: { id?: string; placeholder?: string; value?: string; type?: string }) => HTMLInputElement;
  addTextarea: (opts?: { id?: string; placeholder?: string; value?: string; rows?: number }) => HTMLTextAreaElement;
  addSelect: (options: Array<{ label: string; value: string }>, selectedValue?: string) => HTMLSelectElement;
  addCheckbox: (label: string, checked?: boolean, id?: string) => { wrapper: HTMLDivElement; checkbox: HTMLInputElement };
  createButton: (text: string, variant: 'primary' | 'secondary' | 'danger', onClick: (e: MouseEvent) => void) => HTMLButtonElement;
}

/**
 * Creates a unified, beautifully styled modal dialog following the Wolken design system.
 */
export function createModal(config: ModalConfig, editor: Editor): ModalInstance {
  // Elements are created in this editor's document (per-instance context).
  const doc = getContext(editor).doc;
  const card = doc.createElement('div');
  card.className = 'wolken-modal-card';
  if (config.width) {
    card.style.width = config.width;
  }

  // Header
  const header = doc.createElement('div');
  header.className = 'wolken-modal-header';

  const title = doc.createElement('h3');
  title.className = 'wolken-modal-title';
  title.textContent = config.title;

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'wolken-modal-close';
  closeBtn.title = 'Close dialog (Esc)';
  closeBtn.setAttribute('aria-label', 'Close dialog');
  closeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`;

  closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (config.onClose) config.onClose();
    editor.commands.closePopup();
  });

  header.appendChild(title);
  header.appendChild(closeBtn);

  // Body
  const body = doc.createElement('div');
  body.className = 'wolken-modal-body';

  // Error container
  const errorEl = doc.createElement('div');
  errorEl.className = 'wolken-modal-error';
  body.appendChild(errorEl);

  const showError = (message: string) => {
    errorEl.textContent = message;
    errorEl.classList.add('visible');
    errorEl.style.display = 'block';
  };

  const hideError = () => {
    errorEl.textContent = '';
    errorEl.classList.remove('visible');
    errorEl.style.display = 'none';
  };

  // Actions footer
  const actions = doc.createElement('div');
  actions.className = 'wolken-modal-actions';

  card.appendChild(header);
  card.appendChild(body);
  card.appendChild(actions);

  const addField = (labelText: string, element: HTMLElement, hintText?: string): HTMLDivElement => {
    const field = doc.createElement('div');
    field.className = 'wolken-modal-field';

    const label = doc.createElement('label');
    label.className = 'wolken-modal-label';
    label.textContent = labelText;

    field.appendChild(label);
    field.appendChild(element);

    if (hintText) {
      const hint = doc.createElement('div');
      hint.className = 'wolken-modal-hint';
      hint.textContent = hintText;
      field.appendChild(hint);
    }

    body.appendChild(field);
    return field;
  };

  const addTextInput = (opts?: { id?: string; placeholder?: string; value?: string; type?: string }): HTMLInputElement => {
    const input = doc.createElement('input');
    input.type = opts?.type || 'text';
    input.className = 'wolken-modal-input';
    if (opts?.id) input.id = opts.id;
    if (opts?.placeholder) input.placeholder = opts.placeholder;
    if (opts?.value !== undefined) input.value = opts.value;
    return input;
  };

  const addTextarea = (opts?: { id?: string; placeholder?: string; value?: string; rows?: number }): HTMLTextAreaElement => {
    const textarea = doc.createElement('textarea');
    textarea.className = 'wolken-modal-textarea';
    textarea.rows = opts?.rows || 3;
    if (opts?.id) textarea.id = opts.id;
    if (opts?.placeholder) textarea.placeholder = opts.placeholder;
    if (opts?.value !== undefined) textarea.value = opts.value;
    return textarea;
  };

  const addSelect = (options: Array<{ label: string; value: string }>, selectedValue = ''): HTMLSelectElement => {
    const select = doc.createElement('select');
    select.className = 'wolken-modal-select';

    options.forEach((opt) => {
      const option = doc.createElement('option');
      option.value = opt.value;
      option.textContent = opt.label;
      if (opt.value === selectedValue) {
        option.selected = true;
      }
      select.appendChild(option);
    });

    return select;
  };

  const addCheckbox = (labelTxt: string, checked = false, id?: string): { wrapper: HTMLDivElement; checkbox: HTMLInputElement } => {
    const wrapper = doc.createElement('div');
    wrapper.style.cssText = 'display: flex; align-items: center; gap: 8px; margin: 4px 0; cursor: pointer; user-select: none;';

    const checkbox = doc.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = checked;
    if (id) checkbox.id = id;
    checkbox.style.cursor = 'pointer';

    const label = doc.createElement('label');
    label.textContent = labelTxt;
    label.style.cssText = 'font-size: 12px; color: #334155; cursor: pointer;';
    if (id) label.htmlFor = id;

    wrapper.appendChild(checkbox);
    wrapper.appendChild(label);
    body.appendChild(wrapper);

    return { wrapper, checkbox };
  };

  const createButton = (
    text: string,
    variant: 'primary' | 'secondary' | 'danger',
    onClick: (e: MouseEvent) => void,
  ): HTMLButtonElement => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = `wolken-btn-${variant}`;
    btn.textContent = text;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      onClick(e);
    });
    return btn;
  };

  return {
    card,
    header,
    body,
    actions,
    closeBtn,
    errorEl,
    showError,
    hideError,
    addField,
    addTextInput,
    addTextarea,
    addSelect,
    addCheckbox,
    createButton,
  };
}
