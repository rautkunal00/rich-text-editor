# Copy-Paste Test Case Catalogue

Generated from the Vitest JSON report of the final run (see [COPY_PASTE_TEST_REPORT.md](./COPY_PASTE_TEST_REPORT.md)). One row per test ID; `x N` means the ID is data-driven and runs N variants (payloads, formats, levels).

**Common preconditions:** a fresh editor (production extension set from `src/editor/extensions.ts`, `allowBase64Images` wired as in `initMenu.ts`) per test; clipboard events are dispatched on the editable DOM with a `FakeDataTransfer` (`tests/paste/helpers.ts`), so the full plugin chain runs. **Steps:** seed content, set selection, run copy/cut/paste (or paste a fixture from `tests/paste/fixtures.ts`). **Expected result:** the test title; assertions are made on the editor DOM, `getHTML()` and, for security cases, `getJSON()`.

**Status legend:** PASS = executed and met the expectation. KNOWN DEFECT = the test asserts the *correct* behavior with `it.fails`; it was executed, the defect reproduced (assertion fails as expected) and the run is green. It turns red once the defect is fixed.

## A. Basic operations

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| A01 | copy+paste within the same editor duplicates the selected text (replaces nothing) | 1 | PASS |  | `basic-and-state.test.ts` |
| A02 | copy between two editor instances preserves marks and leaves the source unchanged | 1 | PASS |  | `basic-and-state.test.ts` |
| A03 | cut removes the selection from the source and pastes it into the target | 1 | PASS |  | `basic-and-state.test.ts` |
| A04 | paste into an empty editor replaces the empty paragraph | 1 | PASS |  | `basic-and-state.test.ts` |
| A05 | paste into an editor with existing content inserts at the caret | 1 | PASS |  | `basic-and-state.test.ts` |
| A06 | repeated pastes append exactly one copy each time | 1 | PASS |  | `basic-and-state.test.ts` |
| A07 | copying the whole document and pasting into an empty editor reproduces it | 1 | PASS |  | `basic-and-state.test.ts` |
| A08 | partial selection across two paragraphs keeps the paragraph boundary | 1 | PASS |  | `basic-and-state.test.ts` |
| A09 | pasting over a selection replaces it | 1 | PASS |  | `basic-and-state.test.ts` |
| A10 | pasting over a bold selection with plain text: replacement text takes the surrounding formatting | 1 | PASS |  | `basic-and-state.test.ts` |
| A11 | copy with an empty selection places nothing on the clipboard | 1 | PASS |  | `basic-and-state.test.ts` |
| A12 | cut with an empty selection does not change the document | 1 | PASS |  | `basic-and-state.test.ts` |

## B. Formatting

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| B01 | bold survives copy -> paste | x 8 | PASS |  | `formatting-lists-tables.test.ts` |
| B02 | highlight keeps its colour | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B03 | heading h1 survives copy -> paste | x 6 | PASS |  | `formatting-lists-tables.test.ts` |
| B03b | a copied heading pasted into the same editor gets a new unique id (table of contents anchors stay unique) | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B04 | pasted <h1> HTML becomes a heading of that level | x 6 | PASS |  | `formatting-lists-tables.test.ts` |
| B05 | paragraphs and line breaks | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B06 | text-align left on paragraph and heading | x 4 | PASS |  | `formatting-lists-tables.test.ts` |
| B07 | font family, font size, text colour and background colour | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B08 | inline formatting across multiple paragraphs | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B09 | formatting applied to a partial selection only covers that part | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B10 | nested formatting keeps every mark | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B11 | adjacent differently formatted runs are not merged or reordered | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B12 | empty paragraphs between content are kept when pasted | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B13 | a paragraph that contains only formatted text | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B14 | unsupported formatting is dropped, its text kept (font tag, mso styles, class, unknown css) | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B15 | plain-text paste inherits the formatting at the caret (stored marks) without adding block formatting | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B16 | pasting formatted content over a differently formatted selection replaces its formatting | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B17 | line-height and indent survive copy -> paste | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| B18 | text direction (rtl) survives | 1 | PASS |  | `formatting-lists-tables.test.ts` |

