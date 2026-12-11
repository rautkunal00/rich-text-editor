import type { Editor } from '@tiptap/core';
import { getContext } from './context';

const TOOLBAR_CONTROLS = '.toolbar button, .toolbar select';

/**
 * Applies read-only (disabled) mode to the editor UI. Tiptap's setEditable() only locks the document;
 * the toolbar and floating UI dispatch commands directly, so they are locked here:
 *
 * - every toolbar button and select gets the `disabled` property (no clicks, no keyboard focus);
 * - the editor container gets `editor-readonly`, which dims the toolbar and hides floating UI
 *   (table toolbar, quick actions, link bubble, open dropdowns, resize handles) in CSS;
 * - an open modal dialog is closed and focus leaves the toolbar.
 *
 * Controls that were already disabled for another reason stay disabled when read-only mode ends.
 * Everything is looked up in this editor only (per-instance context).
 */
export const applyReadOnlyState = (editor: Editor, readOnly: boolean) => {
  const { root, container } = getContext(editor);
  container.classList.toggle('editor-readonly', readOnly);
  const toolbar = root.querySelector('.toolbar');
  if (readOnly) toolbar?.setAttribute('aria-disabled', 'true');
  else toolbar?.removeAttribute('aria-disabled');
  root.querySelectorAll<HTMLButtonElement | HTMLSelectElement>(TOOLBAR_CONTROLS).forEach((control) => {
    if (readOnly) {
      if (!control.disabled) {
        control.disabled = true;
        control.dataset.readonlyDisabled = 'true';
      }
    } else if (control.dataset.readonlyDisabled) {
      control.disabled = false;
      delete control.dataset.readonlyDisabled;
    }
  });
  if (readOnly) {
    (editor.commands as { closePopup?: () => void }).closePopup?.();
    // Node-type check instead of `instanceof HTMLElement`: it works for elements of any realm.
    const active = root.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function' && toolbar?.contains(active)) active.blur();
  }
};
