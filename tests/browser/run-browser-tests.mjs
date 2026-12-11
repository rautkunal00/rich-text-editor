/**
 * Real-browser security and regression smoke tests.
 *
 * Runs the built bundle (dist/) in the locally installed Chrome and Edge through playwright-core (no browser
 * download). The test page is served with a strict host Content-Security-Policy (no 'unsafe-eval', no inline
 * scripts) to verify the editor works under it. Payloads are inert test strings; nothing leaves localhost except
 * optional requests to the allow-listed video players.
 *
 * Usage: npm run build && npm run test:browser   (BROWSERS=chrome,msedge by default)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HOST_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  'frame-src https://www.youtube-nocookie.com https://player.vimeo.com',
  "connect-src 'self'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !/^(dist|tests[\\/]browser)[\\/]/.test(path)) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Content-Security-Policy': HOST_CSP });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const results = [];
const check = (browser, name, pass, detail = '') => {
  results.push({ browser, name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  [${browser}] ${name}${detail ? ` - ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Toolbar buttons may live in the overflow menu (not visible), so click them through the DOM like a user activation would.
const clickToolbar = (page, id) => page.evaluate((id) => document.querySelector('wolken-rich-text-editor').shadowRoot.getElementById(id).click(), id);

async function run(channel, { noWorker = false } = {}) {
  const label = noWorker ? `${channel} (Worker removed)` : channel;
  const browser = await chromium.launch({ channel, headless: true });
  const page = await browser.newPage();
  const external = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u); });
  const errors = [];
  const consoleLog = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Messages logged by third-party frames (the embedded video player) are counted separately from the editor's own.
  const thirdPartyConsole = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const from = m.location()?.url || '';
    const entry = `console.${m.type()}: ${m.text()}`;
    if (from && !from.startsWith(BASE) && !from.startsWith('about:')) thirdPartyConsole.push(`[${from.slice(0, 60)}] ${entry}`);
    else consoleLog.push(entry);
  });
  if (process.env.TRACE_WORKER) page.on('console', (m) => { if (/WORKER CREATED/.test(m.text())) console.log('TRACE', m.text()); });
  if (process.env.TRACE_WORKER) await page.addInitScript(() => { const W = window.Worker; window.Worker = function (...a) { console.warn('WORKER CREATED ' + String(a[0]).slice(0, 60) + ' ' + new Error().stack.split('\n').slice(1, 6).join(' <- ')); return new W(...a); }; });
  if (noWorker) await page.addInitScript(() => { delete window.Worker; delete window.SharedWorker; });
  try {
    await page.goto(`${BASE}/tests/browser/page.html`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
    check(label, 'editor initializes under strict host CSP', true);
    const version = browser.version();

    // Locators pierce the editor's open shadow root.
    const frame = page.locator('wolken-rich-text-editor');
    const mount = await page.evaluate(() => {
      const host = document.querySelector('wolken-rich-text-editor');
      // Video embeds inside the document content are iframes by design; the editor itself must not be one.
      const editorFrames = [...host.querySelectorAll('iframe'), ...(host.shadowRoot?.querySelectorAll('iframe') ?? [])]
        .filter((f) => !f.closest('.ProseMirror'));
      return { shadow: !!host.shadowRoot, iframes: editorFrames.length };
    });
    check(label, 'editor is mounted in an open shadow root, without an editor iframe', mount.shadow && mount.iframes === 0, JSON.stringify(mount));

    // --- Functional: toolbar formatting + keyboard shortcut + undo/redo
    await frame.locator('.ProseMirror').click();
    await page.keyboard.press('Control+A');
    await frame.locator('#bold-btn').click();
    let html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'toolbar bold', /<strong>hello world<\/strong>/.test(html), html);
    await frame.locator('.ProseMirror').click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+I');
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'keyboard shortcut Ctrl+I', /<em>/.test(html), html);
    await page.keyboard.press('Control+Z');
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'undo (Ctrl+Z)', !/<em>/.test(html), html);
    await page.keyboard.press('Control+Y');
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'redo (Ctrl+Y)', /<em>/.test(html), html);

    // --- Functional: headings, lists, alignment, tables, links, images via the Tiptap instance
    const fn = await page.evaluate(() => {
      const ed = window.__tiptap;
      const out = {};
      ed.commands.setContent('<p>x</p>');
      ed.commands.selectAll();
      ed.commands.setHeading({ level: 3 }); out.heading = /<h3/.test(ed.getHTML());
      ed.commands.setParagraph(); ed.commands.toggleBulletList(); out.bullet = /<ul/.test(ed.getHTML());
      ed.commands.toggleOrderedList(); out.ordered = /<ol/.test(ed.getHTML());
      ed.commands.toggleOrderedList(); ed.commands.setTextAlign('center'); out.align = /text-align: center/.test(ed.getHTML());
      ed.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true });
      ed.commands.addRowAfter(); ed.commands.addColumnAfter();
      const t = new DOMParser().parseFromString(ed.getHTML(), 'text/html').querySelector('table');
      out.table = t && t.querySelectorAll('tr').length === 3 && t.querySelector('tr').children.length === 3;
      ed.commands.deleteRow(); ed.commands.deleteColumn();
      const t2 = new DOMParser().parseFromString(ed.getHTML(), 'text/html').querySelector('table');
      out.tableDelete = t2 && t2.querySelectorAll('tr').length === 2;
      ed.commands.deleteTable();
      ed.commands.insertContent('<p><a href="https://example.com/">link</a> <img src="data:image/png;base64,iVBORw0KGgo="></p>');
      out.link = /href="https:\/\/example.com\/"/.test(ed.getHTML());
      out.image = /<img[^>]+src="data:image\/png/.test(ed.getHTML());
      return out;
    });
    for (const [k, v] of Object.entries(fn)) check(label, `functional: ${k}`, v);

    // --- Security: public setContent with attack payloads
    await page.evaluate(() => { delete window.__pwned; });
    await page.evaluate(() => document.getElementById('ed').setContent(
      '<img src=x onerror="parent.__pwned=1"><iframe src="javascript:parent.__pwned=1"></iframe><iframe srcdoc="<script>parent.parent.__pwned=1</script>"></iframe>' +
      '<svg><script>parent.__pwned=1</script></svg><a href="javascript:parent.__pwned=1" id="jl">x</a><p style="background:url(https://tracker.invalid/t.gif)">s</p>' +
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>'));
    await sleep(500);
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'setContent attacks: no execution', !(await page.evaluate(() => window.__pwned)));
    check(label, 'setContent attacks: output clean', !/onerror|javascript:|srcdoc|<svg|<script|url\(/i.test(html), html);
    // Click-to-play: stored HTML keeps the normalized, sandboxed player; the editor shows a card until play.
    const storedFrame = /<iframe[^>]*>/.exec(html)?.[0] ?? '';
    check(label, 'YouTube embed kept in stored HTML, normalized and sandboxed',
      /src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/.test(storedFrame) && /sandbox="allow-scripts/.test(storedFrame) && !/top-navigation/.test(storedFrame), storedFrame);
    const beforePlay = await page.evaluate(() => document.querySelector('wolken-rich-text-editor').shadowRoot.querySelectorAll('.ProseMirror iframe').length);
    check(label, 'no player iframe in the editor before play (card only)', beforePlay === 0, `iframes=${beforePlay}`);
    await page.evaluate(() => document.querySelector('wolken-rich-text-editor').shadowRoot.querySelector('.wolken-video-play').click());
    const yt = await page.evaluate(() => {
      const f = document.querySelector('wolken-rich-text-editor').shadowRoot.querySelector('.ProseMirror iframe');
      return f ? { src: f.getAttribute('src'), sandbox: f.getAttribute('sandbox') } : null;
    });
    check(label, 'play loads the normalized, sandboxed player', yt && /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?autoplay=1$/.test(yt.src) && /allow-scripts/.test(yt.sandbox) && !/top-navigation/.test(yt.sandbox), JSON.stringify(yt));

    // --- Security: paste attack through a real ClipboardEvent
    await page.evaluate(() => { delete window.__pwned; });
    await page.evaluate(() => {
      const doc = document.querySelector('wolken-rich-text-editor').shadowRoot;
      const pm = doc.querySelector('.ProseMirror');
      pm.focus();
      const dt = new DataTransfer();
      dt.setData('text/html', '<p>pasted</p><img src=x onerror="parent.__pwned=1"><iframe src="javascript:parent.__pwned=1"></iframe><table style="position:fixed;top:0;left:0;width:100vw;height:100vh"><tr><td>overlay</td></tr></table>');
      dt.setData('text/plain', 'pasted');
      pm.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await sleep(500);
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    const editorDom = await page.evaluate(() => document.querySelector('wolken-rich-text-editor').shadowRoot.querySelector('.ProseMirror').innerHTML);
    check(label, 'paste attack: content pasted', /pasted/.test(html), html);
    check(label, 'paste attack: no execution', !(await page.evaluate(() => window.__pwned)));
    check(label, 'paste attack: editor DOM clean', !/onerror|javascript:|position:\s*fixed/i.test(editorDom), editorDom.slice(0, 300));

    // --- Defense in depth: simulate a sanitizer bypass by writing markup straight into the editor's shadow root.
    // The host page's CSP (script-src 'self', no 'unsafe-inline') is the layer that must stop it now.
    await page.evaluate(() => { delete window.__pwned; window.__violations.length = 0; });
    await page.evaluate(() => {
      const root = document.querySelector('wolken-rich-text-editor').shadowRoot;
      const box = document.createElement('div');
      box.id = 'bypass-box';
      box.innerHTML = '<img src="data:," onerror="window.__pwned=\'handler\'"><iframe src="javascript:parent.__pwned=\'jsframe\'"></iframe><iframe srcdoc="<script>parent.__pwned=\'srcdoc\'</script>"></iframe><a id="jsl" href="javascript:window.__pwned=\'link\'">l</a>';
      root.querySelector('.editor-container').appendChild(box);
      root.getElementById('jsl').click();
    });
    await sleep(800);
    const pwned = await page.evaluate(() => window.__pwned);
    const violations = await page.evaluate(() => window.__violations);
    check(label, 'host CSP blocks injected handlers / javascript: / srcdoc script in the shadow root', !pwned, `pwned=${pwned}`);
    check(label, 'host CSP reports script-src violations', violations.some((v) => /script-src/.test(v.directive)), JSON.stringify(violations).slice(0, 300));
    await page.evaluate(() => document.querySelector('wolken-rich-text-editor').shadowRoot.getElementById('bypass-box').remove());

    // --- Bundled libraries: Ace source editor, iro colour picker, lucide icons, preview
    await page.evaluate(() => { window.__violations.length = 0; document.getElementById('ed').setContent('<p>source test</p>'); });
    await clickToolbar(page, 'source-code-btn');
    await frame.locator('.ace_editor').waitFor({ timeout: 5000 });
    const ace = await page.evaluate(() => {
      const doc = document.querySelector('wolken-rich-text-editor').shadowRoot;
      const el = doc.querySelector('.ace_editor');
      const cs = getComputedStyle(el);
      return { overflow: cs.overflow, text: doc.querySelector('.ace_content')?.textContent || '', hostAceStyles: [...document.querySelectorAll('style')].some((s) => /\.ace_/.test(s.textContent)) };
    });
    check(label, 'Ace source editor renders with its CSS', ace.overflow === 'hidden' && /source test/.test(ace.text), JSON.stringify(ace));
    check(label, 'Ace CSS does not leak into the host page', !ace.hostAceStyles, JSON.stringify(ace));
    await frame.getByText('Save HTML').click();
    html = await page.evaluate(() => document.getElementById('ed').getContent());
    check(label, 'Ace save round trip', /source test/.test(html), html);

    await frame.locator('.ProseMirror').click();
    await page.keyboard.press('Control+A');
    await clickToolbar(page, 'text-color-btn');
    await frame.getByText('Advanced').click();
    const iro = await frame.locator('.IroColorPicker').count();
    check(label, 'iro colour picker renders', iro > 0);
    const hexBefore = await frame.locator('input[maxlength="7"], input').evaluateAll((els) => els.map((e) => e.value).find((v) => /^#[0-9a-f]{6}$/i.test(v)) || '');
    const box = await frame.locator('.IroBox').first().boundingBox();
    if (box) {
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.7, { steps: 8 });
      await page.mouse.up();
    }
    await sleep(200);
    const hexAfter = await frame.locator('input').evaluateAll((els) => els.map((e) => e.value).find((v) => /^#[0-9a-f]{6}$/i.test(v)) || '');
    check(label, 'iro drag updates the colour', box && hexAfter && hexAfter !== hexBefore, `before=${hexBefore} after=${hexAfter}`);
    await frame.getByText('Apply').click();
    const lucide = await frame.locator('#text-color-btn svg').count();
    check(label, 'lucide icon rendered on colour button', lucide > 0);

    await clickToolbar(page, 'preview-btn');
    const preview = await frame.locator('#preview-content').innerHTML();
    check(label, 'preview shows static sanitized content', /source test/.test(preview) && !/<script/i.test(preview), preview.slice(0, 200));
    await page.keyboard.press('Escape');

    // --- Fullscreen: no message channel any more (the toolbar calls the host directly); a forged FULLSCREEN_STATE
    // message from another window must have no effect.
    const fsClass = () => page.evaluate(() => document.querySelector('wolken-rich-text-editor').shadowRoot.querySelector('.editor-container').classList.contains('fullscreen-mode'));
    await page.evaluate(() => {
      const probe = document.createElement('iframe');
      probe.name = 'probe';
      document.body.appendChild(probe);
    });
    const probe = page.frames().find((f) => f.name() === 'probe');
    await probe.evaluate(() => parent.postMessage({ type: 'FULLSCREEN_STATE', isFullscreen: true }, '*'));
    await sleep(200);
    check(label, 'fullscreen message from a foreign window is ignored', !(await fsClass()));
    await clickToolbar(page, 'fullscreen-btn');
    await sleep(500);
    check(label, 'fullscreen toggle from the toolbar still works', await fsClass());
    await clickToolbar(page, 'fullscreen-btn');
    await sleep(500);
    check(label, 'fullscreen exit works', !(await fsClass()));

    // --- Supply chain: nothing loaded from CDNs, no page errors, no unexpected CSP violations
    const cdn = external.filter((u) => /unpkg|cdnjs|jsdelivr/.test(u));
    check(label, 'no runtime requests to public CDNs', cdn.length === 0, cdn.join(', '));
    const videoProvider = external.filter((u) => /youtube|vimeo|ytimg|googlevideo|google|gstatic|doubleclick/.test(u));
    console.log(`  info [${label}] requests made by the embedded video player frame: ${videoProvider.length}`);
    const nonVideo = external.filter((u) => !/youtube-nocookie\.com|youtube\.com|vimeo\.com|vimeocdn\.com|ytimg|googlevideo|google\.com|googleapis\.com|gstatic|doubleclick/.test(u));
    check(label, 'no other external requests', nonVideo.length === 0, nonVideo.join(', '));
    const unexpected = (await page.evaluate(() => window.__violations)).filter((v) => !/tracker\.invalid/.test(v.blocked));
    check(label, 'no CSP violations during normal use', unexpected.length === 0, JSON.stringify(unexpected).slice(0, 300));
    check(label, 'no uncaught page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
    const unexpectedConsole = consoleLog.filter((m) => !/Duplicate extension names|Allow attribute will take precedence|TextSelection endpoint|Failed to load resource|Content Security Policy|powerPreference option is currently ignored/.test(m));
    check(label, 'no unexpected console errors/warnings', unexpectedConsole.length === 0, unexpectedConsole.join(' | ').slice(0, 300));
    if (thirdPartyConsole.length) console.log(`  info [${label}] console messages from third-party frames: ${thirdPartyConsole.length}`);
    // --- cssFiles: only http(s)/relative stylesheet URLs are loaded
    await page.goto(`${BASE}/tests/browser/page-css.html`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
    const links = await page.evaluate(() => [...document.querySelector('wolken-rich-text-editor').shadowRoot.querySelectorAll('link[rel=stylesheet]')].map((l) => l.getAttribute('href')));
    check(label, 'cssFiles: javascript:/vbscript:/file: URLs are not loaded, relative URL is', links.length === 1 && links[0] === '/tests/browser/ok.css', JSON.stringify(links));
    return version;
  } catch (e) {
    check(label, 'run completed', false, String(e).slice(0, 500));
    if (errors.length || consoleLog.length) console.log('  page errors:', [...errors, ...consoleLog].join(' | ').slice(0, 1500));
  } finally {
    await browser.close();
  }
}

const versions = {};
for (const channel of (process.env.BROWSERS || 'chrome,msedge').split(',')) {
  versions[channel] = await run(channel);
  await run(channel, { noWorker: true });
}
server.close();
const failed = results.filter((r) => !r.pass);
console.log(`\nBrowsers: ${JSON.stringify(versions)}`);
console.log(`${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
