/**
 * RTF to HTML. Applications such as WordPad (and some editors and terminals) put `text/rtf` and `text/plain` on the clipboard but
 * no `text/html`. Browsers expose `text/rtf` to the paste event, so the formatting can be recovered instead of pasting bare text.
 *
 * Supported: bold, italic, underline, strike, sub/superscript, font family and size, text color, highlight, alignment,
 * indent, bullet and numbered paragraphs (`\pntext`, `\listtext`), tables (merged cells, shading), hyperlink fields, line and page
 * breaks, tabs, `\'hh` and `\uN` escapes in any single byte code page, and embedded PNG / JPEG pictures.
 * Everything else is skipped. The result is plain HTML that goes through the paste cleanup and the sanitizer like any pasted HTML,
 * so this module is not a security boundary and builds no active content (the only URLs are `HYPERLINK` targets and data: images).
 */

interface CharState {
  b: boolean;
  i: boolean;
  ul: boolean;
  strike: boolean;
  sup: boolean;
  sub: boolean;
  /** Font size in half points, 0 = unset. */
  fs: number;
  font: number;
  cf: number;
  hl: number;
}

interface Run {
  text?: string;
  br?: boolean;
  img?: { src: string; width: number | null; height: number | null };
  state: CharState;
  link?: string;
}

interface Para {
  runs: Run[];
  align: string;
  li: number;
  fi: number;
  label: string;
  pageBreak?: boolean;
}

interface CellDef {
  mergeH?: 'first' | 'cont';
  mergeV?: 'first' | 'cont';
  shade: number;
}

interface Cell {
  paras: Para[];
  def: CellDef;
}

type Block = { kind: 'para'; para: Para } | { kind: 'table'; rows: Cell[][] };

interface Group {
  char: CharState;
  uc: number;
  dest: string;
  skip: boolean;
  /** True in the group that opened the destination (nested groups inherit it, but must not finalize it). */
  owner?: boolean;
  link?: string;
}

const SKIP_DESTINATIONS = new Set([
  'stylesheet', 'info', 'header', 'headerl', 'headerr', 'headerf', 'footer', 'footerl', 'footerr', 'footerf', 'footnote', 'pn', 'pntxta',
  'pntxtb', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'themedata', 'colorschememapping', 'datastore', 'latentstyles',
  'xmlnstbl', 'revtbl', 'private', 'userprops', 'mmathPr', 'fldtype', 'bkmkstart', 'bkmkend', 'object', 'shp', 'nonshppict', 'sp',
]);

const SYMBOL_TEXT: Record<string, string> = {
  emdash: '\u2014', endash: '\u2013', emspace: '\u2003', enspace: '\u2002', qmspace: '\u2005', bullet: '\u2022',
  lquote: '\u2018', rquote: '\u2019', ldblquote: '\u201c', rdblquote: '\u201d', tab: '\u00a0\u00a0\u00a0\u00a0',
};

/** Destinations whose nested groups belong to the same destination ({\\*\\fldinst{HYPERLINK ...}}, one group per font). */
const INHERITED_DESTINATIONS = new Set(['fonttbl', 'colortbl', 'pntext', 'listtext', 'fldinst', 'pict']);

const DEFAULT_CHAR: CharState = { b: false, i: false, ul: false, strike: false, sup: false, sub: false, fs: 0, font: -1, cf: 0, hl: 0 };
const GENERIC_FAMILY: Record<string, string> = { fswiss: 'sans-serif', froman: 'serif', fmodern: 'monospace', fscript: 'cursive' };

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function decodeByte(byte: number, codepage: number): string {
  try {
    return new TextDecoder(`windows-${codepage}`).decode(Uint8Array.of(byte));
  } catch {
    return String.fromCharCode(byte);
  }
}

function hexToBase64(hex: string): string {
  let binary = '';
  for (let i = 0; i + 1 < hex.length; i += 2) binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return btoa(binary);
}

const sameState = (a: CharState, b: CharState) =>
  a.b === b.b && a.i === b.i && a.ul === b.ul && a.strike === b.strike && a.sup === b.sup && a.sub === b.sub && a.fs === b.fs && a.font === b.font && a.cf === b.cf && a.hl === b.hl;

