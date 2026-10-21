import { test, expect } from '@playwright/test';

test('a researcher inspects citations and supporting paths while keeping the answer visible', async ({
  page,
}) => {
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Open reference 2', exact: true }).first().click();
  const evidence = page.getByRole('region', { name: 'Supporting evidence' });
  await expect(
    evidence.getByRole('heading', {
      name: 'Connecting Scientific Concepts through Evidence Graphs',
    }),
  ).toBeVisible();
  await expect(evidence.getByText(/Page 8/)).toBeVisible();
  await evidence.getByRole('tab', { name: 'Supporting path' }).click();
  await evidence
    .getByRole('button', { name: /View source \[1\]/ })
    .first()
    .click();
  await expect(evidence.getByRole('tab', { name: 'Passage' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(evidence.getByText(/Page 6/)).toBeVisible();
  await page.getByRole('button', { name: 'Close evidence' }).click();
  await expect(evidence).not.toBeVisible();
  await page.getByRole('button', { name: 'New question', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Research question' })
    .fill('Which source supports this connection?');
  await page.getByRole('button', { name: 'Send question' }).click();
  await expect(page.getByText('More evidence is needed')).toBeVisible();
  await expect(page.getByText(/No AI request has been sent/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Workspace preview state' }).click();
  await page.getByRole('option', { name: 'Error', exact: true }).click();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/No AI request has been sent/)).toBeVisible();
  await expect(page.getByText('Prepared example', { exact: true })).not.toBeVisible();
  await page.getByRole('combobox', { name: 'Workspace preview state' }).click();
  await page.getByRole('option', { name: 'Answer', exact: true }).click();
  await expect(page.getByText('Prepared example', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Which source supports this connection?' }),
  ).not.toBeVisible();
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await page.screenshot({
    path: 'test-results/workspace-dark.png',
    fullPage: true,
    animations: 'disabled',
  });
});

test('paper search, source drawer and import preview are usable', async ({ page }) => {
  await page.goto('/papers');
  await page.getByRole('searchbox', { name: 'Search papers' }).fill('R. Smith');
  await page
    .getByRole('button', {
      name: 'Entity Resolution in Cross-Paper Literature Analysis',
      exact: true,
    })
    .click();
  await expect(page.getByRole('dialog').getByText('Page 4')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: /Add papers/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Import method' }).click();
  await page.getByRole('option', { name: 'Import from arXiv' }).click();
  await dialog.getByLabel('arXiv identifier').fill('2601.01234');
  await dialog.getByRole('button', { name: 'Preview import' }).click();
  await expect(dialog.getByText(/Nothing was fetched or added/)).toBeVisible();
});

test('graph canvas, controls, search and source details work without browser errors', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/graph');
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/graph.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('textbox', { name: 'Search concepts' }).fill('traceability');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  const details = page.getByRole('complementary', { name: 'Graph selection details' });
  await expect(details.getByRole('heading', { name: 'Answer traceability' })).toBeVisible();
  await page.getByRole('button', { name: 'Fit graph' }).click();
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});

test('saved research links and sidebar navigation preserve the intended question', async ({
  page,
}) => {
  await page.goto('/saved');
  await page.getByRole('textbox', { name: 'Search saved research' }).fill('aliases');
  await page.getByRole('link', { name: /Open saved question/ }).click();
  await expect(page).toHaveURL(/question=multihop/);
  await expect(
    page.getByRole('heading', {
      name: 'Consistent concept names help connect evidence without discarding its origin.',
    }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await page.goto('/unknown');
  await page.getByRole('link', { name: 'Back to workspace' }).click();
  await expect(page).toHaveURL(/workspace$/);
});

for (const width of [1440, 1024, 390]) {
  test(`research workspace renders without overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto('/workspace');
    await expect(
      page.getByRole('heading', { name: 'Research workspace', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/research-${width}.png`,
      fullPage: true,
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Open reference 2', exact: true }).first().click();
    await expect(page.getByRole('region', { name: 'Supporting evidence' })).toBeVisible();
    if (width < 1200)
      await expect(page.getByRole('dialog', { name: 'Source inspection' })).toBeVisible();
    await page.screenshot({
      path: `test-results/evidence-${width}.png`,
      fullPage: width >= 1200,
      animations: 'disabled',
    });
    await page.getByRole('button', { name: 'Close evidence' }).click();
    if (width === 1024) {
      await page.getByRole('button', { name: /Inspect sources/ }).click();
      await expect(page.getByRole('dialog', { name: 'Source inspection' })).toBeVisible();
      await page
        .getByRole('dialog', { name: 'Source inspection' })
        .getByRole('button', { name: 'Close', exact: true })
        .click();
      await page.getByRole('button', { name: 'Conversation history' }).click();
      const history = page.getByRole('dialog', { name: 'Conversation history' });
      await expect(history).toBeVisible();
      await history.getByRole('button', { name: /How could resolving aliases/ }).click();
      await expect(
        page.getByRole('heading', {
          name: 'Consistent concept names help connect evidence without discarding its origin.',
        }),
      ).toBeVisible();
    }
    if (width === 390) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page
        .getByRole('dialog', { name: 'SciGraph' })
        .getByRole('link', { name: 'Paper library' })
        .click();
      await expect(page.getByRole('heading', { name: 'Paper library', exact: true })).toBeVisible();
    }
  });
}