## C. Lists

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| C01 | ul survives copy -> paste with item order | x 2 | PASS |  | `formatting-lists-tables.test.ts` |
| C02 | nested multi-level list keeps its structure | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C03 | mixed ordered and unordered nesting | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C04 | ordered list start number is preserved | 1 | PASS | CP-DEF-01 | `formatting-lists-tables.test.ts` |
| C05 | list style type is preserved | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C06 | partial list: two of three items | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C07 | partial text inside one list item pastes as inline text | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C08 | list with formatted text, link and image | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C09 | pasting a list into an empty paragraph | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C10 | pasting a list at the end of a paragraph inserts the whole list after it; the paragraph is untouched | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C10b | a list pasted in the MIDDLE of paragraph text keeps the default split behavior and loses nothing | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C11 | an ordered list pasted below an ordered list continues its numbering (start = previous count + 1) | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C11b | the second list is not renumbered when it carries its own start number | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C11c | pasting into the last item of a list continues that same list | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C11d | a bullet list pasted below an ordered list is not given a start attribute | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C12 | multi-line plain text pasted at the end of a list item stays inside that item, nothing lost | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C12b | multi-line plain text pasted after a list (caret in the paragraph below it) is paragraphs below the list | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C13 | task list checked state survives | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C14 | list items with indent/outdent (nested lists) can still be changed after paste | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| C15 | invalid list markup (li outside list, ul directly in ul) is repaired into valid lists | 1 | PASS |  | `formatting-lists-tables.test.ts` |

## D. Tables

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| D01 | complete table survives copy -> paste into an empty document | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D02 | header cells stay header cells | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D03 | a selected row pastes as a row-only fragment into a table (cell content, no extra table) | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D04 | a selected column copies only that column | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D05 | a single selected cell | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D06 | partial cell content (text inside one cell) pastes as text, not a table | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D07 | table with formatted text, links and images | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D08 | paste a table into an empty document: exactly one table and a trailing paragraph to keep typing | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D09 | paste a table after an existing paragraph | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D10 | pasting a table into a table cell overwrites cells from the target on and does not nest or corrupt the grid | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D11 | empty cells are kept | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D12 | merged cells (colspan/rowspan) keep their spans | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D13 | nested table inside a cell is kept or flattened without losing text | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D14 | different column widths (colwidth / col style) survive | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D15 | supported table attributes (background, border, alignment) survive | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D16 | malformed table (tr without tbody, td outside tr, unclosed cells) is repaired | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D17 | table editing commands still work on a pasted table | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D18 | cut of a whole table leaves a valid document | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D19 | copying a document that starts with a table and pasting into an empty editor leaves no stray empty paragraph | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D20 | the same paste is one undo step | 1 | PASS |  | `formatting-lists-tables.test.ts` |
| D21 | pasting a table-first slice into a NON-empty paragraph keeps that paragraph | 1 | PASS |  | `formatting-lists-tables.test.ts` |

