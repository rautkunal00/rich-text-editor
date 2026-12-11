import { Extension } from '@tiptap/core';
import { LIST_ITEM_NODE_NAMES, LIST_NODE_NAMES, findClosestList } from '../utils/lists';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      /** Increase indentation: nests a list item, or adds one indent level to paragraphs/headings. */
      indent: () => ReturnType;
      /** Decrease indentation: lifts a list item, or removes one indent level from paragraphs/headings. */
      outdent: () => ReturnType;
    };
  }
}

export interface IndentOptions {
  /** Node types that carry the `indent` attribute (blocks and lists). */
  types: string[];
  /** Maximum indent level. */
  maxLevel: number;
  /** Left margin added per level, in px. */
  stepPx: number;
}

/**
 * Indentation, stored as an `indent` level attribute rendered as an inline
 * `margin-left` (so it survives `getHTML()`).
 *
 * - Paragraphs / headings / blockquotes: the attribute sits on the block itself.
 * - List items: **indent** nests the item under the previous one (`sinkListItem`).
 *   The first item of a list has nothing to nest under, so in that case the whole
 *   list is shifted instead. **Outdent** lifts the item or unshifts the list.
 */
export const Indent = Extension.create<IndentOptions>({
  name: 'indent',

  addOptions() {
    return {
      types: ['paragraph', 'heading', 'blockquote', ...LIST_NODE_NAMES],
      maxLevel: 8,
      stepPx: 40,
    };
  },

  addGlobalAttributes() {
    const { stepPx } = this.options;
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element: HTMLElement) => {
              const px = parseInt(element.style.marginLeft || '0', 10);
              return px > 0 ? Math.round(px / stepPx) : 0;
            },
            renderHTML: (attributes: Record<string, unknown>) =>
              attributes.indent ? { style: `margin-left: ${(attributes.indent as number) * stepPx}px` } : {},
          },
        },
      },
    ];
  },

  addCommands() {
    const blockTypes = this.options.types.filter((t) => !LIST_NODE_NAMES.includes(t));
    const maxLevel = this.options.maxLevel;

    const change =
      (delta: 1 | -1) =>
      () =>
      ({ editor, state, tr, dispatch, commands }: any) => {
        const listItemType = editor.isActive('taskItem') ? 'taskItem' : editor.isActive('listItem') ? 'listItem' : null;

        if (listItemType) {
          const closest = findClosestList(state.selection.$from);
          const listIndent = (closest?.node.attrs.indent as number) || 0;

          const bumpList = (step: 1 | -1) => {
            if (!closest) return false;
            const next = Math.min(maxLevel, Math.max(0, listIndent + step));
            if (next === listIndent) return false;
            tr.setNodeMarkup(closest.pos, undefined, { ...closest.node.attrs, indent: next });
            if (dispatch) dispatch(tr);
            return true;
          };

          if (delta === 1) {
            return commands.sinkListItem(listItemType) || bumpList(1);
          }
          return listIndent > 0 ? bumpList(-1) : commands.liftListItem(listItemType);
        }

        const { from, to } = state.selection;
        let changed = false;
        state.doc.nodesBetween(from, to, (node: any, pos: number, parent: any) => {
          if (!blockTypes.includes(node.type.name)) return;
          if (parent && LIST_ITEM_NODE_NAMES.includes(parent.type.name)) return;
          const current = (node.attrs.indent as number) || 0;
          const next = Math.min(maxLevel, Math.max(0, current + delta));
          if (next !== current) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
            changed = true;
          }
        });
        if (changed && dispatch) dispatch(tr);
        return changed;
      };

    return { indent: change(1), outdent: change(-1) };
  },
});
