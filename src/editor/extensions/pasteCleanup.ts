/**
 * Paste normalization: turns the markup that real applications put on the clipboard into the markup the editor
 * schema understands, BEFORE sanitizeHTML runs (see sanitizePaste.ts). It is a structure step, not a security step:
 * its output is always sanitized afterwards, and it only ever moves, wraps or renames nodes of an inert DOMParser document.
 *
 * What it fixes (each one was a real failure when pasting from Word, Excel, PowerPoint, Outlook and web pages):
 *  - Word / Outlook lists: `<p style="mso-list:l0 level2 lfo1">` with a bullet glyph or "1." label become real nested
 *    `<ul>` / `<ol>` (start number and numbering style kept).
 *  - Class based styles (`.xl65{background:#FFFF00}` in Excel's `<style>`) are copied onto the elements, because
 *    `<style>` itself is removed by the sanitizer.
 *  - `background:` shorthand, `bgcolor`, `align`, `valign` and `<font>` become the CSS the editor stores.
 *  - Word quote style, page breaks, spacing runs, `<o:p>`.
 *  - Block elements the schema has no node for (`details`, `summary`, `section`, `marquee`, ...) become `div`, so their
 *    text does not run together with the text around them.
 *  - Checkbox lists (GitHub, Notion, Google Docs checklists) become task lists; `<ol type="I">` keeps its numbering style.
 */

import { MAX_HTML_LENGTH } from './sanitizer';
const MSO_LIST = /mso-list:\s*l(\d+)\s+level(\d+)(?:\s+lfo(\d+))?/i;
const MSO_LIST_IGNORE = /mso-list:\s*ignore/i;
const NBSP = '\u00a0';

/** Elements without a schema node whose text must stay in its own block. They become `div`. */
const BLOCK_TO_DIV = [
  'details', 'summary', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'main', 'hgroup', 'address',
  'form', 'fieldset', 'legend', 'dl', 'dd', 'dt', 'center', 'menu', 'dir', 'optgroup',
];

const MARK_COLOR = /^(?:#[0-9a-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|[a-z]+)$/i;
const FONT_SIZES_PT = [0, 7.5, 10, 12, 13.5, 18, 24, 36];

function parseDeclarations(style: string): [string, string][] {
  const out: [string, string][] = [];
  let current = '';
  let depth = 0;
  let quote = '';
  const flush = () => {
    const colon = current.indexOf(':');
    if (colon > 0) out.push([current.slice(0, colon).trim().toLowerCase(), current.slice(colon + 1).trim()]);
    current = '';
  };
  for (const ch of style) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      flush();
      continue;
    }
    current += ch;
  }
  flush();
  return out;
}

const serialize = (decls: [string, string][]) => decls.map(([p, v]) => `${p}: ${v}`).join('; ');

function getStyle(el: Element): [string, string][] {
  return parseDeclarations(el.getAttribute('style') ?? '');
}

function setStyleProp(el: Element, prop: string, value: string, overwrite = false): void {
  const decls = getStyle(el);
  const index = decls.findIndex(([p]) => p === prop);
  if (index >= 0) {
    if (!overwrite) return;
    decls[index][1] = value;
  } else decls.push([prop, value]);
  el.setAttribute('style', serialize(decls));
}

/* ------------------------------ class styles ------------------------------ */

/** `.xl65 { ... }`, `td.xl65 { ... }`: class rules of the pasted document's own <style> blocks (Office "Mso*" classes excluded). */
function collectClassRules(doc: Document): Map<string, [string, string][]> {
  const rules = new Map<string, [string, string][]>();
  for (const style of Array.from(doc.querySelectorAll('style'))) {
    const css = (style.textContent ?? '').replace(/<!--|-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
      for (const selector of match[1].split(',')) {
        const m = /^\s*(?:[a-z][a-z0-9]*)?\.([A-Za-z_][\w-]*)\s*$/.exec(selector);
        if (!m || /^mso/i.test(m[1])) continue;
        const decls = parseDeclarations(match[2]).filter(([p]) => !p.startsWith('mso-'));
        rules.set(m[1], [...(rules.get(m[1]) ?? []), ...decls]);
      }
    }
  }
  return rules;
}

