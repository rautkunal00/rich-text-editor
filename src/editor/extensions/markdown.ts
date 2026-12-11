import { Extension, InputRule, getHTMLFromFragment } from '@tiptap/core';
import type { Editor, JSONContent } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import { Markdown } from '@tiptap/markdown';
import { DOMParser as PMDOMParser, DOMSerializer, Fragment, Slice } from '@tiptap/pm/model';
import type { ResolvedPos, Schema } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { sanitizeUrl } from '../security/urlPolicy';

const BLOCK_SEPARATOR = '\n\n';
const EMPTY_PARAGRAPH = '&nbsp;';

function isEmptyParagraph(node: JSONContent, schema: Schema): boolean {
  if (node.type !== 'paragraph' || (node.content && node.content.length > 0)) return false;
  try {
    const pmNode = schema.nodeFromJSON(node);
    return pmNode.eq(pmNode.type.create());
  } catch {
    return false;
  }
}

function blockAsHtml(node: JSONContent, schema: Schema): string {
  const pmNode = schema.nodeFromJSON(node);
  return getHTMLFromFragment(Fragment.from(pmNode), schema).replace(/\r?\n/g, '&#10;');
}

function wrapStrayInlineNodes(node: JSONContent, schema: Schema): JSONContent {
  if (!node.content) return node;
  const type = node.type ? schema.nodes[node.type] : undefined;
  const content = node.content.map((child) => wrapStrayInlineNodes(child, schema));
  if (!type || type.inlineContent || type.isLeaf) return { ...node, content };
  const wrapped: JSONContent[] = [];
  let paragraph: JSONContent | null = null;
  for (const child of content) {
    const isInline = child.type === 'text' || (child.type ? !!schema.nodes[child.type]?.isInline : false);
    if (!isInline) {
      paragraph = null;
      wrapped.push(child);
    } else if (paragraph) {
      paragraph.content!.push(child);
    } else {
      paragraph = { type: 'paragraph', content: [child] };
      wrapped.push(paragraph);
    }
  }
  return { ...node, content: wrapped };
}

/** Attributes the table-of-contents extension generates on headings. Markdown cannot carry them. */
const TOC_ID_ATTRS = ['id', 'data-toc-id'];

/** `#id` targets of links in the document. Headings that are link targets must keep their id. */
function collectAnchorTargets(node: JSONContent, out = new Set<string>()): Set<string> {
  for (const mark of node.marks ?? []) {
    const href = mark.type === 'link' ? mark.attrs?.href : null;
    if (typeof href === 'string' && href.startsWith('#')) out.add(href.slice(1));
  }
  for (const child of node.content ?? []) collectAnchorTargets(child, out);
  return out;
}

/**
 * Drops generated table-of-contents ids before the round-trip comparison, so headings are written as Markdown
 * (`## Title`) instead of falling back to HTML. A heading whose id is the target of a `#…` link in the same
 * document keeps the HTML fallback, so that link keeps working after a Markdown round trip.
 */
function withoutGeneratedIds(node: JSONContent, anchorTargets: Set<string>): JSONContent {
  const attrs = node.attrs && node.type === 'heading' && !anchorTargets.has(String(node.attrs.id ?? ''))
    ? Object.fromEntries(Object.entries(node.attrs).filter(([key]) => !TOC_ID_ATTRS.includes(key)))
    : node.attrs;
  return {
    ...node,
    ...(attrs ? { attrs } : {}),
    ...(node.content ? { content: node.content.map((child) => withoutGeneratedIds(child, anchorTargets)) } : {}),
  };
}

function survivesRoundTrip(editor: Editor, node: JSONContent, markdown: string, anchorTargets = new Set<string>()): boolean {
  const manager = (editor as any).markdown;
  if (!manager) return false;
  try {
    const parsed = editor.schema.nodeFromJSON(wrapStrayInlineNodes(manager.parse(markdown), editor.schema));
    const original = editor.schema.nodeFromJSON(withoutGeneratedIds(node, anchorTargets));
    return parsed.childCount === 1 && parsed.firstChild!.eq(original);
  } catch {
    return false;
  }
}

