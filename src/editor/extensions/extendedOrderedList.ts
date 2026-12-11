import { OrderedList } from '@tiptap/extension-ordered-list'

export const ExtendedOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      // `start` only (not Tiptap's `type`, which would change stored HTML): a pasted <ol start="5"> keeps its number.
      start: {
        default: 1,
        parseHTML: element => {
          const start = parseInt(element.getAttribute('start') || '', 10)
          return Number.isFinite(start) ? start : 1
        },
        renderHTML: attributes => (attributes.start && attributes.start !== 1 ? { start: attributes.start } : {}),
      },
      listStyleType: {
        default: 'decimal',
        parseHTML: element => element.style.listStyleType || 'decimal',
        renderHTML: attributes => {
          return {
            style: `list-style-type: ${attributes.listStyleType}`,
          }
        },
      },
    }
  },
})
