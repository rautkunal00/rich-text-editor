const TEXT_ALIGN_VALUES = new Set(['left', 'right', 'center', 'justify', 'start', 'end']);
const BULLET_LIST_STYLES = new Set(['disc', 'circle', 'square']);
const ORDERED_LIST_STYLES = new Set(['decimal', 'lower-alpha', 'lower-greek', 'lower-roman', 'upper-alpha', 'upper-roman']);

export function normalizeTextAlign(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return TEXT_ALIGN_VALUES.has(v) ? v : null;
}

export function normalizeListStyleType(value: unknown, kind: 'bullet' | 'ordered'): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (kind === 'bullet') return BULLET_LIST_STYLES.has(v) ? v : null;
  return ORDERED_LIST_STYLES.has(v) ? v : null;
}
