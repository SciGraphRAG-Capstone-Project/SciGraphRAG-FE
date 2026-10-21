import { test, expect } from '@playwright/test';

test('graph source titles wrap within a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/graph');
  await expect(page.getByRole('heading', { name: 'Graph explorer', exact: true })).toBeVisible();
  await expect(page.getByText('From terminology to traceable answers')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  const sources = page.locator('.graph-path-sources');
  expect(await sources.locator('.ant-tag').count()).toBe(3);
  for (const title of await sources.locator('.ant-tag').all()) {
    const bounds = await title.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  }
});

test('desktop sidebar can scroll to every item on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 360 });
  await page.goto('/workspace');
  const sidebar = page.getByRole('complementary', { name: 'Application sidebar' });
  await expect(sidebar).toHaveCSS('overflow-y', 'auto');
  const saved = sidebar.getByRole('link', { name: 'Saved research' });
  await saved.focus();
  const bounds = await saved.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(360);
  await saved.press('Enter');
  await expect(page.getByRole('heading', { name: 'Saved research', exact: true })).toBeVisible();
  expect(await sidebar.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(sidebar).toHaveClass(/is-collapsed/);
  expect(await sidebar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
});

test('screen navigation resets scroll, updates the title and moves keyboard focus to content', async ({
  page,
}) => {
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Send question' }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Graph explorer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Graph explorer', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Graph explorer');
  await expect(page.locator('#main-content')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const navigation = page.getByRole('dialog', { name: 'SciGraph', exact: true });
  await navigation.getByRole('link', { name: 'Paper library', exact: true }).click();
  await expect(navigation).not.toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Paper library');
  await expect(page.locator('#main-content')).toBeFocused();
});

test('an actual lazy page failure keeps navigation and safe recovery available', async ({
  page,
}) => {
  await page.route('**/features/graph/components/GraphExplorer.tsx*', (route) => route.abort());
  await page.goto('/workspace');
  await page.getByRole('link', { name: 'Graph explorer', exact: true }).click();
  await expect(page.getByText('This page could not be opened', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload page', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Unable to open page');
  await expect(page.getByRole('complementary', { name: 'Application sidebar' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to workspace', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Research workspace', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Research workspace');
});
