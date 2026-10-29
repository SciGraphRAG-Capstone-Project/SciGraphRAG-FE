import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const newScreens = [
  ['/login', 'Welcome back'],
  ['/register', 'Create your account'],
  ['/verify-email', 'Check your email'],
  ['/profile', 'Your profile'],
  ['/projects', 'Research projects'],
  ['/projects/literature', 'Connected literature'],
  ['/projects/literature/members', 'Members & permissions'],
  ['/invitations', 'Your invitations'],
  ['/corpora', 'Paper collections'],
  ['/papers/retrieval', 'Grounded Retrieval for Scientific Question Answering'],
  ['/builds', 'Graph builds'],
  ['/builds/build-03', 'Build 03'],
  ['/jobs', 'Project jobs'],
  ['/billing/plans', 'Plans for your research'],
  ['/billing/checkout', 'Checkout preview'],
  ['/billing/subscription', 'Your subscription'],
  ['/billing/credits', 'AI credits & usage'],
  ['/billing/payments', 'Payment history'],
  ['/communities', 'Communities & trends'],
  ['/discovery', 'Discover hidden connections'],
  ['/exports', 'Graph exports'],
  ['/reviews/new', 'Flag research for review'],
  ['/admin/plans', 'Plan administration'],
  ['/admin/subscriptions', 'Subscription administration'],
  ['/admin/payments', 'Payment administration'],
  ['/admin/credits', 'Credit adjustments'],
  ['/admin/reconciliation', 'Reconciliation workspace'],
] as const;

