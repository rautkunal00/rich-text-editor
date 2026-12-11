import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type {
  AiAskHandler,
  ContentFormat,
  EditorOptions,
  ImageUploadHandler,
  WolkenRichTextEditor,
} from 'wolken-rich-text-editor';

const TAG = 'wolken-rich-text-editor';

/**
 * `<wolken-rich-text-editor-ng>`: standalone Angular wrapper around the `<wolken-rich-text-editor>`
 * custom element. Implements `ControlValueAccessor`, so it works with `formControlName`,
 * `[formControl]` and `ngModel`. The value is the content in `format`.
 *
 * The core package is imported in `ngAfterViewInit`, so the component is safe under server-side rendering.
 */
@Component({
  selector: 'wolken-rich-text-editor-ng',
  standalone: true,
  template: '<div #host></div>',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => WolkenEditorComponent),
      multi: true,
    },
  ],
})
export class WolkenEditorComponent implements AfterViewInit, OnChanges, OnDestroy, ControlValueAccessor {
  /** `'html'` (default) or `'markdown'`: format of the form value, `contentChange` and `setContent()`. */
  @Input() format: ContentFormat = 'html';
  /** Editing area height, e.g. `'300px'`. Read on init. */
  @Input() height?: string;
  /** Read on init. */
  @Input() width?: string;
  /** Read-only mode. Can change at any time (form `disable()` works too). */
  @Input() disabled = false;
  /** Read on init. */
  @Input() showToolbar = true;
  /** Read on init. */
  @Input() showMenu?: boolean;
  /** Footer resize handle. Read on init. */
  @Input() resize?: boolean;
  /** Footer word/character counter. Read on init. */
  @Input() displayWordCount?: boolean;
  /** Comma-separated stylesheet URLs loaded into the editor's shadow root. Read on init. */
  @Input() cssFiles?: string;
  /** Maximum characters, `null` for no limit. Read on init. */
  @Input() characterLimit?: number | null;
  /** Floating quick-actions bar on text selection. Read on init. */
  @Input() quickActions?: boolean;
  /** Uploads a picked image and resolves to its URL. Can change at any time. */
  @Input() onImageUpload?: ImageUploadHandler;
  /** Enables "Ask AI"; resolves to the generated text. Can change at any time. */
  @Input() onAiAsk?: AiAskHandler;

  /** Content in `format`, on every change. */
  @Output() contentChange = new EventEmitter<string>();
  @Output() ready = new EventEmitter<WolkenEditorComponent>();
  @Output() editorFocus = new EventEmitter<void>();
  @Output() editorBlur = new EventEmitter<void>();

  @ViewChild('host', { static: true }) private hostRef!: ElementRef<HTMLDivElement>;

  private element: WolkenRichTextEditor | null = null;
  private isReady = false;
  private destroyed = false;
  private formDisabled = false;
  private pendingValue: string | null = null;
  /** Last content seen or written, in `format`; stops a written value from echoing back into the form. */
  private lastValue: string | undefined;
  private onChangeFn: (value: string) => void = () => {};
  private onTouchedFn: () => void = () => {};

  constructor(private readonly zone: NgZone) {}

