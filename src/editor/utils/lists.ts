import type { Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model';

export const LIST_NODE_NAMES = ['bulletList', 'orderedList', 'taskList'];
export const LIST_ITEM_NODE_NAMES = ['listItem', 'taskItem'];

export interface ClosestList {
  node: ProseMirrorNode;
  /** Document position directly before the list node. */
  pos: number;
  depth: number;
}

/** The innermost list node containing `$pos` (nested lists resolve to the inner one), or `null`. */
export function findClosestList($pos: ResolvedPos): ClosestList | null {
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (LIST_NODE_NAMES.includes(node.type.name)) {
      return { node, pos: $pos.before(depth), depth };
    }
  }
  return null;
}
