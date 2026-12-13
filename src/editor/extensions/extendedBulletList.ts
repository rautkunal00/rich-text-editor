import { BulletList } from '@tiptap/extension-bullet-list'
import { normalizeListStyleType } from './alignment/normalizeValues'

export const ExtendedBulletList = BulletList.extend({
  addAttributes() {
    return {
      listStyleType: {
        // null = no inline style, so nested lists keep the browser's disc → circle → square sequence
        default: null,
        parseHTML: element => normalizeListStyleType(element.style.listStyleType, 'bullet'),
        renderHTML: attributes => {
          const value = normalizeListStyleType(attributes.listStyleType, 'bullet')
          if (!value) return {}
          return {
            style: `list-style-type: ${value}`,
          }
        },
      },
    }
  },
})
