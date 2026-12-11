# Copy-Paste Test Report

Scope: automated coverage of copy, cut and paste in the Wolken rich text editor (Tiptap v3 / ProseMirror). Per-test detail is in [COPY_PASTE_TEST_CASES.md](./COPY_PASTE_TEST_CASES.md).

## 1. What the editor does (analysis result)

| Area | Finding |
|---|---|
| Editor | Tiptap 3.35.1 on ProseMirror, extension set in `src/editor/extensions.ts`. |
| Paste pipeline | `paste` event -> `ResizableImage` handler (`extensions/images.ts`, clipboard image files) -> `PasteIntoEmptyBlock` / `PasteLists` / Markdown handlers (`handlePaste`) -> `SanitizePaste` (`transformPastedHTML` = `sanitizeHTML` + depth cap) -> schema parse -> transaction -> Tiptap paste rules and `PasteLists` numbering continuation. |
| Formats | `text/html` is used when present; `text/plain` is the fallback and is parsed as Markdown unless Ctrl/Cmd+Shift+V; `text/rtf` is not read; image files are converted to `data:` URIs (raster only, 10 MB limit, SVG is rasterized, never stored). |
| Sanitization | DOMPurify allow-list, URL policy (`security/urlPolicy.ts`), CSS policy, iframe allow-list (YouTube/Vimeo only, rebuilt sandbox), 50M character limit, 256-level nesting cap. |
| Existing tests | Vitest + jsdom (`tests/editor.test.ts`, `tests/sanitizer.security.test.ts`), Playwright parity suites (`tests/e2e`), browser security checks (`tests/browser`). |

## 2. Files

Test code created:

- `tests/paste/helpers.ts`, `fixtures.ts`: `FakeDataTransfer`, editor factory, `paste`/`copy`/`cut` dispatchers, normalized-HTML compare, active-content scanner, jsdom layout shims; Word, Excel, PowerPoint, Outlook, Google Docs/Sheets, web page and Notepad payloads.
- `tests/paste/basic-and-state.test.ts` (A, H, L), `formatting-lists-tables.test.ts` (B, C, D), `images-and-links.test.ts` (E), `formats-and-compat.test.ts` (F, G, J), `security.test.ts` (K), `large-and-integrity.test.ts` (I, M), `schema-guard.test.ts` (M).
- `tests/e2e/paste.spec.ts`: real Ctrl+C / Ctrl+X / Ctrl+V with the system clipboard (Chromium-family, serial).
- `tests/e2e/paste-synthetic.spec.ts`: `ClipboardEvent` + `DataTransfer` in the page, all four browser engines.
- `tests/e2e/paste-extra.spec.ts`: SVG clipboard file rasterization, mouse-selected table cells, drag and drop.
- `docs/COPY_PASTE_TEST_CASES.md`, this report.

Production files changed (each after approval, each covered by regression tests):

