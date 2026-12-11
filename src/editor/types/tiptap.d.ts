import '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    // setFontSize / setFontFamily (and unset*) are declared by @tiptap/extension-text-style (TextStyleKit).
    textColor: {
      setTextColor: (color: string) => ReturnType
      unsetTextColor: () => ReturnType
    },
    capitalization: {
      setCapitalization: (type: 'uppercase' | 'lowercase' | 'capitalize') => ReturnType
      unsetCapitalization: () => ReturnType
    },
    popup: {
      showPopup: (config: {
        html: HTMLElement;
        position?: { top: number; left: number };
        width?: string;
        height?: string;
        center?: boolean;
        onMount?: (popup: HTMLElement) => void;
        closeOnOutsideClick?: boolean;
      }) => ReturnType;
      closePopup: () => ReturnType;
    },
    paragraphDirection: {
      setLTR: () => ReturnType;
      setRTL: () => ReturnType;
    },
    pageBreak: {
      insertPageBreak: () => ReturnType;
    },
    visualBlocks: {
      toggleVisualBlocks: () => ReturnType
    },
    visualCharacters: {
      toggleVisualCharacters: () => ReturnType
    },
    insertMedia: {
      insertMedia: (attrs: { src: string; type: 'audio' | 'video' }) => ReturnType
    },
    resizableImage: {
      setImage: (attrs: {
        src: string
        alt?: string
        width?: string
        height?: string
      }) => ReturnType
      updateImage: (attrs: {
        src?: string
        alt?: string
        width?: string
        height?: string
      }) => ReturnType
    }

  }
}