function inlineClassStyles(doc: Document): void {
  const rules = collectClassRules(doc);
  if (!rules.size) return;
  for (const el of Array.from(doc.body.querySelectorAll('[class]'))) {
    const fromClasses: [string, string][] = [];
    for (const cls of Array.from(el.classList)) fromClasses.push(...(rules.get(cls) ?? []));
    if (!fromClasses.length) continue;
    const own = getStyle(el);
    const ownProps = new Set(own.map(([p]) => p));
    // Inline declarations win over class rules; for shorthand/longhand pairs the class rule is dropped when the element sets either.
    const kept = fromClasses.filter(([p]) => !ownProps.has(p) && !(p === 'border' && [...ownProps].some((o) => o.startsWith('border'))));
    if (kept.length) el.setAttribute('style', serialize([...kept, ...own]));
  }
}

/* --------------------------- style normalization --------------------------- */

function isColor(scratch: HTMLElement, value: string): boolean {
  scratch.style.color = '';
  scratch.style.color = value;
  return scratch.style.color !== '';
}

function normalizeStyles(doc: Document): void {
  const scratch = doc.createElement('span');
  for (const el of Array.from(doc.body.querySelectorAll('[style]'))) {
    const decls = getStyle(el);
    const out: [string, string][] = [];
    for (let [prop, value] of decls) {
      if (prop.startsWith('mso-') || prop.startsWith('-')) continue;
      value = value.replace(/\bwindowtext\b/gi, '#000000').replace(/\bwindow\b/gi, '#ffffff');
      if (prop === 'background') {
        const color = value.split(/\s+/).find((token) => MARK_COLOR.test(token) && token !== 'none' && isColor(scratch, token));
        if (color && color !== 'transparent') out.push(['background-color', color]);
        continue;
      }
      if (prop === 'text-align' && /^(?:start|general|initial|inherit|-webkit-auto)$/i.test(value)) continue;
      out.push([prop, value]);
    }
    if (out.length) el.setAttribute('style', serialize(out));
    else el.removeAttribute('style');
  }
}

/** Legacy presentational attributes (Excel, old HTML e-mail, `<font>`) as the CSS the editor stores. */
function convertLegacyAttributes(doc: Document): void {
  const scratch = doc.createElement('span');
  for (const el of Array.from(doc.body.querySelectorAll('[align], [valign], [bgcolor]'))) {
    const tag = el.tagName;
    const align = (el.getAttribute('align') ?? '').toLowerCase();
    if (/^(?:left|center|right|justify)$/.test(align)) {
      if (tag === 'TABLE') {
        if (align === 'center') setStyleProp(el, 'margin-left', 'auto'), setStyleProp(el, 'margin-right', 'auto');
      } else if (tag !== 'IMG') setStyleProp(el, 'text-align', align);
    }
    const valign = (el.getAttribute('valign') ?? '').toLowerCase();
    if ((tag === 'TD' || tag === 'TH') && /^(?:top|middle|bottom)$/.test(valign)) setStyleProp(el, 'vertical-align', valign);
    const bg = el.getAttribute('bgcolor');
    if (bg) {
      const value = /^[0-9a-f]{6}$/i.test(bg) ? `#${bg}` : bg;
      if (isColor(scratch, value)) setStyleProp(el, 'background-color', value);
    }
  }
  // Excel marks numbers with x:num and aligns them right unless a class/inline style says otherwise.
  for (const cell of Array.from(doc.body.querySelectorAll('td'))) {
    if (!cell.hasAttribute('x:num') && !cell.hasAttribute('x:fmla')) continue;
    if (!getStyle(cell).some(([p]) => p === 'text-align') && !cell.hasAttribute('align')) setStyleProp(cell, 'text-align', 'right');
  }
}

