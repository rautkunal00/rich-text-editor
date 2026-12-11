import { contextOf } from '../context';

const HINT_DURATION_MS = 2500;
const activeHints = new WeakMap<HTMLElement, { el: HTMLElement; timer: number }>();

/**
 * Shows a short, non-blocking hint below a toolbar button (replaces `window.alert`, which froze the page).
 * The hint is announced to screen readers (`role="status"`, `aria-live="polite"`), never takes focus, ignores
 * pointer events and disappears after 2.5 s. Showing a new hint for the same button replaces the previous one.
 * The hint belongs to the editor that contains `button` (per-instance context).
 */
export function showToolbarHint(button: HTMLElement, message: string): HTMLElement {
  const ctx = contextOf(button);
  const { doc, win } = ctx;
  const previous = activeHints.get(button);
  if (previous) {
    previous.el.remove();
    win.clearTimeout(previous.timer);
  }

  const hint = doc.createElement('div');
  hint.className = 'wolken-toolbar-hint';
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-live', 'polite');
  hint.textContent = message;
  ctx.overlayLayer.appendChild(hint);

  // Below the button, kept inside the editor viewport.
  const rect = ctx.toLocal(button.getBoundingClientRect());
  const viewportWidth = ctx.viewport().width;
  const left = Math.min(Math.max(8, rect.left + rect.width / 2 - hint.offsetWidth / 2), viewportWidth - hint.offsetWidth - 8);
  hint.style.left = `${Math.round(left)}px`;
  hint.style.top = `${Math.round(rect.bottom + 6)}px`;

  const timer = win.setTimeout(() => {
    hint.remove();
    if (activeHints.get(button)?.el === hint) activeHints.delete(button);
  }, HINT_DURATION_MS);
  activeHints.set(button, { el: hint, timer });
  ctx.onDestroy(() => win.clearTimeout(timer));
  return hint;
}
