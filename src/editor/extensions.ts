import Highlight from '@tiptap/extension-highlight';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import Subscript from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { CharacterCount } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { EditorOptions } from '../globalInterface';
import { AlignedBlockquote } from './extensions/alignment/alignedBlockquote';
import { AlignedHeading } from './extensions/alignment/alignedHeading';
import { AlignedParagraph } from './extensions/alignment/alignedParagraph';
import AnchorMark from './extensions/anchorMark';
import { AudioNode } from './extensions/audio';
import { ClearMarksOnEnter } from './extensions/clearFormattingOnEnter';
import { ExtendedBulletList } from './extensions/extendedBulletList';
import { ExtendedOrderedList } from './extensions/extendedOrderedList';
import { IframeNode } from './extensions/iframeNode';
import { ResizableImage } from './extensions/imageResizeExtension';
import { InsertMedia } from './extensions/media';
import { PageBreak } from './extensions/pageBreak';
import { PopupExtension } from './extensions/popup';
import TextColor from './extensions/textColor';
import { TextDirection } from './extensions/textDirection';
import { VisualBlocks } from './extensions/visualBlocks';
import { VisualCharacters } from './extensions/visualCharacters';
import { getHierarchicalIndexes, TableOfContents } from '@tiptap/extension-table-of-contents';
import Link from '@tiptap/extension-link';

// Ported & Enhanced extensions
import { CharacterLimit } from './extensions/characterLimit';
import { normalizeCharacterLimit } from './utils/characterCount';
import { KeepMediaOnType } from './extensions/mediaTyping';
import { Indent } from './extensions/indent';
import { Video } from './extensions/video';
import { TableWithAttrs, TableRowWithAttrs, TableCellWithAttrs, TableHeaderWithAttrs } from './extensions/tableAttributes';
import { FindReplace } from './extensions/findReplace';
import { Marked, type marked } from 'marked';
import { Markdown, MarkdownLinkInputRule, MarkdownPaste, createMarkdownDocument } from './extensions/markdown';
import { CodeBlockWithSyntax } from './extensions/codeBlockLowlight';
import { LineHeight } from './extensions/lineHeight';
import { SanitizePaste } from './extensions/sanitizePaste';
import { PasteIntoEmptyBlock } from './extensions/pasteIntoEmptyBlock';
import { PasteLists } from './extensions/pasteLists';
import { PasteRtf } from './extensions/pasteRtf';

export const getExtensions = (editorConfig: EditorOptions = {}) => [
    // Security: sanitizes pasted/dropped HTML before the schema parses it (see sanitizePaste.ts).
    SanitizePaste,
    createMarkdownDocument(),
    AlignedBlockquote,
    AlignedHeading,
    AlignedParagraph,
    AnchorMark,
    AudioNode,
    CharacterCount,
    CharacterLimit.configure({
        getLimit: () => normalizeCharacterLimit(editorConfig.characterLimit),
    }),
    ClearMarksOnEnter,
    CodeBlockWithSyntax,
    ExtendedBulletList,
    ExtendedOrderedList,
    FindReplace,
    Highlight.configure({ multicolor: true }),
    IframeNode,
    Indent,
    InsertMedia,
    KeepMediaOnType,
    LineHeight,
    // One Marked instance per editor: @tiptap/markdown otherwise registers every editor's tokenizers on the
    // page-wide marked singleton, which keeps removed editors in memory and shares parser state between editors.
    // The option is typed as the marked namespace; a Marked instance has every member the manager uses.
    Markdown.configure({ marked: new Marked() as unknown as typeof marked, markedOptions: { gfm: true } }),
    MarkdownLinkInputRule,
    MarkdownPaste,
    PageBreak,
    PasteIntoEmptyBlock,
    PasteLists,
    PasteRtf,
    PopupExtension,
    ResizableImage.configure({ allowBase64: true }),
    StarterKit.configure({
        document: false,
        orderedList: false,
        blockquote: false,
        bulletList: false,
        codeBlock: false,
        // Replaced by AlignedHeading / AlignedParagraph (which extend Tiptap's nodes) and by the Link configured
        // below. Registering both copies made Tiptap warn about duplicate names, ran the link autolink/paste/click
        // plugins twice and let StarterKit's Link (openOnClick: true) open a new tab on every single click.
        heading: false,
        paragraph: false,
        link: false,
    }),
    Subscript,
    Superscript,
    TableWithAttrs.configure({ resizable: true }),
    TableRowWithAttrs,
    TableCellWithAttrs,
    TableHeaderWithAttrs,
    TableOfContents.configure({
        anchorTypes: ['heading'],
        getIndex: getHierarchicalIndexes,
    }),
    TaskItem.configure({ nested: true }),
    TaskList,
    TextAlign.configure({ types: ['heading', 'paragraph', 'blockquote'] }),
    // setTextColor/unsetTextColor aliases for TextStyleKit's colour commands (no separate mark; see textColor.ts).
    TextColor,
    TextDirection,
    // Single source of inline colour / background / font family / font size (one <span style> per run).
    TextStyleKit.configure({
        lineHeight: false,
    }),
    Video,
    VisualBlocks,
    VisualCharacters,
    // Tiptap's link paste rule re-links every URL-looking text of a paste with the first href of the clipboard HTML (or the text itself),
    // which rewrites the target of `<a href="https://tracked">https://shown</a>`. Text that is already a link keeps its link.
    Link.extend({
        addPasteRules() {
            const type = this.type;
            return (this.parent?.() ?? []).map((rule) => {
                const handler = rule.handler;
                rule.handler = (props) => (props.state.doc.rangeHasMark(props.range.from, props.range.to, type) ? null : handler(props));
                return rule;
            });
        },
    }).configure({
        openOnClick: false,
        HTMLAttributes: {
            target: null,
            rel: null,
        },
    }),
];
