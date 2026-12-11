import { loadCSS } from './editor/dynamicFunctions';
import { MAX_HTML_LENGTH, sanitizeHTML } from './editor/extensions/sanitizer';
import { sanitizeUrl } from './editor/security/urlPolicy';
import { ACE_CSS, renderIcons } from './editor/vendor';
import { createFooter } from './editor/footer';
import { setupWordCount } from './editor/menu/wordCount';
import { createContext } from './editor/context';
import { createEditor } from './editor/header';
import { initMenu } from './editor/initMenu';
import { createToolbar } from './editor/toolbar';
import { applyReadOnlyState } from './editor/readOnly';
import { EditorAPI, TiptapEditorOptions, EditorOptions } from './globalInterface';
import styleContent from './assets/styles/style.css?raw';

/**
 * The editor CSS and Ace's CSS as constructable stylesheets, parsed once and adopted by every editor's shadow
 * root (docs/IFRAME_REMOVAL_PLAN.md §5.2). They hold no editor state; `null` means the browser has no
 * constructable stylesheets, and each shadow root gets <style> elements instead.
 */
let sharedSheets: CSSStyleSheet[] | null | undefined;
const getSharedSheets = (): CSSStyleSheet[] | null => {
    if (sharedSheets === undefined) {
        try {
            sharedSheets = [styleContent, ACE_CSS].map((css) => {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(css);
                return sheet;
            });
        } catch {
            sharedSheets = null;
        }
    }
    return sharedSheets;
};

const adoptEditorStyles = (shadow: ShadowRoot): void => {
    const sheets = getSharedSheets();
    if (sheets) {
        try {
            shadow.adoptedStyleSheets = sheets;
            return;
        } catch {
            // Sheets belong to another document (element moved between documents): fall back to <style>.
        }
    }
    for (const css of [styleContent, ACE_CSS]) {
        const style = document.createElement('style');
        style.textContent = css;
        shadow.appendChild(style);
    }
};

/**
 * Mounts one editor in `host`'s open shadow root:
 *
 *   host (<wolken-rich-text-editor>)          the former iframe's place in the page
 *     #shadow-root (open)
 *       .wolken-root                          the former frame <html>/viewport: `all: initial`, `contain: layout`
 *         .editor-container                   the former frame <body>: toolbar, editor, footer, dialogs
 *
 * Nothing the editor creates is outside the shadow root, except the page-level host border stylesheet
 * (#wolken-editor-host-styles). Every editor has its own EditorContext (src/editor/context.ts).
 */
