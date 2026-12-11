import { Extension } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    lineHeight: {
      /** Sets the line height of the selected paragraphs/headings, e.g. `'1.5'`. Invalid values are ignored. */
      setLineHeight: (lineHeight: string) => ReturnType;
      /** Removes the line height from the selected paragraphs/headings (back to the stylesheet's). */
      unsetLineHeight: () => ReturnType;
    };
  }
}

export interface LineHeightOptions {
  /** Block types that carry the `lineHeight` attribute. */
  types: string[];
}

/** TinyMCE's default line height choices. */
export const LINE_HEIGHTS = ['1', '1.1', '1.2', '1.3', '1.4', '1.5', '2'];

// Upper bounds per unit, so pasted content can't blow a paragraph up to page size.
const MAX_BY_UNIT: Record<string, number> = { '': 10, em: 10, rem: 10, px: 500, '%': 1000 };

/**
 * A safe line-height value: a unitless number (as TinyMCE writes it) or a px/em/rem/% length within sane bounds.
 * Returns the normalized value, or `null` for anything else, which keeps arbitrary CSS out of the `style`
 * attribute (only this value is ever written back).
 */
export function normalizeLineHeight(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = String(value).trim().toLowerCase().match(/^(\d*\.?\d+)(px|em|rem|%)?$/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2] ?? '';
  if (!(amount > 0) || amount > MAX_BY_UNIT[unit]) return null;
  return `${Number(amount.toFixed(3))}${unit}`;
}

/**
 * Line height on paragraphs and headings, like TinyMCE's line height menu: stored as a block attribute and
 * written as an inline `line-height` style, so it survives `getHTML()` and displays the same anywhere. A
 * paragraph inside a list item or table cell gets it too. New paragraphs created with Enter inherit it.
 */
export const LineHeight = Extension.create<LineHeightOptions>({
  name: 'lineHeight',

  addOptions() {
    return { types: ['paragraph', 'heading', 'blockquote'] };
  },

  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element: HTMLElement) => normalizeLineHeight(element.style.lineHeight),
            renderHTML: (attributes: Record<string, unknown>) => {
              const lineHeight = normalizeLineHeight(attributes.lineHeight);
              return lineHeight ? { style: `line-height: ${lineHeight}` } : {};
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setLineHeight:
        (lineHeight) =>
        ({ commands }) => {
          const value = normalizeLineHeight(lineHeight);
          if (!value) return false;
          return this.options.types.map((type) => commands.updateAttributes(type, { lineHeight: value })).some(Boolean);
        },
      unsetLineHeight:
        () =>
        ({ commands }) =>
          this.options.types.map((type) => commands.resetAttributes(type, 'lineHeight')).some(Boolean),
    };
  },
});
