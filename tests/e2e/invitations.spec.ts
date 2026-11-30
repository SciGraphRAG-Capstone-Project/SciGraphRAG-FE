import { expect, test, type Page } from '@playwright/test';

const token = 'synthetic-browser-invitation-code';
const projectId = '00000000-0000-4000-8000-000000000011';
function contrast(foreground: string, background: string) {
  const luminance = (color: string) =>
    color
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map(Number)
      .reduce((sum, value, index) => {
        const channel = value / 255;
        return (
          sum +
          [0.2126, 0.7152, 0.0722][index] *
            (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
  const first = luminance(foreground),
    second = luminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
async function signIn(page: Page, email = 'researcher@demo.scigraph.test') {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('Research123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
async function invitationFixture(page: Page) {
  await page.evaluate(
    async ({ token, projectId }) => {
      const fixtureModule = '/src/mocks/state.ts';
      const { mockState } = (await import(fixtureModule)) as {
        mockState: { invitations: Record<string, string>[] };
      };
      mockState.invitations.push({
        id: '00000000-0000-4000-8000-000000000300',
        token,
        projectId,
        email: 'researcher@demo.scigraph.test',
        role: 'RESEARCHER',
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      });
    },
    { token, projectId },
  );
}
async function navigate(page: Page, path: string) {
  await page.evaluate((next) => {
    history.pushState({}, '', next);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('recipient pastes an email code, joins and opens the Project directly', async ({
  page,
}, testInfo) => {
  await page.goto('/login');
  await signIn(page);
  await expect(page).toHaveURL(/\/projects$/);
  await invitationFixture(page);
  await page.getByRole('link', { name: 'Join a project', exact: true }).click();
  await expect(page.getByLabel('Invitation link or code')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('invitation-entry.png'), fullPage: true });
  await page.getByLabel('Invitation link or code').fill(token);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByText('Responding as', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'You’ve joined the Project' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('invitation-accepted.png'), fullPage: true });
  await page.getByRole('button', { name: 'Open project', exact: true }).click();
  await expect(page).toHaveURL(`/projects/${projectId}`);
  await expect(page.getByRole('heading', { name: 'DRAFT research', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit project', exact: true })).toHaveCount(0);
});

test('an invitation survives sign-in and switching to the invited account', async ({ page }) => {
  await page.goto(`/project-invitations/${token}`);
  await expect(page.getByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
  await signIn(page, 'owner@demo.scigraph.test');
  await expect(page).toHaveURL(`/project-invitations/${token}`);
  await invitationFixture(page);
  await expect(page.getByRole('alert')).toContainText(
    'Use the account that received this invitation',
  );
  await expect(page.getByRole('button', { name: 'Accept invitation', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch account', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Switch account' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Email', { exact: true }).fill('researcher@demo.scigraph.test');
  await dialog.getByLabel('Password', { exact: true }).fill('Research123!');
  await dialog.getByRole('button', { name: 'Switch with email' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(`/project-invitations/${token}`);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Accept invitation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open project', exact: true })).toBeVisible();
});

test('invitation entry and response fit a phone in both themes', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await signIn(page);
  await expect(page).toHaveURL(/\/projects$/);
  await invitationFixture(page);
  await navigate(page, '/invitations');
  const entry = page.getByLabel('Invitation link or code');
  await expect(entry).toBeVisible();
  await entry.fill(`${new URL(page.url()).origin}/project-invitations/${token}`);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  for (const theme of ['light', 'dark']) {
    if ((await page.locator('html').getAttribute('data-theme')) !== theme)
      await page.getByRole('button', { name: 'Toggle theme', exact: true }).click();
    const accept = page.getByRole('button', { name: 'Accept invitation' });
    await expect(accept).toBeVisible();
    for (const control of [
      accept,
      page.getByRole('button', { name: 'Switch account' }),
      page.getByRole('link', { name: 'Use another invitation' }),
    ]) {
      await expect
        .poll(async () => {
          const [foreground, background] = await control.evaluate((element) => {
            const style = getComputedStyle(element);
            const surface =
              element.closest('.invitation-account') ?? element.closest('.invitation-card')!;
            return [
              style.color,
              style.backgroundColor === 'rgba(0, 0, 0, 0)'
                ? getComputedStyle(surface).backgroundColor
                : style.backgroundColor,
            ];
          });
          return contrast(foreground, background);
        })
        .toBeGreaterThanOrEqual(4.5);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath(`invitation-mobile-${theme}.png`),
      fullPage: true,
    });
  }
  await page.getByRole('button', { name: 'Decline invitation' }).click();
  await expect(page.getByRole('heading', { name: 'Invitation declined' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open project' })).toHaveCount(0);
});