/**
 * SECURITY: removes link marks whose href fails the URL policy from parsed Markdown, so a `javascript:` or
 * `data:text/html` href never enters the document model (rendering already neutralizes it; this keeps getJSON() clean).
 * The link text stays.
 */
function stripUnsafeLinks(node: JSONContent): JSONContent {
  const marks = node.marks?.filter((mark) => mark.type !== 'link' || sanitizeUrl(mark.attrs?.href, 'link'));
  return {
    ...node,
    ...(marks ? { marks } : {}),
    ...(node.content ? { content: node.content.map(stripUnsafeLinks) } : {}),
  };
}
export function createMarkdownDocument() {
  let editor: Editor | null = null;

  return Document.extend({
    onBeforeCreate() {
      editor = this.editor;
    },

    renderMarkdown: (node: JSONContent, helpers: { renderChild?: (child: JSONContent, index: number) => string }) => {
      const current = editor;
      const blocks = [...(node.content ?? [])];
      if (!current) return blocks.map((block, index) => helpers.renderChild?.(block, index) ?? '').join(BLOCK_SEPARATOR);
      while (blocks.length > 0 && isEmptyParagraph(blocks[blocks.length - 1], current.schema)) blocks.pop();
      const anchorTargets = collectAnchorTargets(node);
      return blocks
        .map((block, index) => {
          if (isEmptyParagraph(block, current.schema)) return EMPTY_PARAGRAPH;
          const markdown = helpers.renderChild?.(block, index) ?? '';
          return survivesRoundTrip(current, block, markdown, anchorTargets) ? markdown : blockAsHtml(block, current.schema);
        })
        .join(BLOCK_SEPARATOR);
    },
  });
}

