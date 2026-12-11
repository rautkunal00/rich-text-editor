import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';

/** Transaction meta that exempts a change from the limit (used for content the app loads, not user edits). */
export const SKIP_CHARACTER_LIMIT = 'skipCharacterLimit';

export interface CharacterLimitOptions {
  /**
   * Returns the current limit, or `null` for no limit. Called on every change, so the limit can change at any
   * time.
   */
  getLimit: () => number | null;
}

/**
 * Enforces a character limit, counted the same way as the status bar (`CharacterCount`):
 *
 * - Typing or inserting past the limit is blocked.
 * - A paste is trimmed to the space that's left.
 * - Text already over the limit (loaded that way, or the limit was lowered) is kept, never trimmed. It can be
 *   edited and deleted, but nothing may make it longer.
 * - Content the app loads (`setContent()` on the element, which marks its transaction with
 *   `SKIP_CHARACTER_LIMIT`) is never blocked: the limit applies to what the user types and pastes.
 */
export const CharacterLimit = Extension.create<CharacterLimitOptions>({
  name: 'characterLimit',

  addOptions() {
    return { getLimit: () => null };
  },

  addProseMirrorPlugins() {
    const { getLimit } = this.options;
    const editor = this.editor;
    const count = (node: ProseMirrorNode): number => {
      const storage = editor.storage.characterCount as { characters?: (opts: { node: ProseMirrorNode }) => number } | undefined;
      return storage?.characters ? storage.characters({ node }) : node.textContent.length;
    };

    return [
      new Plugin({
        key: new PluginKey('characterLimit'),
        filterTransaction: (tr, state) => {
          const limit = getLimit();
          if (!tr.docChanged || limit === null || tr.getMeta(SKIP_CHARACTER_LIMIT)) return true;
          const newSize = count(tr.doc);
          if (newSize <= limit) return true;
          const oldSize = count(state.doc);
          if (newSize <= oldSize) return true; // already over the limit, but this change doesn't add anything
          if (!tr.getMeta('paste')) return false;
          // Trim the pasted text so the document ends exactly at the limit (or at its old size, if that was larger).
          const excess = newSize - Math.max(limit, oldSize);
          const head = tr.selection.$head.pos;
          tr.deleteRange(Math.max(0, head - excess), head);
          return count(tr.doc) <= Math.max(limit, oldSize);
        },
      }),
    ];
  },
});
