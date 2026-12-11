# Copy Paste Test Files

Sample files for **manual** copy/paste testing of the Wolken rich text editor. Each file holds a mix of formatting, structure and special content, with sections labelled so you can tell what you are copying and what to look for after pasting.

Fill in the results in **`00-test-checklist.csv`** (open it in Excel; columns *Result* and *Actual / notes* are yours).

## How to test

1. Run the editor (`npm start`, or the demo page / your host app) and click inside it.
2. Open a file below in the application named in the table.
3. Select the part you want (or `Ctrl+A`), copy (`Ctrl+C`), click in the editor and paste (`Ctrl+V`).
4. Compare the result with the **Expected in the editor** column. Also try:
   - paste into an **empty** editor, into the **middle of a paragraph**, **over a selection**, inside a **list item** and inside a **table cell**;
   - **Ctrl+Z / Ctrl+Y** right after pasting (one paste = one undo step);
   - **Ctrl+Shift+V** (paste as plain text: no Markdown or formatting conversion);
   - the **Source** view (`</>` button) or `getContent()` to see the saved HTML.
5. For editor -> other app: select content in the editor, copy, and paste into Word, Excel, Outlook, Notepad, Google Docs. Everything the editor supports should arrive with its formatting; plain-text targets get plain text.

## Files

| File | Open with | What it contains | Expected in the editor |
|---|---|---|---|
| `01-notepad-plain-text.txt` | **Notepad** | Paragraphs, blank lines, tabs, multiple spaces, Unicode / emoji / RTL / CJK, Markdown-looking text, markup-looking text, URLs, a 600-character line, whitespace-only lines | Lines become paragraphs; tabs and spaces kept; Unicode and emoji exact; the Markdown section is **converted** (headings, lists, bold) on a normal paste and stays literal with Ctrl+Shift+V; `<b>`, `<script>`, `<img onerror>` and `&lt;` stay **visible text**, never real elements, **also when you paste the whole file at once** (Markdown and markup in the same paste) |
| `01b-plain-text-unix-LF-no-BOM.txt` | Notepad | Unix (LF) line endings, no BOM | Same paragraphs as with Windows line endings; no stray characters at the start |
| `02-markdown.md` | Notepad / VS Code | Headings, bold/italic, nested lists, ordered list starting at 5, task list, links, code fence, table, unsafe Markdown links | Normal paste: formatted content. A list starting at 5 shows 5, 6. `[bad link](javascript:...)` keeps the text but has **no working link**. Raw HTML in the file (`<b>`, `<sub>`, `<img onerror>`) stays **visible text**. Ctrl+Shift+V: raw Markdown text |
| `03-wordpad-rich-text.rtf` | **WordPad** or Word | Bold/italic/underline/strike, colors, highlight, fonts and sizes, alignment, indent, bullets, numbering, table, hyperlink, Unicode, a small picture | Bold, italic, underline, strike, sub/sup, colors, highlight, font family and size, alignment, lists, table and link are kept. Picture: kept or dropped depending on what WordPad puts on the clipboard (note which) |
| `04-web-page-formatted.html` | **Edge / Chrome / Firefox** | Everything a real web page has: wrapper divs, headings 1-6, all inline formats, CSS colors/fonts/sizes, alignment, lists (nested, start at 5, Roman, checklist), tables (merged, nested, with images), links, images (base64 and relative files), quote, code, special characters, YouTube embed, forms, `marquee`, `details` | All supported formatting kept; **no empty paragraph above the first heading** despite the wrapper divs; `class`, `id`, `data-*` gone; list starting at 5 starts at 5; merged cells keep colspan/rowspan; YouTube embed kept, other iframe, form controls, `marquee` dropped (text kept) |
| `05-hostile-content-security-test.html` | **Edge / Chrome / Firefox** | 19 attack payloads (script, `onerror`, `javascript:` in many disguises, SVG, iframes, object/embed, forms, style/link/meta/base, CSS overlays, mutation XSS, ...). Each sits in a **sandboxed frame, so the page itself is safe to open** | **Security check.** Click inside a frame, `Ctrl+A`, `Ctrl+C`, paste into the editor. PASS = no alert box, no redirect, nothing reacts to hover/click, and the Source view has no `script`, `on...=`, `javascript:`, `svg`, foreign `iframe`, `style`, `url()`, `position:fixed`. Harmless text may remain |
| `06-word-document.docx` | **Microsoft Word** | Title, Heading 1-3, inline formats, colors, highlight, fonts, sizes, small caps, alignment, indent/spacing, soft line breaks, bullets (3 levels), numbered list (3 levels), a list starting at 5, table (header shading, merged cells), hyperlinks, picture with alt text, Unicode/RTL/emoji, tab separated text, quote, page break | Headings, formats, colors, fonts, alignment, tables (incl. merged cells), links, images kept. No `mso-*`/`Mso` classes or Office XML in the Source view. **Lists copied from Word may arrive as paragraphs with a bullet glyph or as real lists: record which** |
| `07-excel-spreadsheet.xlsx` | **Microsoft Excel** | Sheet *Sales*: merged title, bold white-on-blue header, currency, percent, dates, formulas, red negative numbers, yellow fill, wrapped cell, merged cell, empty cells. Sheet *Unicode and special*. Sheet *Wide 12x30* (360 cells) | Pasted as a table with the same rows/columns; header bold and shaded; cell backgrounds and text colors kept; merged cells keep colspan; formulas arrive as their values; empty cells stay empty; the 12x30 range arrives complete |
| `08-powerpoint-presentation.pptx` | **Microsoft PowerPoint** | Title slide; bullets (3 levels), numbered points, bold/italic/underline/red text, Unicode; a table; a filled shape | Text keeps bullets/levels and inline formatting; the table arrives as a table; shapes give their text |
| `09-pdf-document.pdf` | **Edge / Chrome / Adobe Reader** | 2 pages: fonts, colors, wrapped paragraph, bullets, numbered list, a drawn table, link, special characters, 2 columns, monospaced code | Plain text only: each PDF line is a **separate line/paragraph** (hard breaks), no formatting. Table arrives as text rows. Special characters exact |
| `10-data.csv`, `10b-data.tsv` | **Excel** (double-click) or Notepad | Commas inside quotes, a line break inside a cell, quotes, Unicode, empty cell | From Excel: a table. From Notepad: raw text with commas / tabs kept exactly |
| `11-outlook-email.eml` | **Outlook** or Windows Mail (opens as an editable draft) | Rich email: link with query string, bold/italic/underline, red text, nested bullets, numbered list, table, signature, emoji, quoted reply | Link keeps its full URL, lists and table kept, colors kept; `WordSection1`, `Mso...` classes and Office tags gone |
| `12-code-sample.js` | **Notepad**, VS Code, Notepad++ | Tab and space indented code, markup-looking strings | Pasted as text, indentation kept, no HTML interpretation; in a code block nothing is converted |
| `13-data.json`, `14-config.xml` | Notepad / VS Code | JSON and XML with `<b>`, CDATA, entities | Pasted as visible text (markup is not interpreted) |
| `img-sample.png / .jpg / .gif / .bmp` | **Paint**, Photos, or any image viewer | Colored images labelled with their format | Select the image (Paint: Select all, copy), paste: an image appears (becomes an inline `data:image/...` image). Also **drag the file onto the editor** and use **Insert image** |
| `img-tiny-48x48.png`, `img-large-1600x1000.png` | Paint / Photos | Very small and large images | Both paste; the large one may be slow but must not freeze or crash the editor |
| `img-sample.svg` | Browser | A simple SVG | Pasting/dropping the file gives a **PNG** picture, never SVG markup |
| `DO-NOT-OPEN-IN-BROWSER-img-hostile.svg` | **Do not double-click.** Only drag it onto the editor | SVG with `onload` and `<script>` that pop up alerts if executed | Dropping/pasting it must **not show an alert**, and nothing SVG or script ends up in the Source view |

