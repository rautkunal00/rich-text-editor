import { BulletList } from '@tiptap/extension-bullet-list'

export const ExtendedBulletList = BulletList.extend({
  addAttributes() {
    return {
      listStyleType: {
        // null = no inline style, so nested lists keep the browser's disc → circle → square sequence
        default: null,
        parseHTML: element => element.style.listStyleType || null,
        renderHTML: attributes => {
          if (!attributes.listStyleType) return {}
          return {
            style: `list-style-type: ${attributes.listStyleType}`,
          }
        },
      },
    }
  },
})
