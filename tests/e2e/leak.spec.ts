import { test, expect } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
/**
 * Leak test (docs/IFRAME_REMOVAL_PLAN.md §8.7, acceptance criterion A9). Creates, uses and removes editors
 * repeatedly and checks that event listeners, DOM nodes and documents do not grow per cycle.
 *
 * Runs for the Chrome and Edge projects only (it needs the DevTools protocol). It starts its own browser and
 * drives it over one minimal DevTools connection instead of using the Playwright page: Playwright keeps
 * DevTools handles to every frame it has seen and releases those of removed frames at unpredictable times, so
 * counters read through a Playwright page vary by up to a dozen documents between runs even when nothing leaks.
 * Set CHROME_PATH / MSEDGE_PATH to override the browser location.
 */
const CYCLES = 40;
const BROWSERS: Record<string, string[]> = {
  chrome: [process.env.CHROME_PATH ?? '', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/google/chrome/chrome', '/usr/bin/google-chrome'],
  msedge: [process.env.MSEDGE_PATH ?? '', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/opt/microsoft/msedge/msedge', '/usr/bin/microsoft-edge'],
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('create, use and remove editors without growth in listeners, nodes or documents', async ({ baseURL }, info) => {
  const executable = (BROWSERS[info.project.name] ?? []).find((p) => p && existsSync(p));
  test.skip(!executable, 'needs Chrome or Edge (DevTools protocol)');
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'wolken-leak-'));
  let browser: ChildProcess | undefined;
  let ws: WebSocket | undefined;
  try {
    browser = spawn(executable!, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
    let port = 0;
    for (let i = 0; i < 100 && !port; i++) {
      await sleep(100);
      try { port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* not yet */ }
    }
    expect(port, 'browser DevTools port').toBeGreaterThan(0);
    let target: any;
    for (let i = 0; i < 50 && !target; i++) {
      try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: any) => t.type === 'page'); } catch { /* not yet */ }
      if (!target) await sleep(100);
    }
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws!.onopen = resolve; ws!.onerror = reject; });
    let nextId = 0;
    const pending = new Map<number, (m: any) => void>();
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data));
      if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
    };
    const send = (method: string, params: object = {}) => new Promise<any>((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      ws!.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression: string) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'page error');
      return r.result?.result?.value;
    };
    await send('Page.navigate', { url: `${baseURL}/tests/e2e/pages/single.html` });
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) { await sleep(100); ready = (await evaluate('window.__ready === true')) === true; }
    expect(ready, 'test page ready').toBe(true);
    await send('Performance.enable');

    const cycle = (i: number) => evaluate(`(async () => {
      const H = window.__harness;
      await H.create('leak${i}');
      await document.getElementById('leak${i}').setContent('<p>leak test <strong>bold</strong></p>');
      H.destroy('leak${i}');
    })()`);
    const metrics = async () => {
      // prosemirror-history caches the plugin list of the last state it saw (module scope, one entry). A
      // transaction in the resident editor replaces it, so no removed editor is held by that cache.
      await evaluate(`document.querySelector('wolken-rich-text-editor:not([id^="leak"])').setContent('<p>hello world</p>')`);
      await sleep(500);
      for (let i = 0; i < 3; i++) { await send('HeapProfiler.collectGarbage'); await sleep(300); }
      const { metrics } = (await send('Performance.getMetrics')).result;
      const m = Object.fromEntries(metrics.map((x: any) => [x.name, x.value]));
      return { listeners: m.JSEventListeners, nodes: m.Nodes, documents: m.Documents };
    };

    for (let i = 0; i < 5; i++) await cycle(i); // warm-up
    const before = await metrics();
    for (let i = 5; i < 5 + CYCLES; i++) await cycle(i);
    const after = await metrics();
    const growth = { listeners: after.listeners - before.listeners, nodes: after.nodes - before.nodes, documents: after.documents - before.documents };
    info.annotations.push({ type: 'leak-growth', description: JSON.stringify({ cycles: CYCLES, before, after, growth }) });
    expect(growth.listeners, 'event listeners per run').toBeLessThanOrEqual(20);
    expect(growth.documents, 'documents per run').toBeLessThanOrEqual(2);
    expect(growth.nodes, 'DOM nodes per run').toBeLessThanOrEqual(3000);
  } finally {
    ws?.close();
    browser?.kill();
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* browser may still hold files */ }
  }
});
