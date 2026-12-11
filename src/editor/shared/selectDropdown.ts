import { contextOf } from '../context';

/**
 * Replaces a toolbar <select>'s native option popup (drawn by the OS and not stylable) with a styled list.
 *
 * The <select> stays the visible trigger and the source of truth: menu modules keep reading and assigning
 * `select.value` and listening for `change`. Picking an item sets `select.value` and dispatches `change`.
 * The list is rebuilt from the live <option>s on every open, so options added at runtime are included.
 */


const CHECK_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

export const enhanceSelect = (select: HTMLSelectElement) => {
  select.setAttribute('aria-haspopup', 'listbox');
  select.setAttribute('aria-expanded', 'false');

  select.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || select.disabled) return;
    // Stops the native popup and keeps the editor's text selection
    event.preventDefault();
    if (select.classList.contains('open')) contextOf(select).state.closeActiveSelect?.();
    else open();
  });

  select.addEventListener('keydown', (event) => {
    if (select.disabled) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'F4'].includes(event.key) && !select.classList.contains('open')) {
      event.preventDefault();
      open();
    }
  });

  function open() {
    // Per-editor: lookups, listeners and the "one open list" state belong to the editor containing this select.
    const ctx = contextOf(select);
    const { doc } = ctx;
    ctx.state.closeActiveSelect?.();

    const menu = doc.createElement('div');
    menu.className = 'toolbar-dropdown-menu';
    menu.setAttribute('role', 'listbox');
    if (select.id) menu.id = `${select.id}-listbox`;

    const items: HTMLDivElement[] = [];
    let activeIndex = Math.max(0, select.selectedIndex);

    Array.from(select.options).forEach((option, index) => {
      const item = doc.createElement('div');
      item.className = 'toolbar-dropdown-item';
      item.setAttribute('role', 'option');
      item.dataset.value = option.value;
      const selected = index === select.selectedIndex;
      if (selected) item.classList.add('selected');
      item.setAttribute('aria-selected', String(selected));
      if (option.title) item.title = option.title;

      const label = doc.createElement('span');
      label.className = 'toolbar-dropdown-label';
      label.textContent = option.textContent || option.value;
      // Keep per-option previews set by the toolbar (font family, size, weight, text transform)
      if (option.style.cssText) label.style.cssText = option.style.cssText;

      const check = doc.createElement('span');
      check.className = 'toolbar-dropdown-check';
      check.innerHTML = selected ? CHECK_ICON : '';

      item.appendChild(label);
      item.appendChild(check);
      item.addEventListener('mousedown', (e) => e.preventDefault());
      item.addEventListener('mouseenter', () => setActive(index, false));
      item.addEventListener('click', () => choose(index));
      menu.appendChild(item);
      items.push(item);
    });

    function setActive(index: number, scroll = true) {
      items[activeIndex]?.classList.remove('active');
      activeIndex = Math.min(items.length - 1, Math.max(0, index));
      const item = items[activeIndex];
      item?.classList.add('active');
      if (scroll) item?.scrollIntoView({ block: 'nearest' });
    }

    function choose(index: number) {
      const option = select.options[index];
      close();
      if (!option || option.value === select.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Position below the select, kept inside the editor viewport
    menu.style.visibility = 'hidden';
    ctx.overlayLayer.appendChild(menu);
    const rect = ctx.toLocal(select.getBoundingClientRect());
    menu.style.minWidth = `${Math.max(rect.width, 140)}px`;
    const { width: viewportWidth, height: viewportHeight } = ctx.viewport();
    let left = rect.left;
    if (left + menu.offsetWidth > viewportWidth - 8) left = viewportWidth - menu.offsetWidth - 8;
    menu.style.left = `${Math.max(8, left)}px`;
    const below = viewportHeight - rect.bottom - 8;
    const above = rect.top - 8;
    if (menu.offsetHeight > below && above > below) {
      menu.style.maxHeight = `${Math.min(300, above)}px`;
      menu.style.top = `${Math.max(8, rect.top - 4 - Math.min(menu.offsetHeight, above))}px`;
    } else {
      menu.style.maxHeight = `${Math.max(120, Math.min(300, below))}px`;
      menu.style.top = `${rect.bottom + 4}px`;
    }
    menu.style.visibility = 'visible';
    setActive(activeIndex);

    select.classList.add('open');
    select.setAttribute('aria-expanded', 'true');
    if (menu.id) select.setAttribute('aria-controls', menu.id);

    const onOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menu.contains(target) && target !== select) close();
    };
    const onKey = (event: KeyboardEvent) => {
      switch (event.key) {
        case 'Escape':
        case 'Tab':
          close();
          return;
        case 'ArrowDown':
          setActive(activeIndex + 1);
          break;
        case 'ArrowUp':
          setActive(activeIndex - 1);
          break;
        case 'Home':
          setActive(0);
          break;
        case 'End':
          setActive(items.length - 1);
          break;
        case 'Enter':
        case ' ':
          choose(activeIndex);
          break;
        default:
          return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    const onScroll = (event: Event) => {
      if (!menu.contains(event.target as Node)) close();
    };

    function close() {
      removers.splice(0).forEach((remove) => remove());
      menu.remove();
      select.classList.remove('open');
      select.setAttribute('aria-expanded', 'false');
      if (ctx.state.closeActiveSelect === close) ctx.state.closeActiveSelect = null;
    }

    const removers = [
      ctx.listen(ctx.root, 'mousedown', onOutside, true),
      ctx.listen(ctx.root, 'keydown', onKey, true),
      ctx.listen(ctx.root, 'scroll', onScroll, true),
      // Editor box size change (the former frame window `resize`).
      ctx.listen(ctx.viewportElement, 'resize', close),
    ];
    ctx.state.closeActiveSelect = close;
  }
};