/* ---------------------------------- borders --------------------------------- */

interface BorderSide {
  width?: string;
  style?: string;
  color?: string;
}

const BORDER_STYLE = /^(?:none|hidden|solid|dotted|dashed|double|groove|ridge|inset|outset)$/i;
const BORDER_WIDTH = /^(?:thin|medium|thick|0|[\d.]+(?:px|pt|em|rem|cm|mm|in|pc)?)$/i;
const BORDER_PROP = /^border(?:-(?:top|right|bottom|left))?(?:-(?:width|style|color))?$/;
const SIDES = ['top', 'right', 'bottom', 'left'] as const;

function splitTokens(value: string): string[] {
  return value.match(/(?:[^\s(]+|\([^)]*\))+/g) ?? [];
}

function parseBorderShorthand(value: string): BorderSide {
  const side: BorderSide = { style: 'none' };
  for (const token of splitTokens(value)) {
    if (BORDER_STYLE.test(token)) side.style = token.toLowerCase();
    else if (BORDER_WIDTH.test(token)) side.width = token;
    else side.color = token;
  }
  return side;
}

/** Expands the 1-4 value syntax of border-width / border-style / border-color to [top, right, bottom, left]. */
function expandBox(value: string): string[] {
  const v = splitTokens(value);
  if (!v.length) return [];
  return [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]];
}

/**
 * Cell borders: Word, Excel and Outlook describe each of the four sides (`border-left:none; border-top:solid 1pt`). The editor
 * stores one border per table / cell and always draws every side, so a half-described border came out as thick black lines on
 * the "none" sides. The four sides are reduced to one border: kept when at least two sides are visible, dropped otherwise.
 */
function normalizeBorders(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll('table, td, th'))) {
    const decls = getStyle(el);
    if (!decls.some(([prop]) => BORDER_PROP.test(prop))) continue;
    const sides: BorderSide[] = SIDES.map(() => ({}));
    for (const [prop, value] of decls) {
      if (!BORDER_PROP.test(prop)) continue;
      const m = /^border(?:-(top|right|bottom|left))?(?:-(width|style|color))?$/.exec(prop)!;
      const target = m[1] ? [SIDES.indexOf(m[1] as (typeof SIDES)[number])] : [0, 1, 2, 3];
      if (!m[2]) {
        for (const i of target) sides[i] = parseBorderShorthand(value);
      } else {
        const values = m[1] ? [value] : expandBox(value);
        target.forEach((i, n) => {
          const v = m[1] ? values[0] : values[i] ?? values[n];
          if (v !== undefined) sides[i][m[2] as 'width' | 'style' | 'color'] = v;
        });
      }
    }
    const visible = sides.filter((s) => s.style && !/^(?:none|hidden)$/.test(s.style) && !/^0(?:px|pt)?$/.test(s.width ?? ''));
    const rest = decls.filter(([prop]) => !BORDER_PROP.test(prop));
    if (visible.length >= 2) {
      const first = visible[0];
      const color = first.color && !/^currentcolor$/i.test(first.color) ? first.color : '#000000';
      rest.push(['border-color', color], ['border-width', first.width ?? '1px'], ['border-style', 'solid']);
    }
    if (rest.length) el.setAttribute('style', serialize(rest));
    else el.removeAttribute('style');
  }
}

/* ------------------------- inherited text formatting ------------------------- */

const HOISTED = new Set(['color', 'font-family', 'font-size']);
const CARRIER = 'td, th, p, div, li, blockquote, h1, h2, h3, h4, h5, h6, ul, ol, table, tbody, thead, tfoot, tr';
const CARRIER_TAGS = new Set(CARRIER.toUpperCase().split(/,\s*/));

