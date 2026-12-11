import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const server = spawn('node', ['tests/e2e/server.mjs', '4721'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch({ channel: 'chrome' });
const page = await b.newPage();
await page.goto('http://127.0.0.1:4721/tests/e2e/pages/single.html');
await page.waitForFunction(() => window.__ready === true);
const text = '![Sample image](https://example.com/sample.png)\n\nhello ![x](https://example.com/a.png) world';
const r = await page.evaluate((text) => {
  const t = window.__harness.editors.ed.tiptap;
  const json = t.markdown.parse(text);
  const types = new Set(); (function w(n){ types.add(n.type); (n.content||[]).forEach(w); })(json);
  let err = null;
  try { const doc = t.schema.nodeFromJSON(json); doc.check(); } catch (e) { err = String(e); }
  return { json, err };
}, text);
console.log(JSON.stringify(r, null, 1));
await b.close(); server.kill();

