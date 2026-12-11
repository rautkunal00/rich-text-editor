import { defineConfig, devices } from '@playwright/test';

/**
 * Browser parity suites for the iframe-removal migration (docs/IFRAME_REMOVAL_PLAN.md §8).
 * The same specs run against the current iframe build (baseline) and the future Shadow DOM build.
 * Build first: `npm run build`, then `npm run test:e2e`.
 */
const PORT = Number(process.env.E2E_PORT || 4719);

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 7_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' },
  },
  snapshotPathTemplate: '{testDir}/__snapshots__/{projectName}/{testFileName}/{arg}{ext}',
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e-results.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1100, height: 800 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node tests/e2e/server.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/dist/wolken-rich-text-editor.es.min.js`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 } },
    { name: 'msedge', use: { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 } },
  ],
});
