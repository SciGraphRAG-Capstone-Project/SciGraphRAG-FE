import { test, expect } from '@playwright/test';

test('Gateway login, cookie restoration and current-session logout', async ({ page }) => {
  const gateway = new URL(process.env.FE_LIVE_GATEWAY_URL!).origin;
  const unexpectedOrigins: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/') && url.origin !== gateway)
      unexpectedOrigins.push(url.origin);
  });
  const responseFor = (path: string) =>
    page.waitForResponse(
      (response) =>
        response.url() === `${gateway}/api/v1/${path}` && response.request().method() === 'POST',
    );
  const projectsResponse = () =>
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === gateway &&
        url.pathname === '/api/v1/projects' &&
        response.request().method() === 'GET'
      );
    });
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(process.env.FE_LIVE_EMAIL!);
  await page.getByLabel('Password', { exact: true }).fill(process.env.FE_LIVE_PASSWORD!);
  const [login, projects] = await Promise.all([
    responseFor('auth/login'),
    projectsResponse(),
    page.getByRole('button', { name: 'Sign in', exact: true }).click(),
  ]);
  expect(login.status()).toBe(200);
  expect(projects.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Research projects', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  const [refresh, restoredProjects] = await Promise.all([
    responseFor('auth/token/refresh'),
    projectsResponse(),
    page.reload(),
  ]);
  expect(refresh.status()).toBe(200);
  expect(restoredProjects.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Research projects', exact: true })).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'Your profile', exact: true }).click();
  const [logout] = await Promise.all([
    responseFor('auth/logout'),
    page.getByRole('button', { name: 'Sign out here', exact: true }).click(),
  ]);
  expect(logout.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
  const [revoked] = await Promise.all([responseFor('auth/token/refresh'), page.reload()]);
  expect(revoked.status()).toBe(401);
  await expect(page.getByRole('heading', { name: 'Sign in to SciGraph' })).toBeVisible();
  expect(unexpectedOrigins).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('accessToken'))).toBeNull();
});
