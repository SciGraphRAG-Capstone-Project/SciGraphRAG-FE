import { test, expect } from '@playwright/test';

test('curator and admin previews have distinct navigation and reviewable dialogs', async ({
  page,
}) => {
  await page.goto('/workspace');
  await page.getByRole('combobox', { name: 'Demo role' }).click();
  await page.getByRole('option', { name: 'Project curator', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review queue' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'User management' })).not.toBeVisible();
  await page
    .getByRole('link', { name: 'Review RAG ↔ Retrieval-Augmented Generation', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Review detail' })).toBeVisible();
  await page.screenshot({
    path: 'test-results/curator.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('textbox', { name: 'Decision reason' })
    .fill('The passages describe the same retrieval method in context.');
  await page.getByRole('button', { name: 'Merge entities' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Confirm merge entities' });
  await expect(
    confirmation.getByText('Retrieval-Augmented Generation', { exact: true }),
  ).toBeVisible();
  await confirmation.getByRole('button', { name: 'Preview decision' }).click();
  await expect(page.getByText('Preview only. No review was submitted.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Demo role' }).click();
  await page.getByRole('option', { name: 'Admin', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'User management' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review queue', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Edit Mira Chen' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit user' });
  await edit
    .getByRole('textbox', { name: 'Reason for change' })
    .fill('Inspect the proposed account update.');
  await edit.getByRole('button', { name: 'Preview changes' }).click();
  await expect(edit.getByText('Preview only. No user was updated.')).toBeVisible();
  await edit.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'System monitor' }).click();
  await page.getByRole('button', { name: 'Details for JOB-1040' }).click();
  const job = page.getByRole('dialog', { name: 'Job details' });
  await expect(job.getByText('PDF could not be read')).toBeVisible();
  await job.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /Advanced configuration/ }).click();
  await expect(page.getByRole('textbox', { name: 'Gateway origin · example' })).toHaveAttribute(
    'readonly',
  );
  await page.getByRole('button', { name: 'Preview preferences' }).click();
  await expect(page.getByText('Preview only. Settings were not saved.')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: 'test-results/admin-settings.png',
    fullPage: true,
    animations: 'disabled',
  });
});

for (const width of [1024, 390]) {
  test(`curator and admin screens fit a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    for (const [path, title] of [
      ['/curation', 'Review queue'],
      ['/curation/review/rag-alias', 'Review detail'],
      ['/admin/users', 'User management'],
      ['/admin/monitor', 'System monitor'],
      ['/admin/settings', 'Settings'],
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      ).toBe(true);
    }
    if (width === 390) {
      await page.goto('/admin/monitor');
      await page.getByRole('button', { name: 'Details for JOB-1040' }).click();
      const drawer = page.getByRole('dialog', { name: 'Job details' });
      await expect(drawer).toBeVisible();
      const bounds = await drawer.boundingBox();
      expect(bounds).not.toBeNull();
      // Transformed drawer bounds can differ by a fraction of a CSS pixel.
      expect(bounds!.width).toBeLessThanOrEqual(width + 1);
    }
  });
}
