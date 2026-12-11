import type { Editor } from '@tiptap/core';

interface CharacterCountStorage {
  characters?: (options?: any) => number;
  words?: (options?: any) => number;
}

/**
 * Reads character/word counts from the `CharacterCount` extension's storage,
 * with resilient fallback to document text length and regex word splitting.
 */
export function getCharacterCountStats(editor: Editor | null | undefined): {
  characters: number;
  words: number;
} {
  const text = editor?.getText() || '';
  const textWords = text.trim() ? text.trim().split(/\s+/).length : 0;

  const storage = (editor?.storage as Record<string, CharacterCountStorage | undefined> | undefined)
    ?.characterCount;

  let characters = text.length;
  let words = textWords;

  if (storage) {
    try {
      if (typeof storage.characters === 'function') {
        const c = storage.characters();
        if (typeof c === 'number' && !isNaN(c)) {
          characters = c;
        }
      }
    } catch {
      characters = text.length;
    }

    try {
      if (typeof storage.words === 'function') {
        const w = storage.words();
        if (typeof w === 'number' && !isNaN(w)) {
          words = w;
        }
      }
    } catch {
      words = textWords;
    }
  }

  return { characters, words };
}

/** A positive whole number, or `null` (no limit) for anything else: unset, `null`, 0, negative, NaN. */
export function normalizeCharacterLimit(value: unknown): number | null {
  const limit = Number(value);
  return value != null && value !== '' && Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : null;
}
