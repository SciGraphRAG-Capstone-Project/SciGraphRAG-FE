import { test, expect, type Page } from '@playwright/test';

async function select(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: new RegExp(`^(?:\\*\\s*)?${label}$`) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}
async function navigate(page: Page, path: string) {
  await page.evaluate((next) => {
    window.history.pushState(null, '', next);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('project validation rejects short scope and duplicate keywords before creating a project', async ({
  page,
}) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name', { exact: true }).fill('a');
  await select(page, 'Research domain', 'Computer science / Artificial intelligence');
  await page.getByLabel('Research topic', { exact: true }).fill('AI');
  await page.getByLabel('Topic scope', { exact: true }).fill('short');
  await page.getByLabel('Inclusion criteria').fill('Grounded research');
  await page.getByLabel('Exclusion criteria').fill('Uncited claims');
  await page.getByLabel('Keywords', { exact: true }).fill('evidence, evidence');
  await page.getByRole('button', { name: 'Create preview project' }).click();
  await expect(page.getByText('Use 3–150 characters.')).toBeVisible();
  await expect(page.getByText('Use 3–300 characters.')).toBeVisible();
  await expect(page.getByText('Use 20–5,000 characters.')).toBeVisible();
  await expect(page.getByText('Remove duplicate keywords.')).toBeVisible();
  await page.getByLabel('Project name', { exact: true }).fill('Validated research');
  await page.getByLabel('Research topic', { exact: true }).fill('Grounded research');
  await page
    .getByLabel('Topic scope', { exact: true })
    .fill('Inspect source-grounded research across prepared documents.');
  await page.getByLabel('Keywords', { exact: true }).fill('evidence, retrieval');
  await page.getByRole('button', { name: 'Create preview project' }).click();
  await expect(
    page.getByRole('heading', { name: 'Validated research', exact: true }),
  ).toBeVisible();
});

test('initial invitation permissions need reasons and member reasons survive reopening', async ({
  page,
}) => {
  await page.goto('/projects/literature/members');
  await page.getByRole('button', { name: 'Invite member' }).click();
  await page.getByLabel('Gmail address').fill('permission.review@gmail.com');
  await select(page, 'Export graph', 'Deny');
  await page.getByRole('button', { name: 'Preview invitation', exact: true }).click();
  await expect(page.getByText('Explain this permission override.')).toBeVisible();
  await page
    .getByLabel('Reason for Export graph', { exact: true })
    .fill('Exports need owner review.');
  await page.getByRole('button', { name: 'Preview invitation', exact: true }).click();
  await page.getByText('Inspect invitation permissions', { exact: true }).click();
  await expect(page.getByText('Export graph: Deny · Exports need owner review.')).toBeVisible();
  const member = page.getByRole('row').filter({ hasText: 'Alex Patel' });
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await select(page, 'Export graph', 'Allow');
  await page
    .getByLabel('Reason for Export graph', { exact: true })
    .fill('Assigned to prepare the report.');
  await page.getByRole('button', { name: 'Apply permission preview' }).click();
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await expect(page.getByLabel('Reason for Export graph', { exact: true })).toHaveValue(
    'Assigned to prepare the report.',
  );
  await select(page, 'Export graph', 'Inherit');
  await expect(page.getByLabel('Reason for Export graph', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Apply permission preview' }).click();
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await select(page, 'Export graph', 'Deny');
  await expect(page.getByLabel('Reason for Export graph', { exact: true })).toHaveValue('');
});

test('archiving blocks new activity across routes while retaining evidence and history', async ({
  page,
}) => {
  await page.goto('/projects/literature');
  await page.getByRole('button', { name: 'Archive project', exact: true }).click();
  await page.getByRole('button', { name: 'Preview archive', exact: true }).click();
  const states: [string, string[]][] = [
    ['/workspace', ['New question', 'Send question']],
    [
      '/papers/survey',
      [
        'Preview inclusion',
        'Preview exclusion',
        'Request validation preview',
        'Preview reprocessing',
      ],
    ],
    ['/reviews/new', ['Preview review task']],
    [
      '/curation/review/evidence-relation',
      ['Correct relation', 'Approve', 'Reject', 'Preview assignment', 'Preview claim'],
    ],
    ['/exports', ['Preview export request']],
    ['/builds', ['New build preview']],
    ['/builds/build-01', ['Preview activation']],
    ['/corpora', ['New corpus']],
  ];
  for (const [path, buttons] of states) {
    await navigate(page, path);
    await expect(page.getByText('Archived project · read-only', { exact: true })).toBeVisible();
    for (const name of buttons) await expect(page.getByRole('button', { name })).toBeDisabled();
  }
  await navigate(page, '/workspace');
  await expect(
    page.getByRole('textbox', { name: 'Research question', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Conversation history' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await navigate(page, '/graph');
  await page.getByRole('button', { name: 'RAG', exact: true }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Graph selection details' })
      .getByText('Grounded Retrieval for Scientific Question Answering'),
  ).toBeVisible();
  await navigate(page, '/jobs');
  await select(page, 'Project job status', 'Failed');
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Preview retry', exact: true })).toBeDisabled();
});

test('subscription timing uses checkout for immediate changes and preserves cancellation choices', async ({
  page,
}) => {
  await page.goto('/billing/subscription');
  await page.getByRole('button', { name: 'Preview plan change', exact: true }).click();
  await select(page, 'Change takes effect', 'Next billing period');
  await page.getByRole('button', { name: 'Preview request', exact: true }).click();
  await expect(page.getByText(/for the next billing period previewed/)).toBeVisible();
  await page.getByRole('button', { name: 'Preview cancellation', exact: true }).click();
  await select(page, 'Cancellation takes effect', 'Immediately');
  await page.getByRole('button', { name: 'Preview request', exact: true }).click();
  await expect(page.getByText(/Cancellation immediately previewed/)).toBeVisible();
  await page.getByRole('button', { name: 'Preview plan change', exact: true }).click();
  await select(page, 'Change takes effect', 'Immediately through checkout');
  await page.getByRole('button', { name: 'Preview request', exact: true }).click();
  await expect(page).toHaveURL(/\/billing\/checkout\?plan=team$/);
  await expect(page.getByRole('button', { name: 'Preview checkout', exact: true })).toBeVisible();
});

test('graph bounds keep the canvas selection and accessible controls consistent', async ({
  page,
}) => {
  await page.goto('/graph');
  await page.getByRole('button', { name: 'Expand neighborhood', exact: true }).click();
  await expect(page.locator('.concept-list button')).toHaveCount(3);
  await page.getByRole('button', { name: 'Expand neighborhood', exact: true }).click();
  await expect(page.locator('.concept-list button')).toHaveCount(4);
  await page.getByRole('spinbutton', { name: 'Concept limit', exact: true }).fill('1');
  await page.getByRole('spinbutton', { name: 'Concept limit', exact: true }).press('Tab');
  await expect(page.locator('.concept-list button')).toHaveCount(1);
  await expect(
    page.getByRole('combobox', { name: 'Inspect a connection', exact: true }),
  ).toBeDisabled();
  await expect(page.getByText(/Result limited; increase/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset graph view', exact: true }).click();
  await select(page, 'Concept type', 'Outcome');
  await expect(page.locator('.concept-list button')).toHaveCount(1);
  await expect(
    page.getByRole('heading', { name: 'Answer traceability', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reset graph view', exact: true }).click();
  await page.getByRole('combobox', { name: 'Relation types', exact: true }).click();
  await page.getByRole('option', { name: 'preserves', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.graph-hint')).toHaveText('6 concepts · 4 source-backed connections');
});

test('relation correction and period adjustments retain target-specific proposal values', async ({
  page,
}) => {
  await page.goto('/curation/review/evidence-relation');
  await page.getByLabel('Relation type', { exact: true }).fill('preserves');
  await select(page, 'Relation direction', 'Target → Source');
  await page
    .getByLabel('Decision reason', { exact: true })
    .fill('The passage supports a narrower relation.');
  await page.getByRole('button', { name: 'Correct relation', exact: true }).click();
  await expect(
    page.getByRole('dialog').getByText('Answer traceability → Evidence graph'),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByText('preserves', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Preview decision', exact: true }).click();
  await page.goto('/admin/subscriptions');
  await page.getByRole('button', { name: 'Inspect & adjust', exact: true }).first().click();
  await select(page, 'Adjustment type', 'Correct period');
  await page.getByLabel('Period start', { exact: true }).fill('2026-11-02');
  await page.getByLabel('Period end', { exact: true }).fill('2026-11-01');
  await page
    .getByLabel('Administrative reason', { exact: true })
    .fill('Correct the documented period.');
  await page.getByRole('button', { name: 'Preview adjustment', exact: true }).click();
  await expect(page.getByText('Period end must be after the start.')).toBeVisible();
  await page.getByLabel('Period end', { exact: true }).fill('2026-12-02');
  await page.getByRole('button', { name: 'Preview adjustment', exact: true }).click();
  await expect(page.getByText(/No subscription or payment record was changed/)).toBeVisible();
});
