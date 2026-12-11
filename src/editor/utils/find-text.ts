import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';

/** A match range in the document. `to` is exclusive, like a ProseMirror position. */
export interface TextMatch {
  from: number;
  to: number;
}

export interface FindOptions {
  /** When false, "Cat" matches "cat". */
  caseSensitive: boolean;
  /** When true, the match must not sit inside a longer word. */
  wholeWord: boolean;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

function isWordChar(ch: string | undefined): boolean {
  return !!ch && WORD_CHAR.test(ch);
}

/** Case-fold without changing length. Falls back to a per-window compare when folding would. */
function fold(value: string): string {
  return value.toLocaleLowerCase('en');
}

function collectMatches(
  flat: string,
  positions: number[],
  query: string,
  options: FindOptions,
  matches: TextMatch[],
): void {
  if (!flat || !query || query.length > flat.length) return;

  const push = (at: number) => {
    if (options.wholeWord && (isWordChar(flat[at - 1]) || isWordChar(flat[at + query.length]))) return;
    const from = positions[at];
    const to = positions[at + query.length - 1] + 1;
    if (from < to) matches.push({ from, to });
  };

  const foldedHaystack = !options.caseSensitive ? fold(flat) : flat;
  const foldedQuery = !options.caseSensitive ? fold(query) : query;
  const foldingKeepsLength = foldedHaystack.length === flat.length && foldedQuery.length === query.length;

  if (options.caseSensitive || foldingKeepsLength) {
    const haystack = options.caseSensitive ? flat : foldedHaystack;
    const needle = options.caseSensitive ? query : foldedQuery;
    let fromIndex = 0;
    while (fromIndex <= haystack.length - needle.length) {
      const at = haystack.indexOf(needle, fromIndex);
      if (at < 0) break;
      push(at);
      fromIndex = at + needle.length;
    }
    return;
  }

  for (let at = 0; at <= flat.length - query.length; ) {
    const slice = flat.slice(at, at + query.length);
    const same = slice.localeCompare(query, 'en', { sensitivity: 'accent' }) === 0;
    if (same) push(at);
    at += same ? query.length : 1;
  }
}

/**
 * Finds non-overlapping text matches. A match can cross inline marks (bold
 * inside a word still matches) but not an inline atom or a block boundary,
 * so an image between two letters breaks the search.
 */
export function findTextMatches(doc: ProseMirrorNode, query: string, options: FindOptions): TextMatch[] {
  const matches: TextMatch[] = [];
  if (!query) return matches;

  doc.descendants((block, blockPos) => {
    if (!block.isTextblock) return true;

    let flat = '';
    let positions: number[] = [];

    const flush = () => {
      if (flat) collectMatches(flat, positions, query, options, matches);
      flat = '';
      positions = [];
    };

    block.descendants((node, pos) => {
      if (node.isText) {
        const text = node.text ?? '';
        const start = blockPos + pos + 1;
        for (let i = 0; i < text.length; i++) {
          flat += text[i];
          positions.push(start + i);
        }
        return false;
      }
      if (node.isLeaf) {
        flush();
        return false;
      }
      return true;
    });

    flush();
    return false;
  });

  return matches;
}

/** Index of the first match that starts at or after `pos`, wrapping to the first. */
export function indexStartingAtOrAfter(matches: TextMatch[], pos: number): number {
  const index = matches.findIndex((match) => match.from >= pos);
  return index === -1 ? 0 : index;
}

/** Index of the match that contains `pos`, or the next one, wrapping to the first. */
export function indexAtOrAfter(matches: TextMatch[], pos: number): number {
  if (!matches.length) return 0;
  const index = matches.findIndex((match) => match.to > pos);
  return index === -1 ? 0 : index;
}

/**
 * Replaces every match with plain text, from the end so earlier positions stay
 * valid. The replacement keeps the marks on the first character of each match.
 * It starts a new undo step, so Undo reverts exactly this replace, even right
 * after typing (the history otherwise merges edits less than 500 ms apart).
 * Returns how many matches were replaced.
 */
export function replaceTextMatches(tr: Transaction, matches: TextMatch[], replacement: string): number {
  closeHistory(tr);
  const text = replacement.split('\u0000').join(''); // NUL characters can't be stored in the document
  let count = 0;
  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i];
    if (match.from >= match.to || match.to > tr.doc.content.size) continue;
    const $from = tr.doc.resolve(match.from);
    const marks = $from.nodeAfter?.isText ? $from.nodeAfter.marks : $from.marks();
    if (text) tr.replaceWith(match.from, match.to, tr.doc.type.schema.text(text, marks));
    else tr.delete(match.from, match.to);
    count++;
  }
  return count;
}