async function select(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: new RegExp(`^(?:\\*\\s*)?${label}$`) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

for (const width of [1440, 390]) {
  test(`every added screen is reachable, fits ${width}px, and stays offline`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: 960 });
    const errors: string[] = [];
    const apiCalls: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/**', (route) => {
      apiCalls.push(route.request().url());
      return route.abort();
    });
    for (const [path, title] of newScreens) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole('main')).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        path,
      ).toBe(true);
      if (
        ['/login', '/projects', '/billing/plans', '/discovery', '/admin/reconciliation'].includes(
          path,
        )
      ) {
        await page.screenshot({
          path: `test-results/complete-${path.replaceAll('/', '-')}-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
    }
    await page.goto('/access-denied');
    await expect(page.getByText('This project needs an invitation')).toBeVisible();
    expect(errors).toEqual([]);
    expect(apiCalls).toEqual([]);
  });
}

test('registration, verification, and sign-in remain explicit previews', async ({ page }) => {
  await page.goto('/register');
  await page.getByLabel('Display name').fill('Sample Researcher');
  await page.getByLabel('Email', { exact: true }).fill('researcher@example.com');
  await page.getByLabel('Password', { exact: true }).fill('example-password');
  await page.getByLabel('Confirm password').fill('different-password');
  await page.getByRole('button', { name: 'Preview registration' }).click();
  await expect(page.getByText('The passwords do not match.')).toBeVisible();
  await page.getByLabel('Confirm password').fill('example-password');
  await page.getByRole('button', { name: 'Preview registration' }).click();
  await expect(page.getByText(/No account was created or email sent/)).toBeVisible();
  await page.getByRole('link', { name: /Preview email verification/ }).click();
  await page.getByLabel('Verification code').fill('123456');
  await select(page, 'Verification preview state', 'Expired code');
  await page.getByRole('button', { name: 'Preview verification', exact: true }).click();
  await expect(page.getByText('This code has expired')).toBeVisible();
  await page.getByRole('button', { name: 'Preview resend code' }).click();
  await expect(page.getByRole('button', { name: 'Resend preview shown' })).toBeDisabled();
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText(/No account was contacted or session created/)).toBeVisible();
  expect(
    await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length })),
  ).toEqual({ local: 0, session: 0 });
});

test('a new project retains its scope and opens an honest empty research view', async ({
  page,
}) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Project name').fill('Sample evidence review');
  await dialog.getByLabel('Description', { exact: true }).fill('A fictional test project.');
  await select(page, 'Research domain', 'Computer science / Artificial intelligence');
  await dialog.getByLabel('Research topic').fill('Research evidence');
  await dialog.getByLabel('Topic scope').fill('Traceable evidence across scientific papers.');
  await dialog.getByLabel('Inclusion criteria').fill('Source-backed research.');
  await dialog.getByLabel('Exclusion criteria').fill('Uncited claims.');
  await dialog.getByLabel('Keywords').fill('evidence, research');
  await dialog.getByRole('button', { name: 'Create preview project' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sample evidence review', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Source-backed research.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Graph explorer', exact: true }).click();
  await expect(page.getByText('No prepared research examples in this project')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open Connected literature sample' }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
});

test('member permissions and invitations never claim to change account access', async ({
  page,
}) => {
  await page.goto('/projects/literature/members');
  await page.getByRole('button', { name: 'Invite member' }).click();
  await page.getByLabel('Gmail address').fill('guest@gmail.com');
  await page.getByRole('button', { name: 'Preview invitation', exact: true }).click();
  await expect(page.getByText('guest@gmail.com', { exact: true })).toBeVisible();
  await expect(page.getByText(/no invitation was sent/i)).toBeVisible();
  const member = page.getByRole('row').filter({ hasText: 'Alex Patel' });
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await select(page, 'Export graph', 'Deny');
  await page
    .getByLabel('Reason for Export graph', { exact: true })
    .fill('Keep exports under owner review.');
  await page.getByRole('button', { name: 'Apply permission preview' }).click();
  await expect(page.getByText(/Project access has not changed/)).toBeVisible();
});

test('discovery preserves evidence for every hop and handles disconnected concepts', async ({
  page,
}) => {
  await page.goto('/discovery');
  await page.getByRole('button', { name: 'Explore sample paths' }).click();
  await expect(page.getByText('5 hops', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Hop 1:/ }).click();
  await expect(page.getByRole('link', { name: /Entity Resolution in Cross-Paper/ })).toBeVisible();
  await select(page, 'Target concept', 'Unlinked concept · no-path example');
  await page.getByRole('button', { name: 'Explore sample paths' }).click();
  await expect(page.getByText('No grounded path in this sample graph')).toBeVisible();
});

test('checkout outcomes, export previews, and the sample artifact remain distinct', async ({
  page,
}) => {
  await page.goto('/billing/checkout?plan=team');
  await page.getByRole('button', { name: 'Preview checkout', exact: true }).click();
  await expect(page.getByText('Waiting for confirmation', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show failed state' }).click();
  await expect(page.getByText('Payment could not be completed')).toBeVisible();
  await page.getByRole('button', { name: 'Show confirmed state' }).click();
  await expect(page.getByText(/No subscription or credits have changed/)).toBeVisible();
  await page.goto('/exports');
  await select(page, 'Export scope', 'Selected or filtered subgraph');
  await page.getByRole('button', { name: 'Preview export request' }).click();
  await expect(page.getByText('Select at least one concept.')).toBeVisible();
  await select(page, 'Selected concepts', 'Entity resolution');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Preview export request' }).click();
  await expect(page.getByText(/No export job or artifact was created/)).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download sample JSON' }).first().click();
  const download = await downloadEvent;
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  const artifact = JSON.parse(await readFile(downloadPath!, 'utf8')) as {
    preview: boolean;
    nodes: unknown[];
    edges: unknown[];
  };
  expect(artifact.preview).toBe(true);
  expect(artifact.nodes).toHaveLength(6);
  expect(artifact.edges).toHaveLength(5);
});

test('administrative adjustments require a reason and preserve record states', async ({ page }) => {
  await page.goto('/admin/credits');
  await page.getByLabel('Credit change').fill('0');
  await page.getByLabel('Administrative reason').fill('Inspect a correction.');
  await page.getByRole('button', { name: 'Review adjustment preview' }).click();
  await expect(page.getByText('Use a non-zero whole number.')).toBeVisible();
  await page.getByLabel('Credit change').fill('25');
  await page.getByRole('button', { name: 'Review adjustment preview' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Preview adjustment', exact: true })
    .click();
  await expect(page.getByText(/No wallet or ledger entry was changed/)).toBeVisible();
  await page.goto('/admin/reconciliation');
  await page.getByRole('button', { name: 'Inspect case' }).first().click();
  await page.getByLabel('Evidence reference').fill('Sample event reference');
  await page.getByLabel('Administrative reason').fill('Compare authoritative event evidence.');
  await page.getByRole('button', { name: 'Preview recovery action' }).click();
  await expect(page.getByText(/The case remains uncertain/)).toBeVisible();
});

test('mobile forms and dark appearance remain usable across the new screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a research project' });
  await expect(dialog.getByLabel('Keywords')).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(390);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goto('/billing/plans');
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'Subscription', exact: true }).click();
  await page.getByRole('button', { name: 'Preview plan change' }).click();
  await expect(page.getByRole('dialog').getByLabel('Change takes effect')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/mobile-subscription-dark.png',
    fullPage: true,
    animations: 'disabled',
  });
});

test('previous topic scope remains inspectable and filtered exports validate their criteria', async ({
  page,
}) => {
  await page.goto('/projects/literature');
  const history = page
    .getByRole('heading', { name: 'Topic profile history' })
    .locator('..')
    .locator('..');
  await history.getByRole('button', { name: 'Inspect version' }).click();
  const originalScope = await page
    .getByRole('dialog')
    .getByText('Cross-paper reasoning with traceable passages and concept connections.', {
      exact: true,
    })
    .textContent();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'New topic version' }).click();
  await page.getByLabel('Topic scope').fill('A narrower fictional scope for evidence inspection.');
  await page.getByRole('button', { name: 'Apply preview', exact: true }).click();
  const previous = history.getByRole('row', { name: /Version 3/ });
  await previous.getByRole('button', { name: 'Inspect version' }).click();
  await expect(page.getByRole('dialog').getByText(originalScope!, { exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.goto('/exports');
  await select(page, 'Export scope', 'Selected or filtered subgraph');
  await select(page, 'Define subgraph', 'Filter by concept type');
  await page.getByRole('button', { name: 'Preview export request' }).click();
  await expect(page.getByText('Choose a concept type.', { exact: true })).toBeVisible();
  await select(page, 'Concept type filter', 'Method');
  await page.getByRole('button', { name: 'Preview export request' }).click();
  await expect(page.getByText(/No export job or artifact was created/)).toBeVisible();
  await page.goto('/admin/reconciliation?target=PAY-1023');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /PAY-1023/ })).toBeVisible();
});
