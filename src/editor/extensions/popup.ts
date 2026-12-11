import { CommandProps, Extension } from "@tiptap/core"
import { getContext } from "../context"

export interface PopupExtensionOptions {
    overlayClass?: string
    popupClass?: string
    injectStyles?: boolean
}

/** Removers of the listeners and the overlay that belong to an open popup (stored on the popup element). */
type PopupElement = HTMLElement & { removeListeners?: () => void; overlayElement?: HTMLElement }

export const PopupExtension = Extension.create<PopupExtensionOptions>({
    name: 'customPopup',
    addOptions() {
        return {
            overlayClass: 'tiptap-popup-overlay',
            popupClass: 'tiptap-popup-container',
            injectStyles: true,
        }
    },
    addCommands() {
        return {
            showPopup:
                (config: {
                    html: HTMLElement;
                    position?: { top: number; left: number };
                    height?: string;
                    width?: string;
                    center?: boolean;
                    onMount?: (popup: HTMLElement) => void;
                    closeOnOutsideClick?: boolean;
                }) =>
                    (_props: CommandProps) => {
                        // Popups are per editor: lookups, appends and listeners use this editor's context.
                        const ctx = getContext(this.editor);
                        const existing = ctx.root.querySelector('.tiptap-popup') as PopupElement | null;
                        if (existing) {
                            existing.removeListeners?.();
                            existing.overlayElement?.remove();
                            existing.remove();
                        }
                        const popup = ctx.doc.createElement('div') as PopupElement;
                        popup.className = 'tiptap-popup';
                        popup.appendChild(config.html);
                        // Reset inner wrapper style so modal card owns the elevation
                        popup.style.background = 'transparent';
                        popup.style.border = 'none';
                        popup.style.boxShadow = 'none';
                        popup.style.padding = '0';
                        popup.style.zIndex = '9999';
                        // Centering
                        const isCentered = config.center !== undefined ? config.center : !config.position;
                        if (isCentered) {
                            popup.classList.add('tiptap-popup-centered');
                            popup.style.position = 'fixed';
                            popup.style.top = '50%';
                            popup.style.left = '50%';
                            popup.style.transform = 'translate(-50%, -50%)';
                            // % of the editor viewport (.wolken-root), which is what vw/vh meant inside the frame.
                            popup.style.maxWidth = '94%';
                            popup.style.maxHeight = '94%';
                            popup.style.overflow = 'visible';
                        } else {
                            popup.style.position = 'absolute';
                            popup.style.top = `${config.position?.top || 0}px`;
                            popup.style.left = `${config.position?.left || 0}px`;
                            popup.style.width = `${config.width || 'auto'}`;
                            popup.style.height = `${config.height || 'auto'}`;
                        }
                        const overlay = ctx.doc.createElement('div');
                        overlay.className = this.options.overlayClass!;
                        overlay.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; background: rgba(15, 23, 42, 0.45); backdrop-filter: blur(1.5px); z-index: 9998; transition: opacity 0.15s ease-in-out;';
                        popup.overlayElement = overlay;
                        ctx.overlayLayer.appendChild(overlay);
                        ctx.overlayLayer.appendChild(popup);
                        if (config.onMount) {
                            config.onMount(popup);
                        }
                        const removers: Array<() => void> = [];
                        popup.removeListeners = () => removers.splice(0).forEach((remove) => remove());
                        removers.push(ctx.listen(ctx.root, 'keydown', (e: KeyboardEvent) => {
                            if (e.key === 'Escape') {
                                overlay.remove();
                                popup.remove();
                                popup.removeListeners?.();
                            }
                        }));
                        if (config.closeOnOutsideClick) {
                            removers.push(ctx.listen(ctx.root, 'mousedown', (event: MouseEvent) => {
                                if (!popup.contains(event.target as Node)) {
                                    overlay.remove();
                                    popup.remove();
                                    popup.removeListeners?.();
                                }
                            }));
                        }
                        return true;
                    },
            closePopup:
                () =>
                    (_props: CommandProps) => {
                        const ctx = getContext(this.editor);
                        const existing = ctx.root.querySelector('.tiptap-popup') as PopupElement | null;
                        if (existing) {
                            existing.removeListeners?.();
                            existing.overlayElement?.remove();
                            existing.remove();
                        }
                        return true;
                    },
        };
    },
    onCreate() {
        if (this.options.injectStyles) {
            const ctx = getContext(this.editor);
            const style = ctx.doc.createElement('style')
            style.textContent = `
        .${this.options.popupClass} { transition: opacity 0.2s ease-in-out; }
        .${this.options.overlayClass} 
        {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.3);
            z-index: 9998;
            transition: background 0.2s ease-in-out; 
        }`
            ctx.styleRoot.appendChild(style)
        }
    },
})
