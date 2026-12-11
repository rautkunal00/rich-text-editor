// Real-application copy/paste harness (Windows + Office + Chrome). Copies from the real source application onto the
// OS clipboard, pastes with a genuine Ctrl+V into the built editor in headed Chrome, and records the result.
// Usage: node tests/realpaste/run.mjs [caseFilterRegex]
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../..');
const FILES = join(ROOT, 'Copy Paste Test Files');
const OUT = join(ROOT, 'test-results', 'realpaste');
mkdirSync(OUT, { recursive: true });
const filter = new RegExp(process.argv[2] || '.');
const f = (n) => join(FILES, n);

const cases = [];
const text = (id, file) => cases.push({ id, kind: 'text', path: f(file) });
const image = (id, file) => cases.push({ id, kind: 'image', path: f(file) });
text('01-txt', '01-notepad-plain-text.txt'); text('01b-txt-lf', '01b-plain-text-unix-LF-no-BOM.txt'); text('02-md', '02-markdown.md');
cases.push({ id: '03-rtf-wordpad', kind: 'rtf', path: f('03-wordpad-rich-text.rtf') });
cases.push({ id: '03-rtf-word', kind: 'word', path: f('03-wordpad-rich-text.rtf') });
cases.push({ id: '04-web', kind: 'browser', path: f('04-web-page-formatted.html') });
cases.push({ id: '05-hostile', kind: 'hostile', path: f('05-hostile-content-security-test.html') });
cases.push({ id: '06-word', kind: 'word', path: f('06-word-document.docx') });
for (const i of [1, 2, 3]) cases.push({ id: `07-excel-sheet${i}`, kind: 'excel', path: f('07-excel-spreadsheet.xlsx'), index: i });
for (let i = 1; i <= 14; i++) cases.push({ id: `08-ppt-shape${String(i).padStart(2, '0')}`, kind: 'ppt', path: f('08-powerpoint-presentation.pptx'), index: i });
cases.push({ id: '09-pdf', kind: 'pdf', path: f('09-pdf-document.pdf') });
text('10-csv', '10-data.csv'); text('10b-tsv', '10b-data.tsv');
cases.push({ id: '10-csv-excel', kind: 'excel', path: f('10-data.csv'), index: 1 });
cases.push({ id: '11-eml', kind: 'outlook', path: f('11-outlook-email.eml') });
text('12-js', '12-code-sample.js'); text('13-json', '13-data.json'); text('14-xml', '14-config.xml');
for (const n of ['img-sample.png', 'img-sample.jpg', 'img-sample.gif', 'img-sample.bmp', 'img-tiny-48x48.png', 'img-large-1600x1000.png']) image(n, n);

const ps = (args) => spawnSync('powershell', ['-STA', '-NoProfile', '-File', join(ROOT, 'tests/realpaste/copy.ps1'), ...args], { encoding: 'utf8', timeout: 120000 });

