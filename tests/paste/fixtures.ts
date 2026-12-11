/**
 * Clipboard payloads. The "external application" entries are condensed but structurally faithful captures of what
 * each application places on the clipboard (CF_HTML fragment markers, mso-* styles, conditional comments, Office
 * namespaces, Google Docs wrapper ids), so tests need neither the applications nor the network.
 */
export interface ClipboardFixture {
    name: string;
    formats: Record<string, string>;
    /** Text that must be present in the editor after paste. */
    expectText: string[];
    /** Selector -> minimum number of matches in getHTML() after paste. */
    expectSelectors?: Record<string, number>;
}
const cfHtml = (body: string, head = '') =>
    `Version:1.0\r\nStartHTML:0000000105\r\nEndHTML:0000009999\r\nStartFragment:0000000141\r\nEndFragment:0000009900\r\n<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8">${head}</head><body><!--StartFragment-->${body}<!--EndFragment--></body></html>`;
// The editor receives the HTML flavor only (browsers strip the CF_HTML header before exposing text/html).
const officeHtml = (body: string, head = '') =>
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><meta name=ProgId content=Word.Document>${head}</head><body lang=EN-US style='tab-interval:36.0pt'><!--StartFragment-->${body}<!--EndFragment--></body></html>`;
export const WORD: ClipboardFixture = {
    name: 'Microsoft Word',
    formats: {
        'text/html': officeHtml(
            `<h1 style='margin-top:12.0pt'><span style='font-size:20.0pt;font-family:"Calibri Light",sans-serif;color:#2F5496'>Quarterly Report<o:p></o:p></span></h1>`
            + `<p class=MsoNormal style='text-align:justify'><b><span style='font-size:11.0pt;font-family:"Calibri",sans-serif'>Bold lead</span></b><span style='font-size:11.0pt'> followed by <i>italic</i> text.<o:p></o:p></span></p>`
            + `<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span></span><![endif]>First bullet<o:p></o:p></p>`
            + `<!--[if gte mso 9]><xml><o:OfficeDocumentSettings><o:AllowPNG/></o:OfficeDocumentSettings></xml><![endif]-->`
            + `<table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0 style='border-collapse:collapse;border:none'><tr><td width=200 valign=top style='border:solid windowtext 1.0pt;width:150.0pt'><p class=MsoNormal>A1<o:p></o:p></p></td><td width=200 valign=top style='border:solid windowtext 1.0pt'><p class=MsoNormal>B1<o:p></o:p></p></td></tr></table>`,
            `<style><!-- p.MsoNormal{margin:0in;font-size:11.0pt;font-family:"Calibri",sans-serif} --></style>`,
        ),
        'text/plain': 'Quarterly Report\r\nBold lead followed by italic text.\r\n·       First bullet\r\nA1\tB1',
        'text/rtf': '{\\rtf1\\ansi\\deff0 {\\fonttbl{\\f0 Calibri;}}\\pard Quarterly Report\\par}',
    },
    expectText: ['Quarterly Report', 'Bold lead', 'italic', 'First bullet', 'A1', 'B1'],
    expectSelectors: { h1: 1, strong: 1, em: 1, table: 1, td: 2 },
};
export const EXCEL: ClipboardFixture = {
    name: 'Microsoft Excel',
    formats: {
        'text/html': officeHtml(
            `<table border=0 cellpadding=0 cellspacing=0 width=192 style='border-collapse:collapse;width:144pt'><col width=64 span=3 style='width:48pt'>`
            + `<tr height=20 style='height:15.0pt'><td height=20 class=xl65 width=64 style='height:15.0pt;width:48pt;font-weight:700;background:#FFFF00;mso-pattern:auto none'>Item</td><td class=xl65 width=64 style='width:48pt;font-weight:700'>Qty</td><td class=xl65 width=64 style='width:48pt;font-weight:700'>Price</td></tr>`
            + `<tr height=20><td height=20>Widget</td><td align=right x:num>3</td><td align=right x:num x:fmla="=3*1.5" style='mso-number-format:"\\0022$\\0022\\#\\,\\#\\#0\\.00"'>$4.50</td></tr>`
            + `<tr height=20><td colspan=2 height=20>Merged</td><td></td></tr></table>`,
            `<style>td{mso-displayed-decimal-separator:"\\.";}</style>`,
        ),
        'text/plain': 'Item\tQty\tPrice\r\nWidget\t3\t$4.50\r\nMerged\t\t',
    },
    expectText: ['Item', 'Qty', 'Price', 'Widget', '$4.50', 'Merged'],
    expectSelectors: { table: 1, tr: 3 },
};
export const POWERPOINT: ClipboardFixture = {
    name: 'Microsoft PowerPoint',
    formats: {
        'text/html': officeHtml(
            `<div style='margin-left:0in'><ul style='margin-top:0in'><li style='color:black;font-size:28.0pt;font-family:"Calibri",sans-serif'>Slide title point</li><li style='font-size:20.0pt'>Second point<ul><li style='font-size:16.0pt'>Sub point</li></ul></li></ul></div>`,
        ),
        'text/plain': 'Slide title point\r\nSecond point\r\n\tSub point',
    },
    expectText: ['Slide title point', 'Second point', 'Sub point'],
    expectSelectors: { ul: 2, li: 3 },
};
export const OUTLOOK: ClipboardFixture = {
    name: 'Microsoft Outlook',
    formats: {
        'text/html': officeHtml(
            `<div class=WordSection1><p class=MsoNormal>Hi team,<o:p></o:p></p><p class=MsoNormal>See <a href="https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fdoc%3Fa%3D1%26b%3D2&amp;data=05" title="https://example.com/doc?a=1&amp;b=2"><span style='color:#0563C1'>the document</span></a>.<o:p></o:p></p>`
            + `<p class=MsoNormal><span style='color:#1F497D'>Thanks,<br>Sam</span></p></div>`,
        ),
        'text/plain': 'Hi team,\r\nSee the document.\r\nThanks,\r\nSam',
    },
    expectText: ['Hi team', 'the document', 'Thanks', 'Sam'],
    expectSelectors: { a: 1, br: 1 },
};
export const GOOGLE_DOCS: ClipboardFixture = {
    name: 'Google Docs',
    formats: {
        'text/html': `<meta charset='utf-8'><meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-1234-abcd-0123456789ab"><h2 dir="ltr" style="line-height:1.38;margin-top:18pt;margin-bottom:6pt;"><span style="font-size:16pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:400;font-style:normal;font-variant:normal;text-decoration:none;vertical-align:baseline;white-space:pre;white-space:pre-wrap;">Heading two</span></h2><p dir="ltr" style="line-height:1.38;text-align:center;margin-top:0pt;margin-bottom:0pt;"><span style="font-size:11pt;font-family:Arial,sans-serif;color:#ff0000;background-color:#ffff00;font-weight:700;font-style:italic;text-decoration:underline;white-space:pre-wrap;">Styled centered</span></p><br /></b>`,
        'text/plain': 'Heading two\nStyled centered\n',
    },
    expectText: ['Heading two', 'Styled centered'],
    expectSelectors: { h2: 1 },
};
export const GOOGLE_SHEETS: ClipboardFixture = {
    name: 'Google Sheets',
    formats: {
        'text/html': `<meta charset='utf-8'><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}br {mso-data-placement:same-cell;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" style="table-layout:fixed;font-size:10pt;font-family:Arial;width:0px;border-collapse:collapse;border:none"><colgroup><col width="100"/><col width="100"/></colgroup><tbody><tr style="height:21px;"><td style="overflow:hidden;padding:2px 3px 2px 3px;vertical-align:bottom;font-weight:bold;" data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;Name&quot;}">Name</td><td style="overflow:hidden;padding:2px 3px 2px 3px;vertical-align:bottom;text-align:right;" data-sheets-value="{&quot;1&quot;:3,&quot;3&quot;:42}">42</td></tr></tbody></table></google-sheets-html-origin>`,
        'text/plain': 'Name\t42',
    },
    expectText: ['Name', '42'],
    expectSelectors: { table: 1, td: 2 },
};
export const WEB_PAGE: ClipboardFixture = {
    name: 'Web page',
    formats: {
        'text/html': `<meta charset='utf-8'><div class="post" data-track="x" id="main"><h3 class="title">Article <em>title</em></h3><p class="lead">Read <a href="https://example.com/a?x=1&amp;y=2#frag" target="_blank" rel="noopener" class="link">more</a> and <code>code()</code>.</p><blockquote><p>Quoted</p></blockquote><img src="https://example.com/i.png" alt="Pic" width="120" height="80" loading="lazy" data-src="x"></div>`,
        'text/plain': 'Article title\nRead more and code().\nQuoted',
    },
    expectText: ['Article', 'title', 'more', 'code()', 'Quoted'],
    expectSelectors: { h3: 1, a: 1, blockquote: 1, img: 1 },
};
export const NOTEPAD: ClipboardFixture = {
    name: 'Notepad (plain text only)',
    formats: { 'text/plain': 'First line\r\nSecond line\r\n\r\nAfter blank' },
    expectText: ['First line', 'Second line', 'After blank'],
};
export const EXTERNAL: ClipboardFixture[] = [WORD, EXCEL, POWERPOINT, OUTLOOK, GOOGLE_DOCS, GOOGLE_SHEETS, WEB_PAGE, NOTEPAD];
export { cfHtml };
/** 1x1 transparent PNG. */
export const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
export const PNG_DATA_URI = `data:image/png;base64,${PNG_B64}`;
export const pngFile = (name = 'a.png') => new File([Uint8Array.from(atob(PNG_B64), (c) => c.charCodeAt(0))], name, { type: 'image/png' });
