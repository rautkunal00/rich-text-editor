import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { editor, openPage } from './helpers';

/**
 * API and output contract suite (docs/IFRAME_REMOVAL_PLAN.md acceptance criterion A4 and §14 "stored HTML
 * unchanged"). Golden outputs are recorded on the iframe build and must stay byte-identical after the migration:
 * getContent(), getMarkdown(), getContentAsText() for a rich fixture document (incl. YouTube/Vimeo embeds, which
 * keep their <iframe> markup in stored HTML), and the public element/module API surface.
 */

const FIXTURE = [
  '<h1>Title</h1><h2 style="text-align: center">Centered</h2>',
  '<p>Plain <strong>bold</strong> <em>italic</em> <u>underline</u> <s>strike</s> <code>code</code> <sub>sub</sub> <sup>sup</sup> <mark data-color="#ffff00" style="background-color: #ffff00; color: inherit">mark</mark></p>',
  '<p style="text-align: right; line-height: 1.5"><span style="color: rgb(255, 0, 0)">red</span> <span style="font-family: Georgia, serif">georgia</span> <span style="font-size: 20px">big</span></p>',
  '<p><a href="https://example.com/x" target="_blank" rel="noopener noreferrer">link</a> <a href="#anchor-1">anchor link</a> <span id="anchor-1">anchor</span> <a href="mailto:a@b.co">mail</a></p>',
  '<ul><li><p>bullet</p><ul><li><p>nested</p></li></ul></li></ul><ol style="list-style-type: upper-roman"><li><p>roman</p></li></ol>',
  '<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><p>done</p></li><li data-type="taskItem" data-checked="false"><p>todo</p></li></ul>',
  '<blockquote><p>quote</p></blockquote><pre><code class="language-js">const x = 1;</code></pre><hr>',
  '<table style="width: 80%; background-color: rgb(250, 250, 250)"><tbody><tr><th><p>H</p></th><th><p>H2</p></th></tr><tr><td colspan="2" style="background-color: rgb(238, 238, 255)"><p>merged</p></td></tr></tbody></table>',
  '<p><img src="https://example.com/a.png" alt="alt text" width="120" height="80"></p>',
  '<p><span data-video-embed="" data-kind="iframe" style="display: inline-block; width: 100%; max-width: 100%; vertical-align: bottom; position: relative; aspect-ratio: 16 / 9"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" frameborder="0" allowfullscreen="true"></iframe></span></p>',
  '<p><span data-video-embed="" data-kind="iframe"><iframe src="https://player.vimeo.com/video/76979871"></iframe></span></p>',
  '<p><span data-video-embed="" data-kind="file"><video src="https://example.com/v.mp4" controls="true"></video></span></p>',
  '<audio src="https://example.com/a.mp3" controls="true"></audio>',
  '<p dir="rtl">rtl text</p><p style="margin-left: 40px">indented</p>',
].join('');

test('golden outputs: getContent / getMarkdown / getContentAsText', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await ed.setContent(FIXTURE);
  // Table-of-contents heading ids are random; normalise them so the snapshot is stable.
  const norm = (s: string) => s.replace(/(id|data-toc-id)="[0-9a-f-]{36}"/g, '$1="<toc-id>"');
  const html = norm(await ed.html());
  const markdown = norm(await page.evaluate(() => (document.getElementById('ed') as any).getMarkdown()));
  const text = await ed.text();
  expect(html).toMatchSnapshot('content.html');
  expect(markdown).toMatchSnapshot('content.md');
  expect(text).toMatchSnapshot('content.txt');
  // Round trip: stored HTML loads back to the same output.
  await ed.setContent(await ed.html());
  expect(norm(await ed.html())).toBe(html);
});

test('public API surface is unchanged', async ({ page }) => {
  await openPage(page);
  const surface = await page.evaluate(async () => {
    const mod: any = await import('/dist/wolken-rich-text-editor.es.min.js');
    const Ctor: any = customElements.get('wolken-rich-text-editor');
    const proto = Object.getOwnPropertyNames(Ctor.prototype).filter((n) => !n.startsWith('_')).sort();
    const api = await new Promise<any>((resolve) => {
      const el: any = document.getElementById('ed');
      el.addEventListener('ready', (e: any) => resolve(e.detail.api), { once: true });
      // Re-create to capture the ready event's api object.
      const clone = el.cloneNode();
      clone.id = 'ed-api';
      clone.addEventListener('ready', (e: any) => resolve(e.detail.api), { once: true });
      document.body.appendChild(clone);
    });
    return {
      moduleExports: Object.keys(mod).sort(),
      observedAttributes: [...Ctor.observedAttributes].sort(),
      elementPrototype: proto,
      readyApi: Object.keys(api).sort(),
      globalInit: typeof (window as any).initRichTextEditor,
    };
  });
  expect(JSON.stringify(surface, null, 2)).toMatchSnapshot('api-surface.json');
});

test('type declarations are unchanged', async () => {
  const dts = readFileSync('dist/globalInterface.d.ts', 'utf8') + '\n---\n' + readFileSync('dist/index.d.ts', 'utf8');
  // Comments may be reworded; the declarations themselves must not change.
  const stripped = dts.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\n\s*\n/g, '\n');
  expect(stripped).toMatchSnapshot('types.d.ts.txt');
});