/**
 * Text color, font family and font size are stored on a text run (`<span style>`), never on a block or table cell. Excel puts
 * `color:white` on the `<td>` (white text on a dark header), Outlook puts `color:#1F497D` on the `<p>`. Those styles were
 * dropped, leaving white-on-dark cells unreadable. They move down onto the text they colored.
 */
function hoistTextStyles(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll(CARRIER))) {
    const decls = getStyle(el);
    // A heading's size and family belong to its level; only a color is kept.
    const heading = /^H[1-6]$/.test(el.tagName);
    const picked = decls.filter(([prop, value]) => (heading ? prop === 'color' : HOISTED.has(prop)) && !/^(?:inherit|initial|unset)$/i.test(value));
    if (!picked.length) continue;
    el.setAttribute('style', serialize(decls.filter(([prop]) => !HOISTED.has(prop))));
    if (!el.getAttribute('style')) el.removeAttribute('style');
    let run: Node[] = [];
    const flush = () => {
      if (!run.length) return;
      if (run.some((n) => n.nodeType === 1 || (n.textContent ?? '').trim())) {
        const span = doc.createElement('span');
        span.setAttribute('style', serialize(picked));
        run[0].parentNode!.insertBefore(span, run[0]);
        for (const n of run) span.appendChild(n);
      }
      run = [];
    };
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 1 && CARRIER_TAGS.has((child as Element).tagName)) {
        flush();
        // The nearer declaration wins, so the child keeps what it sets itself.
        const own = getStyle(child as Element);
        const ownProps = new Set(own.map(([p]) => p));
        const inherited = picked.filter(([p]) => !ownProps.has(p));
        if (inherited.length) (child as Element).setAttribute('style', serialize([...inherited, ...own]));
      } else if (child.nodeType === 1 || child.nodeType === 3) run.push(child);
    }
    flush();
  }
}

/** Word writes "Automatic" text color as `color:black; mso-color-alt:windowtext`: that is the default color, not a choice. */
function dropAutomaticColors(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll('[style*="mso-color-alt"]'))) {
    const decls = getStyle(el).filter(([prop, value]) => !(prop === 'color' && /^(?:black|#000000?|windowtext)$/i.test(value)));
    if (decls.length) el.setAttribute('style', serialize(decls));
    else el.removeAttribute('style');
  }
}

function convertFontTags(doc: Document): void {
  for (const font of Array.from(doc.body.querySelectorAll('font'))) {
    const span = doc.createElement('span');
    const color = font.getAttribute('color');
    const face = font.getAttribute('face');
    const size = font.getAttribute('size');
    const style: [string, string][] = [];
    if (color) style.push(['color', color]);
    if (face) style.push(['font-family', face]);
    if (size) {
      const n = parseInt(size, 10);
      const level = /^[+-]/.test(size) ? 3 + n : n;
      const pt = FONT_SIZES_PT[Math.min(7, Math.max(1, level))];
      if (pt) style.push(['font-size', `${pt}pt`]);
    }
    for (const [p, v] of getStyle(font)) style.push([p, v]);
    if (style.length) span.setAttribute('style', serialize(style));
    while (font.firstChild) span.appendChild(font.firstChild);
    font.replaceWith(span);
  }
}

/* ------------------------------ Office specifics ------------------------------ */

/** `<o:p>`, `<w:*>`, `<v:*>` ... : keep the children, drop the element. `<xml>` islands are removed. */
function unwrapOfficeTags(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll('xml'))) el.remove();
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (!el.tagName.includes(':')) continue;
    if (/^(?:V:|W:|X:|M:)/i.test(el.tagName)) {
      el.remove();
      continue;
    }
    el.replaceWith(...Array.from(el.childNodes));
  }
}

