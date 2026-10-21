import { expect, test } from '@playwright/test';

test('question links, browser history and reload keep the visible answer in context', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/workspace');
  await page.getByRole('button', { name: /How could resolving aliases/ }).click();
  const question = page.getByRole('heading', {
    name: 'How could resolving aliases improve an explanation across several papers?',
    exact: true,
  });
  await expect(page).toHaveURL(/question=multihop/);
  await expect(question).toBeFocused();
  await expect(question).toBeInViewport();
  await page.reload();
  await expect(question).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/workspace$/);
  const firstQuestion = page.getByRole('heading', {
    name: 'How do retrieval and evidence graphs make scientific answers easier to verify?',
    exact: true,
  });
  await expect(firstQuestion).toBeFocused();
  await expect(firstQuestion).toBeInViewport();
  await expect(
    page.getByRole('heading', {
      name: 'Verification needs both the original passage and the connection between findings.',
      exact: true,
    }),
  ).toBeVisible();
  await page.goForward();
  await expect(question).toBeFocused();
  await expect(question).toBeInViewport();
  await page.getByRole('button', { name: 'Conversation history', exact: true }).click();
  const history = page.getByRole('dialog', { name: 'Conversation history' });
  await history.getByRole('button', { name: /How could resolving aliases/ }).click();
  await expect(history).not.toBeVisible();
  await expect(question).toBeFocused();
  await expect(question).toBeInViewport();
});

test('the composer receives new-question focus and long scientific terms stay readable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'New question', exact: true }).click();
  const composer = page.getByRole('textbox', { name: 'Research question' });
  await expect(composer).toBeFocused();
  const term = 'ProteinSequence'.repeat(30);
  await composer.fill(term);
  await page.getByRole('button', { name: 'Send question' }).click();
  const question = page.getByRole('heading', { name: term, exact: true });
  await expect(question).toBeFocused();
  await expect(question).toBeInViewport();
  expect(await question.evaluate((heading) => heading.scrollWidth <= heading.clientWidth + 1)).toBe(
    true,
  );
});

test('background graph interactions retain the selection associated with source details', async ({
  page,
}) => {
  await page.goto('/graph');
  await page.getByRole('button', { name: 'RAG', exact: true }).click();
  const canvas = page.locator('.graph-canvas');
  await canvas.click({ position: { x: 20, y: 100 } });
  await expect(page.getByRole('button', { name: 'RAG', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page
      .getByRole('complementary', { name: 'Graph selection details' })
      .getByRole('heading', { name: 'Retrieval-Augmented Generation' }),
  ).toBeVisible();
  const highlighted = await canvas.evaluate((element) => {
    const renderedGraph = element as HTMLDivElement & {
      _cyreg: { cy: import('cytoscape').Core };
    };
    return renderedGraph._cyreg.cy.elements('.is-selected').map((item) => item.id());
  });
  expect(highlighted).toEqual(['rag']);
});

test('closing desktop evidence returns keyboard focus to its original answer reference', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/workspace');
  const reference = page.getByRole('button', { name: 'Open reference 2', exact: true }).first();
  await reference.click();
  const evidence = page.getByRole('region', { name: 'Supporting evidence' });
  await evidence.getByRole('tab', { name: 'Supporting path' }).click();
  await evidence
    .getByRole('button', { name: /View source \[1\]/ })
    .first()
    .click();
  const close = evidence.getByRole('button', { name: 'Close evidence', exact: true });
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(evidence).not.toBeVisible();
  await expect(reference).toBeFocused();

  const inspectSources = page.getByRole('button', { name: /Inspect sources/ });
  await inspectSources.click();
  await evidence.getByRole('button', { name: 'Close evidence', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(inspectSources).toBeFocused();
});