/** Parses RTF into blocks (paragraphs and tables). */
function parse(rtf: string) {
  const fonts: { name: string; generic: string }[] = [];
  const colors: string[] = [];
  const blocks: Block[] = [];
  let codepage = 1252;
  let char: CharState = { ...DEFAULT_CHAR };
  let group: Group = { char, uc: 1, dest: '', skip: false };
  const stack: Group[] = [];
  let para: Para = { runs: [], align: '', li: 0, fi: 0, label: '' };
  let inTable = false;
  let rowDefs: CellDef[] = [];
  let pendingDef: CellDef = { shade: 0 };
  let cells: Cell[] = [];
  let cellParas: Para[] = [];
  let rows: Cell[][] = [];
  let fontIndex = -1;
  let fontBuf: { name: string; generic: string } = { name: '', generic: '' };
  let color = { r: 0, g: 0, b: 0, has: false };
  let label = '';
  let fldBuf = '';
  let fieldUrl = '';
  let pict = { type: '', hex: '', w: 0, h: 0 };
  let skipChars = 0;
  let paraProps = { align: '', li: 0, fi: 0 };

  const addRun = (r: Omit<Run, 'state'>) => {
    const run: Run = { ...r, state: group.char, link: group.link };
    const last = para.runs[para.runs.length - 1];
    if (last && run.text !== undefined && last.text !== undefined && sameState(last.state, run.state) && last.link === run.link) last.text += run.text;
    else para.runs.push(run);
  };
  const flushTable = () => {
    if (rows.length) blocks.push({ kind: 'table', rows });
    rows = [];
  };
  const endPara = () => {
    para.align = paraProps.align;
    para.li = paraProps.li;
    para.fi = paraProps.fi;
    para.label = label.replace(/[\s\u00a0]+/g, ' ').trim();
    label = '';
    if (inTable) cellParas.push(para);
    else {
      flushTable();
      blocks.push({ kind: 'para', para });
    }
    para = { runs: [], align: '', li: 0, fi: 0, label: '' };
  };
  const text = (s: string) => {
    if (!s) return;
    if (skipChars > 0) {
      const drop = Math.min(skipChars, s.length);
      skipChars -= drop;
      s = s.slice(drop);
      if (!s) return;
    }
    switch (group.dest) {
      case 'fonttbl': {
        for (const part of s.split(/(;)/)) {
          if (part === ';') {
            if (fontIndex >= 0) fonts[fontIndex] = { ...fontBuf, name: fontBuf.name.trim() };
            fontBuf = { name: '', generic: fontBuf.generic };
          } else fontBuf.name += part;
        }
        return;
      }
      case 'colortbl':
        for (const part of s.split(/(;)/)) {
          if (part === ';') {
            colors.push(color.has ? `rgb(${color.r}, ${color.g}, ${color.b})` : '');
            color = { r: 0, g: 0, b: 0, has: false };
          }
        }
        return;
      case 'pntext':
      case 'listtext':
        label += s;
        return;
      case 'fldinst':
        fldBuf += s;
        return;
      case 'pict':
        pict.hex += s.replace(/[^0-9a-f]/gi, '');
        return;
      default:
        if (group.skip || group.dest) return;
        addRun({ text: s });
    }
  };

  const length = rtf.length;
  let i = 0;
  let atGroupStart = false;
  while (i < length) {
    const ch = rtf[i];
    if (ch === '{') {
      stack.push(group);
      group = { ...group, char: { ...group.char }, dest: INHERITED_DESTINATIONS.has(group.dest) ? group.dest : '', owner: false };
      char = group.char;
      atGroupStart = true;
      i++;
      continue;
    }
    if (ch === '}') {
      // Leaving a destination: finalize it.
      if (group.dest === 'fldinst' && group.owner) {
        const m = /HYPERLINK\s+"([^"]*)"/i.exec(fldBuf);
        fieldUrl = m ? m[1] : '';
        fldBuf = '';
      } else if (group.dest === 'pict' && group.owner && pict.hex && /^(?:png|jpeg)$/.test(pict.type)) {
        const mime = pict.type === 'png' ? 'image/png' : 'image/jpeg';
        const parent = stack[stack.length - 1];
        const saved: Group = group;
        group = parent ?? group;
        addRun({ img: { src: `data:${mime};base64,${hexToBase64(pict.hex)}`, width: pict.w ? Math.round(pict.w / 15) : null, height: pict.h ? Math.round(pict.h / 15) : null } });
        group = saved;
      }
      if (group.dest === 'pict' && group.owner) pict = { type: '', hex: '', w: 0, h: 0 };
      group = stack.pop() ?? group;
      char = group.char;
      atGroupStart = false;
      i++;
      continue;
    }
    if (ch === '\\') {
      const next = rtf[i + 1];
      if (next === undefined) break;
      if (next === '\\' || next === '{' || next === '}') {
        text(next);
        i += 2;
        atGroupStart = false;
        continue;
      }
      if (next === '\'') {
        const byte = parseInt(rtf.slice(i + 2, i + 4), 16);
        i += 4;
        atGroupStart = false;
        if (Number.isFinite(byte)) text(decodeByte(byte, codepage));
        continue;
      }
      if (next === '~') { text('\u00a0'); i += 2; continue; }
      if (next === '_') { text('\u2011'); i += 2; continue; }
      if (next === '-' || next === '|' || next === ':') { i += 2; continue; }
      if (next === '*') {
        // Ignorable destination: skipped unless its first word is one we read.
        i += 2;
        const m = /^\\([a-z]+)/i.exec(rtf.slice(i, i + 20));
        if (atGroupStart && !(m && m[1] === 'fldinst')) group.skip = true;
        continue;
      }
      if (next === '\n' || next === '\r') {
        if (!group.skip) endPara();
        i += 2;
        continue;
      }
      const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 40));
      if (!m) { i++; continue; }
      i += m[0].length;
      const word = m[1];
      const param = m[2] !== undefined ? parseInt(m[2], 10) : undefined;
      const first = atGroupStart;
      atGroupStart = false;

      if (first && !group.dest) {
        if (SKIP_DESTINATIONS.has(word)) { group.skip = true; continue; }
        if (INHERITED_DESTINATIONS.has(word)) { group.dest = word; group.owner = true; }
        else if (word === 'fldrslt') group.link = fieldUrl || undefined;
        else if (word === 'field') fieldUrl = '';
      }
      if (group.skip) continue;
      if (group.dest === 'fonttbl') {
        if (word === 'f' && param !== undefined) { fontIndex = param; fontBuf = { name: '', generic: '' }; }
        else if (GENERIC_FAMILY[word]) fontBuf.generic = GENERIC_FAMILY[word];
        continue;
      }
      if (group.dest === 'colortbl') {
        if (word === 'red') { color.r = param ?? 0; color.has = true; }
        else if (word === 'green') { color.g = param ?? 0; color.has = true; }
        else if (word === 'blue') { color.b = param ?? 0; color.has = true; }
        continue;
      }
      if (group.dest === 'pict') {
        if (word === 'pngblip') pict.type = 'png';
        else if (word === 'jpegblip') pict.type = 'jpeg';
        else if (word === 'picwgoal') pict.w = param ?? 0;
        else if (word === 'pichgoal') pict.h = param ?? 0;
        continue;
      }
      if (group.dest === 'pntext' || group.dest === 'listtext') continue;
      if (group.dest) continue;

      switch (word) {
        case 'ansicpg': if (param) codepage = param; break;
        case 'uc': group.uc = param ?? 1; break;
        case 'u': {
          const code = (param ?? 0) < 0 ? (param ?? 0) + 65536 : param ?? 0;
          text(String.fromCharCode(code));
          skipChars = group.uc;
          break;
        }
        case 'plain': Object.assign(group.char, { ...DEFAULT_CHAR }); break;
        case 'b': group.char.b = param !== 0; break;
        case 'i': group.char.i = param !== 0; break;
        case 'ulnone': group.char.ul = false; break;
        case 'ul': case 'uld': case 'uldb': case 'ulw': case 'ulth': group.char.ul = param !== 0; break;
        case 'strike': case 'striked': group.char.strike = param !== 0; break;
        case 'super': group.char.sup = true; group.char.sub = false; break;
        case 'sub': group.char.sub = true; group.char.sup = false; break;
        case 'nosupersub': group.char.sup = group.char.sub = false; break;
        case 'fs': group.char.fs = param ?? 0; break;
        case 'f': group.char.font = param ?? -1; break;
        case 'cf': group.char.cf = param ?? 0; break;
        case 'highlight': case 'cb': group.char.hl = param ?? 0; break;
        case 'pard': paraProps = { align: '', li: 0, fi: 0 }; inTable = false; break;
        case 'ql': paraProps.align = ''; break;
        case 'qc': paraProps.align = 'center'; break;
        case 'qr': paraProps.align = 'right'; break;
        case 'qj': paraProps.align = 'justify'; break;
        case 'li': paraProps.li = param ?? 0; break;
        case 'fi': paraProps.fi = param ?? 0; break;
        case 'intbl': inTable = true; break;
        case 'par': endPara(); break;
        case 'line': addRun({ br: true }); break;
        case 'page': {
          if (para.runs.length) endPara();
          const saved: boolean = inTable;
          inTable = false;
          para.pageBreak = true;
          endPara();
          inTable = saved;
          break;
        }
        case 'trowd': inTable = true; rowDefs = []; pendingDef = { shade: 0 }; cells = []; break;
        case 'clmgf': pendingDef.mergeH = 'first'; break;
        case 'clmrg': pendingDef.mergeH = 'cont'; break;
        case 'clvmgf': pendingDef.mergeV = 'first'; break;
        case 'clvmrg': pendingDef.mergeV = 'cont'; break;
        case 'clcbpat': pendingDef.shade = param ?? 0; break;
        case 'cellx': rowDefs.push(pendingDef); pendingDef = { shade: 0 }; break;
        case 'cell':
          if (para.runs.length || !cellParas.length) endPara();
          cells.push({ paras: cellParas, def: rowDefs[cells.length] ?? { shade: 0 } });
          cellParas = [];
          break;
        case 'row':
          if (cells.length) rows.push(cells);
          cells = [];
          break;
        default:
          if (SYMBOL_TEXT[word]) text(SYMBOL_TEXT[word]);
      }
      continue;
    }
    if (ch === '\r' || ch === '\n') { i++; continue; }
    // Plain text up to the next special character.
    let j = i;
    while (j < length && rtf[j] !== '\\' && rtf[j] !== '{' && rtf[j] !== '}' && rtf[j] !== '\r' && rtf[j] !== '\n') j++;
    atGroupStart = false;
    text(rtf.slice(i, j));
    i = j;
  }
  if (para.runs.length || para.label) endPara();
  flushTable();
  return { blocks, fonts, colors };
}