  async ngAfterViewInit(): Promise<void> {
    await import('wolken-rich-text-editor');
    if (this.destroyed) return;

    const el = document.createElement(TAG) as WolkenRichTextEditor;
    const config: EditorOptions = {
      showToolbar: this.showToolbar,
      disabled: this.disabled || this.formDisabled,
      format: this.format,
    };
    if (this.height !== undefined) config.height = this.height;
    if (this.width !== undefined) config.width = this.width;
    if (this.showMenu !== undefined) config.showMenu = this.showMenu;
    if (this.resize !== undefined) config.resize = this.resize;
    if (this.displayWordCount !== undefined) config.displayWordCount = this.displayWordCount;
    if (this.cssFiles !== undefined) config.cssFiles = this.cssFiles;
    if (this.characterLimit !== undefined) config.characterLimit = this.characterLimit;
    if (this.quickActions !== undefined) config.quickActions = this.quickActions;
    if (this.onImageUpload) config.onImageUpload = this.onImageUpload;
    if (this.onAiAsk) config.onAiAsk = this.onAiAsk;
    el.editorConfig = config;

    el.addEventListener('ready', async (event) => {
      // The native event bubbles; without this, a `(ready)` binding on this component would also catch it
      event.stopPropagation();
      if (this.destroyed) return;
      if (this.pendingValue) await el.setContent(this.pendingValue, { format: this.format });
      this.lastValue = await this.read(el);

      // Editor callbacks fire outside Angular's knowledge; re-enter the zone so bindings update
      el.onUpdate(async () => {
        const next = await this.read(el);
        if (next === this.lastValue) return;
        this.lastValue = next;
        this.zone.run(() => {
          this.onChangeFn(next);
          this.contentChange.emit(next);
        });
      });
      el.onFocus(() => this.zone.run(() => this.editorFocus.emit()));
      el.onBlur(() => this.zone.run(() => {
        this.onTouchedFn();
        this.editorBlur.emit();
      }));

      this.isReady = true;
      this.zone.run(() => this.ready.emit(this));
    }, { once: true });

    this.hostRef.nativeElement.appendChild(el);
    this.element = el;
  }

  ngOnChanges(changes: SimpleChanges): void {
    const el = this.element;
    if (!el) return;
    if (changes['disabled'] && this.isReady) this.applyDisabled();
    // Format switch: the document is unchanged, so re-read it in the new format and push it to the form
    if (changes['format'] && !changes['format'].firstChange && this.isReady) {
      this.read(el).then((value) => {
        this.lastValue = value;
        this.pendingValue = value;
        this.zone.run(() => {
          this.onChangeFn(value);
          this.contentChange.emit(value);
        });
      });
    }
    if (changes['onImageUpload']) el.onImageUpload = this.onImageUpload;
    if (changes['onAiAsk']) el.onAiAsk = this.onAiAsk;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.isReady = false;
    this.element?.remove(); // disconnectedCallback destroys the Tiptap instance
    this.element = null;
  }

  // --- ControlValueAccessor ---------------------------------------------

  writeValue(value: string | null): void {
    const next = value ?? '';
    this.pendingValue = next;
    const el = this.element;
    if (!el || !this.isReady) return;
    // Compare with the current content, so writes of what the editor already holds don't replace it
    this.read(el).then((current) => {
      this.lastValue = current;
      if (next === current || this.pendingValue !== next) return;
      this.lastValue = next;
      el.setContent(next, { format: this.format });
    });
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled = isDisabled;
    if (this.isReady) this.applyDisabled();
  }

  // --- Public API (use with @ViewChild) -----------------------------------

  /** Content in `format`. */
  async getValue(): Promise<string> {
    return this.element ? this.read(this.element) : '';
  }

  async getHTML(): Promise<string> {
    return this.element ? this.element.getContent() : '';
  }

  async getMarkdown(): Promise<string> {
    return this.element ? this.element.getMarkdown() : '';
  }

  async getText(): Promise<string> {
    return this.element ? this.element.getContentAsText() : '';
  }

  async setContent(content: string, options?: { format?: ContentFormat }): Promise<void> {
    await this.element?.setContent(content, { format: options?.format ?? this.format });
  }

  /** The underlying `<wolken-rich-text-editor>` element, once created. */
  get nativeEditor(): WolkenRichTextEditor | null {
    return this.element;
  }

  private read(el: WolkenRichTextEditor): Promise<string> {
    return this.format === 'markdown' ? el.getMarkdown() : el.getContent();
  }

  private applyDisabled(): void {
    if (this.disabled || this.formDisabled) this.element?.disable();
    else this.element?.enable();
  }
}
