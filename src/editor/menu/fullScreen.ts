import type { Editor } from "@tiptap/core";
import { getContext } from "../context";
import { TOOLBAR_ICONS } from "../icons";

export const setupFullscreenToggle = (editor: Editor) => {
  const ctx = getContext(editor);
  const { root, container } = ctx;
  const fullscreenBtn = root.getElementById('fullscreen-btn');

  // `container` is this editor's `.editor-container`.
  const isFullscreen = () => container.classList.contains('fullscreen-mode');
  const updateFullscreenUI = (fullscreen: boolean) => {
    container.classList.toggle('fullscreen-mode', fullscreen);

    if (fullscreenBtn) {
      fullscreenBtn.title = fullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen';
      fullscreenBtn.setAttribute('aria-label', fullscreenBtn.title);
      fullscreenBtn.innerHTML = fullscreen
        ? TOOLBAR_ICONS['fullscreen-exit']
        : TOOLBAR_ICONS['fullscreen'];
    }
  };

  // coreInit (src/index.ts) reports every fullscreen state change (native or CSS fallback) here.
  ctx.state.fullscreenUi = updateFullscreenUI;

  // Called synchronously from the click so the browser still sees the user activation that
  // requestFullscreen requires.
  const requestToggle = (forceState: boolean) => ctx.toggleFullscreen(forceState);

  fullscreenBtn?.addEventListener('click', () => {
    requestToggle(!isFullscreen());
  });

  // Escape exits CSS fullscreen (the browser handles Escape for native fullscreen itself)
  ctx.listen(root, 'keydown', (e: Event) => {
    if ((e as KeyboardEvent).key === 'Escape' && isFullscreen()) {
      requestToggle(false);
      updateFullscreenUI(false);
    }
  });
};