/** Converts RTF to an HTML fragment, or returns '' when the document has no content. */
export function rtfToHtml(rtf: string): string {
  if (!/^\s*\{\\rtf/.test(rtf)) return '';
  const { blocks, fonts, colors } = parse(rtf);

  // The font and size most of the text uses are the document default; only deviations are written as styles.
  const runs = blocks.flatMap((b) => (b.kind === 'para' ? [b.para] : b.rows.flat().flatMap((c) => c.paras))).flatMap((p) => p.runs).filter((r) => r.text);
  const mostUsed = (pick: (s: CharState) => number, fallback: number) => {
    const counts = new Map<number, number>();
    for (const r of runs) counts.set(pick(r.state), (counts.get(pick(r.state)) ?? 0) + r.text!.length);
    return Array.from(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
  };
  const base = { ...DEFAULT_CHAR, fs: mostUsed((s) => s.fs, 0), font: mostUsed((s) => s.font, -1) };

  const fontCss = (index: number) => {
    const font = fonts[index];
    if (!font?.name || /^(?:symbol|wingdings\d*|webdings)$/i.test(font.name)) return '';
    const name = /[\s,]/.test(font.name) ? `"${font.name}"` : font.name;
    return font.generic ? `${name}, ${font.generic}` : name;
  };

  const runHtml = (run: Run): string => {
    if (run.br) return '<br>';
    if (run.img) {
      const size = `${run.img.width ? ` width="${run.img.width}"` : ''}${run.img.height ? ` height="${run.img.height}"` : ''}`;
      return `<img src="${run.img.src}"${size}>`;
    }
    const s = run.state;
    let html = escapeHtml(run.text ?? '');
    const css: string[] = [];
    if (s.cf > 0 && colors[s.cf]) css.push(`color: ${colors[s.cf]}`);
    if (s.hl > 0 && colors[s.hl]) css.push(`background-color: ${colors[s.hl]}`);
    if (s.font !== base.font && s.font >= 0) {
      const family = fontCss(s.font);
      if (family) css.push(`font-family: ${family}`);
    }
    if (s.fs && s.fs !== base.fs) css.push(`font-size: ${s.fs / 2}pt`);
    if (css.length) html = `<span style="${escapeHtml(css.join('; '))}">${html}</span>`;
    if (s.sub) html = `<sub>${html}</sub>`;
    if (s.sup) html = `<sup>${html}</sup>`;
    if (s.strike) html = `<s>${html}</s>`;
    if (s.ul) html = `<u>${html}</u>`;
    if (s.i) html = `<em>${html}</em>`;
    if (s.b) html = `<strong>${html}</strong>`;
    if (run.link) html = `<a href="${escapeHtml(run.link)}">${html}</a>`;
    return html;
  };

  const paraHtml = (p: Para, listAttrs = '', labelHtml = ''): string => {
    if (p.pageBreak) return '<div data-page-break></div>';
    const style = [p.align ? `text-align: ${p.align}` : '', !listAttrs && p.li > 0 && p.fi >= 0 ? `margin-left: ${Math.round(p.li / 15)}px` : '', listAttrs]
      .filter(Boolean).join('; ');
    return `<p${style ? ` style="${style}"` : ''}>${labelHtml}${p.runs.map(runHtml).join('')}</p>`;
  };

  const out: string[] = [];
  let listRun = 0;
  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b];
    if (block.kind === 'table') {
      out.push(tableHtml(block.rows, colors, paraHtml));
      continue;
    }
    if (!block.para.label) {
      out.push(paraHtml(block.para));
      continue;
    }
    // A run of list paragraphs: the left indent is the nesting level (Word list markup, converted by the paste cleanup).
    const run: Para[] = [];
    while (b < blocks.length) {
      const cur = blocks[b];
      // Paragraphs of the same list that carry no label of their own repeat it in RTF (`{\pntext..}` only on the first); they stay plain.
      if (cur.kind !== 'para' || !cur.para.label) break;
      run.push(cur.para);
      b++;
    }
    b--;
    const indents = Array.from(new Set(run.map((p) => p.li))).sort((x, y) => x - y);
    listRun++;
    for (const p of run) {
      const level = indents.indexOf(p.li) + 1;
      out.push(paraHtml(p, `mso-list: l${listRun} level${level} lfo${listRun}`, `<span style="mso-list: Ignore">${escapeHtml(p.label)}</span>`));
    }
  }
  return out.join('');
}