| File | Change |
|---|---|
| `extensions/images.ts` | CP-DEF-02: insert `resizableImage`, not `image`. |
| `extensions/extendedOrderedList.ts` | CP-DEF-01: `start` attribute (not Tiptap's `type`, which would change stored HTML). |
| `extensions/alignment/alignedParagraph.ts` | CP-DEF-03: a `<div>` with block children is transparent (direct-children check, linear on deep input). |
| `extensions/markdown.ts` | CP-SEC-01: unsafe link hrefs stripped from pasted Markdown. Q6: Ctrl/Cmd+Shift+V inserts literal text without Tiptap paste rules. |
| `extensions/sanitizePaste.ts` | L1: `limitDepth` collapses nesting deeper than 256 levels to text. |
| `extensions/pasteIntoEmptyBlock.ts` (new) | Q4: closed block slice replaces an empty paragraph. |
| `extensions/pasteLists.ts` (new) | Q1: foreign list pasted at the end of a paragraph is inserted whole. Q2: ordered list pasted below another continues numbering. |
| `extensions.ts` | registers the two new extensions. |

Config: `vitest.config.ts` (`testTimeout: 20_000`, `fileParallelism: false`, see section 6).

## 3. Execution summary

| Suite | Command | Total | Passed | Failed | Not executed |
|---|---|---|---|---|---|
| Existing Vitest (2 files) | `npm test` | 189 | 189 | 0 | 0 |
| New Vitest (7 files) | `npm test` | 555 | 555 | 0 | 0 |
| **All Vitest** | `npm test` | **744** | **744** | **0** | 0 |
| All Playwright, 4 projects (chrome, msedge, firefox, webkit), incl. visual and contract snapshots | `npx playwright test` | 592 | 569 | 0 | 23 skipped (pre-existing perf skips, Chromium-only clipboard spec on other engines, 1 Firefox `fixme`) |
| Build | `npm run build` | passes (sass, tsc, vite ESM and UMD) | | | |

`npm test` was green in 3 consecutive runs after the config change. Playwright ran once over all 592 tests.

### Coverage by section (new Vitest tests, data-driven variants included)

| Section | Tests | IDs |
|---|---|---|
| A Basic operations | 12 | A01-A12 |
| B Formatting | 39 | B01-B18 |
| C Lists | 21 | C01-C15 |
| D Tables | 21 | D01-D21 |
| E Images and links | 58 | E01-E28 |
| F External applications | 33 | F01-F14, F20-F24 |
| G Clipboard formats | 33 | G01-G19e |
| H Special characters and boundaries | 21 | H01-H18 |
| I Large and complex | 11 | I01-I11 |
| J Invalid and unsupported | 21 | J01-J06 |
| K Security | 248 | K01-K33 |
| L Undo, redo, state | 13 | L01-L13 |
| M Output and integrity | 24 | M01-M11 |

### End-to-end tests

| File | Scenarios | Engines | Result |
|---|---|---|---|
| `paste.spec.ts` | rich HTML, malicious HTML, copy/paste between editors + undo, cut, Markdown and Ctrl+Shift+V, PNG on the system clipboard | Chrome, Edge | all PASS (skipped on Firefox/WebKit by design) |
| `paste-synthetic.spec.ts` | rich HTML (no leading empty paragraph), malicious HTML, Markdown with unsafe link, image file, editor-to-editor | Chrome, Edge, Firefox, WebKit | all PASS |
| `paste-extra.spec.ts` | SVG file rasterized to PNG (no SVG/script in content), Shift+click cell range copy, mouse drag cell range copy, drop of rich and hostile HTML | all four (drag: not Firefox, see below) | all PASS |

## 4. Defects and findings (all fixed)

| ID | Severity | Description | Tests |
|---|---|---|---|
| CP-DEF-02 | High | Clipboard images were never inserted (`'image'` vs `resizableImage`, `RangeError: Unknown node type`). | E09-E18, e2e PNG, T6 guard |
| CP-DEF-01 | Medium | `<ol start="5">` lost its start number. First attempt (spreading all parent attributes) also added `type="I"` to stored HTML and broke the golden contract snapshot; the final fix adds `start` only. | C04 |
| CP-DEF-03 | Low-Medium | A `<div>` wrapping blocks left an empty paragraph before it. | F12-F14 |
| CP-SEC-01 | Low | Markdown paste stored `javascript:` / `data:text/html` hrefs in `getJSON()`. | K13 |
| Q1 | Low | List pasted at the end of a paragraph merged its first item into the paragraph. | C10, C10b |
| Q2 | Low | Ordered list pasted below another restarted at 1. | C11-C11d |
| Q4 | Low | Whole-document copy starting with a table left a stray empty paragraph when pasted into an empty editor. | D19-D21 |
| Q6 | Low | Ctrl+Shift+V still converted `**bold**` via Tiptap paste rules. | G12, G12b, G12c |
| CP-DEF-04 | Medium | Found by manual testing with the sample file: pasted plain text that also contained Markdown (heading, bold, list) had its HTML-looking text parsed as real HTML (`<b>` became bold, links and images became elements). The earlier tests only pasted markup-looking text without Markdown in the same paste. Fix: `escapeRawHtml` in `markdown.ts`. | G19-G19e |
| L1 | Medium | About 3000 nested wrapper levels overflowed the stack in ProseMirror's DOM parser and aborted the paste. | J03b-J03e |

Re-diagnosed during the work: Q3 (multi-line plain text in a list item) was a test artifact. The old test put the caret in Tiptap's trailing empty paragraph. With the caret really inside a list item the text correctly stays in that item (C12, C12b).

Security result: across 248 security tests, the real-browser malicious-paste tests (4 engines for the synthetic one) and the drop test, no script, handler, active URL, SVG, disallowed iframe or CSS injection reached the DOM, `getHTML()` or (after CP-SEC-01) the internal document. The execution canary is verified to detect execution.

## 5. Behavior that is intentional and only documented

| Item | Why it stays |
|---|---|
| Pasting a table into a table cell overwrites cells from that cell on (D10) | prosemirror-tables semantics, same as Excel. |
| Copying part of a list item and pasting into an empty paragraph keeps the list wrapper (C07) | ProseMirror closed-slice fit; the paste of exact internal copies is deliberately not altered (`data-pm-slice` is respected by `PasteLists`). |
| Initial `content` drops empty paragraphs while `setContent` keeps them (H13) | `sanitizeHTML` default `dropEmptyBlocks` is a WAF-trap countermeasure; changing it changes stored output. |
| `text/rtf` alone is ignored (G03) | Browsers always provide HTML or plain text next to RTF; an RTF parser would be a large new dependency. |
| Multi-line plain text pasted inside a list item stays inside that item (C12) | Standard ProseMirror behavior. |
| Content nested deeper than 256 levels is collapsed to text (J03b-J03e) | Browsers' HTML parsers stop at 512; real documents never get close. |

## 6. Impact on existing functionality

- Existing Vitest suites: 189/189 pass. Existing Playwright suites on chrome, msedge, firefox and webkit including visual and golden-output snapshots: no failures. The golden-output test caught the first CP-DEF-01 attempt before it shipped.
- `vitest.config.ts`: `testTimeout: 20_000` and `fileParallelism: false`. With the new heavy suites running in parallel on a machine with about 1.4 GB free RAM, the existing 2 MB sanitizer performance test (10 s assertion, 1.7 s alone) exceeded its limit in 4 of 9 runs; sequential files fix it (about 90 s total). No assertion was changed.
- Paste-specific behavior changes (Q1, Q2, Q4, Q6, L1) apply to foreign HTML and plain text; content copied from a ProseMirror editor (`data-pm-slice`) keeps its exact semantics.

## 7. Limitations and manual tests

| Scenario | Status | Recommendation |
|---|---|---|
| Live Word, Excel, PowerPoint, Outlook, Google Docs/Sheets, Notepad clipboard, both directions | NOT EXECUTED with real applications | Automated tests must not depend on them; payload fixtures cover the inbound side (F01-F11) and clipboard inspection the outbound side (F20-F24). Run a manual smoke test per release. |
| Real OS-clipboard keystroke e2e on Firefox and WebKit | NOT EXECUTED (browsers cannot seed `text/html` on the clipboard in tests) | Covered by `paste-synthetic.spec.ts` with real `ClipboardEvent` objects in all four engines. |
| Mouse-drag selection of table cells in Firefox | Skipped (`test.fixme`) | Playwright's synthetic drag does not create a cell selection in Firefox; Shift+click variant (T4b) covers it in all engines. |
| Timing thresholds | Loose (10-20 s) | They catch quadratic behavior only. |

## 8. How to run

```
npm test                                   # all Vitest suites, including tests/paste
npx vitest run tests/paste                 # copy-paste suites only
npm run build && npx playwright test tests/e2e/paste.spec.ts tests/e2e/paste-synthetic.spec.ts tests/e2e/paste-extra.spec.ts
```

## 9. Real-application round (Word, Excel, PowerPoint, Chrome, WordPad)

Method: `node tests/realpaste/run.mjs [filter]` (Windows, Office, headed Chrome). For each sample file it copies from the real application through COM (Word, Excel, PowerPoint) or Chrome (Ctrl+A, Ctrl+C), then pastes with a genuine Ctrl+V into the built editor and writes HTML, screenshot and the clipboard formats to `test-results/realpaste/`. The captured clipboards are stored in `tests/paste/real/` and asserted by `tests/paste/real-applications.test.ts` (R01-R72).

| ID | Source | Failure found | Fix |
|---|---|---|---|
| RA-01 | Excel, PowerPoint | Pasted as one bitmap (the clipboard also carries a picture; the picture won over the HTML) | `images.ts`: the picture is used only when the HTML has no content of its own |
| RA-02 | Word, Outlook, PowerPoint | Lists arrived as paragraphs with a glyph (`·`, `o`, `1.`) | `pasteCleanup.ts`: `mso-list` and `mso-special-format` paragraphs become nested `ul`/`ol` (start number and numbering style kept) |
| RA-03 | Excel | Cell fills and white header text lost (class styles in `<style>`, color on `<td>`) | class rules inlined; text color/font moved from block/cell onto the text |
| RA-04 | Word | Highlight, shading, header fill lost (`background:` shorthand); thick black borders on sides Word marked `none` | shorthand normalized; 4-side borders reduced to one border |
| RA-05 | Word | Quote style, page break lost | `MsoQuote` to blockquote, page break element |
| RA-06 | Web | Roman numerals, checklists lost; text of `details`/`summary`/`section` ran together | `type` attribute, task lists, block elements become `div` |
| RA-07 | Web, any | `<font>`, `bgcolor`, `align`, `valign` dropped | converted to styles |
| RA-08 | Plain text | Markdown file did not convert (image node outside a paragraph, rejected as invalid); images lost; soft line breaks collapsed; trailing newline left an empty paragraph | `markdown.ts`, `imageResizeExtension.ts` (Markdown image support) |
| RA-09 | Plain text | Source code and PDF text converted as Markdown (a backtick pair, one `1.` line) | code detection; a list needs two adjacent items; code is pasted literally |
| RA-10 | VS Code style HTML | Theme colors pasted | themed monospace `white-space: pre` HTML pasted as plain text |
| RA-11 | WordPad | Only the plain text arrived (`text/rtf` ignored) | `rtf.ts` + `pasteRtf.ts` convert RTF (formatting, lists, tables, links, pictures) |
| RA-12 | Any | Link whose text looks like another URL got its target rewritten by Tiptap's link paste rule | `extensions.ts`: text that already is a link keeps it |

### Known issues (rare cases)

| Item | Why |
|---|---|
| Word/Excel colors given as theme colors are pasted as the resolved RGB, not as theme references | the clipboard holds RGB only |
| A table pasted into a table cell overwrites cells (unchanged) | prosemirror-tables semantics |
| Two adjacent Word lists that both start at 1, pasted together, continue numbering | `PasteLists` continues an ordered list directly below another |
| A cell border that is visible on only one side is dropped | the editor stores one border for all four sides |
| RTF: embedded WMF/EMF pictures, headers/footers, footnotes and multi-byte code pages (Shift-JIS, GBK) without `\u` escapes are skipped | needs binary converters; WordPad and Word write `\u` escapes |
| Outlook was checked through Word's rendering of the e-mail HTML (no Outlook profile on the test machine); PDF through its extracted text (viewer cannot be scripted) | environment |
| Markdown pasted with a list `5.` directly below another list continues that list | CommonMark semantics |
