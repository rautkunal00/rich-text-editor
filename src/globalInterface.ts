import { Editor } from "@tiptap/core";

export interface TiptapEditorOptions {
    selector?: string;
    editorConfig?: EditorOptions;
}

export interface AiAskPayload {
    selectedText: string;
    instruction: string;
}

export type ImageUploadHandler = (file: File) => Promise<string>;
export type AiAskHandler = (payload: AiAskPayload) => Promise<string>;
export type ContentFormat = 'html' | 'markdown';

export interface EditorOptions {
    disabled?: boolean;
    showMenu?: boolean;
    showToolbar?: boolean;
    height?: string;
    width?: string;
    /** Comma-separated stylesheet URLs loaded into the editor's shadow root (they style only this editor). Only http(s) and relative URLs are loaded. */
    cssFiles?: string;
    resize?: boolean;
    displayWordCount?: boolean;
    /** @deprecated Extraneous footer text is no longer rendered; footer displays clean word & character counts. */
    footerMessage?: string;
    characterLimit?: number | null;
    onImageUpload?: ImageUploadHandler;
    onAiAsk?: AiAskHandler;
    format?: ContentFormat;
    quickActions?: boolean;
}

export interface EditorAPI {
    /**
     * Replaces the document. HTML is sanitized (see docs/SECURITY_AND_SANITIZATION.md); HTML longer than
     * 50,000,000 characters is refused and the document is left unchanged.
     */
    setContent: (content: string, options?: { format?: ContentFormat }) => void;
    /** Current document as sanitized HTML. Sanitize again on the server before storing it. */
    getContent: () => string;
    getMarkdown: () => string;
    getContentAsText: () => string;
    destroy: () => void;
    enable: () => void;
    disable: () => void;

    onUpdate: (fn: (editor: Editor) => void) => void;
    onSelectionUpdate: (fn: (editor: Editor) => void) => void;
    onFocus: (fn: (editor: Editor) => void) => void;
    onBlur: (fn: (editor: Editor) => void) => void;
    onDestroy: (fn: (editor: Editor) => void) => void;
    afterInit: (fn: (editor: Editor) => void) => void;
    onPaste: (fn: (editor: Editor) => void) => void;
    onDrop: (fn: (editor: Editor) => void) => void;
}

declare global {
    interface HTMLElementTagNameMap {
        'wolken-rich-text-editor': HTMLElement;
    }
    namespace JSX {
        interface IntrinsicElements {
            'wolken-rich-text-editor': any;
        }
    }
}
