import { Extension, CommandProps, RawCommands } from '@tiptap/core'

/**
 * `setTextColor` / `unsetTextColor` commands, kept for compatibility.
 *
 * This used to be a separate `textColor` mark that parsed every `<span style="color: …">`. TextStyleKit's colour
 * attribute parses the same span, so loading HTML produced two nested spans with the same colour
 * (`<span style="color:x"><span style="color:x">…</span></span>`). The colour now lives only on TextStyleKit's
 * `textStyle` mark (which the toolbar already used through `setColor`), and these commands delegate to it.
 */
const TextColor = Extension.create({
  name: 'textColor',
  addCommands() {
    return {
      setTextColor:
        (color: string) =>
        ({ commands }: CommandProps) =>
          commands.setColor(color),
      unsetTextColor:
        () =>
        ({ commands }: CommandProps) =>
          commands.unsetColor(),
    } as Partial<RawCommands>
  },
})
export default TextColor