const coreInit = (editorParentContainer: HTMLElement, editorConfig: EditorOptions = {}): Promise<EditorAPI> => {
    // A reconnected element reuses its shadow root; start from an empty one (and an empty light DOM, as before).
    editorParentContainer.innerHTML = '';
    const shadow = editorParentContainer.shadowRoot ?? editorParentContainer.attachShadow({ mode: 'open' });
    shadow.replaceChildren();
    return new Promise((resolve) => {
        adoptEditorStyles(shadow);

        // Host frame: neutral border, soft elevation and a focus ring (page stylesheet, so integrators can override)
        if (!document.getElementById('wolken-editor-host-styles')) {
            const hostStyle = document.createElement('style');
            hostStyle.id = 'wolken-editor-host-styles';
            hostStyle.textContent = `wolken-rich-text-editor {
                border: 1px solid #cbd5e1;
                border-radius: 6px;
                background: #ffffff;
                box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
                transition: border-color 0.15s ease, box-shadow 0.15s ease;
            }
            wolken-rich-text-editor:hover { border-color: #94a3b8; }
            /* Focus ring while focus is anywhere in the editor. (In the iframe build this never matched: focus
               inside a frame does not make the host :focus-within. Turned on deliberately in 3.0.0.) */
            wolken-rich-text-editor:focus-within {
                border-color: #2563eb;
                box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
            }
            /* Native fullscreen: the host is the fullscreen element (the iframe used to be); no frame around it. */
            wolken-rich-text-editor:fullscreen { border: 0; border-radius: 0; box-shadow: none; }`;
            document.head.appendChild(hostStyle);
        }

        editorParentContainer.style.display = 'block';
        editorParentContainer.style.boxSizing = 'border-box';
        editorParentContainer.style.position = 'relative';
        editorParentContainer.style.overflow = 'hidden';

        // The editor viewport (former iframe box): sized like the iframe was (width option, height from content).
        const wolkenRoot = document.createElement('div');
        wolkenRoot.className = 'wolken-root';
        wolkenRoot.style.width = editorConfig.width || '100%';
        // A click on non-focusable editor UI (dialog padding, toolbar gaps, and buttons in Safari, which does not
        // focus buttons on click) focuses the editor root, as it used to focus the frame. Keyboard events (Escape
        // for dialogs and the preview) then reach this editor's shadow root instead of the host page's <body>.
        wolkenRoot.tabIndex = -1;
        shadow.appendChild(wolkenRoot);

        // Loader, removed after the fade-in (spinner styles are part of the editor stylesheet)
        const loader = document.createElement('div');
        loader.id = 'editor-loader';
        loader.innerHTML = `
            <div class="editor-loading-spinner">
                <div class="spinner"></div>
            </div>
        `;
        loader.style.cssText = `
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(255, 255, 255, 0.95);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
            border-radius: 6px;
        `;
        wolkenRoot.appendChild(loader);

        const editorContainer = document.createElement('div');
        editorContainer.className = 'editor-container';
        editorContainer.style.opacity = '0';
        editorContainer.style.transition = 'opacity 0.3s ease-in-out';
        wolkenRoot.appendChild(editorContainer);

        // Per-instance context (replaces the page-wide iframeWindow/iframeDocument singletons).
        const ctx = createContext({
            host: editorParentContainer,
            win: window,
            doc: document,
            root: shadow,
            container: editorContainer,
            overlayLayer: editorContainer,
            styleRoot: shadow,
            viewportElement: wolkenRoot,
            config: editorConfig,
        });

        // vw/vh of the former frame: 1% of the editor viewport, used by the editor stylesheet.
        const updateViewportUnits = () => {
            wolkenRoot.style.setProperty('--wolken-vw', `${wolkenRoot.clientWidth / 100}px`);
            wolkenRoot.style.setProperty('--wolken-vh', `${wolkenRoot.clientHeight / 100}px`);
        };
        // Floating UI listens for `resize` on the viewport element: the frame window fired `resize` whenever the
        // editor box changed size (content growth, width, fullscreen), and only then. Not for the initial size.
        let observedOnce = false;
        const viewportObserver = new ResizeObserver(() => {
            updateViewportUnits();
            if (observedOnce) wolkenRoot.dispatchEvent(new Event('resize'));
            observedOnce = true;
        });
        viewportObserver.observe(wolkenRoot);
        ctx.onDestroy(() => viewportObserver.disconnect());

        // Fullscreen: an in-page overlay. The host is pinned to the page viewport (position: fixed), so the
        // browser itself does not go fullscreen and the user can still switch browser tabs. A bubbling,
        // composed `fullscreen` CustomEvent ({ fullscreen: boolean }) is dispatched on the host on every change.
        let isCssFullscreen = false;
        let hostCssText = '';
        const setFullscreenUi = (fullscreen: boolean) => {
            wolkenRoot.classList.toggle('wolken-fullscreen', fullscreen);
            ctx.state.fullscreenUi?.(fullscreen);
        };
        const emitFullscreen = (fullscreen: boolean) => {
            editorParentContainer.dispatchEvent(new CustomEvent('fullscreen', {
                detail: { fullscreen },
                bubbles: true,
                composed: true
            }));
        };
        const enterCssFullscreen = () => {
            if (isCssFullscreen) return;
            isCssFullscreen = true;
            hostCssText = editorParentContainer.style.cssText;
            Object.assign(editorParentContainer.style, {
                position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh',
                maxWidth: '100vw', maxHeight: '100vh', zIndex: '2147483647', border: '0', borderRadius: '0', boxShadow: 'none',
            });
            setFullscreenUi(true);
            emitFullscreen(true);
        };
        const exitCssFullscreen = () => {
            if (!isCssFullscreen) return;
            isCssFullscreen = false;
            editorParentContainer.style.cssText = hostCssText;
            setFullscreenUi(false);
            emitFullscreen(false);
        };
        ctx.toggleFullscreen = (forceState?: boolean) => {
            const targetState = typeof forceState === 'boolean' ? forceState : !isCssFullscreen;
            if (targetState) enterCssFullscreen();
            else exitCssFullscreen();
        };
        ctx.onDestroy(() => {
            // Restore the host without notifying: the editor is going away.
            if (!isCssFullscreen) return;
            isCssFullscreen = false;
            editorParentContainer.style.cssText = hostCssText;
        });
        const editorElement = document.createElement('div');
        editorElement.className = 'tiptap-editor rich-text-editor';
        editorElement.style.height = editorConfig.height || '250px';
        editorContainer.appendChild(editorElement);

        const editorInstance = createEditor(editorElement, editorConfig, ctx);
        let isFinished = false;

        // Security: `cssFiles` is integrator configuration (trusted), but it can also come from an HTML
        // attribute. Only http(s) and relative stylesheet URLs are loaded, never javascript:/data: URLs.
        const styles: string[] = editorConfig?.cssFiles ? editorConfig.cssFiles.split(',') : [];
        styles
            .map(style => style.trim())
            .filter(Boolean)
            .forEach(style => {
                const href = sanitizeUrl(style, 'media');
                if (!href) {
                    console.warn('WolkenRichTextEditor: ignored stylesheet with an unsupported URL:', style);
                    return;
                }
                loadCSS(href, shadow).catch((err) => console.warn('WolkenRichTextEditor:', err));
            });

        if (editorConfig?.showToolbar) {
            const toolbar = createToolbar(editorInstance, editorConfig);
            editorContainer.prepend(toolbar);
            initMenu(editorInstance, editorElement, editorConfig);
            try {
                // Security: icons are bundled (src/editor/vendor.ts); nothing is fetched at runtime.
                renderIcons(shadow);
            } catch {}
        }

        const footerElement = document.createElement('div');
        createFooter(editorElement, footerElement, editorConfig, ctx);
        editorContainer.append(footerElement);
        setupWordCount(editorInstance, editorConfig);
        // Lock the toolbar and floating UI when created disabled (Tiptap only locks the document)
        applyReadOnlyState(editorInstance, !!editorConfig.disabled);
        updateViewportUnits();

        // Revealed on the next task. That keeps initialization asynchronous, as before: the Tiptap 'create'
        // event still fires before the API promise resolves.
        setTimeout(finishLoading, 0);

        function finishLoading() {
            if (isFinished) return;
            isFinished = true;

            // Fade in the editor. The fading loader is only visual from here on: the editor is ready, so clicks
            // during the 0.3 s fade must reach it (they used to be swallowed by the loader).
            editorContainer.style.opacity = '1';
            loader.style.pointerEvents = 'none';

            // Remove loader after a short delay to ensure smooth transition
            const fade = setTimeout(() => {
                loader.remove();
                editorContainer.style.removeProperty('opacity');
                editorContainer.style.removeProperty('transition');
            }, 300);
            ctx.onDestroy(() => clearTimeout(fade));

            resolve({
                setContent: (content: string, options?: { format?: 'html' | 'markdown' }) => {
                    const fmt = options?.format || editorConfig?.format || 'html';
                    if (fmt === 'markdown') {
                        return (editorInstance.commands as any).setContent(content, { contentType: 'markdown' });
                    }
                    // Security: refuse oversized input instead of replacing the document with an empty result.
                    if (typeof content === 'string' && content.length > MAX_HTML_LENGTH) {
                        console.error(`WolkenRichTextEditor: setContent rejected HTML larger than ${MAX_HTML_LENGTH} characters.`);
                        return false;
                    }
                    return editorInstance.commands.setContent(sanitizeHTML(content));
                },
                // The editor's own output is not size-limited; it is still sanitized so exported HTML follows
                // the same allow-list as imported HTML.
                getContent: () => sanitizeHTML(editorInstance.getHTML() || '', { maxLength: Infinity }),
                getMarkdown: () => (editorInstance as any).getMarkdown ? (editorInstance as any).getMarkdown() : '',
                getContentAsText: () => contentAsText(editorInstance.getText()),
                destroy: () => {
                    editorInstance.destroy();
                    // Frees listeners, observers and per-instance state registered by this editor.
                    ctx.destroy();
                },
                enable: () => {
                    editorInstance.setEditable(true);
                    applyReadOnlyState(editorInstance, false);
                },
                disable: () => {
                    editorInstance.setEditable(false);
                    applyReadOnlyState(editorInstance, true);
                },

                onUpdate: fn => editorInstance.on('update', () => fn(editorInstance)),
                onSelectionUpdate: fn => editorInstance.on('selectionUpdate', () => fn(editorInstance)),
                onFocus: fn => editorInstance.on('focus', () => fn(editorInstance)),
                onBlur: fn => editorInstance.on('blur', () => fn(editorInstance)),
                onDestroy: fn => editorInstance.on('destroy', () => fn(editorInstance)),
                afterInit: fn => editorInstance.on('create', () => fn(editorInstance)),
                onPaste: fn => editorInstance.on('paste', () => fn(editorInstance)),
                onDrop: fn => editorInstance.on('drop', () => fn(editorInstance)),
            });
        }
    });
};

