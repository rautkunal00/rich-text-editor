import { test, expect } from '@playwright/test';
import { editor, openPage } from './helpers';
/**
 * Performance check (docs/IFRAME_REMOVAL_PLAN.md §9, Phase 6): editor initialization time and typing latency with
 * three editors on the page. Results are recorded as annotations ("perf"); the gates are generous and only catch
 * large regressions (timings depend on the machine).
 */
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
// Timings depend on machine load, so this runs on demand with one worker: `npm run test:e2e:perf`.
test.skip(!process.env.E2E_PERF, 'performance check: run with `npm run test:e2e:perf`');

test('initialization time (create to ready, median of 10)', async ({ page }, info) => {
  await openPage(page);
  const times: number[] = await page.evaluate(async () => {
    const H = (window as any).__harness;
    const out: number[] = [];
    for (let i = 0; i < 11; i++) {
      const t = performance.now();
      await H.create(`perf${i}`);
      out.push(performance.now() - t);
      H.destroy(`perf${i}`);
    }
    return out.slice(1); // first run warms caches
  });
  const result = { medianMs: Math.round(median(times)), maxMs: Math.round(Math.max(...times)) };
  info.annotations.push({ type: 'perf', description: `init ${JSON.stringify(result)}` });
  expect(result.medianMs).toBeLessThan(1500);
});

test('typing latency with three editors (per character, 200 characters)', async ({ page }, info) => {
  await openPage(page, process.env.PERF_PAGE || 'multi.html');
  const A = await editor(page, process.env.PERF_PAGE ? 'ed' : 'a');
  await A.focusEnd();
  // Per-key latency: keydown to the first frame painted after the editor's DOM reflects the key.
  // Listener on the editor's root (frame document in the iframe build, shadow root now): the page document does
  // not see key events from inside an iframe. Timing uses the root's own window.
  await A.inRoot((root) => {
    const w = ((root as Document).defaultView ?? window) as any;
    (window as any).__latencies = [];
    root.addEventListener('keydown', () => {
      const t = w.performance.now();
      w.requestAnimationFrame(() => w.setTimeout(() => (window as any).__latencies.push(w.performance.now() - t), 0));
    }, true);
  });
  const text = 'The quick brown fox jumps over the lazy dog. '.repeat(5).slice(0, 200);
  const start = Date.now();
  await page.keyboard.type(text);
  const wall = Date.now() - start;
  await page.waitForTimeout(300);
  const latencies: number[] = await page.evaluate(() => (window as any).__latencies);
  const sorted = [...latencies].sort((a, b) => a - b);
  const result = {
    perCharWallMs: +(wall / text.length).toFixed(2),
    medianMs: +median(latencies).toFixed(2),
    p95Ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
  };
  info.annotations.push({ type: 'perf', description: `typing ${JSON.stringify(result)}` });
  await expect(A.content).toContainText('The quick brown fox jumps over the lazy dog.');
  expect(result.p95Ms).toBeLessThan(100);
});
