import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { rtfToHtml } from './rtf';

/**
 * Pastes `text/rtf` when the clipboard has no `text/html` (WordPad and other RTF-only sources). The RTF is converted to HTML
 * and pasted like any pasted HTML (paste cleanup and sanitizer included). Ctrl/Cmd+Shift+V pastes the plain text instead.
 */
export const PasteRtf = Extension.create({
  name: 'pasteRtf',
  addProseMirrorPlugins() {
    let shiftPaste = false;
    let busy = false;
    return [
      new Plugin({
        key: new PluginKey('pasteRtf'),
        props: {
          handleDOMEvents: {
            keydown: (_view, event) => {
              shiftPaste = event.shiftKey && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'v';
              return false;
            },
          },
          handlePaste: (view, event) => {
            if (busy) return false;
            const wasShift = shiftPaste;
            shiftPaste = false;
            const data = event.clipboardData;
            if (wasShift || !data || data.getData('text/html')) return false;
            const rtf = data.getData('text/rtf');
            if (!rtf) return false;
            let html = '';
            try {
              html = rtfToHtml(rtf);
            } catch (error) {
              console.warn('WolkenRichTextEditor: RTF conversion failed, pasting plain text:', (error as Error)?.message || error);
            }
            if (!html) return false;
            busy = true;
            try {
              return view.pasteHTML(html, event);
            } finally {
              busy = false;
            }
          },
        },
      }),
    ];
  },
});
