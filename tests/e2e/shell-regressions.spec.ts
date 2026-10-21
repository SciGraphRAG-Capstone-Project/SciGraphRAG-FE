import { test, expect } from '@playwright/test';

for (const path of ['/workspace', '/workspace?question=concept']) {
  test(`initial lazy loading preserves an open demo role selector at ${path}`, async ({ page }) => {
    let releaseModule!: () => void;
    const moduleGate = new Promise<void>((resolve) => {
      releaseModule = resolve;
    });
    await page.route('**/ResearchWorkspace.tsx*', async (route) => {
      await moduleGate;
      await route.continue();
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status', { name: 'Loading screen' })).toBeVisible();
    const roleSelector = page.getByRole('combobox', { name: 'Demo role' });
    await roleSelector.click();
    const curatorOption = page.getByRole('option', { name: 'Project curator', exact: true });
    await expect(curatorOption).toBeVisible();
    releaseModule();
    await expect(
      page.getByRole('heading', { name: 'Research workspace', exact: true }),
    ).toBeVisible();
    await expect(curatorOption).toBeVisible();
    await expect(roleSelector).toBeFocused();
    await curatorOption.click();
    await expect(page.getByRole('heading', { name: 'Review queue', exact: true })).toBeVisible();
  });
}

test('collapsed navigation works at the icon hit area and from menu keyboard focus', async ({
  page,
}) => {
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  const sidebar = page.getByRole('complementary', { name: 'Application sidebar' });
  await expect(sidebar).toHaveClass(/is-collapsed/);
  const graphItem = sidebar.getByRole('menuitem', { name: 'Graph explorer' });
  // Click the visible item rather than the clipped text link. Ant Design's link
  // hit area covers the icon even though the label itself has zero opacity.
  await graphItem.click();
  await expect(page.getByRole('heading', { name: 'Graph explorer', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Graph explorer');
  await expect(page.locator('#main-content')).toBeFocused();
  const paperItem = sidebar.getByRole('menuitem', { name: 'Paper library' });
  await paperItem.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Paper library', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('SciGraph — Paper library');
  await expect(page.locator('#main-content')).toBeFocused();
});

test('modified native sidebar link clicks open a new tab without navigating the current screen', async ({
  page,
  context,
}) => {
  await page.goto('/workspace');
  const openedPage = context.waitForEvent('page');
  await page.getByRole('link', { name: 'Paper library', exact: true }).click({
    modifiers: ['ControlOrMeta'],
  });
  const library = await openedPage;
  await expect(library.getByRole('heading', { name: 'Paper library', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/workspace$/);
  await library.close();
});

test('mobile navigation closes the drawer and leaves focus on the new page content', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace');
  const navigationButton = page.getByRole('button', { name: 'Open navigation' });
  await navigationButton.click();
  const drawer = page.getByRole('dialog', { name: 'SciGraph', exact: true });
  await drawer.getByRole('link', { name: 'Paper library', exact: true }).click();
  await expect(drawer).not.toBeVisible();
  await expect(page.getByRole('heading', { name: 'Paper library', exact: true })).toBeVisible();
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page).toHaveTitle('SciGraph — Paper library');
  await navigationButton.click();
  await page.keyboard.press('Escape');
  await expect(drawer).not.toBeVisible();
  await expect(navigationButton).toBeFocused();
});
