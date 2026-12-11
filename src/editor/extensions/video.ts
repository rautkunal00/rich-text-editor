import { Node, ResizableNodeView } from '@tiptap/core';

export type VideoKind = 'iframe' | 'file';

export interface ParsedVideo {
  kind: VideoKind;
  /** Normalized, safe-to-embed URL. */
  src: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    video: {
      /** Insert an already-validated video (see `parseVideoUrl`). */
      setVideo: (options: ParsedVideo) => ReturnType;
    };
  }
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const VIDEO_FILE_PATH = /\.(mp4|webm|ogg|ogv|mov|m4v)$/i;
const YOUTUBE_ID = /^[\w-]{11}$/;

/** `?t=90`, `?t=90s`, `?t=1m30s`, `?start=90` â†’ `?start=90` (seconds), or `''`. */
function youtubeStart(url: URL): string {
  const raw = url.searchParams.get('start') ?? url.searchParams.get('t');
  const match = raw ? /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(raw) : null;
  if (!match) return '';
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? `?start=${seconds}` : '';
}

/**
 * Turns whatever the user pasted into a safe, normalized embed â€” or `null`.
 * Accepts YouTube, Vimeo, direct video file links, and pasted `<iframe>` embed code.
 */
export function parseVideoUrl(input: string): ParsedVideo | null {
  let text = (input ?? '').trim();

  // Pasted embed code: take the iframe's src, then validate it like any other URL.
  if (/<iframe[\s>]/i.test(text)) {
    const match = /\ssrc\s*=\s*["']([^"']+)["']/i.exec(text);
    text = match ? match[1] : '';
  }
  if (text.startsWith('//')) text = `https:${text}`;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();

  // YouTube
  if (host === 'youtu.be' || YOUTUBE_HOSTS.has(host)) {
    let id: string | null | undefined;
    if (host === 'youtu.be') {
      id = url.pathname.slice(1).split('/')[0];
    } else if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else {
      id = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(url.pathname)?.[1];
    }
    if (!id || !YOUTUBE_ID.test(id)) return null;
    return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}${youtubeStart(url)}` };
  }

  // Vimeo
  if (VIMEO_HOSTS.has(host)) {
    const match = /^\/(?:video\/)?(\d+)(?:\/([0-9a-f]+))?\/?$/i.exec(url.pathname);
    if (!match) return null;
    const hash = match[2] ?? url.searchParams.get('h');
    const query = hash && /^[0-9a-f]+$/i.test(hash) ? `?h=${hash}` : '';
    return { kind: 'iframe', src: `https://player.vimeo.com/video/${match[1]}${query}` };
  }

  // Direct video file
  if (VIDEO_FILE_PATH.test(url.pathname)) return { kind: 'file', src: url.href };

  return null;
}

/** Validates a DOM element found while parsing HTML. */
function videoFromElement(element: Element): ParsedVideo | false {
  const src = element.getAttribute('src') ?? '';
  if (element.tagName === 'IFRAME') {
    const parsed = parseVideoUrl(src);
    return parsed && parsed.kind === 'iframe' ? parsed : false;
  }
  if (element.tagName === 'VIDEO') {
    try {
      const url = new URL(src);
      return url.protocol === 'https:' || url.protocol === 'http:' ? { kind: 'file', src: url.href } : false;
    } catch {
      return false;
    }
  }
  return false;
}

function mediaElementOf(element: Element): Element | null {
  return element.tagName === 'IFRAME' || element.tagName === 'VIDEO' ? element : element.querySelector('iframe, video');
}

function validateStored(src: unknown, kind: unknown): ParsedVideo | null {
  if (typeof src !== 'string') return null;
  if (kind === 'file') {
    try {
      const url = new URL(src);
      return url.protocol === 'https:' || url.protocol === 'http:' ? { kind: 'file', src: url.href } : null;
    } catch {
      return null;
    }
  }
  const parsed = parseVideoUrl(src);
  return parsed && parsed.kind === 'iframe' ? parsed : null;
}

const MIN_WIDTH = 40;
const MAX_WIDTH = 4000;

function storedWidth(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(Math.max(Math.round(value), MIN_WIDTH), MAX_WIDTH);
}

function widthPx(element: Element | null): number | null {
  const raw = (element as HTMLElement | null)?.style?.width?.trim() ?? '';
  const match = /^(\d+(?:\.\d+)?)px$/.exec(raw);
  return match ? Math.round(Number(match[1])) : null;
}

/**
 * Security: sandbox for allow-listed video embeds. The frames are cross-origin (YouTube-nocookie / Vimeo
 * player, enforced by parseVideoUrl), so `allow-same-origin` and `allow-scripts` apply to the provider's
 * origin, not to the editor. Top-level navigation, forms, modals and downloads are not granted. Popups stay sandboxed
 * (no `allow-popups-to-escape-sandbox`): an unsandboxed popup could use `window.opener` to navigate the page.
 * Do not add `allow-top-navigation*`, `allow-forms` or `allow-modals` without a security review.
 */
export const IFRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-presentation allow-popups';
export const IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';