/** Applies the `width` / `height` options after initialization (former iframe width; editor area height). */
const applySize = (host: HTMLElement, name: 'width' | 'height', value: string | undefined) => {
    const root = host.shadowRoot;
    if (!root) return;
    if (name === 'width') {
        const viewport = root.querySelector('.wolken-root') as HTMLElement | null;
        if (viewport) viewport.style.width = value || '100%';
    } else {
        const area = root.querySelector('.tiptap-editor') as HTMLElement | null;
        if (area) area.style.height = value || '250px';
    }
};

class WolkenRichTextEditor extends HTMLElement {
    private _editorConfig: EditorOptions = {};
    private _api: EditorAPI | null = null;
    private _initPromise: Promise<EditorAPI> | null = null;
    private _isInitialized = false;
    // Resolves once initialization finishes, so API calls made before init starts are not dropped
    private _apiReady!: Promise<EditorAPI | null>;
    private _resolveApiReady!: (api: EditorAPI | null) => void;
    private _resetApiReady() {
        this._apiReady = new Promise<EditorAPI | null>(resolve => { this._resolveApiReady = resolve; });
    }
    private async _getApi(): Promise<EditorAPI | null> {
        return this._api || await this._apiReady;
    }

    static get observedAttributes() {
        return [
            'disabled',
            'show-menu',
            'show-toolbar',
            'height',
            'width',
            'css-files',
            'resize',
            'display-word-count',
            'footer-message',
            'character-limit',
            'format',
            'quick-actions'
        ];
    }

