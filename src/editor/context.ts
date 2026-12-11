import type { Editor } from '@tiptap/core';
import type { EditorOptions } from '../globalInterface';

/**
 * Per-instance editor context (docs/IFRAME_REMOVAL_PLAN.md §4.1).
 *
 * Replaces the former module-level singletons `iframeWindow` / `iframeDocument` (globalVariables.ts), which held
 * ONE editor document for the whole page: with several editors, every toolbar action, dialog and popup acted on
 * the editor that initialized last. Every module now reaches its own editor's DOM through this object:
 *  - with an Editor:            getContext(editor)
 *  - with a DOM node inside it: contextOf(node)
 *
 * Rules (enforced by review; see DEVELOPMENT_AND_CONTRIBUTING.md):
 *  - no module-level mutable state in src/editor: keep it in `ctx.state`;
 *  - no `document.*` / `window.*` lookups for editor UI: use `ctx.root`, `ctx.doc`, `ctx.win`;
 *  - long-lived listeners and observers go through `ctx.listen` / `ctx.observe`, so `destroy()` frees them.
 *
 * `root` is the editor's open shadow root, `container` its `.editor-container` (the former frame <body>),
 * `viewportElement` the `.wolken-root` wrapper (the former frame viewport), `win`/`doc` the host page's.
 */
export interface InstanceState {
  /** colorPicker.ts: the open colour palette of this editor. */
  activeColorPicker?: HTMLElement | null;
  /** addLink.ts: the floating link bubble and the link it belongs to. */
  linkBubble?: HTMLDivElement | null;
  activeLink?: HTMLAnchorElement | null;
  /** lists.ts: the open list-style dropdown. */
  activeListDropdown?: { kind: 'bullet' | 'ordered'; close: () => void } | null;
  /** setupFormatPainter.ts */
  formatPainter?: { copiedMarks: { type: string; attrs: any }[]; active: boolean };
  /** setupSearchReplace.ts: last search terms (per editor, decision O3). */
  search?: { term: string; replace: string; matchCase: boolean; wholeWord: boolean };
  /** tables.ts: the open table-size grid. */
  activeTableGrid?: { panel: HTMLElement; close: () => void } | null;
  /** selectDropdown.ts: closes the open styled <select> list. */
  closeActiveSelect?: (() => void) | null;
  /** editSource.ts: the Ace instance of the open source dialog. */
  aceEditor?: any;
  /** fullScreen.ts: updates the toolbar button and container classes when the fullscreen state changes. */
  fullscreenUi?: ((fullscreen: boolean) => void) | null;
}

/** Event handler; typed handlers such as `(e: MouseEvent) => void` are accepted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Listener = EventListenerObject | ((event: any) => void);

export interface EditorContext {
  /** The <wolken-rich-text-editor> element (or the container passed to initRichTextEditor's element). */
  host: HTMLElement;
  /** Window that owns the editor DOM. */
  win: Window;
  /** Document used to create editor DOM nodes. */
  doc: Document;
  /** Scope for element lookups (getElementById / querySelector) and editor-wide event listeners. */
  root: Document | ShadowRoot;
  /** The `.editor-container` element. */
  container: HTMLElement;
  /** Where dialogs, dropdowns, bubbles and the preview are appended. */
  overlayLayer: HTMLElement;
  /** Where editor <style>/<link rel=stylesheet> elements go (the shadow root). */
  styleRoot: HTMLElement | ShadowRoot;
  /**
   * The editor's "viewport": the element that is the containing block of the editor's `position: fixed` and
   * `position: absolute` UI (`.wolken-root`, `contain: layout`). It plays the role the iframe's viewport had, and
   * fires a (non-bubbling) `resize` event when the editor box changes size, as the frame window did.
   */
  viewportElement: HTMLElement;
  config: EditorOptions;
  editor: Editor | null;
  state: InstanceState;
  /** Adds an event listener that is removed by destroy(). Returns a function that removes it earlier. */
  listen(target: EventTarget, type: string, listener: Listener, options?: boolean | AddEventListenerOptions): () => void;
  /** Registers any cleanup function to run on destroy(). */
  onDestroy(cleanup: () => void): void;
  /** Size of the editor viewport (replaces the frame's innerWidth/innerHeight). */
  viewport(): { width: number; height: number };
  /**
   * Converts a rectangle from getBoundingClientRect() (page viewport coordinates) into coordinates for
   * `position: fixed/absolute` UI inside the editor (relative to `viewportElement`), which is what frame
   * coordinates were in the iframe build.
   */
  toLocal(rect: DOMRect | DOMRectReadOnly): DOMRect;
  /** Enters (true), leaves (false) or toggles fullscreen. Set by coreInit; must be called inside the user gesture. */
  toggleFullscreen(force?: boolean): void;
  /** Number of listeners/cleanups currently registered (leak checks and tests). */
  readonly registrations: number;
  readonly destroyed: boolean;
  destroy(): void;
}

