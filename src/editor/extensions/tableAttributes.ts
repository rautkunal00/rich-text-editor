import { Table, TableRow, TableCell, TableHeader, TableView } from '@tiptap/extension-table';
import type { DOMOutputSpec, Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import { sanitizeStyle } from './sanitizer';

/*
 * SECURITY: table, row and cell styles are written straight into the editor DOM (style attribute and
 * style.cssText). Every style string goes through sanitizeStyle (the same CSS allow-list used by sanitizeHTML),
 * so pasted or stored tables cannot load url() resources, use position:fixed overlays or smuggle extra
 * declarations through an attribute value. Do not write table styles without it.
 */

type HtmlTag = [string, Record<string, unknown>, ...unknown[]];

/** Width given to newly inserted tables. */
export const DEFAULT_TABLE_WIDTH = '100%';
const MIN_TABLE_WIDTH_PX = 80;

function mergeStyle(existing: unknown, extra: string): string {
  const existingStyle = typeof existing === 'string' ? existing : '';
  return [existingStyle, extra].filter(Boolean).join('; ');
}

function withExtraStyle(base: unknown, extra: string[]): unknown {
  if (!extra.length || !Array.isArray(base)) return base;
  const tag = base as HtmlTag;
  const attrs = (tag[1] ?? {}) as Record<string, unknown>;
  const style = sanitizeStyle(mergeStyle(attrs.style, extra.join('; ')), false);
  tag[1] = { ...attrs, style: style || null };
  return tag;
}

function styleAttribute(cssProperty: keyof CSSStyleDeclaration) {
  return {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => (element.style as any)[cssProperty] || null,
    renderHTML: () => ({}),
  };
}

/** Reads the alignment that buildTableStyle() writes as margins. */
function parseTableAlignment(el: HTMLElement): string | null {
  const left = el.style.marginLeft;
  const right = el.style.marginRight;
  if (left === 'auto' && right === 'auto') return 'center';
  if (left === 'auto') return 'right';
  if (right === 'auto') return 'left';
  return null;
}

export interface TableStyleAttrs {
  tableWidth?: string | null;
  backgroundColor?: string | null;
  borderColor?: string | null;
  borderWidth?: string | null;
  alignment?: string | null;
}

/** Inline style for the <table> element, built from the table's attributes. */
export function buildTableStyle(attrs: TableStyleAttrs): string {
  const { tableWidth, backgroundColor, borderColor, borderWidth, alignment } = attrs;
  const styles: string[] = [];
  if (tableWidth) styles.push(`width: ${tableWidth}`);
  if (backgroundColor) styles.push(`background-color: ${backgroundColor}`);
  if (borderColor) styles.push(`border-color: ${borderColor}`);
  if (borderWidth) styles.push(`border-width: ${borderWidth}`, 'border-style: solid');
  if (alignment === 'center') styles.push('margin-left: auto', 'margin-right: auto');
  else if (alignment === 'right') styles.push('margin-left: auto', 'margin-right: 0');
  else if (alignment === 'left') styles.push('margin-left: 0', 'margin-right: auto');
  return styles.join('; ');
}

/**
 * Table node view: applies the table's inline style (width, colors, border, alignment) in the editor and adds
 * a corner handle that resizes the table width, like the image resize handles. The width is stored as a
 * percentage of the editor content width, so tables stay responsive.
 */
class TableViewWithStyle extends TableView {
  private readonly editorView?: EditorView;
  private readonly handle: HTMLDivElement;
  private readonly badge: HTMLDivElement;
  private hadStyle = false;
  private resizeObserver?: ResizeObserver;

  constructor(node: ProseMirrorNode, cellMinWidth: number, view?: EditorView) {
    super(node, cellMinWidth);
    this.editorView = view;

    const doc = this.dom.ownerDocument;
    this.dom.classList.add('wolken-table-wrapper');

    this.handle = doc.createElement('div');
    this.handle.className = 'table-resize-handle';
    this.handle.contentEditable = 'false';
    this.handle.title = 'Drag to resize the table';

    this.badge = doc.createElement('div');
    this.badge.className = 'table-resize-badge';
    this.badge.contentEditable = 'false';

    this.dom.appendChild(this.handle);
    this.dom.appendChild(this.badge);
    this.handle.addEventListener('mousedown', this.onResizeStart);

    const RO = doc.defaultView?.ResizeObserver;
    if (RO) {
      this.resizeObserver = new RO(() => this.positionHandle());
      this.resizeObserver.observe(this.table);
    }

    this.reapplyStyle(node);
  }

  override update(node: ProseMirrorNode): boolean {
    const handled = super.update(node);
    if (handled) this.reapplyStyle(node);
    return handled;
  }

  override ignoreMutation(mutation: MutationRecord | { type: 'selection'; target: Node }): boolean {
    const target = mutation.target as Node;
    // Our own DOM (handle, badge, wrapper classes) is not document content
    if (target === this.dom && mutation.type === 'attributes') return true;
    if (this.handle.contains(target) || this.badge.contains(target)) return true;
    return super.ignoreMutation(mutation as MutationRecord);
  }

  stopEvent(event: Event): boolean {
    const target = event.target as Node | null;
    return !!target && (this.handle.contains(target) || this.badge.contains(target));
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.handle.removeEventListener('mousedown', this.onResizeStart);
  }

  private reapplyStyle(node: ProseMirrorNode): void {
    const style = typeof node.attrs.style === 'string' ? sanitizeStyle(node.attrs.style, false) : '';
    if (style) {
      this.table.style.cssText = style;
      this.hadStyle = true;
    } else if (this.hadStyle) {
      // Style was cleared: drop it and let TableView recompute its column-based width
      this.table.style.cssText = '';
      this.hadStyle = false;
      super.update(node);
    }
    this.positionHandle();
  }

  private positionHandle(): void {
    this.handle.style.left = `${this.table.offsetLeft + this.table.offsetWidth - 6}px`;
    this.handle.style.top = `${this.table.offsetTop + this.table.offsetHeight - 6}px`;
  }

  private onResizeStart = (event: MouseEvent): void => {
    if (event.button !== 0 || !this.editorView?.editable) return;
    event.preventDefault();
    event.stopPropagation();

    const doc = this.dom.ownerDocument;
    const startX = event.clientX;
    const startWidth = this.table.offsetWidth;
    const containerWidth = Math.max(1, this.dom.clientWidth);
    // Dragging from the right edge of a centered table grows it on both sides
    const factor = this.node.attrs.alignment === 'center' ? 2 : 1;
    let width = startWidth;

    this.dom.classList.add('is-resizing');
    // The editor's own container (the former frame <body>), never the host page's <body>.
    const cursorTarget = (this.dom.closest('.editor-container') as HTMLElement | null) ?? this.dom;
    cursorTarget.style.cursor = 'nwse-resize';

    const onMove = (e: MouseEvent) => {
      width = Math.min(containerWidth, Math.max(MIN_TABLE_WIDTH_PX, startWidth + (e.clientX - startX) * factor));
      this.table.style.width = `${width}px`;
      this.badge.textContent = `${Math.round((width / containerWidth) * 100)}%`;
      this.badge.style.left = `${this.table.offsetLeft + this.table.offsetWidth - this.badge.offsetWidth - 12}px`;
      this.badge.style.top = `${this.table.offsetTop + this.table.offsetHeight - this.badge.offsetHeight - 12}px`;
      this.positionHandle();
    };

    const onUp = () => {
      doc.removeEventListener('mousemove', onMove);
      doc.removeEventListener('mouseup', onUp);
      cursorTarget.style.cursor = '';
      this.dom.classList.remove('is-resizing');
      if (width !== startWidth) this.commitWidth(`${Math.round((width / containerWidth) * 100)}%`);
    };

    doc.addEventListener('mousemove', onMove);
    doc.addEventListener('mouseup', onUp);
  };

  private commitWidth(tableWidth: string): void {
    const view = this.editorView;
    if (!view) return;
    let pos: number | null = null;
    view.state.doc.descendants((n, p) => {
      if (pos !== null) return false;
      if (n === this.node) {
        pos = p;
        return false;
      }
      return true;
    });
    if (pos === null) return;
    const attrs = { ...this.node.attrs, tableWidth };
    const style = buildTableStyle(attrs);
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...attrs, style: style || null }));
  }
}