const REPEATED_SPACES = /^[ \u00a0]+$/;
/** Word writes runs of spaces and tabs as `<span style="mso-spacerun:yes">` / `mso-tab-count` spans with plain spaces. */
function preserveSpaceRuns(doc: Document): void {
  for (const span of Array.from(doc.body.querySelectorAll('span[style*="mso-spacerun"], span[style*="mso-tab-count"]'))) {
    const text = span.textContent ?? '';
    if (REPEATED_SPACES.test(text)) span.textContent = NBSP.repeat(Math.max(1, text.length));
  }
}

function isOrderedLabel(label: string): boolean {
  return /^\(?(?:\d+|[a-z]+)[.)]$/i.test(label);
}

function romanToNumber(roman: string): number {
  const values: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  let total = 0;
  const chars = roman.toLowerCase().split('');
  chars.forEach((ch, i) => {
    const value = values[ch] ?? 0;
    total += value < (values[chars[i + 1]] ?? 0) ? -value : value;
  });
  return total;
}

interface OrderedKind {
  style: string;
  start: number;
}

function orderedKind(label: string): OrderedKind {
  const core = label.replace(/[().]/g, '');
  if (/^\d+$/.test(core)) return { style: 'decimal', start: parseInt(core, 10) };
  const lower = core === core.toLowerCase();
  if (/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv)$/i.test(core) && core.length > 1) {
    return { style: lower ? 'lower-roman' : 'upper-roman', start: romanToNumber(core) };
  }
  if (core.toLowerCase() === 'i') return { style: lower ? 'lower-roman' : 'upper-roman', start: 1 };
  return { style: lower ? 'lower-alpha' : 'upper-alpha', start: core.toLowerCase().charCodeAt(0) - 96 };
}

/** Removes the bullet/number label element (and wrappers that only held it) and returns its text. */
function removeListLabel(root: Element, marker: Element | undefined): string {
  if (!marker) return '';
  const label = (marker.textContent ?? '').replace(/[\s\u00a0]+/g, '');
  let node: Element = marker;
  // Drop wrappers that only held the label (`<span style="font-family:Symbol">`).
  while (node.parentElement && node.parentElement !== root && node.parentElement.tagName === 'SPAN' && !(node.parentElement.textContent ?? '').replace(/[\s\u00a0]+/g, '').replace(label, '')) {
    node = node.parentElement;
  }
  node.remove();
  return label;
}

/** One paragraph of a list that an Office application wrote as plain paragraphs. */
interface ListItemSource {
  el: Element;
  /** Nesting level, 1 based. */
  level: number;
  /** Paragraphs with the same id belong to the same list. */
  id: string;
  label: string;
}

interface ListFrame {
  el: HTMLElement;
  level: number;
  id: string;
  ordered: boolean;
}

function buildLists(doc: Document, items: ListItemSource[]): void {
  const anchor = items[0].el;
  const parent = anchor.parentNode!;
  const stack: ListFrame[] = [];
  const roots: HTMLElement[] = [];
  for (const { el: p, level, id, label } of items) {
    const ordered = isOrderedLabel(label);
    while (stack.length && stack[stack.length - 1].level > level) stack.pop();
    let top = stack[stack.length - 1];
    if (top && top.level === level && (top.id !== id || top.ordered !== ordered)) {
      stack.pop();
      top = stack[stack.length - 1];
    }
    if (!top || top.level < level) {
      const list = doc.createElement(ordered ? 'ol' : 'ul');
      if (ordered) {
        const kind = orderedKind(label);
        if (kind.start !== 1) list.setAttribute('start', String(kind.start));
        if (kind.style !== 'decimal') list.setAttribute('style', `list-style-type: ${kind.style}`);
      }
      if (!top) roots.push(list);
      else {
        let li = top.el.lastElementChild;
        if (!li) li = top.el.appendChild(doc.createElement('li'));
        li.appendChild(list);
      }
      top = { el: list, level, id, ordered };
      stack.push(top);
    }
    const li = doc.createElement('li');
    const inner = doc.createElement('p');
    const align = getStyle(p).find(([prop]) => prop === 'text-align');
    if (align) inner.setAttribute('style', `text-align: ${align[1]}`);
    while (p.firstChild) inner.appendChild(p.firstChild);
    li.appendChild(inner);
    top.el.appendChild(li);
  }
  for (const root of roots) parent.insertBefore(root, anchor);
  for (const { el } of items) el.remove();
}

