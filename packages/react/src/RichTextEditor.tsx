'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import type {
  AiAskHandler,
  ContentFormat,
  EditorOptions,
  ImageUploadHandler,
  RichTextEditor as RichTextEditorElement,
} from '@rautkunal00/rich-text-editor';

export interface RichTextEditorProps {
  /** Controlled content, in `format`. When it changes, the editor content is replaced. */
  value?: string;
  /** Initial content (in `format`) for uncontrolled use. Ignored when `value` is set. */
  defaultValue?: string;
  /** Format of `value`, `defaultValue` and `onChange`. Default `'html'`. */
  format?: ContentFormat;
  /** Editing area height, e.g. `'300px'`. Read on mount. */
  height?: string;
  /** Editor width, e.g. `'100%'`. Read on mount. */
  width?: string;
  /** Read-only mode. Can change at any time. */
  disabled?: boolean;
  /** Read on mount. Default `true`. */
  showToolbar?: boolean;
  /** Read on mount. */
  showMenu?: boolean;
  /** Footer resize handle. Read on mount. */
  resize?: boolean;
  /** Footer word/character counter. Read on mount. */
  displayWordCount?: boolean;
  /** Comma-separated stylesheet URLs loaded into the editor's shadow root. Read on mount. */
  cssFiles?: string;
  /** Maximum characters, `null` for no limit. Read on mount. */
  characterLimit?: number | null;
  /** Floating quick-actions bar on text selection. Read on mount. */
  quickActions?: boolean;
  /** Uploads a picked image and resolves to its URL. Can change at any time. */
  onImageUpload?: ImageUploadHandler;
  /** Enables "Ask AI"; resolves to the generated text. Can change at any time. */
  onAiAsk?: AiAskHandler;
  /** Fires on every content change with the content in `format`. */
  onChange?: (value: string) => void;
  /** Fires once the editor has finished loading. */
  onReady?: (editor: RichTextEditorHandle) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  className?: string;
  style?: CSSProperties;
}

/** Imperative API exposed through `ref`. Methods resolve once the editor is ready. */
export interface RichTextEditorHandle {
  /** Content in `format`. */
  getValue: () => Promise<string>;
  getHTML: () => Promise<string>;
  getMarkdown: () => Promise<string>;
  getText: () => Promise<string>;
  setContent: (content: string, options?: { format?: ContentFormat }) => Promise<void>;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  /** The underlying `<rich-text-editor>` element, once mounted. */
  readonly element: RichTextEditorElement | null;
}

const TAG = 'rich-text-editor';

/**
 * `<RichTextEditor>`: React wrapper around the `<rich-text-editor>` custom element.
 * The core package is imported on mount, so the component is safe to render on the server (Next.js).
 */
