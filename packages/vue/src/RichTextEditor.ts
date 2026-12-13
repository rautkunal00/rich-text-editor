import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import type {
  AiAskHandler,
  ContentFormat,
  EditorOptions,
  ImageUploadHandler,
  RichTextEditor as RichTextEditorElement,
} from '@rautkunal00/rich-text-editor';

/** API exposed through a template ref. Methods resolve once the editor is ready. */
export interface RichTextEditorExposed {
  /** Content in `format`. */
  getValue: () => Promise<string>;
  getHTML: () => Promise<string>;
  getMarkdown: () => Promise<string>;
  getText: () => Promise<string>;
  setContent: (content: string, options?: { format?: ContentFormat }) => Promise<void>;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  /** The underlying `<rich-text-editor>` element, once mounted. */
  getElement: () => RichTextEditorElement | null;
}

const TAG = 'rich-text-editor';

/**
 * `<RichTextEditor>`: Vue 3 wrapper around the `<rich-text-editor>` custom element.
 * Supports `v-model` (content in `format`). The core package is imported on mount (SSR / Nuxt safe).
 */
export const RichTextEditor = defineComponent({
  name: 'RichTextEditor',
  props: {
    /** `v-model` content, in `format`. */
    modelValue: { type: String, default: undefined },
    /** `'html'` (default) or `'markdown'`. */
    format: { type: String as PropType<ContentFormat>, default: 'html' },
    /** Editing area height, e.g. `'300px'`. Read on mount. */
    height: { type: String, default: undefined },
    /** Read on mount. */
    width: { type: String, default: undefined },
    /** Read-only mode. Reactive. */
    disabled: { type: Boolean, default: false },
    /** Read on mount. */
    showToolbar: { type: Boolean, default: true },
    /** Read on mount. */
    showMenu: { type: Boolean, default: undefined },
    /** Footer resize handle. Read on mount. */
    resize: { type: Boolean, default: undefined },
    /** Footer word/character counter. Read on mount. */
    displayWordCount: { type: Boolean, default: undefined },
    /** Comma-separated stylesheet URLs loaded into the editor's shadow root. Read on mount. */
    cssFiles: { type: String, default: undefined },
    /** Maximum characters, `null` for no limit. Read on mount. */
    characterLimit: { type: Number as PropType<number | null>, default: undefined },
    /** Floating quick-actions bar on text selection. Read on mount. */
    quickActions: { type: Boolean, default: undefined },
    /** Uploads a picked image and resolves to its URL. Reactive. */
    onImageUpload: { type: Function as PropType<ImageUploadHandler>, default: undefined },
    /** Enables "Ask AI"; resolves to the generated text. Reactive. */
    onAiAsk: { type: Function as PropType<AiAskHandler>, default: undefined },
  },
  emits: {
    'update:modelValue': (_value: string) => true,
    change: (_value: string) => true,
    ready: (_editor: RichTextEditorExposed) => true,
    focus: () => true,
    blur: () => true,
  },
  setup(props, { emit, expose }) {
    const host = ref<HTMLDivElement | null>(null);
    let element: RichTextEditorElement | null = null;
    let ready = false;
    let cancelled = false;
    /** Last content seen or written, in `format`; stops a written value from echoing back. */
    let lastValue: string | undefined;

    const read = (el: RichTextEditorElement) => (props.format === 'markdown' ? el.getMarkdown() : el.getContent());

    const api: RichTextEditorExposed = {
      getValue: async () => (element ? read(element) : ''),
      getHTML: async () => element?.getContent() ?? '',
      getMarkdown: async () => element?.getMarkdown() ?? '',
      getText: async () => element?.getContentAsText() ?? '',
      setContent: async (content, options) => element?.setContent(content, { format: options?.format ?? props.format }),
      enable: async () => element?.enable(),
      disable: async () => element?.disable(),
      getElement: () => element,
    };
    expose(api);

    onMounted(async () => {
      await import('@rautkunal00/rich-text-editor');
      if (cancelled || !host.value) return;

      const el = document.createElement(TAG) as RichTextEditorElement;
      const config: EditorOptions = {
        showToolbar: props.showToolbar,
        disabled: props.disabled,
        format: props.format,
      };
      if (props.height !== undefined) config.height = props.height;
      if (props.width !== undefined) config.width = props.width;
      if (props.showMenu !== undefined) config.showMenu = props.showMenu;
      if (props.resize !== undefined) config.resize = props.resize;
      if (props.displayWordCount !== undefined) config.displayWordCount = props.displayWordCount;
      if (props.cssFiles !== undefined) config.cssFiles = props.cssFiles;
      if (props.characterLimit !== undefined) config.characterLimit = props.characterLimit;
      if (props.quickActions !== undefined) config.quickActions = props.quickActions;
      if (props.onImageUpload) config.onImageUpload = props.onImageUpload;
      if (props.onAiAsk) config.onAiAsk = props.onAiAsk;
      el.editorConfig = config;

      el.addEventListener('ready', async () => {
        if (cancelled) return;
        if (props.modelValue) await el.setContent(props.modelValue, { format: props.format });
        lastValue = await read(el);

        el.onUpdate(async () => {
          const next = await read(el);
          if (next === lastValue) return;
          lastValue = next;
          emit('update:modelValue', next);
          emit('change', next);
        });
        el.onFocus(() => emit('focus'));
        el.onBlur(() => emit('blur'));

        ready = true;
        emit('ready', api);
      }, { once: true });

      host.value.appendChild(el);
      element = el;
    });

    onBeforeUnmount(() => {
      cancelled = true;
      ready = false;
      element?.remove(); // disconnectedCallback destroys the Tiptap instance
      element = null;
    });

    // Format switch: the document is unchanged, so re-read it in the new format and emit it
    watch(() => props.format, async () => {
      const el = element;
      if (!el || !ready) return;
      const value = await read(el);
      lastValue = value;
      emit('update:modelValue', value);
      emit('change', value);
    });

    // Compares with the editor's current content, so v-model echoes don't replace it
    watch(() => props.modelValue, async (value, _old, onCleanup) => {
      const el = element;
      if (!el || !ready || value === undefined) return;
      let stale = false;
      onCleanup(() => {
        stale = true;
      });
      const current = await read(el);
      if (stale) return;
      lastValue = current;
      if (value === current) return;
      lastValue = value;
      el.setContent(value, { format: props.format });
    });

    watch(() => props.disabled, (disabled) => {
      if (!element || !ready) return;
      if (disabled) element.disable();
      else element.enable();
    });

    // Handler setters on the element are read when the toolbar action runs, so they stay live
    watch(() => props.onImageUpload, (fn) => {
      if (element) element.onImageUpload = fn;
    });
    watch(() => props.onAiAsk, (fn) => {
      if (element) element.onAiAsk = fn;
    });

    return () => h('div', { ref: host, class: 'rte-editor-host' });
  },
});