## E. Images and links

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| E01 | an image copied inside the editor keeps src, alt and size when pasted into another editor | 1 | PASS |  | `images-and-links.test.ts` |
| E02 | pasted HTML from a web page keeps the supported image attributes and drops tracking attributes | 1 | PASS |  | `images-and-links.test.ts` |
| E03 | base64 raster data URI inside HTML is kept | 1 | PASS |  | `images-and-links.test.ts` |
| E04 | data:image/jpeg URI is accepted | x 4 | PASS |  | `images-and-links.test.ts` |
| E05 | unsafe image source (svg data URI) never reaches the document | x 5 | PASS |  | `images-and-links.test.ts` |
| E06 | a broken image URL is kept as a normal image reference (no network access, no crash) | 1 | PASS |  | `images-and-links.test.ts` |
| E07 | an image with no src is dropped | 1 | PASS |  | `images-and-links.test.ts` |
| E08 | image alignment/float style is limited to the supported values | 1 | PASS |  | `images-and-links.test.ts` |
| E09 | clipboard image file (png) is inserted as a data URI at the paste position | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E10 | clipboard image file image/jpeg is accepted | x 4 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E11 | unsupported clipboard image type image/tiff is rejected without changing the document | x 4 | PASS |  | `images-and-links.test.ts` |
| E12 | an SVG clipboard file is never stored as SVG markup or data:image/svg | 1 | PASS |  | `images-and-links.test.ts` |
| E13 | an image larger than the inline limit is rejected | 1 | PASS |  | `images-and-links.test.ts` |
| E14 | an image of exactly the limit is accepted | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E15 | several clipboard images are all inserted, rejected ones skipped | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E16 | image file together with text/html (screenshot from Office): the image wins and no HTML is pasted twice | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E17 | the image is inserted where the paste happened even if the caret moved while it was converting | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E18 | an image pasted then undone is removed | 1 | PASS | CP-DEF-02 | `images-and-links.test.ts` |
| E19 | many images (50) in one document survive a copy -> paste | 1 | PASS |  | `images-and-links.test.ts` |
| E20 | a link with formatted text keeps href and nested marks through copy -> paste | 1 | PASS |  | `images-and-links.test.ts` |
| E21 | link href with query + fragment is preserved | x 7 | PASS |  | `images-and-links.test.ts` |
| E22 | unicode in link text and href is preserved | 1 | PASS |  | `images-and-links.test.ts` |
| E23 | special characters in link text are not interpreted as markup | 1 | PASS |  | `images-and-links.test.ts` |
| E24 | unsafe link protocol (javascript:) is rejected; the link text stays | x 12 | PASS |  | `images-and-links.test.ts` |
| E25 | target and rel from the source page: target=_blank always comes with rel noopener | 1 | PASS |  | `images-and-links.test.ts` |
| E26 | a link pasted over selected text is a pasted link (the selection is replaced) | 1 | PASS |  | `images-and-links.test.ts` |
| E27 | plain-text URL paste is linked or kept as text, never as an active unsafe URL | 1 | PASS |  | `images-and-links.test.ts` |
| E28 | paste of a URL over selected text turns the selection into a link (Tiptap link paste) or replaces it, never loses the text | 1 | PASS |  | `images-and-links.test.ts` |

