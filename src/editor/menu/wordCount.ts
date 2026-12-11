import { Editor } from "@tiptap/core";
import { getContext } from '../context';
import { getCharacterCountStats, normalizeCharacterLimit } from "../utils/characterCount";
import { EditorOptions } from "../../globalInterface";

const WORD_COUNT_BOUND = new WeakSet<Editor>();

export const setupWordCount = (editor: Editor, config: EditorOptions = {}) => {
  const { root } = getContext(editor);
  const limit = normalizeCharacterLimit(config.characterLimit);

  const updateCount = () => {
    const countDisplay = root.getElementById('word-count');
    if (!countDisplay) return;

    const { words, characters } = getCharacterCountStats(editor);
    if (limit !== null) {
      countDisplay.textContent = `Words: ${words} · Characters: ${characters} / ${limit}`;
    } else {
      countDisplay.textContent = `Words: ${words} · Characters: ${characters}`;
    }
  };

  // Run immediate update
  updateCount();

  // Guard against duplicate listener binding
  if (WORD_COUNT_BOUND.has(editor)) {
    return;
  }
  WORD_COUNT_BOUND.add(editor);

  editor.on('update', updateCount);
  editor.on('selectionUpdate', updateCount);
  editor.on('transaction', updateCount);
  editor.on('create', updateCount);
  editor.on('focus', updateCount);
};
