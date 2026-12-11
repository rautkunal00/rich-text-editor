import { test, expect } from '@playwright/test';
import { editor, openPage } from './helpers';

test('smoke: editor initializes and bold works', async ({ page }) => {
  await openPage(page);
  const ed = await editor(page);
  await expect(ed.content).toContainText('hello world');
  await ed.selectAll();
  await ed.tool('bold-btn');
  await expect.poll(() => ed.html()).toMatch(/<strong>hello world<\/strong>/);
});