## F. External applications

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| F01 | Microsoft Word: text kept, supported structure kept, nothing active | x 8 | PASS |  | `formats-and-compat.test.ts` |
| F02 | Microsoft Word: Office/Google plumbing never reaches the document | x 8 | PASS |  | `formats-and-compat.test.ts` |
| F03 | Word: heading, bold/italic runs, list and table become editor nodes; Word font and colour are kept as inline style | 1 | PASS |  | `formats-and-compat.test.ts` |
| F04 | Word: justified paragraph alignment is kept | 1 | PASS |  | `formats-and-compat.test.ts` |
| F05 | Word: the Symbol-font bullet glyph from a pasted list paragraph is not duplicated as text | 1 | PASS |  | `formats-and-compat.test.ts` |
| F06 | Excel: grid dimensions, header bold and merged cell colspan | 1 | PASS |  | `formats-and-compat.test.ts` |
| F07 | Google Docs: wrapper <b font-weight:normal> must not make everything bold; h2 and centered/colored run survive | 1 | PASS |  | `formats-and-compat.test.ts` |
| F08 | Outlook: safelinks URL is preserved verbatim (query string intact) | 1 | PASS |  | `formats-and-compat.test.ts` |
| F09 | web page: link keeps href, class/id/data-* attributes are dropped | 1 | PASS |  | `formats-and-compat.test.ts` |
| F10 | Notepad (plain text only): lines become paragraphs, CR LF normalised | 1 | PASS |  | `formats-and-compat.test.ts` |
| F11 | pasting each external payload after another keeps both (no state leak between pastes) | 1 | PASS |  | `formats-and-compat.test.ts` |
| F12 | <div><p>x</p></div> pasted into an empty editor yields exactly one paragraph, no empty ones | 1 | PASS | CP-DEF-03 | `formats-and-compat.test.ts` |
| F13 | nested wrapper divs do not add empty paragraphs | 1 | PASS | CP-DEF-03 | `formats-and-compat.test.ts` |
| F14 | the web page fixture (wrapper div around heading/paragraph) starts with its heading | 1 | PASS | CP-DEF-03 | `formats-and-compat.test.ts` |
| F20 | copy puts both text/html and text/plain on the clipboard, in sync | 1 | PASS |  | `formats-and-compat.test.ts` |
| F21 | copied HTML is a clean fragment (no document wrapper, scripts, editor chrome classes or contenteditable) | 1 | PASS |  | `formats-and-compat.test.ts` |
| F22 | table copied from the editor is plain <table> HTML that spreadsheet apps can read, and tab separated text | 1 | PASS |  | `formats-and-compat.test.ts` |
| F23 | copied unicode/emoji text is byte-identical in text/plain | 1 | PASS |  | `formats-and-compat.test.ts` |
| F24 | what the editor copies can be pasted back into an editor and re-copied without growth or change (stable) | 1 | PASS |  | `formats-and-compat.test.ts` |

## G. Clipboard formats

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| G01 | text/html wins over text/plain when both carry the same content | 1 | PASS |  | `formats-and-compat.test.ts` |
| G02 | text/html is used and text/rtf is ignored when both are present | 1 | PASS |  | `formats-and-compat.test.ts` |
| G03 | text/rtf alone is not supported: nothing is inserted and the event is left to the browser | 1 | PASS |  | `formats-and-compat.test.ts` |
| G04 | text/plain alone is inserted as paragraphs | 1 | PASS |  | `formats-and-compat.test.ts` |
| G05 | empty html string falls back to text/plain | 1 | PASS |  | `formats-and-compat.test.ts` |
| G06 | html with no readable content falls back to nothing without crashing | 1 | PASS |  | `formats-and-compat.test.ts` |
| G07 | completely empty clipboard changes nothing | 1 | PASS |  | `formats-and-compat.test.ts` |
| G08 | missing clipboardData object (older browsers) is ignored | 1 | PASS |  | `formats-and-compat.test.ts` |
| G09 | unknown custom clipboard types are ignored, known ones used | 1 | PASS |  | `formats-and-compat.test.ts` |
| G10 | text/html that is only a plain-text wrapper (<pre>, from code editors) with Markdown text/plain is parsed as Markdown | 1 | PASS |  | `formats-and-compat.test.ts` |
| G11 | Markdown in text/plain becomes formatted content (heading, bold, list, link) | 1 | PASS |  | `formats-and-compat.test.ts` |
| G11b | the same text pasted normally is converted (control for G12) | 1 | PASS |  | `formats-and-compat.test.ts` |
| G12 | Ctrl+Shift+V pastes text/plain literally (no Markdown conversion) | 1 | PASS |  | `formats-and-compat.test.ts` |
| G12b | Ctrl+Shift+V also bypasses Tiptap paste rules (**bold**, auto links) and keeps lines as paragraphs | 1 | PASS |  | `formats-and-compat.test.ts` |
| G12c | a normal paste after a literal paste is converted again (shift state does not stick) | 1 | PASS |  | `formats-and-compat.test.ts` |
| G13 | Markdown syntax in text/plain cannot smuggle active content | 1 | PASS |  | `formats-and-compat.test.ts` |
| G14 | Markdown is not applied inside a code block | 1 | PASS |  | `formats-and-compat.test.ts` |
| G15 | malformed HTML (unclosed tags) is repaired into a valid document without throwing | x 8 | PASS |  | `formats-and-compat.test.ts` |
| G16 | unsupported elements/attributes in html are removed but their text content is kept | 1 | PASS |  | `formats-and-compat.test.ts` |
| G17 | data-driven: every clipboard format combination yields a valid document and the expected winner | 1 | PASS |  | `formats-and-compat.test.ts` |
| G18 | FakeDataTransfer reports the types a browser would (guards the harness itself) | 1 | PASS |  | `formats-and-compat.test.ts` |
| G19 | raw HTML in plain text stays literal text even when the same text contains Markdown | 1 | PASS |  | `formats-and-compat.test.ts` |
| G19b | the same through the HTML-wrapper path used by code editors | 1 | PASS |  | `formats-and-compat.test.ts` |
| G19c | fenced and inline code keep their markup unchanged (no stray backslashes); autolinks still work | 1 | PASS |  | `formats-and-compat.test.ts` |
| G19d | a less-than sign that is not a tag, and text with backslashes, are untouched | 1 | PASS |  | `formats-and-compat.test.ts` |
| G19e | the manual test file 01-notepad-plain-text.txt pasted whole keeps section 5 as text | 1 | PASS |  | `formats-and-compat.test.ts` |