## What the editor is expected to keep or drop

| Kept | Dropped / neutralised |
|---|---|
| Headings 1-6, paragraphs, line breaks, blockquote, code and pre, horizontal rule | `class`, `id` (except generated heading ids), `data-*`, `tabindex`, `contenteditable`, Office `mso-*` styles and tags |
| Bold, italic, underline, strike, subscript, superscript, highlight | `<script>`, `<style>`, `<link>`, `<meta>`, `<base>`, forms and inputs (except checkbox in task lists), `<object>`, `<embed>`, `<svg>`, `<math>`, `<marquee>`, `<details>` |
| Text and background color, font family, font size, line height, text alignment, indent | Unsupported CSS (shadows, transforms, letter spacing, `position:fixed`, `url(...)`, `expression(...)`) |
| Bullet, numbered (any start number, Roman/letter styles), task and nested lists | Event handlers (`onclick`, `onerror`, `onload`, ...) |
| Tables with header cells, colspan, rowspan, background, borders, column widths | `javascript:`, `vbscript:`, `data:text/html`, `file:` URLs (link text stays, link removed) |
| Links (http, https, mailto, tel, relative, `#anchor`), images (http(s), base64 raster) | Iframes other than YouTube / Vimeo (those are rebuilt with a safe sandbox) |
| Unicode, emoji, RTL text, non-breaking spaces | Content nested deeper than 256 levels is flattened to text |

## Known behaviors to expect (not failures)

- **Paste from Word lists** may arrive as paragraphs starting with a bullet character instead of real lists (depends on what Word puts on the clipboard). Record what you see.
- **Pasting a table into a table cell** overwrites cells from that cell onward (like Excel) instead of nesting.
- **Plain text containing Markdown** is converted on a normal paste. Use Ctrl+Shift+V for literal text.
- **PDF text** keeps the PDF's hard line breaks.
- **Initial `content` (set via attribute)** drops empty paragraphs; **setContent** keeps them.
- Pasting **text/rtf alone** (nothing else on the clipboard) is ignored; apps normally also put HTML or plain text next to RTF.

## File notes

- The `.docx`, `.xlsx`, `.pptx`, `.pdf`, `.rtf` and `.eml` files were generated programmatically and checked for structural validity (zip, XML well-formedness, PDF cross-reference offsets, RTF braces). They were **not opened in Microsoft Office in the generation environment**. If Office reports a problem opening one, tell us which file, because that is a bug in the sample, not in the editor.
- `04-web-page-formatted.html` refers to `img-sample.png`, `img-sample.jpg` and `img-sample.gif` by relative path: keep the files together in this folder.
- To test large documents, select all in `07-excel-spreadsheet.xlsx` sheet *Wide 12x30* (360 cells), or paste the same copied content many times into one editor.