const byEditor = new WeakMap<Editor, EditorContext>();
const byRoot = new WeakMap<Document | ShadowRoot, EditorContext>();

export type ContextInit = Omit<EditorContext, 'editor' | 'state' | 'listen' | 'onDestroy' | 'registrations' | 'destroyed'
  | 'destroy' | 'viewport' | 'toLocal' | 'toggleFullscreen' | 'viewportElement'> & { viewportElement?: HTMLElement };

export function createContext(init: ContextInit): EditorContext {
  const cleanups = new Set<() => void>();
  let destroyed = false;
  const viewportElement = init.viewportElement ?? init.container;
  const ctx: EditorContext = {
    ...init,
    viewportElement,
    editor: null,
    state: {},
    viewport() {
      return { width: viewportElement.clientWidth, height: viewportElement.clientHeight };
    },
    toLocal(rect) {
      const origin = viewportElement.getBoundingClientRect();
      const left = origin.left + viewportElement.clientLeft;
      const top = origin.top + viewportElement.clientTop;
      return new DOMRect(rect.left - left, rect.top - top, rect.width, rect.height);
    },
    toggleFullscreen() {
      /* replaced by coreInit */
    },
    listen(target, type, listener, options) {
      target.addEventListener(type, listener as EventListenerOrEventListenerObject, options);
      const remove = () => {
        target.removeEventListener(type, listener as EventListenerOrEventListenerObject, options);
        cleanups.delete(remove);
      };
      cleanups.add(remove);
      return remove;
    },
    onDestroy(cleanup) {
      cleanups.add(cleanup);
    },
    get registrations() {
      return cleanups.size;
    },
    get destroyed() {
      return destroyed;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const cleanup of Array.from(cleanups)) {
        try {
          cleanup();
        } catch (error) {
          console.warn('WolkenRichTextEditor: cleanup failed during destroy', error);
        }
      }
      cleanups.clear();
      ctx.state = {};
      if (ctx.editor) byEditor.delete(ctx.editor);
      // A reconnected element reuses its shadow root with a new context; only drop our own mapping.
      if (byRoot.get(ctx.root) === ctx) byRoot.delete(ctx.root);
    },
  };
  byRoot.set(init.root, ctx);
  return ctx;
}

export function bindEditor(ctx: EditorContext, editor: Editor): void {
  ctx.editor = editor;
  byEditor.set(editor, ctx);
}

/** Context of an editor instance. Throws if the editor was not created by coreInit (programming error). */
export function getContext(editor: Editor): EditorContext {
  const ctx = byEditor.get(editor);
  if (!ctx) throw new Error('WolkenRichTextEditor: no editor context for this editor instance');
  return ctx;
}

/** Context of the editor that contains `node` (any node inside the editor document / shadow root). */
export function contextOf(node: Node): EditorContext {
  const root = node.getRootNode() as Document | ShadowRoot;
  const ctx = byRoot.get(root) ?? (node.ownerDocument ? byRoot.get(node.ownerDocument) : undefined);
  if (!ctx) throw new Error('WolkenRichTextEditor: node is not inside an editor');
  return ctx;
}
