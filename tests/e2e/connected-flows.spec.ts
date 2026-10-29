import { test, expect, type Page } from '@playwright/test';

async function select(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: new RegExp(`^(?:\\*\\s*)?${label}$`) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function createCorpus(page: Page, name: string) {
  await page.getByRole('button', { name: 'New corpus' }).click();
  await page.getByLabel('Corpus name').fill(name);
  await page.getByRole('button', { name: 'Apply preview', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

test('collections stay connected to library filters and intake after navigation', async ({
  page,
}) => {
  await page.goto('/corpora');
  await createCorpus(page, 'Connected reading queue');
  await page.getByRole('link', { name: 'Open the paper library' }).click();
  await select(page, 'Library corpus', 'Connected reading queue');
  await expect(page.getByText('0 papers', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add papers' }).click();
  await page.getByRole('combobox', { name: 'Target corpus' }).click();
  await expect(
    page.getByRole('option', { name: 'Connected reading queue', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('link', { name: 'Paper collections', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Connected reading queue' })).toBeVisible();
  const card = page
    .getByRole('heading', { name: 'Scientific question answering', exact: true })
    .locator('..')
    .locator('..');
  await card.getByRole('button', { name: 'View collection' }).click();
  await page
    .getByRole('row')
    .filter({ hasText: 'Grounded Retrieval for Scientific Question Answering' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await page.getByRole('button', { name: 'Open library & intake preview' }).click();
  await expect(page.getByRole('heading', { name: 'Paper library', exact: true })).toBeVisible();
  await expect(page.getByText('2 papers', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Grounded Retrieval for Scientific Question Answering',
      exact: true,
    }),
  ).toHaveCount(0);
  await select(page, 'Library corpus', 'All corpora');
  await expect(
    page.getByRole('button', {
      name: 'Grounded Retrieval for Scientific Question Answering',
      exact: true,
    }),
  ).toBeVisible();
});

test('member changes, permission overrides, and pending invitations survive a round trip', async ({
  page,
}) => {
  await page.goto('/projects/literature/members');
  await page.getByRole('button', { name: 'Invite member' }).click();
  await page.getByLabel('Gmail address').fill('round.trip@gmail.com');
  await page.getByRole('button', { name: 'Preview invitation', exact: true }).click();
  const member = page.getByRole('row').filter({ hasText: 'Alex Patel' });
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await select(page, 'Project role', 'Curator');
  await select(page, 'Export graph', 'Deny');
  await page
    .getByLabel('Reason for Export graph', { exact: true })
    .fill('Keep exports under owner review.');
  await page.getByRole('button', { name: 'Apply permission preview' }).click();
  await page.getByRole('link', { name: 'Overview & topic' }).click();
  await page.getByRole('link', { name: 'Members & permissions', exact: true }).click();
  await expect(page.getByText('round.trip@gmail.com', { exact: true })).toBeVisible();
  await expect(member.getByText('Curator', { exact: true })).toBeVisible();
  await member.getByRole('button', { name: 'Permissions', exact: true }).click();
  await page.getByRole('combobox', { name: 'Export graph', exact: true }).click();
  await expect(page.getByRole('option', { name: 'Deny', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await member.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Preview removal', exact: true }).click();
  await page.getByRole('link', { name: 'Overview & topic' }).click();
  await expect(
    page.locator('.stat-card').filter({ hasText: 'Project members' }).locator('strong'),
  ).toHaveText('2');
});

test('profile edits update the shell and remain available after navigating away', async ({
  page,
}) => {
  await page.goto('/profile');
  await page.getByLabel('Display name').fill('Taylor Reader');
  await page.getByLabel('Research bio').fill('Following evidence across collections.');
  await page.getByRole('button', { name: 'Preview profile changes' }).click();
  await page.getByRole('link', { name: 'Research projects', exact: true }).click();
  await expect(
    page.locator('header').getByRole('link', { name: 'Your profile', exact: true }),
  ).toHaveText('TR');
  await page.locator('header').getByRole('link', { name: 'Your profile', exact: true }).click();
  await expect(page.getByLabel('Display name')).toHaveValue('Taylor Reader');
  await expect(page.getByLabel('Research bio')).toHaveValue(
    'Following evidence across collections.',
  );
});

test('mobile navigation includes account destinations and closes after selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const drawer = page.getByRole('dialog', { name: 'SciGraph', exact: true });
  await expect(drawer.getByRole('link', { name: 'Invitations', exact: true })).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'Your profile', exact: true })).toBeVisible();
  await drawer.getByRole('link', { name: 'Invitations', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your invitations', exact: true })).toBeVisible();
  await expect(drawer).not.toBeVisible();
  await expect(page.getByRole('main')).toBeFocused();
});

// Exercise query-only browser navigation without remounting the application shell.
async function changeLocation(page: Page, path: string) {
  await page.evaluate((next) => {
    window.history.pushState(null, '', next);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('a new project can prepare an intake collection while keeping other projects isolated', async ({
  page,
}) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByLabel('Project name').fill('Isolated research');
  await select(page, 'Research domain', 'Computer science / Artificial intelligence');
  await page.getByLabel('Research topic').fill('Evidence review');
  await page.getByLabel('Topic scope').fill('Trace sources across a reading queue.');
  await page.getByLabel('Inclusion criteria').fill('Traceable sources.');
  await page.getByLabel('Exclusion criteria').fill('Uncited claims.');
  await page.getByLabel('Keywords').fill('evidence');
  await page.getByRole('button', { name: 'Create preview project' }).click();
  await expect(page.getByRole('heading', { name: 'Isolated research', exact: true })).toBeVisible();
  const projectPath = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Paper library', exact: true }).click();
  await expect(page.getByText('0 papers', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add papers' }).click();
  await expect(page.getByText('Create a collection first', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preview import', exact: true })).toBeDisabled();
  await page.getByRole('link', { name: 'Open paper collections' }).click();
  await createCorpus(page, 'Private reading queue');
  await page.getByRole('link', { name: 'Open the paper library' }).click();
  await select(page, 'Library corpus', 'Private reading queue');
  await page.getByRole('button', { name: 'Add papers' }).click();
  await select(page, 'Import method', 'Import from arXiv');
  await page.getByLabel('arXiv identifier').fill('2601.01234');
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(page.getByText(/Nothing was fetched or added to your library/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await changeLocation(page, `${projectPath}/members`);
  await page.getByRole('button', { name: 'Invite member' }).click();
  await page.getByLabel('Gmail address').fill('alex.patel@gmail.com');
  await page.getByRole('button', { name: 'Preview invitation', exact: true }).click();
  await expect(page.getByText('alex.patel@gmail.com', { exact: true })).toBeVisible();
  await changeLocation(page, '/builds/build-03');
  await expect(page.getByRole('heading', { name: 'Build unavailable', exact: true })).toBeVisible();
  await select(page, 'Selected project', 'Connected literature');
  await page.getByRole('link', { name: 'Paper collections', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Private reading queue', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Scientific question answering', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Research projects', exact: true }).click();
  const card = page
    .getByRole('heading', { name: 'Isolated research', exact: true })
    .locator('..')
    .locator('..');
  await card.getByRole('link', { name: 'Open project' }).click();
  await page.getByRole('link', { name: 'Paper collections', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Private reading queue', exact: true }),
  ).toBeVisible();
});

test('build proposals follow current membership while captured snapshots keep their sources', async ({
  page,
}) => {
  await page.goto('/corpora');
  await createCorpus(page, 'Empty build queue');
  const card = page
    .getByRole('heading', { name: 'Scientific question answering', exact: true })
    .locator('..')
    .locator('..');
  await card.getByRole('button', { name: 'View collection' }).click();
  await page
    .getByRole('row')
    .filter({ hasText: 'Grounded Retrieval for Scientific Question Answering' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Graph builds', exact: true }).click();
  await page.getByRole('button', { name: 'New build preview' }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByText('✓ Connecting Scientific Concepts through Evidence Graphs · processing v1', {
        exact: true,
      }),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByText(/✓ Grounded Retrieval/)).toHaveCount(0);
  await select(page, 'Source corpus', 'Empty build queue · 0 eligible papers');
  await expect(
    page.getByRole('button', { name: 'Preview build request', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('link', { name: 'Build 03 Active', exact: true }).click();
  await expect(
    page.getByRole('link', {
      name: 'Grounded Retrieval for Scientific Question Answering',
      exact: true,
    }),
  ).toBeVisible();
  await changeLocation(page, '/projects/literature');
  await page.getByRole('button', { name: 'New topic version' }).click();
  await page.getByLabel('Topic scope').fill('A revised scope requiring fresh validation.');
  await page.getByRole('button', { name: 'Apply preview', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Graph builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'New build preview' }).click();
  await expect(page.getByText('Current scope needs validation', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Preview build request', exact: true }),
  ).toBeDisabled();
});

test('switching scholarly import methods clears identifiers and outdated results', async ({
  page,
}) => {
  await page.goto('/papers');
  await page.getByRole('button', { name: 'Add papers' }).click();
  await select(page, 'Import method', 'Import from arXiv');
  await page.getByLabel('arXiv identifier').fill('2601.01234');
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(page.getByText('Sample import preview', { exact: true })).toBeVisible();
  await select(page, 'Import method', 'Import from OpenAlex');
  await expect(page.getByLabel('OpenAlex identifier')).toHaveValue('');
  await expect(page.getByText('Sample import preview', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await expect(page.getByText('Enter a scholarly identifier.', { exact: true })).toBeVisible();
});

test('preview offers remain consistent across administration, checkout, and retirement', async ({
  page,
}) => {
  await page.goto('/admin/plans');
  const research = page
    .getByRole('row')
    .filter({ has: page.getByText('Research', { exact: true }) });
  await research.getByRole('button', { name: 'New version', exact: true }).click();
  await page.getByLabel('Price per billing period · VND').fill('249000');
  await page.getByLabel('Included credits', { exact: true }).fill('2500');
  await select(page, 'Billing period', 'quarterly');
  await page.getByLabel('Administrative reason').fill('A revised sample offer.');
  await page.getByRole('button', { name: 'Apply plan preview', exact: true }).click();
  await expect(research.getByText('Version 2', { exact: true })).toBeVisible();
  await select(page, 'Demo role', 'Researcher');
  await page.getByRole('link', { name: 'Plans & billing', exact: true }).click();
  const offer = page
    .getByRole('heading', { name: 'Research', exact: true })
    .locator('..')
    .locator('..');
  await expect(offer).toContainText('249,000');
  await expect(offer).toContainText('VND / quarter');
  await expect(offer).toContainText('2,500 sample AI credits');
  await offer.getByRole('link', { name: 'Preview Research plan', exact: true }).click();
  await expect(page.getByText('Offer version 2 · quarterly', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Subscription', exact: true }).click();
  await expect(page.getByText('Research · version 1', { exact: true })).toBeVisible();
  await expect(page.getByText('2,000 sample credits', { exact: true })).toBeVisible();
  await select(page, 'Demo role', 'Admin');
  await page.getByRole('link', { name: 'Plan administration', exact: true }).click();
  await expect(page.getByText('A revised sample offer.', { exact: true })).toBeVisible();
  await research.getByRole('button', { name: 'Retire', exact: true }).click();
  await page.getByLabel('Administrative reason').fill('Retire this sample offer.');
  await page.getByRole('button', { name: 'Preview retirement', exact: true }).click();
  await changeLocation(page, '/billing/checkout?plan=research');
  await expect(page.getByRole('heading', { name: 'Plan unavailable', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to plans', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Preview Research plan', exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('link', { name: 'Subscription', exact: true }).click();
  await expect(page.getByText('Research · version 1', { exact: true })).toBeVisible();
});

test('query changes and browser history reset checkout and reconciliation drafts to their target', async ({
  page,
}) => {
  await page.goto('/billing/checkout?plan=team');
  await page.getByRole('button', { name: 'Preview checkout', exact: true }).click();
  await expect(page.getByText('Waiting for confirmation', { exact: true })).toBeVisible();
  await changeLocation(page, '/billing/checkout?plan=starter');
  await expect(page.getByRole('heading', { name: 'Starter', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preview checkout', exact: true })).toBeVisible();
  await expect(page.getByText('Waiting for confirmation', { exact: true })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Research team', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Preview checkout', exact: true })).toBeVisible();
  await page.goto('/admin/reconciliation?target=PAY-1023');
  await expect(
    page.getByRole('heading', { name: 'REC-008 · PAY-1023', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Evidence reference').fill('Payment-only evidence');
  await page.getByLabel('Administrative reason').fill('Inspect payment');
  await changeLocation(page, '/admin/reconciliation?target=JOB-1040');
  await expect(
    page.getByRole('heading', { name: 'REC-007 · JOB-1040', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Evidence reference')).toHaveValue('');
  await expect(page.getByLabel('Administrative reason')).toHaveValue('');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/reconciliation$/);
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'REC-007 · JOB-1040', exact: true }),
  ).toBeVisible();
  await changeLocation(page, '/admin/reconciliation?target=missing');
  await expect(page.getByText('Reconciliation case unavailable', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show available cases', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect case', exact: true })).toHaveCount(3);
});