    constructor() {
        super();
        this._resetApiReady();
    }

    connectedCallback() {
        this.readAttributes();
        setTimeout(() => {
            if (!this._isInitialized) {
                this.initialize();
            }
        }, 0);
    }

    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
        if (oldValue === newValue) return;
        const propName = this.attributeToProperty(name);
        const parsedValue = this.parseAttributeValue(name, newValue);
        (this._editorConfig as any)[propName] = parsedValue;

        if (this._api) {
            if (name === 'disabled') {
                if (parsedValue) this._api.disable();
                else this._api.enable();
            }
            if (name === 'height' || name === 'width') {
                applySize(this, name, newValue ?? undefined);
            }
        }
    }

    get editorConfig(): EditorOptions {
        return this._editorConfig;
    }

    set editorConfig(val: EditorOptions) {
        this._editorConfig = { ...this._editorConfig, ...val };
        if (this.isConnected) {
            if (!this._isInitialized) {
                this.initialize();
            } else if (this._api) {
                if (val.disabled !== undefined) {
                    if (val.disabled) this._api.disable();
                    else this._api.enable();
                }
                if (val.height) applySize(this, 'height', val.height);
                if (val.width) applySize(this, 'width', val.width);
            }
        }
    }

    get onImageUpload(): ((file: File) => Promise<string>) | undefined {
        return this._editorConfig.onImageUpload;
    }

    set onImageUpload(fn: ((file: File) => Promise<string>) | undefined) {
        this._editorConfig.onImageUpload = fn;
    }

    get onAiAsk(): ((payload: { selectedText: string; instruction: string }) => Promise<string>) | undefined {
        return this._editorConfig.onAiAsk;
    }

    set onAiAsk(fn: ((payload: { selectedText: string; instruction: string }) => Promise<string>) | undefined) {
        this._editorConfig.onAiAsk = fn;
    }

    private attributeToProperty(attr: string): string {
        return attr.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
    }

    private parseAttributeValue(attr: string, value: string | null): any {
        if (value === null) return undefined;
        if (value === 'true') return true;
        if (value === 'false') return false;
        if (attr === 'disabled' || attr === 'show-menu' || attr === 'show-toolbar' || attr === 'resize' || attr === 'display-word-count' || attr === 'quick-actions') {
            return value !== 'false';
        }
        return value;
    }

    private readAttributes() {
        const attrs = WolkenRichTextEditor.observedAttributes;
        for (const attr of attrs) {
            if (this.hasAttribute(attr)) {
                const propName = this.attributeToProperty(attr);
                const val = this.getAttribute(attr);
                (this._editorConfig as any)[propName] = this.parseAttributeValue(attr, val);
            }
        }
    }

    async initialize() {
        if (this._isInitialized) return;
        this._isInitialized = true;

        this._initPromise = coreInit(this, this._editorConfig);
        try {
            this._api = await this._initPromise;
            this._resolveApiReady(this._api);
            this.dispatchEvent(new CustomEvent('ready', {
                detail: { api: this._api },
                bubbles: true,
                composed: true
            }));
        } catch (error) {
            console.error('Failed to initialize WolkenRichTextEditor:', error);
            this._resolveApiReady(null);
            this.dispatchEvent(new CustomEvent('error', {
                detail: { error },
                bubbles: true,
                composed: true
            }));
        }
    }

    async setContent(content: string, options?: { format?: 'html' | 'markdown' }) {
        const api = await this._getApi();
        if (api) api.setContent(content, options);
    }

    async getContent(): Promise<string> {
        const api = await this._getApi();
        return api ? api.getContent() : '';
    }

    async getMarkdown(): Promise<string> {
        const api = await this._getApi();
        return api ? api.getMarkdown() : '';
    }

    async getContentAsText(): Promise<string> {
        const api = await this._getApi();
        return api ? api.getContentAsText() : '';
    }

    async destroy() {
        if (this._api) {
            this._api.destroy();
            this._api = null;
            this._isInitialized = false;
            this._resetApiReady();
        }
    }

    async enable() {
        const api = await this._getApi();
        if (api) api.enable();
    }

    async disable() {
        const api = await this._getApi();
        if (api) api.disable();
    }

    async onUpdate(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onUpdate(fn);
    }

    async onSelectionUpdate(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onSelectionUpdate(fn);
    }

    async onFocus(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onFocus(fn);
    }

    async onBlur(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onBlur(fn);
    }

    async onDestroy(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onDestroy(fn);
    }

    async afterInit(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.afterInit(fn);
    }

    async onPaste(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onPaste(fn);
    }

    async onDrop(fn: (editor: any) => void) {
        const api = await this._getApi();
        if (api) api.onDrop(fn);
    }

    disconnectedCallback() {
        this.destroy();
    }
}

