import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findTextMatches, type FindOptions, type TextMatch } from '../utils/find-text';

export interface FindQueryPayload extends FindOptions {
  query: string;
  index: number;
}

export interface FindState extends FindOptions {
  query: string;
  index: number;
  matches: TextMatch[];
  decorations: DecorationSet;
}

const EMPTY: FindState = {
  query: '',
  caseSensitive: false,
  wholeWord: false,
  index: 0,
  matches: [],
  decorations: DecorationSet.empty,
};

export const findPluginKey = new PluginKey<FindState>('findReplace');

type FindMeta = { type: 'clear' } | ({ type: 'query' } & FindQueryPayload);

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    findReplace: {
      setFindQuery: (payload: FindQueryPayload) => ReturnType;
      clearFind: () => ReturnType;
    };
  }
}

export function getFindState(state: EditorState): FindState {
  return findPluginKey.getState(state) ?? EMPTY;
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

function buildDecorations(doc: ProseMirrorNode, matches: TextMatch[], current: number): DecorationSet {
  if (!matches.length) return DecorationSet.empty;
  return DecorationSet.create(
    doc,
    matches.map((match, i) =>
      Decoration.inline(match.from, match.to, {
        class: i === current ? 'find-match find-match-current' : 'find-match',
      }),
    ),
  );
}

export const FindReplace = Extension.create({
  name: 'findReplace',

  addCommands() {
    return {
      setFindQuery:
        (payload) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(findPluginKey, { type: 'query', ...payload } satisfies FindMeta);
          return true;
        },
      clearFind:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(findPluginKey, { type: 'clear' } satisfies FindMeta);
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findPluginKey,
        state: {
          init: () => EMPTY,
          apply(tr, prev) {
            const meta = tr.getMeta(findPluginKey) as FindMeta | undefined;
            if (meta?.type === 'clear') return EMPTY;

            if (!meta && (!tr.docChanged || !prev.query)) return prev;

            const query = meta?.type === 'query' ? meta.query : prev.query;
            const caseSensitive = meta?.type === 'query' ? meta.caseSensitive : prev.caseSensitive;
            const wholeWord = meta?.type === 'query' ? meta.wholeWord : prev.wholeWord;
            const matches = findTextMatches(tr.doc, query, { caseSensitive, wholeWord });

            let index = 0;
            if (matches.length) {
              if (meta?.type === 'query') index = meta.index;
              else if (prev.matches.length) {
                const current = prev.matches[clampIndex(prev.index, prev.matches.length)];
                const mapped = tr.mapping.map(current.from);
                const found = matches.findIndex((match) => match.to > mapped);
                index = found === -1 ? 0 : found;
              }
              index = clampIndex(index, matches.length);
            }

            return { query, caseSensitive, wholeWord, index, matches, decorations: buildDecorations(tr.doc, matches, index) };
          },
        },
        props: {
          decorations: (state) => findPluginKey.getState(state)?.decorations ?? null,
        },
      }),
    ];
  },
});