/** The sandboxed provider player (the same iframe the editor rendered before click-to-play). */
export function createPlayerIframe(doc: Document, src: string, autoplay: boolean): HTMLIFrameElement {
  const iframe = doc.createElement('iframe');
  iframe.src = autoplay ? `${src}${src.includes('?') ? '&' : '?'}autoplay=1` : src;
  iframe.setAttribute('frameborder', '0');
  iframe.allowFullscreen = true;
  iframe.setAttribute('allow', IFRAME_ALLOW);
  iframe.setAttribute('sandbox', IFRAME_SANDBOX);
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.loading = 'lazy';
  iframe.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;';
  return iframe;
}

const YOUTUBE_EMBED = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([\w-]{11})(?:\?|$)/;

/**
 * Click-to-play card for an allow-listed player URL (docs/IFRAME_REMOVAL_PLAN.md §14). No player iframe exists
 * until the play button is used (click, Enter or Space); `play` then swaps the card for the sandboxed player
 * with autoplay. Only the thumbnail image is requested before that: YouTube's `i.ytimg.com/vi/<id>/hqdefault.jpg`
 * (built from the validated video ID); Vimeo shows a neutral placeholder.
 * Security: `src` must already be validated by `parseVideoUrl`; the card is built with DOM APIs only.
 */
export function createVideoCard(doc: Document, src: string, play: () => void): HTMLElement {
  const youtube = YOUTUBE_EMBED.exec(src)?.[1] ?? null;
  const provider = youtube ? 'YouTube' : 'Vimeo';
  const card = doc.createElement('div');
  card.className = 'wolken-video-card';
  card.setAttribute('data-provider', provider.toLowerCase());
  if (youtube) {
    const thumb = doc.createElement('img');
    thumb.className = 'wolken-video-thumb';
    thumb.src = `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`;
    thumb.alt = '';
    thumb.draggable = false;
    thumb.loading = 'lazy';
    thumb.referrerPolicy = 'no-referrer';
    card.appendChild(thumb);
  }
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'wolken-video-play';
  button.title = `Play video (${provider})`;
  button.setAttribute('aria-label', button.title);
  // CSS triangle, not an <svg>: the document DOM is checked to contain no SVG at all (tests/editor.test.ts).
  const icon = doc.createElement('span');
  icon.className = 'wolken-video-play-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.appendChild(icon);
  button.addEventListener('mousedown', (event) => event.stopPropagation());
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    play();
  });
  card.appendChild(button);
  const label = doc.createElement('span');
  label.className = 'wolken-video-provider';
  label.textContent = provider;
  card.appendChild(label);
  return card;
}

/** Replaces every stored player iframe below `root` (preview dialog) with a click-to-play card. */
export function toClickToPlay(root: ParentNode, doc: Document): void {
  for (const iframe of Array.from(root.querySelectorAll('[data-video-embed] iframe'))) {
    const parsed = parseVideoUrl(iframe.getAttribute('src') ?? '');
    const box = iframe.parentElement;
    if (!parsed || parsed.kind !== 'iframe' || !box) {
      iframe.remove();
      continue;
    }
    const card = createVideoCard(doc, parsed.src, () => card.replaceWith(createPlayerIframe(doc, parsed.src, true)));
    iframe.replaceWith(card);
  }
}

function createEditorMedia(kind: VideoKind, src: string): { element: HTMLElement; playButton: HTMLElement | null } {
  if (kind === 'file') {
    const video = document.createElement('video');
    video.src = src;
    video.controls = true;
    video.preload = 'metadata';
    video.setAttribute('data-video-embed', '');
    video.style.display = 'block';
    return { element: video, playButton: null };
  }
  const box = document.createElement('div');
  box.setAttribute('data-video-embed', '');
  box.style.position = 'relative';
  box.style.aspectRatio = '16 / 9';
  // The node and its attributes do not change on play, so this is not an edit (no undo step, no onUpdate).
  const card = createVideoCard(document, src, () => card.replaceWith(createPlayerIframe(document, src, true)));
  box.appendChild(card);
  return { element: box, playButton: card.querySelector('.wolken-video-play') };
}