const isParagraphLike = (node: Node): node is Element => node.nodeType === 1 && ((node as Element).tagName === 'P' || (node as Element).tagName === 'DIV');

function isWordListParagraph(node: Node): node is Element {
  if (!isParagraphLike(node)) return false;
  const style = node.getAttribute('style') ?? '';
  return MSO_LIST.test(style) && !MSO_LIST_IGNORE.test(style);
}

function wordItem(p: Element): ListItemSource {
  const m = MSO_LIST.exec(p.getAttribute('style') ?? '')!;
  const marker = Array.from(p.querySelectorAll('span')).find((span) => MSO_LIST_IGNORE.test(span.getAttribute('style') ?? ''));
  return { el: p, level: parseInt(m[2], 10), id: `${m[1]}/${m[3] ?? ''}`, label: removeListLabel(p, marker) };
}

const PPT_MARKER = /mso-special-format:\s*["']?(?:bullet|numbullet)/i;

function pptMarker(node: Node): Element | undefined {
  if (!isParagraphLike(node)) return undefined;
  return Array.from(node.querySelectorAll('span[style*="mso-special-format"]')).find((span) => PPT_MARKER.test(span.getAttribute('style') ?? ''));
}

function marginLeftPt(el: Element): number {
  const m = /margin-left:\s*(-?[\d.]+)(in|pt|cm|mm|px)?/i.exec(el.getAttribute('style') ?? '');
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const unit = (m[2] ?? 'px').toLowerCase();
  return unit === 'in' ? n * 72 : unit === 'cm' ? n * 28.35 : unit === 'mm' ? n * 2.835 : unit === 'px' ? n * 0.75 : n;
}

/** Runs of consecutive list paragraphs inside one container, found with `isItem`, converted by `toItems`. */
function convertRuns(doc: Document, selector: string, isItem: (node: Node) => boolean, toItems: (run: Element[]) => ListItemSource[]): void {
  const containers = new Set<Node>();
  for (const el of Array.from(doc.body.querySelectorAll(selector))) {
    if (isItem(el) && el.parentNode) containers.add(el.parentNode);
  }
  for (const container of containers) {
    let run: Element[] = [];
    const flush = () => {
      if (run.length) buildLists(doc, toItems(run));
      run = [];
    };
    for (const node of Array.from(container.childNodes)) {
      if (isItem(node)) run.push(node as Element);
      else if (node.nodeType === 8 || (node.nodeType === 3 && !(node.textContent ?? '').trim())) continue;
      else flush();
    }
    flush();
  }
}

function convertWordLists(doc: Document): void {
  convertRuns(doc, '[style*="mso-list"]', isWordListParagraph, (run) => run.map(wordItem));
}

/** PowerPoint: `<div style="margin-left:.38in;text-indent:-.31in"><span style="mso-special-format:bullet">•</span>text</div>`. The indent is the level. */
function convertPowerPointLists(doc: Document): void {
  convertRuns(doc, 'div, p', (node) => !!pptMarker(node), (run) => {
    const indents = Array.from(new Set(run.map((el) => Math.round(marginLeftPt(el))))).sort((a, b) => a - b);
    return run.map((el) => ({
      el,
      level: indents.indexOf(Math.round(marginLeftPt(el))) + 1,
      id: 'ppt',
      label: removeListLabel(el, pptMarker(el)),
    }));
  });
}
function convertWordStyles(doc: Document): void {
  for (const p of Array.from(doc.body.querySelectorAll('p.MsoQuote, p.MsoIntenseQuote'))) {
    const quote = doc.createElement('blockquote');
    const inner = doc.createElement('p');
    while (p.firstChild) inner.appendChild(p.firstChild);
    quote.appendChild(inner);
    p.replaceWith(quote);
    // Consecutive quote paragraphs form one quote.
    const prev = quote.previousElementSibling;
    if (prev && prev.tagName === 'BLOCKQUOTE') {
      while (quote.firstChild) prev.appendChild(quote.firstChild);
      quote.remove();
    }
  }
}

const BREAK_BEFORE = /page-break-before:\s*always|break-before:\s*(?:page|always)/i;
const BREAK_AFTER = /page-break-after:\s*always|break-after:\s*(?:page|always)/i;
const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, div, li, blockquote, pre, table';

function pageBreakElement(doc: Document): HTMLElement {
  const pb = doc.createElement('div');
  pb.setAttribute('data-page-break', '');
  pb.className = 'page-break';
  return pb;
}

function convertPageBreaks(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll('[style*="page-break"], [style*="break-before"], [style*="break-after"]'))) {
    const style = el.getAttribute('style') ?? '';
    const before = BREAK_BEFORE.test(style);
    const after = BREAK_AFTER.test(style);
    if (!before && !after) continue;
    // Word writes the break as a loose <span><br style="page-break-before:always"></span> between two paragraphs.
    if (el.tagName === 'BR') {
      let top: Element = el;
      while (top.parentElement && top.parentElement !== doc.body && /^(?:SPAN|B|I|U|FONT|A)$/.test(top.parentElement.tagName) && Array.from(top.parentElement.childNodes).every((n) => n === top || (n.nodeType === 3 && !(n.textContent ?? '').trim()))) top = top.parentElement;
      if (top.parentElement === doc.body) {
        top.replaceWith(pageBreakElement(doc));
        continue;
      }
    }
    const isBlock = el.matches(BLOCK_SELECTOR);
    const block = isBlock ? el : el.closest(BLOCK_SELECTOR);
    if (!block || !block.parentNode || block.closest('table, li')) continue;
    const blank = (block.textContent ?? '').replace(/[\s\u00a0]+/g, '') === '' && !block.querySelector('img, table, hr');
    if (blank) {
      block.replaceWith(pageBreakElement(doc));
    } else if (isBlock) {
      if (before) block.before(pageBreakElement(doc));
      if (after) block.after(pageBreakElement(doc));
    } else if (before && el.tagName === 'BR') {
      // A break in the middle of a paragraph: split it into two paragraphs around a page break.
      const tail = block.cloneNode(false) as Element;
      // Climb to the direct child of the block.
      let top: Node = el;
      while (top.parentNode && top.parentNode !== block) top = top.parentNode;
      let node: Node | null = top.nextSibling;
      while (node) {
        const next = node.nextSibling;
        tail.appendChild(node);
        node = next;
      }
      top.parentNode!.removeChild(top);
      block.after(pageBreakElement(doc));
      block.nextSibling!.after(tail);
    }
  }
}