## H. Special characters and boundaries

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| H01 | text/plain unicode + multilingual is preserved byte-for-byte | x 4 | PASS |  | `basic-and-state.test.ts` |
| H02 | HTML entities are decoded to characters, not shown literally | 1 | PASS |  | `basic-and-state.test.ts` |
| H03 | text that looks like markup in text/plain stays text | 1 | PASS |  | `basic-and-state.test.ts` |
| H04 | non-breaking spaces are kept as characters | 1 | PASS |  | `basic-and-state.test.ts` |
| H05 | tabs and runs of spaces in text/plain survive | 1 | PASS |  | `basic-and-state.test.ts` |
| H06 | CRLF, LF and CR line endings in text/plain become paragraph boundaries | 1 | PASS |  | `basic-and-state.test.ts` |
| H07 | blank line in text/plain yields an empty paragraph | 1 | PASS |  | `basic-and-state.test.ts` |
| H08 | <br> inside a paragraph is kept as a hard break | 1 | PASS |  | `basic-and-state.test.ts` |
| H09 | paste at the beginning of the document | 1 | PASS |  | `basic-and-state.test.ts` |
| H10 | paste at the middle of a word splits nothing and inserts in place | 1 | PASS |  | `basic-and-state.test.ts` |
| H11 | paste at the end of the document | 1 | PASS |  | `basic-and-state.test.ts` |
| H12 | paste a block into the middle of formatted text splits the paragraph and keeps formatting on both halves | 1 | PASS |  | `basic-and-state.test.ts` |
| H13 | paste into an empty paragraph between two paragraphs | 1 | PASS |  | `basic-and-state.test.ts` |
| H14 | whitespace-only text/plain is inserted as-is and does not crash | 1 | PASS |  | `basic-and-state.test.ts` |
| H15 | whitespace-only HTML does not create content or throw | 1 | PASS |  | `basic-and-state.test.ts` |
| H16 | paste inside a list item keeps the item and its list | 1 | PASS |  | `basic-and-state.test.ts` |
| H17 | paste inside a table cell stays in that cell | 1 | PASS |  | `basic-and-state.test.ts` |
| H18 | paste across a formatting boundary (selection spanning plain and bold) replaces both | 1 | PASS |  | `basic-and-state.test.ts` |