const initRichTextEditor = (options: TiptapEditorOptions): Promise<EditorAPI> => {
    const { selector, editorConfig = {} } = options;

    if (!selector) {
        return Promise.reject(new Error("Selector is required when calling initRichTextEditor directly."));
    }

    const editorParentContainer = document.querySelector(selector) as HTMLElement;

    if (!editorParentContainer) {
        return Promise.reject(new Error(`Selector "${selector}" did not match any element in the DOM.`));
    }

    const element = document.createElement('wolken-rich-text-editor') as WolkenRichTextEditor;
    element.editorConfig = editorConfig;
    editorParentContainer.appendChild(element);

    return new Promise((resolve) => {
        element.addEventListener('ready', (event: any) => {
            resolve(event.detail.api);
        });
    });
}

const contentAsText = (value: any) => {
    return value.replaceAll('&nbsp;', ' ').replaceAll('<br>', '\\n');
}

(window as any).initRichTextEditor = initRichTextEditor;

if (!customElements.get('wolken-rich-text-editor')) {
    customElements.define('wolken-rich-text-editor', WolkenRichTextEditor);
}

export { initRichTextEditor, WolkenRichTextEditor };
export type {
    EditorOptions,
    EditorAPI,
    ContentFormat,
    ImageUploadHandler,
    AiAskHandler,
    AiAskPayload,
    TiptapEditorOptions,
} from './globalInterface';