const MARKDOWN_SIGNALS: RegExp[] = [
  /^ {0,3}#{1,6}[ \t]+\S/m,
  /^ {0,3}(```|~~~)/m,
  /^ {0,3}>[ \t]?\S/m,
  // A list needs two adjacent items: one "1. Introduction" line in the middle of copied text (PDF, Word text, e-mail) is not a list.
  /^ {0,3}[-*+][ \t]+\S[^\n]*\n[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\S/m,
  /^ {0,3}\d{1,9}[.)][ \t]+\S[^\n]*\n[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\S/m,
  /^ {0,3}([-*_])([ \t]*\1){2,}[ \t]*$/m,
  /^[ \t]*\|?[^\n|]+\|[^\n]*\n[ \t]*\|?[ \t]*:?-{3,}/m,
  /!?\[[^\]\n]+\]\([^)\s]+\)/,
  /(\*\*|__)(?=\S)[^\n]*?\S\1/,
  /~~(?=\S)[^\n]*?\S~~/,
  /`[^`\n]+`/,
];

/**
 * Pasted plain text is TEXT: <b>x</b>, <script> or &lt; typed in Notepad must stay visible characters. The Markdown parser would
 * turn raw HTML into real elements (bold, links, images ...), so tags and entity references are backslash-escaped first.
 * Left alone: fenced code, inline code (backslashes are literal there) and autolinks like <https://example.com> / <a@b.co>.
 */
const RAW_TAG = /<(?![A-Za-z][A-Za-z0-9+.-]*:[^\s<>]*>|[^\s@<>]+@[^\s@<>]+>)(?=[A-Za-z/!?])/g;
const ENTITY = /&(?=#?[A-Za-z0-9]+;)/g;
const escapeSegment = (s: string) => s.replace(RAW_TAG, '\\<').replace(ENTITY, '\\&');
export function escapeRawHtml(text: string): string {
  let fence: string | null = null;
  return text
    .split('\n')
    .map((line) => {
      const m = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
        return line;
      }
      if (m) {
        fence = m[1];
        return line;
      }
      return line.split(/(`+[^`]*`+)/).map((part, i) => (i % 2 === 1 ? part : escapeSegment(part))).join('');
    })
    .join('\n');
}
/**
 * Source code is full of characters that Markdown reads as formatting (`#` comments, `*` pointers, backticks in template
 * literals). A text with several lines that end in `;`, `{`, `}` or start with a keyword is code, not Markdown, unless it
 * carries a fenced block (an explicit Markdown signal).
 */
const CODE_LINE = /[;{}]\s*$|^\s*(?:function|const|let|var|import|export|class|def|return|if|else|for|while|switch|case|public|private|protected|static|void|using|namespace|package|#include|#define|<\?php)\b/;
const FENCE = /^ {0,3}(```|~~~)/m;
export function looksLikeCode(text: string): boolean {
  const lines = text.split(/\r\n?|\n/).filter((line) => line.trim());
  if (lines.length < 3) return false;
  const hits = lines.filter((line) => CODE_LINE.test(line)).length;
  return hits >= 3 && hits / lines.length >= 0.3;
}

export function looksLikeMarkdown(text: string): boolean {
  if (FENCE.test(text)) return true;
  if (looksLikeCode(text)) return false;
  return MARKDOWN_SIGNALS.some((signal) => signal.test(text));
}

/** Markdown keeps a single line break as a soft break inside the paragraph; a pasted text keeps it as a visible line break. */
function softBreaksToHardBreaks(node: JSONContent, inCode = false): JSONContent {
  if (!node.content) return node;
  const code = inCode || node.type === 'codeBlock';
  const content: JSONContent[] = [];
  for (const child of node.content) {
    if (!code && child.type === 'text' && child.text && /\r?\n/.test(child.text)) {
      child.text.split(/\r?\n/).forEach((part, index) => {
        if (index > 0) content.push({ type: 'hardBreak' });
        if (part) content.push({ ...child, text: part });
      });
    } else {
      content.push(softBreaksToHardBreaks(child, code));
    }
  }
  return { ...node, content };
}

/** Plain text as paragraphs, one per line, exactly like ProseMirror's own text parser but without the empty paragraph a trailing newline leaves. */
function plainTextSlice(text: string, $context: ResolvedPos, schema: Schema): Slice {
  const marks = $context.marks();
  const serializer = DOMSerializer.fromSchema(schema);
  const dom = document.createElement('div');
  for (const line of text.replace(/^(?:\r\n?|\n)+|(?:\r\n?|\n)+$/g, '').split(/(?:\r\n?|\n)+/)) {
    const p = dom.appendChild(document.createElement('p'));
    if (line) p.appendChild(serializer.serializeNode(schema.text(line, marks)));
  }
  return PMDOMParser.fromSchema(schema).parseSlice(dom, { preserveWhitespace: true, context: $context });
}

/**
 * Editors such as VS Code, Notepad++ or Sublime put syntax-colored HTML next to the plain text: a `white-space: pre` wrapper in
 * a monospace font with the theme's colors. The colors belong to the editor's theme (light text on a dark background), so
 * the text is pasted without them.
 */
export function isCodeEditorHtml(html: string): boolean {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const root = Array.from(body.children).find((el) => el.tagName !== 'META' && el.tagName !== 'STYLE');
  if (!root) return false;
  const style = root.getAttribute('style') ?? '';
  return /white-space:\s*pre/i.test(style) && /(?:mono|consolas|courier|menlo|fira|jetbrains|source code)/i.test(style);
}

const PLAIN_WRAPPER_TAGS = new Set(['META', 'DIV', 'SPAN', 'BR', 'PRE', 'CODE', 'STYLE']);

function isPlainTextWrapper(html: string): boolean {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return Array.from(doc.querySelectorAll('body *')).every((el) => PLAIN_WRAPPER_TAGS.has(el.tagName));
}

export const MarkdownPaste = Extension.create({
  name: 'markdownPaste',

  addProseMirrorPlugins() {
    const editor = this.editor;
    let shiftPaste = false;

    const toSlice = (text: string): Slice | null => {
      const manager = (editor as any).markdown;
      if (!manager || !looksLikeMarkdown(text)) return null;
      try {
        const doc = editor.schema.nodeFromJSON(wrapStrayInlineNodes(softBreaksToHardBreaks(stripUnsafeLinks(manager.parse(escapeRawHtml(text)))), editor.schema));
        doc.check();
        return Slice.maxOpen(doc.content);
      } catch {
        return null;
      }
    };

    return [
      new Plugin({
        key: new PluginKey('markdownPaste'),
        props: {
          handleDOMEvents: {
            keydown: (_view, event) => {
              shiftPaste = event.shiftKey && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'v';
              return false;
            },
          },
          clipboardTextParser: ((text: string, $context: ResolvedPos, plain: boolean) => {
            if (plain || $context.parent.type.spec.code) return undefined;
            return toSlice(text) ?? plainTextSlice(text, $context, editor.schema);
          }) as never,
          handlePaste: (view, event) => {
            const wasShift = shiftPaste;
            shiftPaste = false;
            const data = event.clipboardData;
            const html = data?.getData('text/html');
            const text = data?.getData('text/plain');
            const inCode = view.state.selection.$from.parent.type.spec.code;
            if (wasShift && text && !inCode) {
              // Paste as plain text. Dispatched WITHOUT the `uiEvent: 'paste'` meta on purpose: Tiptap's paste rules
              // (`**bold**`, `_italic_`, auto links) only run for that meta, and a literal paste must not convert text.
              const { schema } = view.state;
              const paragraphs = text.split(/\r\n?|\n/).map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line) : undefined));
              view.dispatch(view.state.tr.replaceSelection(Slice.maxOpen(Fragment.from(paragraphs))).scrollIntoView());
              return true;
            }
            if (!wasShift && !inCode && text && !html && looksLikeCode(text)) {
              // Source code from Notepad: Tiptap's paste rules would turn x into inline code and *a* into italics.
              view.dispatch(view.state.tr.replaceSelection(plainTextSlice(text, view.state.selection.$from, view.state.schema)).scrollIntoView());
              return true;
            }
            if (wasShift || !html || !text || inCode) return false;
            if (isCodeEditorHtml(html)) {
              // Code copied from an editor: the text without the editor theme's colors; no Markdown, no paste rules.
              view.dispatch(view.state.tr.replaceSelection(plainTextSlice(text, view.state.selection.$from, view.state.schema)).scrollIntoView());
              return true;
            }
            if (!isPlainTextWrapper(html)) return false;
            const slice = toSlice(text);
            if (!slice) return false;
            view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView().setMeta('uiEvent', 'paste'));
            return true;
          },
        },
      }),
    ];
  },
});

const SAFE_HREF = /^(?:https?:|mailto:|tel:|\/|#)/i;

export const MarkdownLinkInputRule = Extension.create({
  name: 'markdownLinkInputRule',

  addInputRules() {
    return [
      new InputRule({
        find: /(^|[^!\\])\[([^\]\n]+)\]\(([^)\s]+)\)$/,
        handler: ({ state, range, match }) => {
          const [, prefix, text, href] = match;
          const linkType = state.schema.marks.link;
          if (!linkType || !SAFE_HREF.test(href)) return null;
          const from = range.from + prefix.length;
          const marks = state.doc.resolve(from).marks().filter((mark) => mark.type !== linkType);
          state.tr.replaceWith(from, range.to, state.schema.text(text, [...marks, linkType.create({ href })]));
          state.tr.removeStoredMark(linkType);
          return undefined;
        },
      }),
    ];
  },
});

export { Markdown };
