export const updateButtonState = (button: HTMLElement, isActive: boolean) => {
    if (isActive) {
        button.classList.add('active');
    } else {
        button.classList.remove('active');
    }
};

export const syncToolbarState = (
  editor: any,
  buttons: {
    bold?: HTMLElement | null;
    italic?: HTMLElement | null;
    underline?: HTMLElement | null;
    strike?: HTMLElement | null;
    subscript?: HTMLElement | null;
    superscript?: HTMLElement | null;
    leftAlign?: HTMLElement | null;
    centerAlign?: HTMLElement | null;
    rightAlign?: HTMLElement | null;
    justifyAlign?: HTMLElement | null;
  }
) => {
  if (buttons.bold) {
    updateButtonState(buttons.bold, editor.isActive('bold'));
  }

  if (buttons.italic) {
    updateButtonState(buttons.italic, editor.isActive('italic'));
  }

  if (buttons.underline) {
    updateButtonState(buttons.underline, editor.isActive('underline'));
  }

  if (buttons.strike) {
    updateButtonState(buttons.strike, editor.isActive('strike'));
  }
  if (buttons.subscript) {
    updateButtonState(buttons.subscript, editor.isActive('subscript'));
  }
  if (buttons.superscript) {
    updateButtonState(buttons.superscript, editor.isActive('superscript'));
  }
  if (buttons.leftAlign) {
    updateButtonState(buttons.leftAlign, editor.isActive({ textAlign: 'left' }));
  }
  if (buttons.centerAlign) {
    updateButtonState(buttons.centerAlign, editor.isActive({ textAlign: 'center' }));
  }
  if (buttons.rightAlign) {
    updateButtonState(buttons.rightAlign, editor.isActive({ textAlign: 'right' }));
  }
  if (buttons.justifyAlign) {
    updateButtonState(buttons.justifyAlign, editor.isActive({ textAlign: 'justify' }));
  }
};