export const TableWithAttrs = Table.extend({
  addOptions() {
    // Parent options first, so the custom View and defaults below are not overwritten by the parent's
    return {
      ...(this.parent ? this.parent() : {}),
      HTMLAttributes: {},
      resizable: true,
      handleWidth: 5,
      cellMinWidth: 25,
      lastColumnResizable: true,
      allowTableNodeSelection: false,
      renderWrapper: true,
      View: TableViewWithStyle as any,
    };
  },

  addAttributes() {
    return {
      ...this.parent?.(),
      tableWidth: {
        default: DEFAULT_TABLE_WIDTH as string | null,
        parseHTML: (el: HTMLElement) => el.style.width || null,
        renderHTML: () => ({}),
      },
      backgroundColor: styleAttribute('backgroundColor'),
      borderColor: styleAttribute('borderColor'),
      borderWidth: styleAttribute('borderWidth'),
      alignment: { default: null as string | null, parseHTML: parseTableAlignment, renderHTML: () => ({}) },
      style: {
        default: `width: ${DEFAULT_TABLE_WIDTH}` as string | null,
        parseHTML: (el: HTMLElement) => sanitizeStyle(el.getAttribute('style') || '', false) || null,
        renderHTML: (attrs: Record<string, unknown>) => {
          const style = typeof attrs.style === 'string' ? sanitizeStyle(attrs.style, false) : '';
          return style ? { style } : {};
        },
      },
    };
  },
});