export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(function RichTextEditor(props, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const elementRef = useRef<RichTextEditorElement | null>(null);
  const readyRef = useRef(false);
  /** Last content seen or written, in `format`; stops a written value from echoing back through `onChange`. */
  const lastValueRef = useRef<string | undefined>(undefined);
  // Callbacks read the latest props without re-creating the editor
  const propsRef = useRef(props);
  propsRef.current = props;

  const format = (): ContentFormat => propsRef.current.format ?? 'html';
  const read = async (el: RichTextEditorElement) => (format() === 'markdown' ? el.getMarkdown() : el.getContent());

  const handle = useRef<RichTextEditorHandle>({
    getValue: async () => (elementRef.current ? read(elementRef.current) : ''),
    getHTML: async () => elementRef.current?.getContent() ?? '',
    getMarkdown: async () => elementRef.current?.getMarkdown() ?? '',
    getText: async () => elementRef.current?.getContentAsText() ?? '',
    setContent: async (content, options) => elementRef.current?.setContent(content, { format: options?.format ?? format() }),
    enable: async () => elementRef.current?.enable(),
    disable: async () => elementRef.current?.disable(),
    get element() {
      return elementRef.current;
    },
  }).current;

  useImperativeHandle(ref, () => handle, [handle]);

  // Create the editor once per mount
  useEffect(() => {
    let cancelled = false;
    let el: RichTextEditorElement | null = null;

    import('@rautkunal00/rich-text-editor').then(() => {
      if (cancelled || !hostRef.current) return;
      const p = propsRef.current;
      el = document.createElement(TAG) as RichTextEditorElement;
      const config: EditorOptions = {
        showToolbar: p.showToolbar ?? true,
        disabled: p.disabled ?? false,
        format: p.format ?? 'html',
      };
      if (p.height !== undefined) config.height = p.height;
      if (p.width !== undefined) config.width = p.width;
      if (p.showMenu !== undefined) config.showMenu = p.showMenu;
      if (p.resize !== undefined) config.resize = p.resize;
      if (p.displayWordCount !== undefined) config.displayWordCount = p.displayWordCount;
      if (p.cssFiles !== undefined) config.cssFiles = p.cssFiles;
      if (p.characterLimit !== undefined) config.characterLimit = p.characterLimit;
      if (p.quickActions !== undefined) config.quickActions = p.quickActions;
      if (p.onImageUpload) config.onImageUpload = p.onImageUpload;
      if (p.onAiAsk) config.onAiAsk = p.onAiAsk;
      el.editorConfig = config;

      const element = el;
      element.addEventListener('ready', async () => {
        if (cancelled) return;
        const initial = propsRef.current.value ?? propsRef.current.defaultValue;
        if (initial) await element.setContent(initial, { format: format() });
        lastValueRef.current = await read(element);

        element.onUpdate(async () => {
          const next = await read(element);
          if (next === lastValueRef.current) return;
          lastValueRef.current = next;
          propsRef.current.onChange?.(next);
        });
        element.onFocus(() => propsRef.current.onFocus?.());
        element.onBlur(() => propsRef.current.onBlur?.());

        readyRef.current = true;
        propsRef.current.onReady?.(handle);
      }, { once: true });

      hostRef.current.appendChild(element);
      elementRef.current = element;
    });

    return () => {
      cancelled = true;
      readyRef.current = false;
      elementRef.current = null;
      el?.remove(); // disconnectedCallback destroys the Tiptap instance
    };
  }, [handle]);

  // Format switch: the document is unchanged, so re-read it in the new format and report it through onChange
  const formatRef = useRef(props.format ?? 'html');
  useEffect(() => {
    const next = props.format ?? 'html';
    if (next === formatRef.current) return;
    formatRef.current = next;
    const el = elementRef.current;
    if (!el || !readyRef.current) return;
    read(el).then((value) => {
      lastValueRef.current = value;
      propsRef.current.onChange?.(value);
    });
  }, [props.format]);

  // Controlled value. Compares with the editor's current content, so echoes of onChange don't replace it.
  useEffect(() => {
    const el = elementRef.current;
    const value = props.value;
    if (!el || !readyRef.current || value === undefined) return;
    let stale = false;
    read(el).then((current) => {
      if (stale) return;
      lastValueRef.current = current;
      if (value === current) return;
      lastValueRef.current = value;
      el.setContent(value, { format: format() });
    });
    return () => {
      stale = true;
    };
  }, [props.value]);

  useEffect(() => {
    const el = elementRef.current;
    if (!el || !readyRef.current) return;
    if (props.disabled) el.disable();
    else el.enable();
  }, [props.disabled]);

  // Handler setters on the element are read when the toolbar action runs, so they stay live
  useEffect(() => {
    if (elementRef.current) elementRef.current.onImageUpload = props.onImageUpload;
  }, [props.onImageUpload]);

  useEffect(() => {
    if (elementRef.current) elementRef.current.onAiAsk = props.onAiAsk;
  }, [props.onAiAsk]);

  return <div ref={hostRef} className={props.className} style={props.style} />;
});