## I. Large and complex content

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| I01 | large text document (2 000 paragraphs, ~120 kB) pastes completely and quickly | 1 | PASS |  | `large-and-integrity.test.ts` |
| I02 | large plain text (5 000 lines) pastes completely and quickly | 1 | PASS |  | `large-and-integrity.test.ts` |
| I03 | deeply nested lists (60 levels) keep their text and structure | 1 | PASS |  | `large-and-integrity.test.ts` |
| I04 | deeply nested blockquotes and inline marks | 1 | PASS |  | `large-and-integrity.test.ts` |
| I05 | large table (150 x 10) keeps every cell and its order | 1 | PASS |  | `large-and-integrity.test.ts` |
| I06 | document with 25 tables | 1 | PASS |  | `large-and-integrity.test.ts` |
| I07 | document with 300 images (data URIs and URLs) | 1 | PASS |  | `large-and-integrity.test.ts` |
| I08 | 50 repeated copy -> paste operations: exact linear growth, no corruption, bounded time | 1 | PASS |  | `large-and-integrity.test.ts` |
| I09 | copying a document back into itself 6 times doubles it each time (2^n) with consistent structure | 1 | PASS |  | `large-and-integrity.test.ts` |
| I10 | complex mixed document (headings, marks, lists, links, images, tables) survives copy -> paste unchanged | 1 | PASS |  | `large-and-integrity.test.ts` |
| I11 | editor state stays usable after a large paste (typing, undo, selection) | 1 | PASS |  | `large-and-integrity.test.ts` |

## J. Invalid and unsupported content

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| J01 | unknown elements: handled gracefully, existing content intact, document valid | x 12 | PASS |  | `formats-and-compat.test.ts` |
| J02 | text of unsupported elements survives | 1 | PASS |  | `formats-and-compat.test.ts` |
| J03 | 1000 nested wrappers keep their text and do not overflow the stack | 1 | PASS |  | `formats-and-compat.test.ts` |
| J03b | 3000 nested wrappers: content is kept, no stack overflow, document unchanged elsewhere | 1 | PASS |  | `formats-and-compat.test.ts` |
| J03c | deep nesting of real structure (lists, blockquotes, inline marks) beyond the limit keeps all text | 1 | PASS |  | `formats-and-compat.test.ts` |
| J03d | limitDepth leaves shallow content byte-identical and collapses only what is deeper than the limit into text | 1 | PASS |  | `formats-and-compat.test.ts` |
| J03e | content above the limit is untouched when something deeper exists elsewhere | 1 | PASS |  | `formats-and-compat.test.ts` |
| J04 | HTML over the size limit is rejected as a whole and the document is unchanged | 1 | PASS |  | `formats-and-compat.test.ts` |
| J05 | sanitizeHTML boundary: input of exactly the limit is accepted, one more is rejected | 1 | PASS |  | `formats-and-compat.test.ts` |
| J06 | a failed/odd paste can be undone to the original document | 1 | PASS |  | `formats-and-compat.test.ts` |

## K. Security and sanitization

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| K01 | script element | x 56 | PASS |  | `security.test.ts` |
| K02 | script element (text/html only, caret in empty paragraph) | x 56 | PASS |  | `security.test.ts` |
| K03 | script element pasted as a Word-style CF_HTML fragment | x 56 | PASS |  | `security.test.ts` |
| K04 | script element pasted over a selection | x 56 | PASS |  | `security.test.ts` |
| K05 | payload copied out of the editor and pasted again stays safe (round trip) | 1 | PASS |  | `security.test.ts` |
| K10 | plain text "<script>window.__pwned=1</script>" never becomes active content (DOM and serialized HTML) | x 13 | PASS |  | `security.test.ts` |
| K11 | markup in text/plain is inserted as visible text, not parsed | 1 | PASS |  | `security.test.ts` |
| K12 | text/html wrapper that hides a payload in text/plain only: html path wins and is sanitized | 1 | PASS |  | `security.test.ts` |
| K13 | Markdown link "[x](javascript:window.__pwned=1)" is rejected in the internal document too | x 2 | PASS | CP-SEC-01 | `security.test.ts` |
| K20 | nothing executes after pasting every payload and clicking/hovering every link and image | 1 | PASS |  | `security.test.ts` |
| K21 | canary self-check: an unsanitized javascript: iframe DOES execute here, so a silent K20 pass is meaningful | 1 | PASS |  | `security.test.ts` |
| K30 | external links never keep target=_blank without rel=noopener | 1 | PASS |  | `security.test.ts` |
| K31 | allowed video embeds are rebuilt with the hardened sandbox, not the pasted attributes | 1 | PASS |  | `security.test.ts` |
| K32 | a pasted <style>/<link> cannot restyle the host page | 1 | PASS |  | `security.test.ts` |
| K33 | pasted ids/classes cannot clash with the host page (id is namespaced or dropped for non-headings) | 1 | PASS |  | `security.test.ts` |