const server = spawn('node', [join(ROOT, 'tests/e2e/server.mjs'), '4720'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4720' });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:4720/tests/e2e/pages/single.html');
await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
await page.evaluate(() => {
  window.__paste = null;
  window.addEventListener('paste', (e) => { const d = e.clipboardData; window.__paste = { types: [...d.types], files: [...d.files].map((x) => x.type + ':' + x.size), htmlLen: d.getData('text/html').length, rtfLen: d.getData('text/rtf').length, html: d.getData('text/html'), text: d.getData('text/plain') }; }, true);
  document.getElementById('ed').setAttribute('height', '2400px');
});
const edFrame = () => page.frames().find((fr) => fr !== page.mainFrame() && fr.url().startsWith('about:')) || page.frames()[1];

async function pasteAndRecord(id, shift = false) {
  const content = page.locator('#ed .ProseMirror').first();
  await page.bringToFront();
  await content.click();
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete');
  await page.evaluate(() => { window.__paste = null; });
  await page.keyboard.press(shift ? 'Control+Shift+V' : 'Control+V');
  await page.waitForTimeout(1200);
  const res = await page.evaluate(() => {
    const t = window.__harness.editors.ed.tiptap;
    return { html: t.getHTML(), text: t.getText(), paste: window.__paste };
  });
  writeFileSync(join(OUT, `${id}.html`), res.html);
  if (res.paste?.html) writeFileSync(join(OUT, `${id}.clipboard.html`), res.paste.html);
  if (res.paste) delete res.paste.html, delete res.paste.text;
  writeFileSync(join(OUT, `${id}.meta.json`), JSON.stringify({ paste: res.paste, text: res.text }, null, 1));
  await page.locator('#ed').screenshot({ path: join(OUT, `${id}.png`) }).catch(() => {});
  return res;
}
const summary = [];
for (const c of cases) {
  if (!filter.test(c.id)) continue;
  const jsonOut = join(OUT, `${c.id}.clip.json`);
  let ok = true, note = '';
  try {
    if (['text', 'image', 'word', 'excel', 'ppt', 'outlook'].includes(c.kind)) {
      const r = ps(['-Kind', c.kind, '-Path', c.path, '-Index', String(c.index || 1), '-Out', jsonOut]);
      if (r.status !== 0) { ok = false; note = `copy failed: ${(r.stdout || '') + (r.stderr || '')}`.slice(0, 300); }
    } else if (c.kind === 'rtf') {
      const rtf = readFileSync(c.path, 'latin1');
      const r = spawnSync('powershell', ['-STA', '-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.DataObject; $d.SetData('Rich Text Format',[IO.File]::ReadAllText('${c.path}',[Text.Encoding]::GetEncoding(1252))); $d.SetText('(plain fallback of rtf)'); [System.Windows.Forms.Clipboard]::SetDataObject($d,$true)`], { encoding: 'utf8' });
      if (r.status !== 0) { ok = false; note = r.stderr; }
    } else if (c.kind === 'browser') {
      const src = await ctx.newPage();
      await src.goto(pathToFileURL(c.path).href);
      await src.waitForTimeout(800);
      await src.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
      await src.keyboard.press('Control+A'); await src.keyboard.press('Control+C');
      await src.waitForTimeout(300); await src.close();
    } else if (c.kind === 'hostile') {
      const src = await ctx.newPage();
      await src.goto(pathToFileURL(c.path).href);
      await src.waitForTimeout(800);
      const n = src.frames().length - 1;
      note = `frames=${n}`;
      let all = '';
      for (let i = 0; i < n; i++) {
        await src.bringToFront();
        const fr = src.frames()[i + 1];
        await fr.locator('body').click({ position: { x: 3, y: 3 }, force: true, timeout: 3000 }).catch(() => {});
        await src.keyboard.press('Control+A'); await src.keyboard.press('Control+C');
        await src.waitForTimeout(150);
        const idc = `${c.id}-frame${String(i + 1).padStart(2, '0')}`;
        const r = await pasteAndRecord(idc);
        all += `${idc}: ${r.paste ? r.paste.types.join('|') : 'no paste'} htmlLen=${r.html.length}\n`;
        summary.push({ id: idc, html: r.html.length, paste: r.paste });
      }
      await src.close();
      writeFileSync(join(OUT, `${c.id}.frames.txt`), all);
      continue;
    } else if (c.kind === 'pdf') {
      // The PDF viewers of Chrome / Edge cannot be driven reliably from a script (the copy goes to the viewer toolbar). Their copy puts
      // plain text with one line per PDF line on the clipboard, so the text drawn by the file is placed on the clipboard the same way.
      const raw = readFileSync(c.path, 'latin1');
      const lines = [...raw.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1'));
      const txt = join(OUT, '09-pdf.txt');
      writeFileSync(txt, lines.join('\r\n'), 'utf8');
      const r = ps(['-Kind', 'text', '-Path', txt, '-Out', jsonOut]);
      if (r.status !== 0) { ok = false; note = 'copy failed'; }
      note = 'text drawn by the PDF placed on the clipboard as plain text';
    }
    if (ok) {
      const r = await pasteAndRecord(c.id);
      summary.push({ id: c.id, html: r.html.length, paste: r.paste, note });
      console.log(c.id, r.paste ? r.paste.types.join('|') : 'NO PASTE EVENT', 'htmlLen=', r.html.length, note);
    } else { console.log(c.id, 'SKIP', note); summary.push({ id: c.id, note }); }
  } catch (e) { console.log(c.id, 'ERROR', String(e).slice(0, 200)); summary.push({ id: c.id, note: String(e).slice(0, 200) }); }
}
writeFileSync(join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
await browser.close(); server.kill();