export const Video = Node.create({
  name: 'video',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    const parsedFrom = (element: HTMLElement) => {
      const media = mediaElementOf(element);
      return media ? videoFromElement(media) : false;
    };
    return {
      src: {
        default: null as string | null,
        parseHTML: (element: HTMLElement) => {
          const parsed = parsedFrom(element);
          return parsed ? parsed.src : null;
        },
      },
      kind: {
        default: 'iframe' as VideoKind,
        parseHTML: (element: HTMLElement) => {
          const parsed = parsedFrom(element);
          return parsed ? parsed.kind : 'iframe';
        },
      },
      width: {
        default: null as number | null,
        parseHTML: (element: HTMLElement) => {
          const media = mediaElementOf(element);
          const width = widthPx(media) ?? (media && media !== element ? widthPx(element) : null);
          return storedWidth(width);
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    const priority = 60;
    return [
      ...['span[data-video-embed]', 'div[data-video-embed]'].map((tag) => ({
        tag,
        priority,
        getAttrs: (element: HTMLElement | string) => {
          const inner = (element as HTMLElement).querySelector('iframe, video');
          return inner ? videoFromElement(inner) : false;
        },
      })),
      { tag: 'iframe[src]', priority, getAttrs: (element: any) => videoFromElement(element as Element) },
      { tag: 'video[src]', priority, getAttrs: (element: any) => videoFromElement(element as Element) },
    ];
  },

  renderHTML({ node }) {
    const valid = validateStored(node.attrs.src, node.attrs.kind);
    if (!valid) return ['span', { 'data-video-invalid': '' }];
    const { src, kind } = valid;
    const width = storedWidth(node.attrs.width);
    const cssWidth = width ? `${width}px` : '100%';
    const wrapper = `display: inline-block; width: ${cssWidth}; max-width: 100%; vertical-align: bottom;`;

    if (kind === 'file') {
      return [
        'span',
        { 'data-video-embed': '', 'data-kind': 'file', style: wrapper },
        ['video', { src, controls: 'true', preload: 'metadata', style: 'display: block; width: 100%; height: auto;' }],
      ];
    }

    return [
      'span',
      {
        'data-video-embed': '',
        'data-kind': 'iframe',
        style: `${wrapper} position: relative; aspect-ratio: 16 / 9;`,
      },
      [
        'iframe',
        {
          src,
          frameborder: '0',
          allowfullscreen: 'true',
          allow: IFRAME_ALLOW,
          sandbox: IFRAME_SANDBOX,
          referrerpolicy: 'strict-origin-when-cross-origin',
          loading: 'lazy',
          style: 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;',
        },
      ],
    ];
  },

  addNodeView() {
    if (typeof document === 'undefined') return null;
    const name = this.name;

    return ({ node, getPos, editor }: any) => {
      const valid = validateStored(node.attrs.src, node.attrs.kind);

      if (!valid) {
        const placeholder = document.createElement('span');
        placeholder.textContent = 'Unsupported video';
        placeholder.style.cssText = 'display: inline-block; padding: 4px 8px; color: #64748b; border: 1px dashed #cbd5e1;';
        return { dom: placeholder };
      }

      const { element, playButton } = createEditorMedia(valid.kind, valid.src);

      const applyWidth = (view: ResizableNodeView, width: number | null) => {
        (view.dom as HTMLElement).style.width = width ? '' : '100%';
        (view.dom as HTMLElement).style.maxWidth = '100%';
        (view.dom as HTMLElement).style.verticalAlign = 'bottom';
        view.wrapper.style.minWidth = '0';
        view.wrapper.style.maxWidth = '100%';
        element.style.maxWidth = '100%';
        if (width) {
          element.style.width = `${width}px`;
          view.wrapper.style.width = '';
        } else {
          element.style.width = '100%';
          view.wrapper.style.width = '100%';
        }
        element.style.height = valid.kind === 'file' ? 'auto' : '';
      };

      const view: ResizableNodeView = new ResizableNodeView({
        element,
        editor,
        node,
        getPos,
        onResize: () => {
          view.wrapper.style.width = '';
        },
        onCommit: (width: number) => {
          const pos = getPos();
          if (pos === undefined) return;
          editor.chain().setNodeSelection(pos).updateAttributes(name, { width: Math.round(width) }).setNodeSelection(pos).run();
        },
        onUpdate: (updated: any) => {
          if (updated.type !== node.type) return false;
          const next = validateStored(updated.attrs.src, updated.attrs.kind);
          if (!next || next.src !== valid.src || next.kind !== valid.kind) return false;
          applyWidth(view, storedWidth(updated.attrs.width));
          return true;
        },
        options: {
          directions: ['bottom-right', 'bottom-left', 'top-right', 'top-left'],
          min: { width: 160, height: 90 },
          preserveAspectRatio: true,
        },
      } as any);

      applyWidth(view, storedWidth(node.attrs.width));

      // The play button handles its own mouse and keyboard events (Enter/Space must not reach ProseMirror).
      if (playButton) {
        (view as unknown as { stopEvent: (event: Event) => boolean }).stopEvent = (event: Event) =>
          playButton.isConnected && playButton.contains(event.target as globalThis.Node);
      }

      const container = view.dom as HTMLElement;
      const setActive = (active: boolean) => {
        if (active) container.setAttribute('data-video-active', '');
        else container.removeAttribute('data-video-active');
      };
      const isSelected = () => {
        const pos = getPos();
        const sel = editor.state.selection as unknown as { node?: unknown; from: number };
        return pos !== undefined && !!sel.node && sel.from === pos;
      };

      container.addEventListener('mousedown', (event) => {
        if ((event.target as HTMLElement).closest('[data-resize-handle]')) return;
        if (isSelected()) setActive(true);
      });
      const onSelectionUpdate = () => {
        if (!isSelected()) setActive(false);
      };
      editor.on('selectionUpdate', onSelectionUpdate);
      const destroy = view.destroy.bind(view);
      view.destroy = () => {
        editor.off('selectionUpdate', onSelectionUpdate);
        destroy();
      };
      return view;
    };
  },

  addCommands() {
    return {
      setVideo:
        (options: ParsedVideo) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: options }),
    };
  },
});