## L. Undo, redo, editor state

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| L01 | a single undo reverts a whole paste; redo reapplies it | 1 | PASS |  | `basic-and-state.test.ts` |
| L02 | undo after replacing a selection restores the original text | 1 | PASS |  | `basic-and-state.test.ts` |
| L03 | consecutive pastes are undone one by one in reverse order | 1 | PASS |  | `basic-and-state.test.ts` |
| L04 | paste after undo discards the redo stack | 1 | PASS |  | `basic-and-state.test.ts` |
| L05 | paste after undo and redo behaves like a normal paste | 1 | PASS |  | `basic-and-state.test.ts` |
| L06 | paste is ignored in read-only mode (document unchanged) | 1 | PASS |  | `basic-and-state.test.ts` |
| L07 | the editor created with disabled:true rejects paste | 1 | PASS |  | `basic-and-state.test.ts` |
| L08 | pasting into one of two instances does not touch the other | 1 | PASS |  | `basic-and-state.test.ts` |
| L09 | the caret is placed after the pasted content | 1 | PASS |  | `basic-and-state.test.ts` |
| L10 | caret after a block paste lands in the last pasted block | 1 | PASS |  | `basic-and-state.test.ts` |
| L11 | the paste transaction is flagged as a paste (uiEvent) so history/UI can distinguish it | 1 | PASS |  | `basic-and-state.test.ts` |
| L12 | fires exactly one update event for one paste | 1 | PASS |  | `basic-and-state.test.ts` |
| L13 | cut then undo restores the cut content | 1 | PASS |  | `basic-and-state.test.ts` |

## M. Output and data integrity

| ID | Scenario / expected result | Variants | Status | Defect | File |
|---|---|---|---|---|---|
| M01 | Microsoft Word: output is valid, loads back, and reaches a fixpoint after one cycle | x 8 | PASS |  | `large-and-integrity.test.ts` |
| M02 | copy -> paste never adds duplicate or empty formatting wrappers | 1 | PASS |  | `large-and-integrity.test.ts` |
| M03 | pasting the same fragment 20 times then serializing yields exactly 20 copies of it (no loss, no extra) | 1 | PASS |  | `large-and-integrity.test.ts` |
| M04 | serialized HTML contains only supported elements | 1 | PASS |  | `large-and-integrity.test.ts` |
| M05 | getContent-style output (sanitizeHTML of getHTML) equals getHTML for pasted supported content | 1 | PASS |  | `large-and-integrity.test.ts` |
| M06 | whitespace and entities do not drift over 5 serialize/load cycles | 1 | PASS |  | `large-and-integrity.test.ts` |
| M07 | pasted content does not change unrelated document parts | 1 | PASS |  | `large-and-integrity.test.ts` |
| M08 | the document model JSON of a pasted fragment equals that of the same content loaded via setContent | 1 | PASS |  | `large-and-integrity.test.ts` |
| M09 | character count stays consistent with the visible text after paste | 1 | PASS |  | `large-and-integrity.test.ts` |
| M10 | finds the content objects this guard is meant to check (self-test) | 1 | PASS |  | `schema-guard.test.ts` |
| M11 | \extensions\images.ts uses existing type resizableImage | x 7 | PASS |  | `schema-guard.test.ts` |
