import { Extension, CommandProps, Command } from '@tiptap/core'

// Named "paragraphDirection": Tiptap 3 core already has an extension called "textDirection" (editor option
// `textDirection`), and two extensions with the same name trigger Tiptap's duplicate-name warning.
export const TextDirection = Extension.create({
  name: 'paragraphDirection',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          dir: {
            default: null,
            parseHTML: element => element.getAttribute('dir'),
            renderHTML: attributes => {
              if (!attributes.dir) return {}
              return { dir: attributes.dir }
            },
          },
        },
      },
    ]
  },

  addCommands() {
    return {
      setLTR:
        (): Command =>
        ({ commands }: CommandProps) => {
          return commands.updateAttributes('paragraph', { dir: 'ltr' })
        },

      setRTL:
        (): Command =>
        ({ commands }: CommandProps) => {
          return commands.updateAttributes('paragraph', { dir: 'rtl' })
        },
    }
  },
})