export const TableRowWithAttrs = TableRow.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: styleAttribute('backgroundColor'),
      rowHeight: styleAttribute('height'),
    };
  },
  renderHTML(props) {
    const base = this.parent?.(props);
    const { backgroundColor, rowHeight } = props.node.attrs;
    const extra: string[] = [];
    if (backgroundColor) extra.push(`background-color: ${backgroundColor}`);
    if (rowHeight) extra.push(`height: ${rowHeight}`);
    return withExtraStyle(base, extra) as DOMOutputSpec;
  },
});

function cellExtraAttributes() {
  return {
    backgroundColor: styleAttribute('backgroundColor'),
    textAlign: styleAttribute('textAlign'),
    verticalAlign: styleAttribute('verticalAlign'),
    cellWidth: styleAttribute('width'),
    borderColor: styleAttribute('borderColor'),
    borderWidth: styleAttribute('borderWidth'),
  };
}

function cellExtraStyle(attrs: Record<string, unknown>): string[] {
  const { backgroundColor, textAlign, verticalAlign, cellWidth, borderColor, borderWidth } = attrs;
  const extra: string[] = [];
  if (backgroundColor) extra.push(`background-color: ${backgroundColor}`);
  if (textAlign) extra.push(`text-align: ${textAlign}`);
  if (verticalAlign) extra.push(`vertical-align: ${verticalAlign}`);
  if (cellWidth) extra.push(`width: ${cellWidth}`);
  if (borderColor) extra.push(`border-color: ${borderColor}`);
  if (borderWidth) extra.push(`border-width: ${borderWidth}`, 'border-style: solid');
  return extra;
}

export const TableCellWithAttrs = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellExtraAttributes() };
  },
  renderHTML(props) {
    const base = this.parent?.(props);
    return withExtraStyle(base, cellExtraStyle(props.node.attrs)) as DOMOutputSpec;
  },
});

export const TableHeaderWithAttrs = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellExtraAttributes() };
  },
  renderHTML(props) {
    const base = this.parent?.(props);
    return withExtraStyle(base, cellExtraStyle(props.node.attrs)) as DOMOutputSpec;
  },
});
