import { Editor } from '@tiptap/core';
import { getContext } from '../context';
import type { EditorState } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { CellSelection, TableMap } from '@tiptap/pm/tables';
import { buildTableStyle, DEFAULT_TABLE_WIDTH } from '../extensions/tableAttributes';
import { createModal } from '../shared/modal';

const ICONS = {
  addRowBefore: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M3 14h18M3 18h18"/><path d="M12 2v6m-3-3 3-3 3 3"/></svg>`,
  addRowAfter: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M3 10h18M3 14h18"/><path d="M12 18v4m-3-3 3 3 3-3"/></svg>`,
  deleteRow: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 12h18"/><path d="m10 9 4 6m0-6-4 6"/></svg>`,
  addColBefore: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3v18M14 3v18M18 3v18"/><path d="M2 12h6m-3-3-3 3 3 3"/></svg>`,
  addColAfter: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v18M10 3v18M14 3v18"/><path d="M18 12h4m-3-3 3 3-3 3"/></svg>`,
  deleteCol: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/><path d="m9 10 6 4m-6 0 6-4"/></svg>`,
  mergeCells: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v6m0 6v6M3 12h18"/></svg>`,
  splitCell: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18v18H3z"/><path d="M12 3v18"/><path d="M3 12h9m9 0h-9"/></svg>`,
  headerRow: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18v6H3z"/><path d="M3 9v12h18V9"/><path d="M3 15h18"/></svg>`,
  headerCol: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h6v18H3z"/><path d="M9 3h12v18H9"/><path d="M15 3v18"/></svg>`,
  tableProps: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  cellProps: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v16H4z"/><path d="M4 12h16"/><path d="M12 4v16"/><path d="m9 9 6 6"/></svg>`,
  deleteTable: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`,
};

export const setupTableMenu = (editor: Editor, editorElement?: HTMLElement) => {
  const insertTableBtn = getContext(editor).root.getElementById('insert-table-btn');
  insertTableBtn?.addEventListener('click', () => {
    openTableGridPopup(editor, insertTableBtn);
  });

  setupTableFloatingToolbar(editor, editorElement);
};

export function setupTableFloatingToolbar(editor: Editor, editorElement?: HTMLElement) {
  const ctx = getContext(editor);
  const container = editorElement || (ctx.root.querySelector('.tiptap-editor') as HTMLElement) || ctx.container;
  if (!container) return;

  container.style.position = 'relative';

  const toolbar = ctx.doc.createElement('div');
  toolbar.className = 'wolken-floating-table-toolbar';

  const createBtn = (title: string, svg: string, action: () => void, isDanger = false) => {
    const btn = ctx.doc.createElement('button');
    btn.type = 'button';
    btn.className = `table-tool-btn${isDanger ? ' danger' : ''}`;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.innerHTML = svg;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      action();
    });
    return btn;
  };

  const createDivider = () => {
    const div = ctx.doc.createElement('div');
    div.className = 'table-tool-divider';
    return div;
  };

  // Row actions
  toolbar.appendChild(createBtn('Add row above', ICONS.addRowBefore, () => editor.chain().focus().addRowBefore().run()));
  toolbar.appendChild(createBtn('Add row below', ICONS.addRowAfter, () => editor.chain().focus().addRowAfter().run()));
  toolbar.appendChild(createBtn('Delete row', ICONS.deleteRow, () => editor.chain().focus().deleteRow().run(), true));

  toolbar.appendChild(createDivider());

  // Column actions
  toolbar.appendChild(createBtn('Add column before', ICONS.addColBefore, () => editor.chain().focus().addColumnBefore().run()));
  toolbar.appendChild(createBtn('Add column after', ICONS.addColAfter, () => editor.chain().focus().addColumnAfter().run()));
  toolbar.appendChild(createBtn('Delete column', ICONS.deleteCol, () => editor.chain().focus().deleteColumn().run(), true));

  toolbar.appendChild(createDivider());

  // Cell & header operations
  const mergeBtn = createBtn('Merge cells', ICONS.mergeCells, () => editor.chain().focus().mergeCells().run());
  const splitBtn = createBtn('Split cell', ICONS.splitCell, () => editor.chain().focus().splitCell().run());
  toolbar.appendChild(mergeBtn);
  toolbar.appendChild(splitBtn);
  toolbar.appendChild(createBtn('Toggle header row', ICONS.headerRow, () => editor.chain().focus().toggleHeaderRow().run()));
  toolbar.appendChild(createBtn('Toggle header column', ICONS.headerCol, () => editor.chain().focus().toggleHeaderColumn().run()));

  toolbar.appendChild(createDivider());

  // Properties & delete table
  toolbar.appendChild(createBtn('Table properties', ICONS.tableProps, () => openTablePropsDialog(editor)));
  toolbar.appendChild(createBtn('Cell properties', ICONS.cellProps, () => openCellPropsDialog(editor)));
  toolbar.appendChild(createBtn('Delete table', ICONS.deleteTable, () => editor.chain().focus().deleteTable().run(), true));

  container.appendChild(toolbar);

  // The wrapper of the table holding the cursor gets `table-active` (shows its resize handle)
  let activeWrapper: HTMLElement | null = null;
  const setActiveWrapper = (wrapper: HTMLElement | null) => {
    if (activeWrapper === wrapper) return;
    activeWrapper?.classList.remove('table-active');
    activeWrapper = wrapper;
    activeWrapper?.classList.add('table-active');
  };

  const hideToolbar = () => {
    toolbar.style.display = 'none';
    toolbar.classList.remove('visible');
    setActiveWrapper(null);
  };

  const updateToolbarPosition = () => {
    if (!editor || editor.isDestroyed) {
      hideToolbar();
      return;
    }

    if (!editor.isActive('table')) {
      hideToolbar();
      return;
    }

    const { from } = editor.state.selection;
    let domNode: Node | null = null;
    try {
      domNode = editor.view.domAtPos(from).node;
    } catch {
      domNode = null;
    }

    if (!domNode) {
      hideToolbar();
      return;
    }

    const element = domNode instanceof HTMLElement ? domNode : domNode.parentElement;
    const table = element?.closest('table');
    if (!table) {
      hideToolbar();
      return;
    }

    const targetWrapper = (table.closest('.tableWrapper') as HTMLElement) || table;

    // Show toolbar
    toolbar.style.display = 'inline-flex';
    toolbar.classList.add('visible');

    // Update command capability
    const canMerge = editor.can().mergeCells();
    const canSplit = editor.can().splitCell();
    mergeBtn.style.opacity = canMerge ? '1' : '0.4';
    mergeBtn.style.pointerEvents = canMerge ? 'auto' : 'none';
    splitBtn.style.opacity = canSplit ? '1' : '0.4';
    splitBtn.style.pointerEvents = canSplit ? 'auto' : 'none';

    setActiveWrapper(targetWrapper);

    const containerRect = container.getBoundingClientRect();
    const targetRect = table.getBoundingClientRect();
    const toolbarHeight = toolbar.offsetHeight || 32;
    const toolbarWidth = toolbar.offsetWidth || 380;

    // Below the table. When the table's bottom is scrolled out of view, pin the toolbar to the
    // bottom of the visible area (over the table) so it stays reachable.
    let top = targetRect.bottom - containerRect.top + container.scrollTop + 6;
    const visibleBottom = container.scrollTop + container.clientHeight - toolbarHeight - 4;
    const tableTop = targetRect.top - containerRect.top + container.scrollTop;
    if (top > visibleBottom) top = Math.max(tableTop + 4, visibleBottom);

    let left = targetRect.left - containerRect.left + container.scrollLeft;
    const maxLeft = container.clientWidth + container.scrollLeft - toolbarWidth - 8;
    if (left > maxLeft) {
      left = Math.max(8, maxLeft);
    }
    if (left < container.scrollLeft + 8) {
      left = container.scrollLeft + 8;
    }

    toolbar.style.top = `${Math.round(top)}px`;
    toolbar.style.left = `${Math.round(left)}px`;
  };

  editor.on('selectionUpdate', updateToolbarPosition);
  editor.on('update', updateToolbarPosition);
  editor.on('focus', updateToolbarPosition);

  const blurHandler = () => {
    setTimeout(() => {
      if (!editor.isFocused && !toolbar.contains(ctx.root.activeElement)) {
        hideToolbar();
      }
    }, 150);
  };
  editor.on('blur', blurHandler);

  // Clicking any cell opens the toolbar, even when the click doesn't change the selection
  const onCellClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('td, th') && editor.view.dom.contains(target)) {
      requestAnimationFrame(updateToolbarPosition);
    }
  };
  editor.view.dom.addEventListener('mouseup', onCellClick);

  container.addEventListener('scroll', updateToolbarPosition, { passive: true });
  // `resize` on the editor viewport: fired when the editor box changes size, as the frame window's was.
  const removeResize = ctx.listen(ctx.viewportElement, 'resize', updateToolbarPosition, { passive: true });

  editor.on('destroy', () => {
    toolbar.remove();
    editor.view.dom.removeEventListener('mouseup', onCellClick);
    container.removeEventListener('scroll', updateToolbarPosition);
    removeResize();
  });
}

/** Closes this editor's table-size grid, if open (state is per editor: ctx.state.activeTableGrid). */
function closeTableGrid(editor: Editor) {
  getContext(editor).state.activeTableGrid?.close();
}

function openTableGridPopup(editor: Editor, anchor: HTMLElement) {
  const ctx = getContext(editor);
  // Toggle: clicking the button again closes the open grid
  if (ctx.state.activeTableGrid) {
    closeTableGrid(editor);
    return;
  }

  const panel = ctx.doc.createElement('div');
  panel.className = 'wolken-table-grid-dropdown';

  const label = ctx.doc.createElement('div');
  label.style.cssText = 'font-size: 13px; font-weight: 600; color: #2563eb; margin-bottom: 8px; text-align: center;';
  label.textContent = '1 × 1  (rows × columns)';

  const grid = ctx.doc.createElement('div');
  grid.style.cssText = 'display: grid; grid-template-columns: repeat(10, 18px); gap: 3px; justify-content: center;';

  const cells: HTMLDivElement[][] = [];
  const MAX_ROWS = 8;
  const MAX_COLS = 10;

  for (let r = 0; r < MAX_ROWS; r++) {
    cells[r] = [];
    for (let c = 0; c < MAX_COLS; c++) {
      const cell = ctx.doc.createElement('div');
      cell.style.cssText = 'width: 18px; height: 18px; border: 1px solid #cbd5e1; border-radius: 2px; cursor: pointer; background: #f8fafc; transition: all 0.1s ease;';

      cell.addEventListener('mouseenter', () => {
        highlightGrid(r, c);
      });

      cell.addEventListener('click', () => {
        const rows = r + 1;
        const cols = c + 1;
        closeTableGrid(editor);
        editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
      });

      cells[r][c] = cell;
      grid.appendChild(cell);
    }
  }

  function highlightGrid(maxR: number, maxC: number) {
    label.textContent = `${maxR + 1} × ${maxC + 1}  (rows × columns)`;
    for (let r = 0; r < MAX_ROWS; r++) {
      for (let c = 0; c < MAX_COLS; c++) {
        const el = cells[r][c];
        if (r <= maxR && c <= maxC) {
          el.style.backgroundColor = '#dbeafe';
          el.style.borderColor = '#2563eb';
        } else {
          el.style.backgroundColor = '#f8fafc';
          el.style.borderColor = '#cbd5e1';
        }
      }
    }
  }

  highlightGrid(0, 0);

  // Size readout below the grid ("rows × columns")
  label.style.margin = '8px 0 0';
  panel.appendChild(grid);
  panel.appendChild(label);

  // Position directly below the Insert Table button, kept inside the viewport
  panel.style.cssText = "position: fixed; visibility: hidden; z-index: 1000; padding: 10px; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12); box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;";
  ctx.overlayLayer.appendChild(panel);

  const anchorRect = ctx.toLocal(anchor.getBoundingClientRect());
  const panelWidth = panel.offsetWidth;
  const viewportWidth = ctx.viewport().width;
  let left = anchorRect.left;
  if (left + panelWidth > viewportWidth - 8) left = viewportWidth - panelWidth - 8;
  if (left < 8) left = 8;
  panel.style.top = `${anchorRect.bottom + 2}px`;
  panel.style.left = `${left}px`;
  panel.style.visibility = 'visible';

  const onOutsideClick = (event: Event) => {
    const target = event.target as Node;
    if (!panel.contains(target) && !anchor.contains(target)) closeTableGrid(editor);
  };
  const onKeyDown = (event: Event) => {
    if ((event as KeyboardEvent).key === 'Escape') closeTableGrid(editor);
  };

  const close = () => {
    removeOutside();
    removeKey();
    panel.remove();
    if (ctx.state.activeTableGrid?.close === close) ctx.state.activeTableGrid = null;
  };

  const removeOutside = ctx.listen(ctx.root, 'mousedown', onOutsideClick, true);
  const removeKey = ctx.listen(ctx.root, 'keydown', onKeyDown, true);
  ctx.state.activeTableGrid = { panel, close };
}
type CellAttrsPatch = Record<string, unknown>;

/** Table node holding the selection, with its document position. */
function findTable(state: EditorState): { node: ProseMirrorNode; pos: number } | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === 'table') return { node, pos: $from.before(depth) };
  }
  return null;
}

/** Positions of the selected cells: every cell of a CellSelection, or the cell holding the cursor. */
function selectedCellPositions(state: EditorState): number[] {
  const { selection } = state;
  if (selection instanceof CellSelection) {
    const positions: number[] = [];
    selection.forEachCell((_node, pos) => positions.push(pos));
    return positions;
  }
  const { $from } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const role = $from.node(depth).type.spec.tableRole;
    if (role === 'cell' || role === 'header_cell') return [$from.before(depth)];
  }
  return [];
}

function openTablePropsDialog(editor: Editor) {
  const current = editor.getAttributes('table');
  const modal = createModal({ title: 'Table Properties', width: '360px' }, editor);

  const widthInput = modal.addTextInput({ value: current.tableWidth || '', placeholder: `${DEFAULT_TABLE_WIDTH}, 80% or 600px` });
  modal.addField('Table Width:', widthInput);

  const alignSelect = modal.addSelect([
    { label: 'Default', value: '' },
    { label: 'Left', value: 'left' },
    { label: 'Center', value: 'center' },
    { label: 'Right', value: 'right' },
  ], current.alignment || '');
  modal.addField('Alignment:', alignSelect);

  const bgInput = modal.addTextInput({ value: current.backgroundColor || '', placeholder: '#ffffff or lightgray' });
  modal.addField('Background Color:', bgInput);

  const borderInput = modal.addTextInput({ value: current.borderColor || '', placeholder: '#e2e8f0' });
  modal.addField('Border Color:', borderInput);

  const borderWidthInput = modal.addTextInput({ value: current.borderWidth || '', placeholder: '1px' });
  modal.addField('Border Width:', borderWidthInput);

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });

  const applyBtn = modal.createButton('Apply Properties', 'primary', () => {
    const attrs = {
      tableWidth: widthInput.value.trim() || null,
      alignment: alignSelect.value || null,
      backgroundColor: bgInput.value.trim() || null,
      borderColor: borderInput.value.trim() || null,
      borderWidth: borderWidthInput.value.trim() || null,
    };
    const style = buildTableStyle(attrs);
    editor.chain().focus().command(({ tr, state }) => {
      const table = findTable(state);
      if (!table) return false;
      tr.setNodeMarkup(table.pos, undefined, { ...table.node.attrs, ...attrs, style: style || null });
      // The table border also applies to every cell, so the grid lines match (cells can still override it)
      table.node.descendants((child, offset) => {
        const role = child.type.spec.tableRole;
        if (role === 'cell' || role === 'header_cell') {
          tr.setNodeMarkup(table.pos + 1 + offset, undefined, {
            ...child.attrs,
            borderColor: attrs.borderColor,
            borderWidth: attrs.borderWidth,
          });
          return false;
        }
        return true;
      });
      return true;
    }).run();
    (editor.commands as any).closePopup?.();
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(applyBtn);

  (editor.commands as any).showPopup?.({
    html: modal.card,
    center: true,
    closeOnOutsideClick: true,
  });
}

function openCellPropsDialog(editor: Editor) {
  const firstPos = selectedCellPositions(editor.state)[0];
  const firstCell = firstPos !== undefined ? editor.state.doc.nodeAt(firstPos) : null;
  if (!firstCell) return;

  const current = firstCell.attrs;
  const currentWidth = Array.isArray(current.colwidth) && current.colwidth[0] ? `${current.colwidth[0]}px` : current.cellWidth || '';
  const modal = createModal({ title: 'Cell Properties', width: '360px' }, editor);

  const bgInput = modal.addTextInput({ value: current.backgroundColor || '', placeholder: '#ffffff or lightblue' });
  modal.addField('Background Color:', bgInput);

  const alignSelect = modal.addSelect([
    { label: 'Default', value: '' },
    { label: 'Left', value: 'left' },
    { label: 'Center', value: 'center' },
    { label: 'Right', value: 'right' },
  ], current.textAlign || '');
  modal.addField('Horizontal Alignment:', alignSelect);

  const vAlignSelect = modal.addSelect([
    { label: 'Default', value: '' },
    { label: 'Top', value: 'top' },
    { label: 'Middle', value: 'middle' },
    { label: 'Bottom', value: 'bottom' },
  ], current.verticalAlign || '');
  modal.addField('Vertical Alignment:', vAlignSelect);

  const widthInput = modal.addTextInput({ value: currentWidth, placeholder: '120px or 25%' });
  modal.addField('Column Width:', widthInput);

  const borderInput = modal.addTextInput({ value: current.borderColor || '', placeholder: '#e2e8f0' });
  modal.addField('Border Color:', borderInput);

  const borderWidthInput = modal.addTextInput({ value: current.borderWidth || '', placeholder: '1px' });
  modal.addField('Border Width:', borderWidthInput);

  const cancelBtn = modal.createButton('Cancel', 'secondary', () => {
    (editor.commands as any).closePopup?.();
  });

  const applyBtn = modal.createButton('Apply Properties', 'primary', () => {
    const width = widthInput.value.trim();
    const pxMatch = /^(\d+(?:\.\d+)?)\s*(px)?$/i.exec(width);
    const patch: CellAttrsPatch = {
      backgroundColor: bgInput.value.trim() || null,
      textAlign: alignSelect.value || null,
      verticalAlign: vAlignSelect.value || null,
      borderColor: borderInput.value.trim() || null,
      borderWidth: borderWidthInput.value.trim() || null,
      // Pixel widths become column widths (colwidth, used by the table's column layout); others stay inline
      cellWidth: width && !pxMatch ? width : null,
    };

    editor.chain().focus().command(({ tr, state }) => {
      const cells = selectedCellPositions(state);
      const table = findTable(state);
      if (!cells.length || !table) return false;

      cells.forEach((pos) => {
        const cell = tr.doc.nodeAt(pos);
        if (cell) tr.setNodeMarkup(pos, undefined, { ...cell.attrs, ...patch });
      });

      // Column width applies to the whole column(s) of the selected cells
      const map = TableMap.get(table.node);
      const tableStart = table.pos + 1;
      const columns = new Set<number>();
      cells.forEach((pos) => {
        const rect = map.findCell(pos - tableStart);
        for (let col = rect.left; col < rect.right; col++) columns.add(col);
      });
      const px = pxMatch ? Math.round(parseFloat(pxMatch[1])) : null;
      columns.forEach((col) => {
        const done = new Set<number>();
        for (let row = 0; row < map.height; row++) {
          const rel = map.map[row * map.width + col];
          if (done.has(rel)) continue;
          done.add(rel);
          const cell = tr.doc.nodeAt(tableStart + rel);
          if (!cell) continue;
          const colspan = cell.attrs.colspan || 1;
          const colwidth: number[] = Array.isArray(cell.attrs.colwidth) ? [...cell.attrs.colwidth] : new Array(colspan).fill(0);
          colwidth[col - map.colCount(rel)] = px ?? 0;
          const hasAny = colwidth.some((w) => w > 0);
          tr.setNodeMarkup(tableStart + rel, undefined, {
            ...cell.attrs,
            colwidth: hasAny ? colwidth : null,
            ...(px !== null ? { cellWidth: null } : {}),
          });
        }
      });
      return true;
    }).run();
    (editor.commands as any).closePopup?.();
  });

  modal.actions.appendChild(cancelBtn);
  modal.actions.appendChild(applyBtn);

  (editor.commands as any).showPopup?.({
    html: modal.card,
    center: true,
    closeOnOutsideClick: true,
  });
}