/* ---------------------------------- HTML ---------------------------------- */

function convertBlocksToDiv(doc: Document): void {
  for (const el of Array.from(doc.body.querySelectorAll(BLOCK_TO_DIV.join(',')))) {
    const div = doc.createElement('div');
    const style = getStyle(el);
    if (el.tagName === 'CENTER') style.push(['text-align', 'center']);
    if (el.tagName === 'DD') style.push(['margin-left', '40px']);
    if (style.length) div.setAttribute('style', serialize(style));
    while (el.firstChild) div.appendChild(el.firstChild);
    el.replaceWith(div);
  }
}

const LIST_TYPE_ATTR: Record<string, string> = { '1': 'decimal', a: 'lower-alpha', A: 'upper-alpha', i: 'lower-roman', I: 'upper-roman' };

function convertListTypeAttributes(doc: Document): void {
  for (const list of Array.from(doc.body.querySelectorAll('ol[type], ul[type]'))) {
    const type = list.getAttribute('type') ?? '';
    const css = list.tagName === 'OL' ? LIST_TYPE_ATTR[type] : /^(?:disc|circle|square)$/i.test(type) ? type.toLowerCase() : undefined;
    if (css) setStyleProp(list, 'list-style-type', css);
    list.removeAttribute('type');
  }
}