function tableHtml(rows: Cell[][], colors: string[], paraHtml: (p: Para) => string): string {
  // Vertical merges: a continuation cell is dropped and its master gets a rowspan.
  const spans = new Map<Cell, { colspan: number; rowspan: number }>();
  const masters: (Cell | null)[] = [];
  rows.forEach((row) => {
    let col = 0;
    let current: Cell | null = null;
    row.forEach((cell) => {
      if (cell.def.mergeH === 'cont' && current) {
        spans.get(current)!.colspan++;
        (cell as Cell & { skip?: boolean }).skip = true;
      } else {
        spans.set(cell, { colspan: 1, rowspan: 1 });
        current = cell;
        if (cell.def.mergeV === 'first') masters[col] = cell;
        else if (cell.def.mergeV === 'cont' && masters[col]) {
          spans.get(masters[col]!)!.rowspan++;
          (cell as Cell & { skip?: boolean }).skip = true;
        } else masters[col] = null;
      }
      col++;
    });
  });
  const body = rows
    .map((row) => {
      const tds = row
        .filter((cell) => !(cell as Cell & { skip?: boolean }).skip)
        .map((cell) => {
          const span = spans.get(cell)!;
          const attrs = [span.colspan > 1 ? ` colspan="${span.colspan}"` : '', span.rowspan > 1 ? ` rowspan="${span.rowspan}"` : ''].join('');
          const shade = cell.def.shade > 0 && colors[cell.def.shade] ? ` style="background-color: ${colors[cell.def.shade]}"` : '';
          const paras = cell.paras.length ? cell.paras.map((p) => paraHtml(p)).join('') : '<p></p>';
          return `<td${attrs}${shade}>${paras}</td>`;
        });
      return `<tr>${tds.join('')}</tr>`;
    })
    .join('');
  return `<table><tbody>${body}</tbody></table>`;
}