function firstCheckbox(li: Element): HTMLInputElement | null {
  for (const child of Array.from(li.children)) {
    if (child.tagName === 'INPUT' && (child.getAttribute('type') ?? '').toLowerCase() === 'checkbox') return child as HTMLInputElement;
    if (child.tagName === 'LABEL' || child.tagName === 'P' || child.tagName === 'DIV') {
      const nested = child.firstElementChild;
      if (nested && nested.tagName === 'INPUT' && (nested.getAttribute('type') ?? '').toLowerCase() === 'checkbox') return nested as HTMLInputElement;
    }
    // Only the leading element counts.
    if (child.tagName !== 'SPAN') break;
  }
  return null;
}

function convertTaskLists(doc: Document): void {
  for (const ul of Array.from(doc.body.querySelectorAll('ul'))) {
    const items = Array.from(ul.children).filter((c) => c.tagName === 'LI');
    if (!items.length || ul.getAttribute('data-type') === 'taskList') continue;
    const boxes = items.map(firstCheckbox);
    if (boxes.some((box) => !box)) continue;
    ul.setAttribute('data-type', 'taskList');
    ul.removeAttribute('style');
    items.forEach((li, i) => {
      const box = boxes[i]!;
      li.setAttribute('data-type', 'taskItem');
      li.setAttribute('data-checked', box.hasAttribute('checked') || (box as HTMLInputElement).checked ? 'true' : 'false');
      li.removeAttribute('style');
      const holder = box.parentElement!;
      box.remove();
      // `<label><input></label>` left empty by the removal.
      if (holder !== li && !holder.textContent?.trim() && !holder.children.length) holder.remove();
    });
  }
}

/** A `<span>` that holds only white space (Chrome wraps stray spaces with the copied computed style) is plain text. */
function flattenBlankSpans(doc: Document): void {
  for (const span of Array.from(doc.body.querySelectorAll('span'))) {
    if (span.children.length === 0 && span.textContent && /^[ \t\r\n]+$/.test(span.textContent) && span.hasAttribute('style')) {
      span.replaceWith(doc.createTextNode(span.textContent));
    }
  }
}

export function cleanPastedHTML(html: string): string {
  // Content copied from ProseMirror (this editor, Tiptap) already is schema shaped.
  if (!html || html.length > MAX_HTML_LENGTH || html.includes('data-pm-slice')) return html;
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, 'text/html');
  } catch {
    return html;
  }
  if (!doc.body) return html;
  try {
    inlineClassStyles(doc);
    unwrapOfficeTags(doc);
    convertWordLists(doc);
    convertPowerPointLists(doc);
    convertWordStyles(doc);
    convertLegacyAttributes(doc);
    convertFontTags(doc);
    dropAutomaticColors(doc);
    normalizeStyles(doc);
    normalizeBorders(doc);
    hoistTextStyles(doc);
    preserveSpaceRuns(doc);
    convertPageBreaks(doc);
    convertBlocksToDiv(doc);
    convertListTypeAttributes(doc);
    convertTaskLists(doc);
    flattenBlankSpans(doc);
  } catch (error) {
    // Never lose the paste because of a cleanup problem: fall back to the sanitizer alone.
    console.warn('WolkenRichTextEditor: paste cleanup skipped:', (error as Error)?.message || error);
    return html;
  }
  return doc.body.innerHTML;
}



